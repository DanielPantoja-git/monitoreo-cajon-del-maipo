# DATABASE.md — Modelo de datos y seguridad

Proyecto Supabase: **monitoreo-cajon-del-maipo** · región `sa-east-1` (São Paulo) · PostgreSQL 17.
Ref: `pwcbzbckltmsmrjfizsb` · URL: `https://pwcbzbckltmsmrjfizsb.supabase.co`

> Las migraciones en `supabase/migrations/` son la fuente de verdad. No modificar
> tablas desde el panel de Supabase sin crear la migración correspondiente.

## Migraciones

| Archivo | Contenido |
|---|---|
| `20261123130000_schema.sql` | Enums, 11 tablas, restricciones `CHECK`, índices, parámetros de validación |
| `20261123130100_logic.sql` | Funciones de seguridad (`private.*`), triggers de autoría, validación, superposición, versionado, auditoría y bloqueo de borrado |
| `20261123130200_security.sql` | RLS en todas las tablas + privilegios por columna (mínimo privilegio) |
| `20261123130300_rpc.sql` | RPC: `get_my_stations`, correcciones, moderación, cuentas, limpieza de simulados |
| `20261123130400_seed_simulated.sql` | 4 estaciones `SIM-*`, nodo `SIM-001`, 30 días de lecturas y observaciones simuladas |
| `20261123130500_consolidate_select_policies.sql` | Una política SELECT por rol (rendimiento) |
| `20261123130600_fix_trigger_bugs.sql` | Correcciones detectadas por la batería de pruebas |
| `20261123140000_admin_users.sql` | RPC `admin_list_users` (correo y estaciones de cada cuenta, solo admin) |
| `20261123150000_photos_storage.sql` | Bucket privado `photos-original` (cada persona solo en su carpeta) y regla: un registro solo referencia fotos de su autor |
| `20261123160000_measured_at_index.sql` | Índices por fecha para las consultas públicas |
| `20261123170000_admin_phase8.sql` | Bitácora de estaciones con campos modificados (antes → después), `get_my_stations` con todos los campos y bucket público `photos-public` |
| `20261123170100_moderation_photo_clear.sql` | La moderación puede retirar la foto pública |

## Tablas

| Tabla | Propósito | Escritura por clientes |
|---|---|---|
| `profiles` | Identidad, rol (`observer`/`admin`) y estado (`invited`/`active`/`disabled`) | Solo `full_name` del propio perfil |
| `stations` | Puntos de medición; coordenadas **privadas** y **públicas** separadas | Admin |
| `station_assignments` | Quién puede registrar dónde, con historial (no se borra ni se reactiva) | Admin |
| `devices` | Nodos ESP32 con `credential_hash` (nunca legible por clientes) | Admin (sin el hash) |
| `measurements` | Precipitación y temperatura: intervalo, estado, origen, cuatro fechas | Observador asignado (INSERT) |
| `observations` | Reportes de terreno con moderación | Observador activo (INSERT) |
| `device_events` | Bitácora técnica de dispositivos | Solo servidor |
| `measurement_revisions` / `observation_revisions` | Versión anterior + nueva + autor + motivo | Solo triggers |
| `audit_logs` | Bitácora administrativa | Solo funciones del servidor |
| `system_settings` | Rangos de validación configurables | Admin (`value`) |

## Reglas garantizadas por la base de datos

**Identidad y permisos**
- El **autor** de una medición u observación se fija con `auth.uid()` en un trigger. El cliente ni siquiera tiene privilegio para enviar `observer_id`, `source`, `validation_status` ni `received_at_server`.
- Solo se registra en estaciones con **asignación activa** y con la cuenta en estado `active` (se verifica en RLS y en el trigger).
- Las cuentas nuevas nacen como `observer` / `invited`, aunque los metadatos digan otra cosa. Pasan a `active` al iniciar sesión por primera vez (cuando se acepta la invitación).
- Desactivar una cuenta revoca sus sesiones (`auth.sessions`, `auth.refresh_tokens`) y bloquea nuevos registros. Sus datos históricos no se tocan. La desactivación es reversible y no se puede desactivar al último administrador.

**Pluviometría (PROMPT §6)**
- `CHECK` por estado: `zero ⇒ value = 0` (explícito); `trace`, `not_measured`, `instrument_unavailable`, `doubtful`, `overflow ⇒ value NULL`; `snow` solo admite valor con `snow_melt_method`; `estimated_min_value` solo para `overflow`.
- La precipitación manual **exige intervalo**, con `period_start < period_end ≤ measured_at`.
- Precipitación negativa rechazada. Temperatura limitada a un rango físico de −60 a 60 °C.
- Los **intervalos superpuestos** (misma estación, origen e instrumento) se guardan, pero ambas lecturas quedan `flagged`, con una revisión que explica el motivo. No se pierden datos offline.
- Los valores fuera de los rangos de `system_settings` se guardan como `flagged` (no se rechazan).
- Las fechas de medición en el futuro se rechazan, salvo que la calidad temporal sea `estimated` o `unknown`.

