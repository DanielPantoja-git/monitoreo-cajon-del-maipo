# ESP32.md — Nodos automáticos (Fase 7)

> Estado (02/12/2026): **en curso**. Paso 1 (base de datos) ✅ · Paso 2 (función `ingest-measurement` y simulador) ✅ · Paso 3 (página *Dispositivos*) ✅. Pendiente: firmware e instalación.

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

## Función `ingest-measurement` (paso 2)

`POST https://pwcbzbckltmsmrjfizsb.supabase.co/functions/v1/ingest-measurement`

| Cabecera | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `X-Device-Code` | Código del dispositivo (p. ej. `SGB-01`) |
| `X-Device-Key` | Clave entregada al registrarlo |

- Se publica con `verify_jwt = false`: el nodo no tiene sesión de persona; se autentica con su propia clave (la verifica `device_ingest`). La `service_role` existe solo dentro de la función.
- Valida con Zod antes de tocar la base. Un valor de sensor fuera de rango (temperatura fuera de −40…60 °C, humedad fuera de 0…100 %) se **descarta** sin rechazar la lectura de lluvia.
- Límite de 32 KB por envío. **Toda respuesta consume el cuerpo de la petición**: en la primera versión, responder 413 sin leerlo dejaba la conexión a medio usar y el siguiente envío por esa conexión se colgaba (detectado por la prueba E2E E8, corregido y verificado con 12 envíos alternados).

| HTTP | Significado | Qué hace el nodo |
|---|---|---|
| 200 | Respuesta por lectura (`accepted`, `duplicate`, `rejected`, `event_only`) | Retira de su cola las lecturas respondidas |
| 400 | Contenido inválido | Conserva y registra el error (requiere revisar el firmware) |
| 401 | Código o clave incorrectos, o clave revocada | Conserva la cola; avisa en su página de configuración |
| 403 / 409 | Dispositivo desactivado / estación inactiva | Conserva la cola |
| 413 | Envío demasiado grande | Envía lotes más pequeños |
| 500 / sin red | Falla transitoria | Conserva y reintenta con espera creciente |

## Simulador (`scripts/esp32-simulator/simulator.mjs`)
Se comporta como el firmware: cola persistente (archivo = LittleFS), intervalos horarios **consecutivos** (cada uno empieza donde terminó el último guardado), envío en lotes de 48 y retiro solo de lo respondido.
```bash
SJM_URL=https://pwcbzbckltmsmrjfizsb.supabase.co DEVICE_CODE=SGB-01 DEVICE_KEY=… \
  node scripts/esp32-simulator/simulator.mjs --hours 3 [--offline] [--queue cola.json]
```
Sirve también para que cada responsable compruebe su código y clave **antes** de instalar el equipo.

> Error detectado con el simulador: la primera versión generaba intervalos que terminaban en la hora actual en cada ejecución, y dos ejecuciones seguidas se **superponían**. El servidor las marcó correctamente para revisión ("intervalo superpuesto"). Se corrigió continuando desde el último intervalo guardado; el firmware usará la misma regla.

### Pruebas del paso 2
- `scripts/esp32-simulator/simulator.test.mjs`: 4/4 (intervalos consecutivos sin superposición, la cola no se borra ante red caída/500/401, solo se retira lo respondido). Incluidas en CI.
- `supabase/tests/e2e/fase7_ingest.mjs` contra Supabase real: **18/18**. Cubre:
  - alta por el responsable;
  - estación ajena;
  - 401 idéntico para clave incorrecta y código inexistente;
  - 400 y 413;
  - cola sin red;
  - envío al volver la red;
  - reenvío sin duplicar;
  - mm calculados en el servidor;
  - datos públicos;
  - eventos técnicos;
  - revocación (la lectura queda en la cola del nodo).

  Preparación: `fase7_setup.sql`. Limpieza: `fase7_cleanup.sql`.

## Página *Dispositivos* (paso 3)
- **Quién la ve**: administración, y cuentas de observador con alguna asignación marcada *Gestiona dispositivos* (`useDeviceAccess` → `get_manageable_stations`). El menú la oculta a los demás; la base vuelve a verificar cada operación.
- **Cómo se da el permiso**: *Administración → Cuentas*, en la estación asignada a la persona, botón *Sin dispositivos / Gestiona dispositivos* (`admin_list_users` devuelve `can_manage_devices`, migración `20261202110000`).
- **Alta** (`DeviceForm`): estación (preseleccionada si es una sola), código, nombre, fecha, agua por vuelco (ml), boca del embudo en **diámetro interior** o área, pulsos por vuelco (1 o 2, según la prueba de 10 vuelcos) y temperatura (sensor, si está bajo abrigo y cuál). Vista previa en vivo: *cada vuelco equivale a X mm*. Valida los mismos rangos que el servidor (`services/devices/deviceForm.ts`).
- **Clave** (`CredentialPanel`): código, clave y servidor con botón copiar; se muestra **una sola vez** y *Listo* se activa solo tras marcar *Ya guardé el código y la clave*. Incluye el comando del simulador para probar antes de instalar.
- **Ficha** (`DeviceCard`): estado (*En línea* ≤ 130 min, *Con retraso* ≤ 24 h, *Sin contacto*, *Aún no se conecta*, *Revocado*), último contacto y calidad de la hora, calibración (mm por vuelco) y eventos (envíos con firmware, señal WiFi y último dato técnico de temperatura/humedad; intentos con clave inválida).
- **Acciones**: *Calibración* (corrige ml/área/pulsos sin reinstalar; vale para los envíos siguientes), *Nueva clave* (con confirmación: la anterior deja de funcionar al instante), *Revocar* (pide motivo para la bitácora) y *Reactivar con clave nueva*. Los dispositivos simulados se muestran solo como lectura.
- Configuraciones antiguas o mal formadas en la base no se muestran como `NaN` (`normalizeSensorConfiguration`).

### Pruebas del paso 3
- Vitest: `deviceForm.test.ts` (8: conversión 0,915 mm, diámetro→área, rangos iguales al servidor, abrigo, edición, estado de contacto, configuración antigua) y `navigation.test.ts` (responsable ve *Dispositivos*, visitante nunca). Total del proyecto: 132.
- `supabase/tests/e2e/fase7_ui.mjs` en **Firefox real** contra Supabase: **17/17** (U0–U16): nodo simulado solo lectura; menú del responsable; alta con vista previa 0,914 mm (boca 11,8 cm); clave visible una vez y *Listo* bloqueado; la clave desaparece al volver; el simulador envía con esa clave; *En línea* con hora NTP y eventos; calibración a 2 pulsos; clave nueva (anterior 401, nueva 200); revocación con motivo; celular 390 px sin desplazamiento horizontal; la administración quita el permiso y el responsable deja de ver la página; sin errores de JavaScript. Preparación `fase7_setup.sql`, limpieza `fase7_cleanup.sql`.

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
