#!/usr/bin/env bash
# =============================================================================
# Respaldo completo y CIFRADO: base de datos (roles, esquema, datos incl. cuentas)
# + fotos de ambos buckets. Ver docs/BACKUP_AND_RESTORE.md.
#
# Variables requeridas (nunca en el repositorio):
#   SUPABASE_DB_URL            cadena de conexión (Session pooler) con contraseña
#   SUPABASE_URL               https://<ref>.supabase.co
#   SUPABASE_SERVICE_ROLE_KEY  clave de servicio (solo para leer el Storage)
#   BACKUP_PASSPHRASE          frase para cifrar (guárdela fuera del sistema)
# Requiere: supabase CLI, node, tar, openssl.
# =============================================================================
set -euo pipefail
: "${SUPABASE_DB_URL:?Falta SUPABASE_DB_URL}" "${SUPABASE_URL:?Falta SUPABASE_URL}"
: "${SUPABASE_SERVICE_ROLE_KEY:?Falta SUPABASE_SERVICE_ROLE_KEY}" "${BACKUP_PASSPHRASE:?Falta BACKUP_PASSPHRASE}"

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT_DIR=${OUT_DIR:-backups}
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/db" "$WORK/storage" "$OUT_DIR"

echo "→ Base de datos"
supabase db dump --db-url "$SUPABASE_DB_URL" --role-only -f "$WORK/db/roles.sql"
supabase db dump --db-url "$SUPABASE_DB_URL" -f "$WORK/db/schema.sql"
# Datos de public y auth (cuentas e identidades: los perfiles dependen de auth.users)
supabase db dump --db-url "$SUPABASE_DB_URL" --data-only --use-copy --schema public,auth -f "$WORK/db/data.sql"

echo "→ Fotos"
node "$(dirname "$0")/storage-sync.mjs" download "$WORK/storage"

cat > "$WORK/MANIFEST.txt" <<MAN
Respaldo Plataforma de Monitoreo Comunitario San José de Maipo
Fecha (UTC): $STAMP
Proyecto: $SUPABASE_URL
Contenido: db/roles.sql db/schema.sql db/data.sql storage/<bucket>/...
Restaurar: scripts/backup/restore.sh (docs/BACKUP_AND_RESTORE.md)
MAN
# Sumas de verificación de todo el contenido (excluye el propio archivo de sumas)
( cd "$WORK" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS )

ARCHIVE="$OUT_DIR/respaldo-$STAMP.tar.gz.enc"
tar -C "$WORK" -czf - . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_PASSPHRASE -out "$ARCHIVE"
echo "✓ Respaldo cifrado: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"
