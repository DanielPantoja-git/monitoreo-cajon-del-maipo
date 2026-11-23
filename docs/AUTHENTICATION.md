# AUTHENTICATION.md — Cuentas, invitaciones y sesiones

## Modelo de acceso (PROMPT §4)

| Rol | Cómo se obtiene | Qué puede hacer |
|---|---|---|
| Visitante | Sin cuenta | Consultar datos públicos (panel, historial, mapa, observaciones publicadas) |
| Observador | **Solo por invitación** de un administrador | Registrar únicamente en sus estaciones asignadas. Ver sus propios registros |
| Administrador | Un administrador existente lo promueve (o con el paso inicial descrito abajo) | Invitar, asignar estaciones, desactivar o reactivar cuentas, cerrar sesiones |

El registro libre **no existe** en la aplicación. El servidor también lo impide por sí mismo: una cuenta nueva siempre nace como `observer`/`invited`, sin estaciones, y no puede escribir nada.

## Flujo de invitación

```
Administrador (Administración → Invitar observador)
   │  correo + nombre + estaciones
   ▼
Edge Function invite-observer  ── verifica: JWT válido + perfil admin/activo
   │  auth.admin.inviteUserByEmail  (service_role, solo en el servidor)
   │  crea asignaciones CON EL JWT DEL ADMIN  → assigned_by + bitácora
   ▼
Correo con enlace  ──►  /nueva-contrasena  (la sesión se crea desde el enlace)
   │  la persona define su contraseña
   ▼
Primer ingreso → un trigger pasa la cuenta a "activa" → puede registrar en sus estaciones
```

## Sesión (PROMPT §4.5)

- La sesión **persiste** en el navegador (`persistSession`) y los tokens se **renuevan automáticamente** (`autoRefreshToken`). No se pide la contraseña en cada ingreso.
- **Perder la conexión no cierra la sesión.** El perfil (nombre, rol, estado) se guarda en el dispositivo (`localStorage`, solo datos no sensibles) y se usa mientras no haya señal. Al volver la conexión se consulta de nuevo al servidor, por si la cuenta fue desactivada.
- Si la sesión venció mientras no había conexión, se pide ingresar otra vez **sin borrar los registros pendientes**. La cola offline (Fase 6) se guarda aparte, asociada al identificador del usuario.
- **Cerrar sesión**: en este dispositivo o en todos (`signOut({ scope: 'global' })`), desde *Mi cuenta*.
- **Revocación por la administración**: *Cerrar sesiones* o *Desactivar* eliminan las sesiones y los tokens de renovación (`auth.sessions`, `auth.refresh_tokens`). El token de acceso que siga vigente (hasta 1 hora) ya no sirve para nada: las reglas de la base de datos exigen `account_status = 'active'` en cada operación.

## Errores y privacidad

- Una contraseña incorrecta y un **correo inexistente** reciben el mismo mensaje ("Correo o contraseña incorrectos."). Verificado contra la API real.
- La recuperación de contraseña siempre muestra el mismo mensaje neutral, exista o no la cuenta.
- Contraseñas: mínimo 8 caracteres, combinando letras y números (se valida en el cliente). Configure lo mismo en Supabase (paso 4).

## Pruebas realizadas (23/11/2026)

**API real** (cuentas temporales `@example.invalid`, eliminadas después):
- La contraseña incorrecta y el correo inexistente dan un error idéntico.
- El primer ingreso cambia la cuenta de `invited` a `active`.
- El observador obtiene solo sus estaciones y no puede listar cuentas ni invitar (403).
- El observador ve solo su propio perfil.
- El administrador lista las cuentas con su correo y sus estaciones.
- Una invitación sin estaciones, o con una estación inexistente, se rechaza (400).
- Al desactivar una cuenta:
  - la renovación de su sesión falla (`refresh_token_not_found`);
  - su token aún vigente no devuelve estaciones y no puede registrar (403);
  - la bitácora registra al administrador como autor, con el motivo.

**Edge Function sin sesión válida:**
- Sin encabezado → 401.
- Con la clave pública → 401.
- Con un JWT falsificado → 401.

**Unitarias (Vitest):** mapeo de errores y esquemas de validación de los formularios.

## Pasos en el panel de Supabase (una sola vez)

> Estas opciones no se pueden cambiar con SQL ni con el MCP. Proyecto: `monitoreo-cajon-del-maipo`.

1. **Desactivar el registro libre**
   *Authentication → Sign In / Providers → "Allow new users to sign up" → OFF.*
   Las invitaciones siguen funcionando con esta opción desactivada.

2. **URLs permitidas**
   *Authentication → URL Configuration:*
   - **Site URL**: `http://localhost:5173` por ahora. En la Fase 9 se reemplaza por el dominio de Cloudflare Pages.
   - **Redirect URLs**: agregar `http://localhost:5173/**` y `http://localhost:4173/**`. Más adelante, el dominio de producción.

3. **Correos en español**
   *Authentication → Emails → Templates:* editar **Invite user** y **Reset password**. Asuntos sugeridos: "Invitación a la Plataforma de Monitoreo Comunitario" y "Recuperar contraseña".

   > ⚠️ El servicio de correo incluido en Supabase es solo para pruebas: envía muy pocos correos por hora. Antes de invitar a observadores reales, configure un servidor SMTP propio (*Authentication → Emails → SMTP Settings*). Puede ser gratuito, por ejemplo una cuenta de Gmail con contraseña de aplicación o el plan gratuito de Brevo.

4. **Política de contraseñas**
   *Authentication → Providers → Email:* largo mínimo **8** y exigir letras y dígitos.

5. **Primer administrador**
   1. *Authentication → Users → Invite user* con su correo.
   2. Abra el enlace del correo. Lo lleva a `/nueva-contrasena`, donde define su contraseña.
   3. Promueva la cuenta desde el *SQL Editor*:
      ```sql
      update public.profiles set role = 'admin', account_status = 'active'
      where id = (select id from auth.users where email = 'SU_CORREO');
      ```
   Desde ese momento, las demás invitaciones se envían desde la página *Administración* de la aplicación.

## Duración de la sesión

- Token de acceso: **3600 s** (valor por defecto de Supabase). Se renueva solo mientras haya conexión.
- Token de renovación: no tiene vencimiento por defecto. Deja de servir al cerrar sesión, al ser revocado o al desactivar la cuenta.
- Los límites "time-box" o "inactivity timeout" requieren un plan pagado de Supabase. No son necesarios para el uso comunitario: el control se hace con la revocación y la desactivación.
