# ARCHITECTURE.md — Plataforma de Monitoreo Comunitario de San José de Maipo

> Documento vivo. Versión inicial: Fase 0 (auditoría) + Fase 1 (fundación), 23/11/2026.
> Requisitos completos: [`docs/PROMPT_MAESTRO.md`](docs/PROMPT_MAESTRO.md).
> Referencias visuales: [`docs/referencias/`](docs/referencias/).

---

## 1. Estado del proyecto (diagnóstico Fase 0)

| Ítem | Hallazgo |
|---|---|
| Código existente | Ninguno. El directorio contenía solo el prompt (`PROMT.txt`) y dos imágenes de referencia. |
| `package.json` | No existía. |
| Tecnologías detectadas | Ninguna. Entorno: Node 22.23, npm 10.9, git 2.56, Linux (Fedora). |
| Funcionalidades existentes | Ninguna. No hay nada que preservar ni migrar. |
| Problemas detectados | (a) Contradicción: §24 prohíbe Telegram en el MVP, pero hay una imagen de bot de Telegram → **decisión del responsable: el bot se construye después de terminar la aplicación web.** (b) Recharts 2.x está descontinuado → se usa Recharts 3.x. (c) La imagen de referencia del inicio combina lluvia y temperatura en un gráfico de doble eje, lo que induce errores de lectura → se usan gráficos separados. |

Archivos reorganizados (sin pérdida): `PROMT.txt` → `docs/PROMPT_MAESTRO.md`; imágenes → `docs/referencias/diseno-plataforma.png` y `docs/referencias/diseno-bot-telegram.png`.

---

## 2. Tecnologías

| Capa | Elección | Estado |
|---|---|---|
| Frontend | React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, componentes estilo shadcn/ui (Radix Slot + CVA), React Router 7, Lucide | ✅ Fase 1 |
| Datos en cliente | TanStack Query 5 (caché, `offlineFirst`), Zod, date-fns + date-fns-tz | ✅ instalado |
| Visualización | Recharts 3, Leaflet 1.9 + React Leaflet 5, OpenStreetMap | ✅ Fase 1 |
| PWA | vite-plugin-pwa (Workbox), `idb` para IndexedDB | ✅ shell offline · cola en Fase 6 |
| Backend | Supabase (PostgreSQL 17, Auth, Storage, Edge Functions, RLS) — proyecto `monitoreo-cajon-del-maipo`, `sa-east-1` | ✅ BD y RLS (Fase 2) · Auth en Fase 3 |
| Formularios | React Hook Form + Zod | ⏳ Fase 4 (se instalará entonces) |
| Pruebas | Vitest (41) + batería SQL de seguridad y reglas (54) | ✅ |
| Hosting | Cloudflare Pages + Supabase Free + GitHub | ⏳ Fase 9 |

Justificaciones:
- **Recharts 3 en vez de 2**: la rama 2.x ya no recibe correcciones.
- **Select nativo** en lugar del combobox de Radix: en móviles abre el selector del sistema, más fácil para adultos mayores.
- **Sin fuentes web externas**: tipografía del sistema, para que la app funcione offline y cargue rápido con mala señal.
- **Portada con ilustración SVG** en lugar de una fotografía: no depende de red ni de licencias de imagen. Se puede reemplazar por una foto propia con licencia.

---

## 3. Arquitectura general

```
┌──────────────────────────┐      HTTPS (anon key + JWT de usuario)     ┌──────────────────────────────┐
│  PWA React (Cloudflare)  │ ─────────────────────────────────────────► │ Supabase                      │
│  • Vistas públicas       │                                            │  • PostgreSQL + RLS           │
│  • Formularios           │ ◄───────────────────────────────────────── │  • Auth (invitaciones)        │
│  • Cola offline (IDB)    │      vistas públicas sin coords privadas   │  • Storage (fotos saneadas)   │
│  • Service Worker        │                                            │  • Edge Functions:            │
└──────────────────────────┘                                            │     invite-observer           │
                                                                        │     synchronize-measurements  │
┌──────────────────────────┐   POST /functions/v1/ingest-measurement    │     ingest-measurement        │
│  Nodo ESP32 experimental │ ─────────────────────────────────────────► │     moderate-observation      │
│  credencial propia       │   (device_id + secreto, sin service_role)  └──────────────────────────────┘
│  LittleFS + RTC/NTP      │
└──────────────────────────┘
```

