# Plataforma de Monitoreo Comunitario · San José de Maipo

Aplicación web (PWA) para registrar y consultar precipitaciones, temperaturas y observaciones de terreno de los observadores comunitarios del Cajón del Maipo.

> Este sistema es informativo y de apoyo a la gestión preventiva. No constituye un sistema oficial de alerta ni predice aluviones.

## Estado

**Fases 1 a 6 y 8 completadas** (la Fase 7, ESP32, está pospuesta hasta contar con el dispositivo).
- Aplicación ejecutable localmente.
- Base de datos en Supabase con seguridad por filas y por columna, y datos simulados.
- Inicio de sesión, invitaciones y administración de cuentas.
- Formularios reales de precipitación, temperatura y observaciones, con fotos sin GPS.
- Funciona sin internet: los registros se guardan en el teléfono y se envían solos al volver la señal.
- Administración completa: estaciones, moderación, revisión y corrección de mediciones, bitácora, parámetros y exportaciones.
- Panel, gráficos, historial y mapa leen los datos reales de Supabase. Los datos simulados están en la base, siempre etiquetados, y nunca se mezclan con los reales en gráficos ni acumulados.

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

## Variables de entorno

Copiar `.env.example` a `.env.local` con la URL y la clave **publicable** de Supabase (*Project Settings → API Keys*). Nunca la `service_role`. `.env.local` está en `.gitignore`.

## Documentación

- [ARCHITECTURE.md](ARCHITECTURE.md) — diagnóstico, arquitectura, modelo de datos y plan por fases
- [docs/DATABASE.md](docs/DATABASE.md) — tablas, reglas, permisos por rol, RPC y pruebas SQL
- [docs/OFFLINE.md](docs/OFFLINE.md) — funcionamiento sin conexión, estados de sincronización y pruebas
- [docs/PRECIPITATION_PROTOCOL.md](docs/PRECIPITATION_PROTOCOL.md) — criterios de registro para observadores
- [supabase/tests/README.md](supabase/tests/README.md) — cómo ejecutar las pruebas SQL y de extremo a extremo
- [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) — invitaciones, sesión, revocación y **pasos pendientes en el panel de Supabase**
- [docs/PROMPT_MAESTRO.md](docs/PROMPT_MAESTRO.md) — requisitos completos
- [docs/referencias/](docs/referencias/) — diseño de referencia (plataforma y bot de Telegram)
