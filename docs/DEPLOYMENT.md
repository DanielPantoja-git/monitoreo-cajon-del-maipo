# DEPLOYMENT.md — Publicación

## Componentes y cuentas

| Componente | Servicio | Estado |
|---|---|---|
| Código | GitHub: `DanielPantoja-git/monitoreo-cajon-del-maipo` (privado) | ✅ |
| Base de datos, autenticación, archivos y funciones | Supabase: `monitoreo-cajon-del-maipo`, región `sa-east-1` | ✅ |
| Sitio web (PWA) | Cloudflare Workers (recursos estáticos), `wrangler.jsonc` | ⏳ en publicación |
| Integración continua, respaldos y mantener activo | GitHub Actions (`.github/workflows/`) | ✅ creados · ⏳ faltan los secretos del respaldo |

## 1. Cloudflare (Workers con recursos estáticos)

Cloudflare publica los sitios estáticos nuevos como **Workers con recursos estáticos**. La configuración está en `wrangler.jsonc` (nombre `monitoreo-cajon-del-maipo`, carpeta `dist`, modo **SPA**).

1. <https://dash.cloudflare.com> → *Workers & Pages* → *Create* → *Import a repository* → elegir `monitoreo-cajon-del-maipo`.
2. Configuración de compilación:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
   - **Build variables** (*Settings → Build → Variables and secrets*). Deben estar disponibles **al compilar**, porque Vite las incrusta en el sitio:
     - `NODE_VERSION` = `22`
     - `VITE_SUPABASE_URL` = `https://pwcbzbckltmsmrjfizsb.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = la clave **publicable** (`sb_publishable_…`)
3. Cada `push` a `main` vuelve a compilar y publicar. Queda publicado en `https://monitoreo-cajon-del-maipo.<cuenta>.workers.dev`.

> ⚠️ Nunca agregar la `service_role` como variable: todo lo que empieza con `VITE_` termina dentro del sitio público.

### Rutas de la SPA y cabeceras
- Las rutas de la app (`/precipitaciones`, `/administracion/…`) se resuelven con `"not_found_handling": "single-page-application"` en `wrangler.jsonc`.
- **No usar `_redirects` con `/* /index.html 200`**: Workers lo rechaza por bucle infinito (error 100324). Ocurrió en la primera publicación y se corrigió así.
- `public/_headers` (CSP, HSTS, `nosniff` y caché de `sw.js`) se aplica igual en Workers.
- Verificado localmente con `wrangler dev` (4.158.0): rutas de la app con 200, CSP aplicada y `sw.js` sin caché.

### Dominio propio (opcional)
*Worker → Settings → Domains & Routes*. Si se usa, agregarlo también en Supabase (paso 2).

## 2. Supabase después de publicar

*Authentication → URL Configuration*:
- **Site URL**: `https://monitoreo-cajon-del-maipo.<cuenta>.workers.dev` (o el dominio propio)
- **Redirect URLs**: `https://monitoreo-cajon-del-maipo.<cuenta>.workers.dev/**`. Mantener `http://localhost:5173/**` solo mientras haya desarrollo.

Sin esto, los enlaces de invitación y de recuperación de contraseña apuntan a `localhost`. Completar también los pasos pendientes de `docs/AUTHENTICATION.md` (registro libre desactivado, SMTP propio y correos en español).

## 3. GitHub Actions

| Flujo | Cuándo | Necesita |
|---|---|---|
| `ci.yml` | En cada `push` o PR | Variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (públicas, ya configuradas) |
| `keepalive.yml` | Cada 3 días | Las mismas variables |
| `backup.yml` | Lunes 07:30 UTC y manual | **Secretos**: `SUPABASE_DB_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE` (ver BACKUP_AND_RESTORE.md) |

Para cargar los secretos (sin que queden en el historial de la terminal):
```bash
gh secret set SUPABASE_DB_URL            # pegar la cadena "Session pooler" con contraseña
gh secret set SUPABASE_SERVICE_ROLE_KEY  # Project Settings → API Keys → secret
gh secret set BACKUP_PASSPHRASE          # frase larga; guardarla TAMBIÉN fuera de GitHub
```

## 4. Edge Functions y migraciones

- Las migraciones de `supabase/migrations/` ya están aplicadas, en orden. Para un proyecto nuevo, aplicarlas en el mismo orden (por ejemplo con `supabase db push`).
- Las funciones de `supabase/functions/` (`invite-observer`, `moderate-observation`) se despliegan con `supabase functions deploy <nombre>`. Usan las variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, que Supabase inyecta automáticamente.

## 5. Verificación después de publicar

1. Abrir el sitio en un celular: se ve el panel y el mapa con las teselas.
2. Ingresar con la cuenta de administración. Invitar a una cuenta de prueba propia y aceptar la invitación desde el correo: el enlace debe volver al sitio publicado.
3. Registrar una lectura **sin conexión** (modo avión) y recuperar la conexión: debe enviarse sola.
4. Instalar la app ("Agregar a pantalla de inicio"): el ícono es la montaña azul.
5. Ejecutar *Actions → Respaldo semanal → Run workflow* y comprobar que se genera el artefacto.