Principios:
1. **El servidor decide**: autor, permisos por estación, recepción y validación se resuelven en PostgreSQL/Edge Functions, nunca en el navegador.
2. **El frontend solo usa la clave pública**. La `service_role` vive solo en las Edge Functions.
3. **Lo central y lo local van separados**: el dashboard muestra solo lo recibido por el servidor; la cola del teléfono solo la ve su dueño.
4. **Los datos simulados están aislados** (`source = 'simulated'`), siempre etiquetados y se pueden borrar sin afectar los datos reales.

---

## 4. Estructura de carpetas

```
src/
  components/
    layout/      AppLayout, Sidebar, Header, Disclaimer, PageHeader, PwaUpdatePrompt, PhasePlaceholder
    dashboard/   StatCard, WelcomeHero, FiltersBar, SimulatedBanner, badges de origen/calidad/moderación
    charts/      PrecipitationChart (una barra = una lectura), TemperatureChart
    maps/        StationsMap (solo coordenadas públicas generalizadas)
    tables/      MeasurementsTable (+ indicador de retraso de ingreso)
    auth/        RequireRole (ayuda de navegación; la autorización real está en el servidor)
    sync/        ConnectionStatus
    ui/          button, card, badge, select, empty-state, loading
    forms/ stations/          (Fase 3–4)
  pages/         dashboard, precipitation, temperature, observations, history, map,
                 stations, devices, admin, login
  services/
    supabase/    client.ts (anon key, sesión persistente)
    auth/        SessionContext (Fase 1: visitante + vista previa de rol solo en DEV)
    measurements/ repository.ts (interfaz estable) + simulated.ts (generador determinista)
    stations/    simulated.ts
    observations/ devices/ synchronization/   (Fases 4–7)
  hooks/         usePublicData, useOnlineStatus, useStationSelection
  types/         domain.ts
  utils/         datetime (America/Santiago), number (decimales chilenos), precipitation
                 (agregación), csv, random, cn
  constants/     app, labels, navigation, chartColors
  schemas/       (Zod, Fase 4)
  pwa/           service-worker/ offline-storage/ synchronization/   (Fase 6)
supabase/
  migrations/    (Fase 2)
  functions/     invite-observer/ ingest-measurement/ synchronize-measurements/ moderate-observation/
docs/
```

La lógica de negocio (`utils/precipitation.ts`, `utils/number.ts`, `utils/datetime.ts`) es pura y no depende de React. Así se puede probar de forma aislada y reutilizar en las Edge Functions (Deno).

---

## 5. Modelo de base de datos (implementado en Fase 2 — detalle en [docs/DATABASE.md](docs/DATABASE.md))

Tablas mínimas del PROMPT §17, más estas decisiones:

