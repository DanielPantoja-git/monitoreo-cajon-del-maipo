# Guía para responsables de estación: conectar un pluviómetro ESP32

## Antes (administración, ~10 minutos)
1. Verificar que el sitio publicado tenga *Dispositivos → Instalar programa*.
2. Crear la estación **real** en *Administración → Estaciones* (con coordenadas). No usar estaciones simuladas (SIM-…).
3. Invitar a la persona en *Administración → Cuentas* y asignarle la estación.
4. En su ficha, junto a la estación, cambiar **"Sin dispositivos"** a **"Gestiona dispositivos"**.

## Pasos para la persona responsable

**Medir antes:**
- **Diámetro interior de la boca del embudo** (cm).
- **ml por vuelco**: con una jeringa, echar agua de a poco hasta que el balancín vuelque. Repetir ~5 veces y promediar.

1. **Entrar al sitio** con el correo de invitación (crea su contraseña).
2. **Registrar el equipo**: *Dispositivos → Nuevo dispositivo*. Código (p. ej. `SGB-01`), agua por vuelco, diámetro de la boca, pulsos por vuelco = 1 por ahora. *Registrar y generar clave*. **Copiar y guardar el código y la clave** (la clave se muestra una sola vez).
3. **Conexiones**:
   - Sensor del balancín: señal → **D25**, tierra → **GND** (si tiene 3 cables, el tercero → **3V3**).
   - DHT11 (opcional): datos → **D19**, + → **3V3**, − → **GND**.
4. **Instalar el programa**: *Dispositivos → Instalar programa*, **desde un computador** con Chrome, Edge o Firefox actualizado. ESP32 por USB (cable de datos). *Conectar e instalar* → elegir el puerto → *Install* → aceptar borrar. ~2 minutos.
5. **WiFi desde el celular**: el LED azul parpadea lento. Conectarse a la red **SJM-Nodo-…** (si no se abre sola la página: `192.168.4.1`) → *Configurar WiFi y dispositivo* → red, contraseña, código y clave → *Guardar*.
6. **Prueba de los 10 vuelcos**: con la ESP32 conectada al computador, *Instalar programa* → *Conectar* → puerto → *Logs & Console*. Volcar el balancín **10 veces** despacio y mirar *"Pulsos desde el encendido"*:
   - **10** → está bien.
   - **20** → *Dispositivos → Calibración* → *Pulsos por vuelco* = **2**.
   - Sin computador: el LED da un destello por pulso.
7. **Comprobar**: después de la siguiente hora en punto, en *Dispositivos* debe aparecer **"En línea"**. Si hay error, revisar código y clave. Para reconfigurar WiFi o clave: mantener **BOOT** 3 segundos.

## Si algo falla
- No aparece el puerto: probar otro cable; en Windows instalar el controlador **CP210x** o **CH340** (según el chip junto al conector); en Linux, agregar el usuario al grupo `dialout`.
- Se queda en «Connecting…»: mantener apretado **BOOT** hasta que empiece a escribir.
- En la primera instalación, enviar captura de *Logs & Console* de los primeros minutos.
- Equipo perdido o robado: **revocarlo** en *Dispositivos* (la clave queda guardada en la placa).

Detalle técnico: [ESP32.md](ESP32.md).
