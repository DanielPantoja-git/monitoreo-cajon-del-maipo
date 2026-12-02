#!/usr/bin/env bash
# Compila el firmware y lo publica para el instalador web (página Dispositivos → Instalar firmware).
#   firmware/sjm-nodo/tools/package.sh
# Requiere PlatformIO (pio). Escribe:
#   public/firmware/sjm-nodo-<versión>.bin   imagen completa (escribir en 0x0)
#   public/firmware/manifest.json            manifiesto de ESP Web Tools
#   src/constants/firmware.ts                versión y SHA-256 que muestra la página
set -euo pipefail
cd "$(dirname "$0")/.."
PIO="${PIO:-$(command -v pio || echo "$HOME/.platformio-venv/bin/pio")}"
ESPTOOL="$HOME/.platformio/packages/tool-esptool/esptool"
BOOT_APP0="$HOME/.platformio/packages/framework-arduinoespressif32/tools/partitions/boot_app0.bin"
VERSION="$(sed -n 's/.*FIRMWARE = "sjm-\([0-9.]*\)".*/\1/p' src/main.cpp)"
[ -n "$VERSION" ] || { echo "No se encontró la versión en src/main.cpp" >&2; exit 1; }

"$PIO" test -e native
"$PIO" run -e devkit

ROOT="$(cd ../.. && pwd)"
OUT="$ROOT/public/firmware"
FILE="sjm-nodo-$VERSION.bin"
B=.pio/build/devkit
mkdir -p "$OUT"
"$ESPTOOL" --chip esp32 merge-bin -o "$OUT/$FILE" --flash-mode dio --flash-freq 40m --flash-size 4MB \
  0x1000 "$B/bootloader.bin" 0x8000 "$B/partitions.bin" 0xe000 "$BOOT_APP0" 0x10000 "$B/firmware.bin"
SHA="$(sha256sum "$OUT/$FILE" | cut -d' ' -f1)"
SIZE="$(stat -c %s "$OUT/$FILE")"

cat > "$OUT/manifest.json" <<JSON
{
  "name": "Nodo pluviométrico San José de Maipo",
  "version": "$VERSION",
  "new_install_prompt_erase": true,
  "new_install_improv_wait_time": 0,
  "builds": [
    { "chipFamily": "ESP32", "parts": [{ "path": "$FILE", "offset": 0 }] }
  ]
}
JSON

cat > "$ROOT/src/constants/firmware.ts" <<TS
// Generado por firmware/sjm-nodo/tools/package.sh — no editar a mano.
export const FIRMWARE = {
  version: '$VERSION',
  file: '/firmware/$FILE',
  manifest: '/firmware/manifest.json',
  sha256: '$SHA',
  sizeBytes: $SIZE,
} as const;
TS
echo "Firmware $VERSION → public/firmware/$FILE ($SIZE bytes, sha256 $SHA)"