| Tabla | Decisiones clave |
|---|---|
| `profiles` | `id` = `auth.users.id`. `role` ∈ {observer, admin}. `account_status` ∈ {invited, active, disabled}. El usuario **no** puede modificar `role` ni `account_status`: la política RLS de UPDATE excluye esas columnas y un trigger lo verifica. |
| `stations` | Coordenadas privadas (`latitude_private`, `longitude_private`) **sin privilegio SELECT para ningún cliente** (privilegios por columna, sin vistas `SECURITY DEFINER`). La ubicación exacta solo se entrega por la RPC `get_my_stations()`. |
| `station_assignments` | Historial completo (`assigned_at`, `revoked_at`, `assigned_by`). Índice único parcial `(user_id, station_id) WHERE is_active`. |
| `measurements` | `observer_id DEFAULT auth.uid()` y un trigger que **sobrescribe** cualquier valor enviado por el cliente. `external_id` (UUID del cliente o `message_id` del ESP32) con `UNIQUE (source, external_id)` → idempotencia. `CHECK` por estado: `zero ⇒ value = 0`; `trace/not_measured/instrument_unavailable/doubtful ⇒ value IS NULL`; `overflow ⇒ value IS NULL` (usa `estimated_min_value`); precipitación manual ⇒ `period_start < period_end ≤ measured_at`. `received_at_server DEFAULT now()`, no editable. |
| `observations` | `moderation_status DEFAULT 'pending_review'`. Lectura pública solo si es `published_unverified` o `verified`. |
| `devices` | `credential_hash` (argon2/bcrypt o HMAC con pepper en un secreto de la función). Nunca se guarda el secreto en claro. |
| `measurement_revisions` / `observation_revisions` | Se escriben solo por trigger `BEFORE UPDATE` (versión previa y nueva en JSONB). La medición original no se borra. |
| `audit_logs` | Solo INSERT, desde funciones `SECURITY DEFINER`. Sin UPDATE ni DELETE para ningún rol de cliente. |
| `system_settings` | Rangos de validación configurables (máximo de mm, rango de °C, tolerancia de fechas futuras). Lectura pública para que el cliente valide igual que el servidor. |

Superposición de intervalos: restricción de exclusión `EXCLUDE USING gist (station_id WITH =, tstzrange(period_start, period_end) WITH &&)` **no** se usará, porque bloquearía la recepción offline. En su lugar, un trigger detecta la superposición y marca `validation_status = 'flagged'`. El registro se guarda (no se pierde), pero no entra en los acumulados.

---

## 6. Pluviometría y criterio de agregación

Implementado y probado en `src/utils/precipitation.ts`:

1. Cada lectura manual es un **acumulado entre `period_start` y `period_end`**.
2. Una lectura se suma a un rango solo si su intervalo está **completamente dentro**. Si lo cruza, se informa aparte y **no se reparte** entre días.
3. Solo suman `quantified` y `zero`. Traza, nieve sin fusión documentada, no medido, instrumento no disponible y dudosa **nunca** se convierten en números.
4. Un rebalse con `estimated_min_value` convierte el total en **límite inferior (≥)**. Sin ese valor, el total queda incompleto.
5. Los intervalos superpuestos de una misma estación se excluyen y se marcan para revisión.
6. Los huecos entre lecturas (posibles vaciados no registrados) dejan el período como "incompleto".
7. **Nunca se suman estaciones distintas.** Los gráficos muestran una estación a la vez.
8. El gráfico de barras muestra **una barra por lectura**, no por día civil. Un "0" explícito distingue "sin lluvia" de "sin dato".

Los períodos de consulta se alinean a la hora de lectura (08:00 America/Santiago).

---

## 7. Usuarios y asignaciones

- **Visitante**: lectura de vistas públicas (sin coordenadas privadas, sin pendientes, sin datos personales).
- **Observador**: solo por invitación. Lee sus estaciones asignadas y sus propios registros, e inserta registros solo en estaciones con una asignación activa. Esto se verifica en RLS con `EXISTS (SELECT 1 FROM station_assignments WHERE user_id = auth.uid() AND station_id = NEW.station_id AND is_active)` y `account_status = 'active'`.
- **Administrador**: gestión completa. Cada acción queda en `audit_logs`.
- Un observador puede tener N estaciones y una estación N observadores.

## 8. Autenticación

