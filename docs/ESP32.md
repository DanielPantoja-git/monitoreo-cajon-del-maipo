# ESP32.md — Nodos automáticos (Fase 7)

> Estado (02/12/2026): **en curso**. Paso 1 (base de datos) ✅. Pendiente: función `ingest-measurement`, simulador, página *Dispositivos*, firmware e instalación.

## Decisiones (02/12/2026)
- **Responsable de estación**: una persona con una asignación marcada *puede gestionar dispositivos* (`station_assignments.can_manage_devices`) registra, configura, rota y revoca **solo** los dispositivos de esa estación. No ve cuentas, correos ni datos de otras estaciones. La administración general puede todo.
- **Humedad**: no se publica. Se guarda como dato técnico en `device_events.metadata.environment`.
- **Temperatura**: se publica solo si `sensor_configuration.temperature.shielded = true` (sensor bajo abrigo). Si no, queda como dato técnico, igual que la humedad.
- **Placa**: ESP32 DevKit v1 (WROOM-32).

## Flujo para que cada responsable conecte su equipo
1. *Dispositivos → Nuevo*: elige su estación e ingresa la calibración. El sitio muestra **una sola vez** el código y la clave.
2. Instala el firmware desde el navegador (mismo firmware para todos).
3. Primer encendido: red WiFi `SJM-Nodo-xxxx`; desde el celular ingresa su WiFi, el código y la clave.
4. Cada hora el nodo envía los **pulsos** del intervalo con hora NTP. El servidor los convierte a mm.
5. Sin internet, guarda los intervalos en flash y los reenvía; el servidor no duplica (`message_id`).

## Base de datos (migración `20261202100000_devices_phase7.sql`)

| Pieza | Qué hace |
|---|---|
| `private.can_manage_station(station)` | Administración activa, o asignación activa con `can_manage_devices` y cuenta activa |
| `device_create` | Alta. Genera una clave de 192 bits; guarda solo `sha256:<hex>`; devuelve la clave **una vez** |
| `device_update` | Nombre, calibración y fecha de instalación (valida rangos) |
| `device_rotate_credential` | Clave nueva; la anterior deja de funcionar al instante |
| `device_revoke` | Exige motivo; borra el hash y desactiva |
| `get_manageable_stations` | Estaciones donde la persona puede registrar dispositivos |
| `device_ingest` | Solo `service_role` (la Edge Function). Ver abajo |

No existe escritura directa a `devices` desde el navegador (solo por estas funciones). `device_events` es visible para quien gestiona la estación.

### Calibración (`sensor_configuration`)
```json
{
  "precipitation": { "ml_per_tip": 10, "funnel_area_cm2": 109.29, "pulses_per_tip": 1 },
  "temperature":   { "sensor": "DHT11", "shelter": "…", "shielded": false }
}
```
- `mm = (pulsos / pulses_per_tip) × ml_per_tip / funnel_area_cm2 × 10` (1 ml = 1 cm³; 1 cm = 10 mm).
- Con 10 ml y 109,29 cm²: **0,915 mm por vuelco**.
- `pulses_per_tip` = 2 si el imán *pasa* frente al sensor en cada vuelco (cuenta dos cambios). Se determina volteando el balancín 10 veces a mano.
- Recalibrar **no requiere reinstalar el firmware**: el nodo envía pulsos crudos y el servidor convierte. Cada medición guarda la calibración usada en `calibration_reference`.

### `device_ingest(code, secret, payload)`
```json
{ "time_quality": "ntp", "firmware": "1.0.0", "rssi": -60, "uptime_s": 1234, "boot_count": 3,
  "readings": [ { "message_id": "A1B2-000123", "period_start": "2026-12-02T13:00:00Z",
                  "period_end": "2026-12-02T14:00:00Z", "pulses": 3, "temperature_c": 14.2, "humidity_pct": 71 } ] }
```
- Respuesta: `{ ok, results: [{ message_id, status }] }` con `status` = `accepted` | `duplicate` | `rejected` (no reintentar) | `event_only`.
- Código inexistente y clave incorrecta reciben **la misma** respuesta (`unauthorized`). Los intentos fallidos se registran como máximo uno por minuto.
- Máximo 48 lecturas por envío; intervalos de hasta 1 día. Cada lectura se acepta o rechaza por separado.
- Fecha futura: rechazada si la hora es `ntp`/`rtc`; aceptada si es `estimated`/`unknown` (queda identificada).
- El contacto actualiza `last_seen_at` sin llenar la auditoría; queda un evento `ingest` por envío.

### Pruebas
`supabase/tests/fase7_devices.sql`: **26/26** (permisos de responsables, clave nunca almacenada ni registrada, conversión a mm, recalibración, idempotencia, rechazo por lectura, rotación, revocación, retiro del permiso). Las 54 pruebas generales siguen pasando.

## Análisis del código original (`codigoesp32.txt`)
| Problema | Corrección en el firmware nuevo |
|---|---|
| Línea `A` suelta: no compila | Eliminada |
| `mm = ml / área` entrega **cm** (10× menos lluvia) | El nodo envía pulsos; el servidor convierte con la fórmula correcta |
| Cuenta cada cambio HIGH↔LOW | `pulses_per_tip` configurable (1 o 2) |
| Lectura por sondeo: se pierden vuelcos durante el envío | Interrupción con antirrebote |
| Todo en RAM, sin hora ni WiFi | Contador en RTC/NVS, NTP, cola en LittleFS |
| Mensaje de error dice GPIO 29 (es 19) | Corregido |

## Advertencias técnicas (PROMPT §13.1)
- Resolución de 0,9 mm por vuelco: gruesa frente a 0,2 mm de estaciones oficiales. Repetir la calibración (varias mediciones con jeringa) y promediar.
- DHT11: ±2 °C y 1 °C de resolución. Para publicar temperatura se recomienda un sensor mejor (SHT31, DS18B20) bajo abrigo.
- Un nodo no reemplaza a los pluviómetros comunitarios. Sus datos se muestran con origen "Automático" y nunca se suman con otra estación.
