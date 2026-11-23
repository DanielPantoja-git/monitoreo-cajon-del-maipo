# ESP32.md — Nodo experimental (Fase 7: POSPUESTA)

> Estado: **pospuesta** hasta contar con el hardware (decisión del responsable, 23/11/2026). La base de datos ya está preparada: tabla `devices`, `device_events`, `measurements.device_id`, idempotencia por dispositivo y calidad temporal.

## Lo que ya existe
- `devices`: código, estación, `credential_hash` (nunca legible por clientes), configuración de sensores, `last_seen_at`, `time_quality`, activo o revocado.
- `measurements`: `source = 'automatic'` exige `device_id`. Índice único `(device_id, external_id)`, de modo que un reintento no duplica.
- `time_quality`: `ntp` | `rtc` | `estimated` | `unknown`. Si la hora no es confiable, **no se rechaza** una fecha futura, pero queda identificada.
- El panel ya muestra el "Último contacto de dispositivo" y distingue el origen "Automático".

## Lo que falta (al retomar)
1. **Edge Function `ingest-measurement`** (PROMPT §13.4–13.5):
   1. identificar el dispositivo;
   2. verificar el secreto contra `credential_hash` (HMAC o argon2 con un "pepper" guardado en los secretos de la función);
   3. comprobar que esté activo y asignado a su estación;
   4. validar el contenido con Zod;
   5. aplicar idempotencia con `message_id`;
   6. guardar `received_at_server`;
   7. actualizar `last_seen_at`;
   8. registrar el evento en `device_events`;
   9. responder.

   **Nunca** usar la `service_role` en el firmware.
2. **Administración → Dispositivos**: alta, rotación y revocación de credenciales. El secreto se muestra **una sola vez**.
3. **Simulador** (Node) para probar sin hardware.
4. **Firmware**:
   - cola en LittleFS o microSD con `message_id` único;
   - hora NTP con respaldo en un RTC DS3231;
   - reintentos con espera creciente;
   - sincronización al recuperar la conexión.

## Advertencias técnicas (PROMPT §13.1)
- Para precipitación **cuantitativa** se requiere un pluviómetro de **balancín calibrado** (por ejemplo, 0,2 mm por basculada). Una placa de detección de gotas **no mide milímetros**: solo indica presencia de agua.
- La temperatura del aire requiere un sensor dentro de un **abrigo con protección solar**. El tipo de abrigo debe documentarse en `sensor_configuration`.
- Un nodo no reemplaza a los pluviómetros comunitarios. Sus datos se muestran con el origen "Automático" y nunca se suman con los de otra estación.