- Supabase Auth con email + contraseña. **Registro público deshabilitado** en el panel de Supabase (`Enable signups = off`).
- Invitación: Edge Function `invite-observer` (exige rol admin) → `auth.admin.inviteUserByEmail` → crea el perfil y sus asignaciones → audita.
- Sesión persistente (`persistSession`, `autoRefreshToken`). El refresh token rota. La duración del JWT se configura en Supabase (por ejemplo, 1 h de acceso con refresh de larga duración y revocable).
- Una pérdida de conectividad **no** cierra la sesión. Si el refresh falla al volver la conexión, se pide reautenticación **sin tocar la cola offline**.
- Desactivación: `account_status = 'disabled'`, cierre global de sesiones (`auth.admin.signOut(user, 'global')`) y bloqueo en RLS. Los históricos se mantienen intactos.
- Mensajes neutros en recuperación de contraseña ("Si la dirección existe, recibirá un correo").
- El rol que muestra la interfaz proviene del perfil en el servidor (el selector de "vista previa de rol" de la Fase 1 se eliminó). Detalle y pasos del panel en [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md).

## 9. Estrategia offline (Fase 6)

- Shell de la app precacheado por Workbox (✅ ya activo en el build de producción).
- Cola en IndexedDB (`idb`) con: `uuid`, payload, `station_id`, `queue_owner` (uid local), `created_at_local`, `sync_status`, `attempts`, `last_error`.
- Sincronización: Edge Function `synchronize-measurements` o `upsert` con `onConflict: 'source,external_id'` → idempotente.
- Un registro se borra de IndexedDB **solo** después de recibir la confirmación del servidor.
- Si `queue_owner ≠ uid` de la sesión actual, la cola no se sincroniza.
- Rechazos por cuenta desactivada o asignación retirada: el registro queda local en estado "requiere revisión".
- Datos de lectura (estaciones asignadas, último dataset público) en la caché de TanStack Query, con persistencia en IndexedDB.
- Las teselas de OpenStreetMap **no** se cachean de forma masiva (política de uso de OSM).

## 10. Trazabilidad

Hay cuatro fechas distintas: medición (`measured_at` o intervalo), ingreso local (`entered_at_client`, informativa), recepción en el servidor (`received_at_server`, autoritativa) y última sincronización. Todas se almacenan en UTC y se muestran en America/Santiago con date-fns-tz, sin aritmética manual de horas (probado con horario de verano e invierno). Las revisiones y la auditoría se generan por triggers (§5). La interfaz ya muestra el retraso de ingreso cuando supera las 6 h.

## 11. Privacidad (Ley 19.628 / Ley 21.719, vigencia 01/12/2026)

- Hay coordenadas privadas y públicas generalizadas. El mapa público dibuja **áreas aproximadas**, no puntos exactos.
- No se publican nombres, correos ni domicilios de los observadores.
- Fotos: carga a un bucket privado `originals` → función que **re-codifica la imagen eliminando todos los EXIF** y verifica que no quede GPS → se publica en un bucket `public` solo si la observación está aprobada.
- Se documentarán los datos recopilados, sus finalidades, la conservación y los procedimientos de atención de los derechos de los titulares (`SECURITY.md`, Fase 9). Este software no constituye una certificación legal.

## 12. Plan ESP32 (Fase 7)

Edge Function `ingest-measurement`: identifica el dispositivo, verifica el secreto contra el hash, comprueba que esté activo y asignado, valida el payload con Zod, aplica idempotencia por `message_id`, registra `received_at_server`, actualiza `last_seen_at` y responde. Para precipitación cuantitativa, firmware con pluviómetro de balancín (no una placa de detección de gotas). Para la hora: NTP → RTC DS3231 → `estimated`/`unknown`. Cola persistente en LittleFS. Se incluirá un simulador en Node para pruebas.

## 13. Datos simulados

Generador determinista (`services/measurements/simulated.ts`) con 4 estaciones en sectores reales pero con **coordenadas del centro aproximado de la localidad** (no de viviendas), 30 días de lecturas y todos los estados (0, traza, nieve, rebalse, no medido, dudosa). También incluye un nodo automático simulado `SIM-001`, lecturas con retraso y observaciones en distintos estados de moderación. La banda **DATOS SIMULADOS** aparece en cada vista.

## 14. Riesgos técnicos

