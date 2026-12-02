# Firmware del nodo pluviométrico (ESP32 DevKit v1)

Documentación completa: [`docs/ESP32.md`](../../docs/ESP32.md) → *Firmware*.
Instalación para responsables de estación: página **Dispositivos → Instalar programa** del sitio.

| Tarea | Comando (desde esta carpeta) |
|---|---|
| Probar la lógica en el PC | `pio test -e native` |
| Compilar | `pio run -e devkit` |
| Instalar por USB (técnico) | `pio run -e devkit -t upload && pio device monitor` |
| Publicar para el instalador web | `tools/package.sh` (escribe `public/firmware/` y `src/constants/firmware.ts`) |

- `src/main.cpp`: placa (interrupción, NTP, WiFi/portal, HTTPS, LED, botón BOOT).
- `lib/sjm_core/`: lógica sin Arduino (intervalos, cola, respuestas del servidor), probada en `test/`.
- `include/root_cas.h`: certificados raíz (GTS R1/R4, ISRG X1/X2; vencen 2035–2040).
- `include/sjm_portal_es.h`: textos del portal en español.

Al cambiar el firmware: subir `FIRMWARE` en `src/main.cpp` (p. ej. `sjm-1.0.1`), ejecutar `tools/package.sh` y publicar el sitio.
