# BACKUP_AND_RESTORE.md — Respaldo y restauración

> El plan gratuito de Supabase **no incluye respaldos descargables**. Este proyecto tiene su propio respaldo (PROMPT §23).

## Qué se respalda

| Parte | Archivo dentro del respaldo | Cómo |
|---|---|---|
| Roles de la base | `db/roles.sql` | `supabase db dump --role-only` |
| Esquema (tablas, funciones, RLS, triggers) | `db/schema.sql` | `supabase db dump` |
| Datos: `public` (todo) y `auth` (cuentas e identidades) | `db/data.sql` | `supabase db dump --data-only --schema public,auth` |
| Fotos de `photos-original` y `photos-public` | `storage/<bucket>/…` | `scripts/backup/storage-sync.mjs download` (clave de servicio) |
| Sumas de verificación | `SHA256SUMS` | sha256 de cada archivo |

Todo se empaqueta en `respaldo-<fecha UTC>.tar.gz.enc`, **cifrado** con AES-256-CBC (PBKDF2, 200 000 iteraciones). Sin la frase `BACKUP_PASSPHRASE` el archivo es ilegible.

> Las migraciones de `supabase/migrations/` (en GitHub) son otra copia del esquema. El respaldo agrega los **datos** y las **fotos**.

## Automático (GitHub Actions)

- `.github/workflows/backup.yml` corre **cada lunes** (y manualmente desde *Actions → Respaldo semanal → Run workflow*).
- Cada respaldo se descifra y verifica en el mismo flujo antes de guardarse.
- Se guarda como **artefacto privado** del repositorio durante **90 días**.
- **Recomendación** (para no depender solo de GitHub): una vez al mes, descargar el último artefacto y guardarlo en un segundo lugar, por ejemplo un disco de la institución o una nube distinta.

### Secretos necesarios (una vez)
| Secreto | Dónde obtenerlo |
|---|---|
| `SUPABASE_DB_URL` | Supabase → *Connect* → *Session pooler* (incluye la contraseña de la base) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → *Project Settings → API Keys* → clave secreta |
| `BACKUP_PASSPHRASE` | Inventarla: larga, por ejemplo 6 palabras al azar. **Guardarla fuera de GitHub** (gestor de contraseñas de la institución). Si se pierde, los respaldos no se pueden abrir |

`gh secret set NOMBRE` pide el valor sin dejarlo en el historial.

## Manual (desde un computador)

Requiere `supabase` CLI, `node` 22, `openssl` y las mismas variables:
```bash
export SUPABASE_DB_URL='postgresql://…'  SUPABASE_URL='https://pwcbzbckltmsmrjfizsb.supabase.co'
export SUPABASE_SERVICE_ROLE_KEY='…'     BACKUP_PASSPHRASE='…'
bash scripts/backup/backup.sh          # → backups/respaldo-<fecha>.tar.gz.enc
```

## Restauración

1. **Verificar el archivo** (solo descifra y comprueba la integridad, sin tocar nada):
   ```bash
   BACKUP_PASSPHRASE='…' bash scripts/backup/restore.sh respaldo-<fecha>.tar.gz.enc
   ```
   Si la frase es incorrecta, o si el archivo está alterado o incompleto, se detiene con error.
2. **Crear un proyecto Supabase nuevo** (o usar uno vacío) y anotar su `SUPABASE_DB_URL`, URL y clave de servicio.
3. **Restaurar la base y las fotos**:
   ```bash
   APPLY=1 BACKUP_PASSPHRASE='…' SUPABASE_DB_URL='…destino…' SUPABASE_URL='…destino…' \
     SUPABASE_SERVICE_ROLE_KEY='…destino…' bash scripts/backup/restore.sh respaldo-<fecha>.tar.gz.enc
   ```
   Los datos se cargan con los disparadores desactivados (`session_replication_role = replica`), para conservar exactamente las fechas de recepción, los autores y la bitácora originales.
4. **Desplegar las Edge Functions** en el proyecto nuevo (`supabase functions deploy invite-observer moderate-observation`).
5. **Configurar Auth** (URLs, SMTP, registro libre desactivado: `docs/AUTHENTICATION.md`).
6. **Apuntar el sitio** al proyecto nuevo: cambiar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en Cloudflare Pages y en las variables de GitHub, actualizar `public/_headers` (`connect-src` e `img-src`) y volver a publicar.

### Verificación después de restaurar
- La cantidad de filas coincide con el origen: `select count(*)` en `measurements`, `observations`, `profiles`, `stations` y `audit_logs`.
- Ejecutar `supabase/tests/security_and_rules.sql` en el SQL Editor: deben pasar las 54 pruebas.
- Ingresar con una cuenta existente (las contraseñas se conservan en `auth.users`).
- Abrir una observación publicada: su foto debe verse.

## Pruebas realizadas

- `scripts/backup/test-backup-crypto.sh` (también corre en CI) comprueba:
  - descifrado con la frase correcta y foto idéntica byte a byte;
  - rechazo con frase incorrecta;
  - rechazo de un respaldo alterado o incompleto;
  - que el archivo cifrado no contenga texto legible.

  Estas pruebas detectaron y corrigieron **dos errores**: la lista de sumas se incluía a sí misma, y una verificación fallida no detenía el script (`set -e` no actúa a la izquierda de `&&`).
- **Pendiente**: la primera ejecución real de `backup.yml` necesita los secretos de arriba. Debe hacerse un **simulacro completo de restauración** en un proyecto de prueba antes de depender del procedimiento (registrarlo en MAINTENANCE.md).