**Trazabilidad**
- `received_at_server` siempre es `now()` del servidor (autoritativa).
- No existe `UPDATE` para clientes. Las correcciones se hacen con `admin_correct_measurement(id, cambios, motivo)`: exige motivo y guarda la versión previa y la nueva. El autor, el origen, la estación y las fechas de recepción son inmutables.
- Los registros reales no se pueden borrar, ni siquiera como `postgres`. Solo se borran los simulados.

**Idempotencia**
- `UNIQUE (external_id)` para clientes y `UNIQUE (device_id, external_id)` para dispositivos. Un reintento recibe el error `23505` y nunca duplica.

## Qué ve cada rol

| Dato | Visitante (`anon`) | Observador | Admin |
|---|---|---|---|
| Mediciones no rechazadas de estaciones públicas | ✅ (sin `observer_id`) | ✅ | ✅ |
| Sus propias mediciones (cualquier estado) | — | ✅ | ✅ |
| Coordenadas privadas | ❌ | Solo las suyas, vía `get_my_stations()` | ✅ vía `get_my_stations()` |
| Observaciones publicadas | ✅ (con estado visible) | ✅ | ✅ |
| Observaciones pendientes | ❌ | Solo las propias | ✅ |
| Perfiles | ❌ | El propio | ✅ |
| Bitácora y revisiones | ❌ | Revisiones de lo propio | ✅ |
| `credential_hash` de dispositivos | ❌ | ❌ | ❌ (solo Edge Functions) |

> La columna `stations.latitude_private` no tiene privilegio SELECT para ningún cliente.
> Si se consulta con `select=*`, la API responde `permission denied`. Hay que
> pedir columnas explícitas.

## Funciones RPC

| Función | Quién | Efecto |
|---|---|---|
| `get_my_stations()` | Observador activo / admin | Estaciones asignadas (o todas, si es admin) con la ubicación exacta |
| `admin_correct_measurement(id, cambios jsonb, motivo)` | Admin | Corrección versionada |
| `admin_set_measurement_validation(id, estado, motivo)` | Admin | Validar, rechazar o marcar |
| `admin_moderate_observation(id, estado, motivo, foto_publica?)` | Admin (vía Edge Function `moderate-observation`) | Moderación y publicación. `''` retira la foto pública |
| `admin_list_users()` | Admin | Cuentas con correo, estado, último ingreso y estaciones |
| `admin_set_account_status(usuario, estado, motivo)` | Admin | Desactivar (revoca sesiones) o reactivar |
| `admin_set_role(usuario, rol, motivo)` | Admin | Cambiar el rol, protegiendo al último admin |
| `admin_revoke_sessions(usuario, motivo)` | Admin | Cerrar sesiones (por ejemplo, ante un teléfono perdido) |
| `admin_purge_simulated_data()` | Admin | Borra solo lo simulado. Se niega si hay datos reales en estaciones simuladas |

El advisor de Supabase advierte que estas funciones son `SECURITY DEFINER` ejecutables por `authenticated`. **Es intencional:** cada una verifica `private.is_admin()` o la asignación correspondiente antes de actuar, y lo confirman las pruebas C2 y S1.

## Fotografías

| Bucket | Acceso | Contenido |
|---|---|---|
| `photos-original` | Privado: cada persona sube solo a `<uid>/…`. Leen la persona y la administración. Sin modificación ni borrado | Fotos saneadas en el navegador (sin EXIF/GPS) |
| `photos-public` | Lectura pública. **Escribe solo la Edge Function** `moderate-observation` | Copias de fotos **aprobadas**, verificadas de nuevo en el servidor. Si una foto conserva metadatos, no se publica |

## Pruebas

`supabase/tests/security_and_rules.sql` contiene **54 pruebas** que suplantan a visitante, observador, admin, cuenta invitada y cuenta desactivada. Se ejecutan dentro de una transacción que se revierte al final, así que no dejan datos.

Para ejecutarlas, pega el archivo en el SQL Editor de Supabase. El informe PASS/FAIL aparece como mensaje de error (eso es lo esperado).

Último resultado (23/11/2026): **54/54 PASS**.

## Tareas manuales pendientes (panel de Supabase)

1. **Desactivar el registro público**: *Authentication → Sign In / Providers → Allow new users to sign up = OFF*. Aunque alguien se registrara, quedaría como `observer`/`invited`, sin estaciones y sin poder escribir. Aun así, el prompt exige que no exista el registro libre.
2. **Primer administrador** (una sola vez, en la Fase 3): invitar al usuario desde *Authentication → Users → Invite* y luego ejecutar en el SQL Editor:
   ```sql
   update public.profiles set role = 'admin', account_status = 'active' where id = '<uuid del usuario>';
   ```

## Regenerar tipos

Después de cada migración, regenera `src/types/database.types.ts` (con el MCP de Supabase o con `supabase gen types typescript --project-id pwcbzbckltmsmrjfizsb`). `src/types/enum-sync.ts` hace fallar `tsc` si los enums del frontend y los de la base de datos dejan de coincidir.