| Riesgo | Mitigación |
|---|---|
| Supabase Free pausa el proyecto tras ~1 semana sin actividad | Tarea programada de "ping", o plan Pro si se usa en producción. Documentar en `MAINTENANCE.md`. |
| Sin respaldos descargables en el plan gratuito | Exportación periódica propia (`pg_dump` + fotos) mediante GitHub Actions. `BACKUP_AND_RESTORE.md`. |
| Límites del plan gratuito (BD ~500 MB, Storage ~1 GB, egress ~5 GB/mes; **verificar los valores vigentes en la Fase 9**) | Fotos comprimidas en el cliente, sin originales en público, monitoreo de uso. |
| Teléfonos con poco almacenamiento o navegadores que borran IndexedDB | `navigator.storage.persist()`, aviso visible de registros pendientes. |
| Relojes de teléfonos incorrectos | La hora del servidor es autoritativa. La del cliente se muestra como informativa. |
| iOS limita la sincronización en segundo plano | Sincronizar al abrir la app, al recuperar la conexión y con un botón "Enviar ahora". |
| Interpretación de los datos como alerta oficial | Advertencia permanente, sin textos alarmistas ni predicciones. |
| Continuidad tras la etapa académica | Cuentas propietarias institucionales y documentación de traspaso (Fase 9). |

## 15. Plan de implementación

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Auditoría, este documento | ✅ |
| 1 | Fundación: app ejecutable, navegación por rol, identidad visual, dashboard/historial/mapa con datos simulados, PWA base, pruebas de dominio | ✅ |
| 2 | Esquema PostgreSQL (7 migraciones), RLS + privilegios por columna, RPC, datos simulados en BD, tipos generados, 54 pruebas SQL | ✅ |
| 3 | Auth: login, recuperación, invitaciones (Edge Function `invite-observer`), roles desde el servidor, asignaciones, desactivación y revocación, sesión persistente con perfil en caché — ver [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) | ✅ |
| 4 | Formularios de precipitación (8 estados, continuidad de períodos, aviso de superposición), temperatura (condición del sensor) y observaciones; fotos saneadas sin EXIF/GPS en bucket privado; envío idempotente; "Mis registros" — ver [docs/PRECIPITATION_PROTOCOL.md](docs/PRECIPITATION_PROTOCOL.md) | ✅ |
| 5 | Panel, gráficos, historial (hasta 1 año), mapa y CSV con datos reales de Supabase; consultas paginadas; "última recepción"; simulados y reales nunca se grafican ni suman juntos (filtro por defecto "Solo datos reales" cuando existen) | ✅ |
| 6 | PWA offline: cola en IndexedDB, sincronización idempotente con reintentos y límite de tiempo, cola atada al usuario, estados visibles, datos descargados persistidos, Service Worker con caché de teselas — ver [docs/OFFLINE.md](docs/OFFLINE.md) | ✅ |
| 7 | ESP32: función de ingesta, simulador, firmware | 🔄 en curso — paso 1 (base de datos, responsables) ✅ · paso 2 (función de ingesta y simulador) ✅ · paso 3 (página Dispositivos) ✅ · paso 4 (firmware e instalador web) ✅ 02/12/2026 · falta prueba con hardware |
| 8 | Administración: estaciones (ubicación exacta/generalizada, historial de cambios), moderación con verificación de fotos en el servidor (Edge Function `moderate-observation`), revisión y corrección versionada de mediciones, bitácora, parámetros, exportaciones CSV y limpieza de simulados | ✅ |
| 9 | Repositorio en GitHub, CI, respaldo cifrado semanal con restauración verificada, keep-alive, cabeceras de seguridad (CSP verificada), íconos PWA y documentación completa (SECURITY, DEPLOYMENT, BACKUP_AND_RESTORE, MAINTENANCE, STATIONS, API, ESP32) | ✅ código · ⏳ conectar Cloudflare Pages y cargar los secretos de respaldo (pasos del responsable) |
| 10 | **Bot de Telegram** (solo consulta: lluvia, temperatura, historial, ayuda; "Reportar" enlaza a la web) según `docs/referencias/diseno-bot-telegram.png` | ⏳ después de la web |
