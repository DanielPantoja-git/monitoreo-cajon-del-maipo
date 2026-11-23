# Plataforma de Monitoreo Comunitario · San José de Maipo

Aplicación web (PWA) para registrar y consultar precipitaciones, temperaturas y observaciones de terreno de los observadores comunitarios del Cajón del Maipo.

> Este sistema es informativo y de apoyo a la gestión preventiva. No constituye un sistema oficial de alerta ni predice aluviones.

## Estado

**Fases 1 y 2 completadas.**
- Aplicación ejecutable localmente.
- Base de datos en Supabase con seguridad por filas y por columna, y datos simulados.
- El frontend aún muestra datos simulados generados en el navegador; la conexión a Supabase se hace en la Fase 5. El inicio de sesión llega en la Fase 3.

Ver [ARCHITECTURE.md](ARCHITECTURE.md) y [docs/DATABASE.md](docs/DATABASE.md).

## Requisitos

- Node.js 20 o superior (probado con 22.23)
- npm 10

## Comandos

```bash
npm install        # instalar dependencias
npm run dev        # servidor de desarrollo → http://localhost:5173
npm test           # pruebas unitarias (Vitest)
npm run typecheck  # verificación de tipos
npm run build      # compilación de producción (incluye Service Worker)
npm run preview    # servir la compilación → http://localhost:4173
```

El modo offline (Service Worker) solo funciona con `build` + `preview` (o en producción), no con `dev`.

En desarrollo, el encabezado muestra un selector **"Vista previa de rol (solo desarrollo)"** para revisar la navegación de observador y administrador. No existe en producción y no otorga permisos.

## Variables de entorno

Copiar `.env.example` a `.env.local` con la URL y la clave **publicable** de Supabase (*Project Settings → API Keys*). Nunca la `service_role`. `.env.local` está en `.gitignore`.

## Documentación

- [ARCHITECTURE.md](ARCHITECTURE.md) — diagnóstico, arquitectura, modelo de datos y plan por fases
- [docs/DATABASE.md](docs/DATABASE.md) — tablas, reglas, permisos por rol, RPC y pruebas SQL
- [docs/PROMPT_MAESTRO.md](docs/PROMPT_MAESTRO.md) — requisitos completos
- [docs/referencias/](docs/referencias/) — diseño de referencia (plataforma y bot de Telegram)
