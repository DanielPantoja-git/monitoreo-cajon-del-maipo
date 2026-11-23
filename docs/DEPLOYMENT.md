# DEPLOYMENT.md — Publicación

## Componentes y cuentas

| Componente | Servicio | Estado |
|---|---|---|
| Código | GitHub: `DanielPantoja-git/monitoreo-cajon-del-maipo` (privado) | ✅ |
| Base de datos, autenticación, archivos y funciones | Supabase: `monitoreo-cajon-del-maipo`, región `sa-east-1` | ✅ |
| Sitio web (PWA) | Cloudflare Pages | ⏳ conectar (pasos abajo) |
| Integración continua, respaldos y mantener activo | GitHub Actions (`.github/workflows/`) | ✅ creados · ⏳ faltan los secretos del respaldo |

## 1. Cloudflare Pages (una vez)

Se recomienda la **integración con Git**: cada `push` a `main` publica automáticamente y no hace falta guardar tokens.

1. Entrar a <https://dash.cloudflare.com> → *Workers & Pages* → *Create* → *Pages* → *Connect to Git*.
2. Autorizar GitHub y elegir `monitoreo-cajon-del-maipo`.
3. Configuración de compilación:
   - **Framework preset**: *None* (o *Vite*)
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Variables de entorno** (*Production* y *Preview*):
     - `NODE_VERSION` = `22`
     - `VITE_SUPABASE_URL` = `https://pwcbzbckltmsmrjfizsb.supabase.co`
     - `VITE_SUPABASE_ANON_KEY` = la clave **publicable** (`sb_publishable_…`)
4. *Save and Deploy*. Queda publicado en `https://<nombre>.pages.dev`.

> ⚠️ Nunca agregar la `service_role` como variable de Cloudflare: todo lo que empieza con `VITE_` termina dentro del sitio público.

### Cabeceras y rutas
`public/_headers` (seguridad y caché) y `public/_redirects` (rutas de la SPA) se copian a `dist/` y Cloudflare los aplica. La CSP se verificó localmente con un emulador de `_headers`: carga datos, gráficos, mapa y Service Worker.

### Dominio propio (opcional)
*Pages → Custom domains*. Si se usa, **agregarlo también** en Supabase (paso 2) y actualizar `connect-src`/`img-src` solo si cambia el dominio de Supabase.

## 2. Supabase después de publicar

*Authentication → URL Configuration*:
- **Site URL**: `https://<nombre>.pages.dev` (o el dominio propio)
- **Redirect URLs**: `https://<nombre>.pages.dev/**`. Mantener `http://localhost:5173/**` solo mientras haya desarrollo.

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
