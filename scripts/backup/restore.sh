#!/usr/bin/env bash
# =============================================================================
# Restauración en un proyecto Supabase NUEVO (o vacío). Ver docs/BACKUP_AND_RESTORE.md.
#   ./restore.sh <respaldo.tar.gz.enc>            → solo descifra y verifica
#   APPLY=1 ./restore.sh <respaldo.tar.gz.enc>    → además restaura base y fotos
# Variables: BACKUP_PASSPHRASE; con APPLY=1 también SUPABASE_DB_URL, SUPABASE_URL,
# SUPABASE_SERVICE_ROLE_KEY del proyecto DESTINO. Requiere psql, node, tar, openssl.
# =============================================================================
set -euo pipefail
ARCHIVE=${1:?Indique el archivo de respaldo}
: "${BACKUP_PASSPHRASE:?Falta BACKUP_PASSPHRASE}"
WORK=${WORK:-$(mktemp -d)}
mkdir -p "$WORK"

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_PASSPHRASE -in "$ARCHIVE" | tar -C "$WORK" -xzf -
# OJO: un fallo a la izquierda de && no detiene un script con set -e; se usa if explícito.
if ! ( cd "$WORK" && sha256sum --quiet --strict -c SHA256SUMS ); then
  echo "✗ El respaldo está ALTERADO o incompleto (no coincide la suma SHA-256). No se restaura." >&2
  exit 1
fi
echo "✓ Integridad verificada (SHA-256)"
cat "$WORK/MANIFEST.txt"

if [ "${APPLY:-0}" != "1" ]; then
  echo "Contenido descifrado en: $WORK  (use APPLY=1 para restaurar)"; exit 0
fi
: "${SUPABASE_DB_URL:?Falta SUPABASE_DB_URL (destino)}" "${SUPABASE_URL:?Falta SUPABASE_URL (destino)}" "${SUPABASE_SERVICE_ROLE_KEY:?Falta SUPABASE_SERVICE_ROLE_KEY (destino)}"

echo "→ Roles y esquema"
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$WORK/db/roles.sql"
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$WORK/db/schema.sql"
echo "→ Datos (con disparadores desactivados para no alterar fechas, autores ni bitácora)"
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -c "set session_replication_role = replica;" -f "$WORK/db/data.sql"
echo "→ Fotos"
node "$(dirname "$0")/storage-sync.mjs" upload "$WORK/storage"
echo "✓ Restauración completa. Revise docs/BACKUP_AND_RESTORE.md §Verificación."
