# Plataforma de Monitoreo Comunitario · San José de Maipo

Aplicación web (PWA) para registrar y consultar precipitaciones, temperaturas y observaciones de terreno de los observadores comunitarios del Cajón del Maipo.

> Este sistema es informativo y de apoyo a la gestión preventiva. No constituye un sistema oficial de alerta ni predice aluviones.

## Estado

**Fases 0–6, 8 y 9 completadas** (la Fase 7, ESP32, está pospuesta hasta contar con el dispositivo). Pendiente: conectar Cloudflare Pages y cargar los secretos de respaldo (docs/DEPLOYMENT.md).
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
bash scripts/backup/test-backup-crypto.sh   # prueba del cifrado de respaldos
npm run typecheck  # verificación de tipos
npm run build      # compilación de producción (incluye Service Worker)
npm run preview    # servir la compilación → http://localhost:4173
```

El modo offline (Service Worker) solo funciona con `build` + `preview` (o en producción), no con `dev`.

## Variables de entorno

Copiar `.env.example` a `.env.local` con la URL y la clave **publicable** de Supabase (*Project Settings → API Keys*). Nunca la `service_role`. `.env.local` está en `.gitignore`.

## Documentación

| Documento | Contenido |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Diagnóstico, arquitectura, modelo de datos y plan por fases |
| [docs/DATABASE.md](docs/DATABASE.md) | Tablas, reglas, permisos por rol, RPC, buckets y pruebas SQL |
| [docs/AUTHENTICATION.md](docs/AUTHENTICATION.md) | Invitaciones, sesión, revocación y **pasos pendientes en el panel de Supabase** |
| [docs/STATIONS.md](docs/STATIONS.md) | Estaciones, ubicación exacta/pública y asignaciones |
| [docs/PRECIPITATION_PROTOCOL.md](docs/PRECIPITATION_PROTOCOL.md) | Criterios de registro para observadores |
| [docs/OFFLINE.md](docs/OFFLINE.md) | Funcionamiento sin conexión y sincronización |
| [docs/API.md](docs/API.md) | Interfaces públicas, de observadores y de administración |
| [docs/ESP32.md](docs/ESP32.md) | Nodo experimental (Fase 7, pospuesta) |
| [docs/SECURITY.md](docs/SECURITY.md) | Seguridad, inventario de datos personales (Ley 19.628/21.719) e incidentes |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Publicación en Cloudflare Pages y GitHub Actions |
| [docs/BACKUP_AND_RESTORE.md](docs/BACKUP_AND_RESTORE.md) | Respaldo cifrado y restauración |
| [docs/MAINTENANCE.md](docs/MAINTENANCE.md) | Cuentas, traspaso, límites gratuitos, tareas periódicas y riesgos |
| [supabase/tests/README.md](supabase/tests/README.md) | Cómo ejecutar las pruebas SQL y de extremo a extremo |
| [docs/PROMPT_MAESTRO.md](docs/PROMPT_MAESTRO.md) | Requisitos completos |
