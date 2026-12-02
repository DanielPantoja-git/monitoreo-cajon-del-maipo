# SECURITY.md — Seguridad y protección de datos personales

> Este documento describe medidas técnicas y organizativas. **No constituye una certificación legal** ni reemplaza la asesoría jurídica (PROMPT §18).

## 1. Principios aplicados

| Principio | Implementación |
|---|---|
| Mínimo privilegio | RLS en las 11 tablas y privilegios **por columna**: el visitante no puede pedir columnas privadas (coordenadas exactas, identidad del observador, hash de credenciales) |
| El servidor decide | El autor (`auth.uid()`), la fecha de recepción, el origen y los permisos por estación se fijan en PostgreSQL y no se aceptan desde el cliente |
| Sin secretos en el navegador | El frontend usa solo la **clave publicable**. La `service_role` vive únicamente en las Edge Functions (y en los secretos de GitHub, para el respaldo) |
| Trazabilidad | Correcciones versionadas (`*_revisions`) y bitácora (`audit_logs`) de solo inserción |
| Privacidad por diseño | Ubicaciones generalizadas en público, fotos sin metadatos, exportaciones seudonimizadas |

## 2. Superficie expuesta

| Componente | Acceso | Protección |
|---|---|---|
| PostgREST (`/rest/v1`) | Público con clave publicable | RLS + privilegios por columna (54 pruebas SQL) |
| RPC `admin_*` | Usuarios con sesión | Cada función verifica `private.is_admin()` |
| Edge Function `invite-observer` | JWT | Verifica admin activo; la invitación se hace con service_role solo en el servidor |
| Edge Function `moderate-observation` | JWT | Verifica admin activo; vuelve a verificar las fotos en el servidor antes de publicarlas |
| Storage `photos-original` | Privado | Cada persona sube solo a su carpeta. Lectura: autor y administración. Sin modificación ni borrado |
| Storage `photos-public` | Lectura pública | Solo escribe la Edge Function, tras verificar que la foto no contiene EXIF/XMP/IPTC |
| Sitio web (Cloudflare Workers) | Público | Cabeceras en `public/_headers`: CSP estricta (solo scripts propios; conexión solo a Supabase y OpenStreetMap), `frame-ancestors 'none'`, `nosniff`, HSTS y `Permissions-Policy` |

## 3. Inventario de datos personales (Ley 19.628 y Ley 21.719)

| Dato | Titular | Dónde | Finalidad | Quién accede | Público |
|---|---|---|---|---|---|
| Correo electrónico | Observador, administrador | `auth.users` | Autenticación e invitaciones | La propia persona y la administración (RPC `admin_list_users`) | No |
| Nombre | Observador | `profiles.full_name` (opcional) | Identificación interna | La propia persona y la administración | No |
| Contraseña | Observador | `auth.users` (hash bcrypt, gestionado por Supabase) | Autenticación | Nadie (solo el hash) | No |
| Estaciones asignadas | Observador | `station_assignments` | Autorización | La propia persona y la administración | No |
| Ubicación exacta de la estación (puede ser un domicilio) | Persona que aloja el pluviómetro | `stations.latitude_private/longitude_private` | Mantenimiento y calidad del dato | Administración y observadores asignados (RPC) | **No**: se publica una ubicación generalizada (≈1 km) |
| Autoría de registros | Observador | `measurements/observations.observer_id` | Trazabilidad y calidad | La propia persona y la administración (en exportaciones: solo id) | **No** |
| Fotografías | Observador / terceros fotografiados | `photos-original` (privado) | Respaldo de observaciones | Autor y administración | Solo las aprobadas, sin metadatos |
| Registros de acceso | Todas las cuentas | Supabase Auth (registros técnicos) | Seguridad | Propietario del proyecto | No |

**No se recopilan**: RUT, teléfono, dirección postal, ubicación GPS del teléfono ni datos sensibles.

### Bases de licitud y finalidad
- **Observadores**: consentimiento informado al aceptar la invitación para participar en el monitoreo comunitario. Se recomienda que el texto de la invitación informe la finalidad, los datos tratados y los derechos del titular (ver §5).
- **Datos meteorológicos y observaciones de terreno**: no son datos personales en sí mismos. Se publican de forma desvinculada de la persona.

