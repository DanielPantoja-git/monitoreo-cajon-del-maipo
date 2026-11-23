# API.md — Interfaces del sistema

Base: `https://pwcbzbckltmsmrjfizsb.supabase.co`. Todas las llamadas llevan el encabezado `apikey: <clave publicable>`. Si hay sesión, también `Authorization: Bearer <JWT del usuario>`.

## 1. Lectura pública (PostgREST, sin sesión)

| Recurso | Ejemplo | Notas |
|---|---|---|
| Estaciones | `GET /rest/v1/stations?select=id,station_code,name,sector,latitude_public,longitude_public` | Pedir **columnas explícitas**. Las privadas devuelven `permission denied` |
| Mediciones | `GET /rest/v1/measurements?select=variable_type,value,unit,measurement_status,period_start,period_end,measured_at,received_at_server,source,validation_status,station_id&measured_at=gte.2026-11-01` | Sin `observer_id`. Excluye las rechazadas. Pagina de a 1000 (`Range` / `.range()`) |
| Observaciones publicadas | `GET /rest/v1/observations?select=category,description,observed_at,sector,moderation_status,public_photo_path` | Solo `published_unverified` y `verified` |
| Foto publicada | `GET /storage/v1/object/public/photos-public/<id>.jpg` | Solo fotos aprobadas y verificadas sin metadatos |
| Parámetros | `GET /rest/v1/system_settings?select=key,value` | Rangos de validación |

**Interpretación obligatoria de las mediciones**:
- `value` es `null` cuando el estado no es cuantificable (traza, nieve sin fusión, rebalse, no medido, dudosa). **No es 0.**
- La precipitación es acumulada entre `period_start` y `period_end`.
- `source = 'simulated'` es un dato de prueba.

## 2. Escritura de observadores (con sesión)

| Operación | Llamada | El servidor fija |
|---|---|---|
| Registrar medición | `POST /rest/v1/measurements` (columnas permitidas, `external_id` UUID) | `observer_id`, `source`, `validation_status`, `received_at_server`. Verifica la asignación activa |
| Registrar observación | `POST /rest/v1/observations` | Autor y estado de moderación `pending_review` |
| Subir foto saneada | `POST /storage/v1/object/photos-original/<uid>/<aaaa-mm>/<external_id>.jpg` | Solo en la propia carpeta y solo `image/jpeg` |
| Mis estaciones (con ubicación exacta) | `POST /rest/v1/rpc/get_my_stations` | — |

**Idempotencia**: si `external_id` se repite, la respuesta es `409` (código `23505`). El cliente lo interpreta como "ya guardado".

## 3. Administración (con sesión de administrador)

RPC en `/rest/v1/rpc/…` (detalle en DATABASE.md): `admin_list_users`, `admin_correct_measurement`, `admin_set_measurement_validation`, `admin_set_account_status`, `admin_set_role`, `admin_revoke_sessions`, `admin_purge_simulated_data`.

### Edge Functions
| Función | Cuerpo | Respuestas |
|---|---|---|
| `POST /functions/v1/invite-observer` | `{ email, full_name?, station_ids[], redirect_to? }` | 201 `{user_id}` · 207 invitación enviada sin asignaciones · 400 datos inválidos · 401 sin sesión · 403 no es admin · 409 correo ya registrado |
| `POST /functions/v1/moderate-observation` | `{ observation_id, status, reason, publish_photo? }` | 200 `{ok, public_photo_path, note}`. `note` informa si la foto **no** se publicó por tener metadatos · 400 · 401 · 403 · 404 |

## 4. Dispositivos (Fase 7, pospuesta)
`POST /functions/v1/ingest-measurement` **aún no existe**. Su diseño (credencial por dispositivo, idempotencia por `message_id`, calidad temporal NTP/RTC/estimada/desconocida) está en `ESP32.md`.
