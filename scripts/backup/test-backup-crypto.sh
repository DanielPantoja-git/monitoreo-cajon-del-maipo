#!/usr/bin/env bash
# Prueba local (sin credenciales) del cifrado y la verificación de integridad
# que usan backup.sh / restore.sh. Uso: bash scripts/backup/test-backup-crypto.sh
set -uo pipefail
R="$(cd "$(dirname "$0")" && pwd)/restore.sh"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; cd "$T"
mkdir -p src/db src/storage/photos-original/uid
echo "insert into x values (1);" > src/db/data.sql; echo "-- roles" > src/db/roles.sql; echo "-- schema" > src/db/schema.sql
head -c 2048 /dev/urandom > src/storage/photos-original/uid/foto.jpg; echo "prueba" > src/MANIFEST.txt
( cd src && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS )
export BACKUP_PASSPHRASE='frase-de-prueba-larga'
pack(){ tar -C "$1" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$2"; }
unpack(){ mkdir -p "$2"; openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$1" | tar -C "$2" -xzf -; }
pack src ok.enc
fail=0; ck(){ if [ "$1" = "$2" ]; then echo "PASS $3"; else echo "FAIL $3 (esperado $2, obtenido $1)"; fail=1; fi; }
WORK=$T/o1 bash "$R" ok.enc >/dev/null 2>&1; ck $? 0 "frase correcta: descifra y verifica"
cmp -s src/storage/photos-original/uid/foto.jpg o1/storage/photos-original/uid/foto.jpg; ck $? 0 "foto idéntica byte a byte"
BACKUP_PASSPHRASE=otra WORK=$T/o2 bash "$R" ok.enc >/dev/null 2>&1; ck $(( $? != 0 )) 1 "frase incorrecta: rechazado"
unpack ok.enc alt && echo x >> alt/db/data.sql && pack alt alt.enc
WORK=$T/o3 bash "$R" alt.enc >/dev/null 2>&1; ck $(( $? != 0 )) 1 "respaldo alterado: rechazado"
unpack ok.enc miss && rm miss/storage/photos-original/uid/foto.jpg && pack miss miss.enc
WORK=$T/o4 bash "$R" miss.enc >/dev/null 2>&1; ck $(( $? != 0 )) 1 "archivo faltante: rechazado"
grep -q "insert into" ok.enc; ck $(( $? != 0 )) 1 "el archivo cifrado no contiene texto legible"
exit $fail