### Conservación
| Dato | Plazo | Al vencer |
|---|---|---|
| Mediciones y observaciones | Indefinido (valor histórico y científico) | Se mantienen **desvinculadas** de la persona si esta solicita supresión (ver §5) |
| Cuentas desactivadas | Mientras existan registros asociados | Anonimizar nombre y correo a solicitud |
| Bitácora | Indefinido (trazabilidad) | — |
| Respaldos | 90 días (artefactos de GitHub) más las copias que conserve la persona responsable | Eliminar copias externas vencidas |
| Fotos originales | Mientras exista la observación | — |

## 4. Medidas de seguridad

- Sesiones con tokens de 1 h renovables y revocables. La desactivación cierra todas las sesiones.
- Invitaciones de un solo uso. El registro libre está desactivado.
- Mensajes de error que no revelan si un correo existe (verificado contra la API real).
- Fotos re-codificadas en el navegador y **verificadas otra vez en el servidor** antes de publicarse (probado con una foto con EXIF subida por un cliente que omitió la limpieza).
- Respaldos cifrados con AES-256 (PBKDF2, 200 000 iteraciones) y verificación SHA-256 antes de restaurar.
- Todo en HTTPS (Cloudflare con HSTS y Supabase).
- Dependencias fijadas a versiones exactas (`package.json`, `package-lock.json`). CI ejecuta `npm audit --omit=dev --audit-level=high` en cada cambio. Al 23/11/2026: 0 vulnerabilidades en dependencias de producción.

## 5. Derechos de los titulares (procedimiento)

Las solicitudes (acceso, rectificación, supresión, oposición y portabilidad) se reciben en el **correo de contacto de la administración** (definirlo en MAINTENANCE.md §1) y se responden dentro de los plazos legales.

| Solicitud | Cómo atenderla |
|---|---|
| Acceso / portabilidad | Exportar (Administración → Exportar) y filtrar por el `observer_id` de la persona. Entregar también sus datos de cuenta |
| Rectificación | La persona puede cambiar su nombre en *Mi cuenta*. Otros datos los cambia la administración |
| Supresión | 1) Desactivar la cuenta. 2) En el SQL Editor: `update public.profiles set full_name = null where id = '<uuid>';` y eliminar la cuenta de `auth.users` **solo después** de desvincular sus registros (requiere una migración específica, que se documenta al primer caso). Las mediciones se conservan sin identificar a la persona |
| Fotos | Si una foto publicada identifica a alguien, se despublica desde Moderación (también se borra la copia pública) |

> Pendiente de decisión institucional: el texto de privacidad visible para observadores y quién actúa como responsable del tratamiento (ver MAINTENANCE.md §1).

## 6. Incidentes

1. **Clave de servicio expuesta**: rotarla en *Supabase → Project Settings → API Keys*, actualizar el secreto `SUPABASE_SERVICE_ROLE_KEY` en GitHub y revisar `audit_logs` y los registros de la API.
2. **Cuenta comprometida**: Administración → Cuentas → *Cerrar sesiones* o *Desactivar*. Revisar sus registros recientes en *Revisión de mediciones*.
3. **Foto publicada con datos personales**: despublicarla (Moderación → Rechazar o Publicar sin foto).
4. **Brecha de datos personales**: registrar qué, cuándo y a quiénes afecta. La Ley 21.719 establece deberes de notificación a la autoridad y a los titulares: consultar los plazos vigentes con asesoría jurídica.

## 7. Advertencias del advisor de Supabase aceptadas

`authenticated_security_definer_function_executable` (14 funciones: `admin_*`, `get_my_stations`, `get_manageable_stations` y `device_create/update/rotate_credential/revoke`). Es intencional: cada función valida el permiso internamente (pruebas C2, S1, D2, D3, D9, D11, I14 y E2E). `device_ingest` no aparece porque solo `service_role` puede ejecutarla.

`auth_leaked_password_protection` (verificación de contraseñas filtradas): pendiente de activar en *Authentication → Policies* si el plan lo permite.

## 8. Nota sobre la CSP y el Service Worker

Las peticiones que hace el **Service Worker** (por ejemplo, la caché de teselas del mapa) se rigen por `connect-src`, no por `img-src`. Por eso `tile.openstreetmap.org` está en **ambas**. Faltaba en `connect-src`, y en la versión publicada el mapa quedaba gris desde la segunda visita (cuando el SW ya controla la página). Se verificó con dos visitas seguidas en el mismo perfil del navegador.

Al cambiar `_headers`, los navegadores con el SW antiguo mantienen la política anterior hasta que el SW se actualiza. Cada compilación incluye una marca de versión (`__APP_BUILD__`, visible al pie) que fuerza un SW nuevo, y la app ofrece "Actualizar".
