# MAINTENANCE.md — Mantenimiento, continuidad y traspaso

> El sistema **no es infraestructura crítica de emergencia** (PROMPT §23). Un plan gratuito no garantiza disponibilidad permanente.

## 1. Cuentas propietarias y responsables

| Recurso | Cuenta actual | Recomendación al terminar la etapa académica |
|---|---|---|
| GitHub (código y respaldos) | `DanielPantoja-git` (personal) | Transferir el repositorio a una **organización** de la institución (*Settings → Transfer ownership*) |
| Supabase (datos) | Organización "MaestroTula's Org" | Invitar a la institución como *Owner* de la organización y luego retirar la cuenta personal |
| Cloudflare (sitio) | Por definir al conectar | Crearla con un correo institucional, no personal |
| Correo SMTP para invitaciones | Por definir | Correo institucional |
| Frase de cifrado de respaldos | Por definir | Gestor de contraseñas de la institución, con al menos 2 personas con acceso |

**Por completar por la institución**:
- [ ] Responsable técnico: nombre / cargo / correo
- [ ] Responsable de datos personales (responsable del tratamiento): …
- [ ] Correo de contacto para solicitudes de titulares (SECURITY.md §5): …
- [ ] Segunda persona con acceso de administración (evitar un único punto de falla): …

## 2. Traspaso de administración (lista de verificación)

1. Dar acceso a la nueva persona en GitHub, Supabase y Cloudflare, con rol de propietario en cada uno.
2. Crear su cuenta de administrador **dentro de la app** (invitación y luego *Administración → Cuentas*, o el SQL de AUTHENTICATION.md §5).
3. Entregarle la `BACKUP_PASSPHRASE` por un canal seguro y verificar que puede **descifrar** un respaldo (`restore.sh` sin `APPLY`).
4. Rotar las claves que conocía la persona saliente: clave de servicio de Supabase (actualizar el secreto en GitHub), contraseña de la base (actualizar `SUPABASE_DB_URL`) y su propia cuenta en la app (desactivarla en *Cuentas*; sus registros se conservan).
5. Revisar que la nueva persona entiende: `docs/DEPLOYMENT.md`, `BACKUP_AND_RESTORE.md`, `SECURITY.md` §5–6 y este documento.
6. Registrar el traspaso (fecha y personas) en §7.

## 3. Límites de los planes gratuitos

Verificados en noviembre de 2026 con fuentes secundarias que coinciden entre sí. **Confirmar en las páginas oficiales de precios** antes de decisiones importantes.

**Supabase Free** (fuentes: [uibakery](https://uibakery.io/blog/supabase-pricing), [reeve.page](https://reeve.page/blog/supabase-free-plan-limits), [mykavo](https://mykavo.app/blog/supabase-free-tier-limits))
| Límite | Valor | Consumo estimado del proyecto |
|---|---|---|
| Base de datos | 500 MB (sobre eso queda en solo lectura) | ~1 KB por medición: 20 estaciones × 3 registros diarios ≈ 22 MB por año |
| Almacenamiento de archivos | 1 GB | Foto saneada ≈ 150–300 KB: unas 3 000–6 000 fotos |
| Transferencia | 5 GB/mes (+5 GB en caché) | Bajo: el panel descarga unos 100–300 KB |
| Usuarios activos | 50 000/mes | Holgado |
| **Pausa por inactividad** | **7 días** sin actividad | Mitigado con `keepalive.yml` (cada 3 días) |
| Respaldos | No incluidos | Mitigado con `backup.yml` |
| Proyectos | 2 activos por organización | Hay otros 2 proyectos pausados en la organización |

**Cloudflare Pages Free** (fuentes: [DEV Community](https://dev.to/david_viejo_4d48fdfa7cfff/cloudflare-pages-free-tier-limits-pricing-2026-1f8f), [formsubmit.app](https://formsubmit.app/blog/cloudflare-pages-free-plan-limits), [convika](https://convika.com/compare/cloudflare-pages-limits/))
| Límite | Valor |
|---|---|
| Compilaciones | 500 por mes, 1 a la vez, 20 min máximo |
| Ancho de banda estático | Sin límite publicado |
| Archivos por sitio | 20 000 (25 MiB máximo cada uno) |
| Dominios propios | 100 por proyecto |

### Cuándo se necesita financiamiento
| Señal | Acción | Costo aproximado |
|---|---|---|
| Base > 400 MB o Storage > 800 MB | Plan Pro de Supabase (8 GB de base, 100 GB de Storage, sin pausas, respaldos diarios) | Desde 25 USD/mes por organización |
| Uso real con muchas personas (evitar la pausa y tener respaldos administrados) | Plan Pro de Supabase | Ídem |
| Correo: más de ~100 invitaciones al día | SMTP pagado (Brevo, SES u otro) | Bajo |
| Nodos ESP32 (Fase 7) | Hardware: pluviómetro de balancín calibrado, sensor, RTC, abrigo meteorológico | Por cotizar |

## 4. Tareas periódicas

| Frecuencia | Tarea |
|---|---|
| Semanal | Revisar *Administración → Moderación* y *Revisión de mediciones* (marcadas o pendientes) |
| Semanal | Ver en GitHub *Actions* que `Respaldo semanal`, `Mantener activo` y `CI` estén en verde |
| Mensual | Descargar el último respaldo y guardarlo fuera de GitHub |
| Mensual | Supabase → *Reports*: tamaño de la base y del Storage frente a los límites de §3 |
| Mensual | Supabase → *Advisors* (seguridad y rendimiento). Solo deben aparecer las advertencias aceptadas de SECURITY.md §7 |
| Trimestral | **Simulacro de restauración** en un proyecto de prueba (BACKUP_AND_RESTORE.md) y registro en §7 |
| Trimestral | Revisar cuentas: desactivar las de quienes ya no participan |
| Al fallar CI por `npm audit` | Actualizar la dependencia afectada a una versión corregida (publicada hace al menos 2 semanas), ejecutar las pruebas y desplegar |
| Semestral | Actualizar dependencias (`npm outdated`), ejecutar `npm test`, `npm run build` y las pruebas de `supabase/tests/`, y revisar avisos de seguridad (`npm audit`) |
| Al terminar las pruebas | *Administración → Datos simulados → Eliminar* antes del uso real |
| **Antes del uso real** | **Eliminar la cuenta interna `admin@admin`** (contraseña débil, creada el 02/12/2026 para revisión interna) |

## 5. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Proyecto pausado por inactividad | Media | Sitio sin datos hasta reactivarlo | `keepalive.yml`. Se reactiva desde el panel en minutos |
| Supabase cambia los límites gratuitos | Media | Puede requerir el plan Pro | Revisión mensual de §3 |
| Pérdida de la frase de cifrado | Baja | Respaldos inutilizables | Guardarla en 2 lugares institucionales |
| Responsable único se retira | Alta (fin de la etapa académica) | Nadie puede administrar | §1 y §2: dos administradores y traspaso documentado |
| Teléfono que borra datos del navegador | Baja | Pérdida de registros **no enviados** | Almacenamiento persistente y aviso de pendientes (OFFLINE.md) |
| Fotos con personas o viviendas | Media | Privacidad | Moderación previa y verificación de metadatos en el servidor |
| Uso del sistema como alerta oficial | Media | Riesgo para las personas | Advertencia permanente. No se generan alertas ni predicciones |

## 6. Recuperación ante fallas

| Falla | Qué hacer |
|---|---|
| El sitio no carga | Cloudflare → *Pages → Deployments*: volver al despliegue anterior (*Rollback*) |
| Error después de una actualización | Ídem, más `git revert` del commit y nuevo `push` |
| Proyecto pausado | Supabase → proyecto → *Restore project* |
| Datos borrados o corruptos | BACKUP_AND_RESTORE.md (restaurar en un proyecto nuevo y comparar) |
| Cuenta de administración perdida | Promover a otra cuenta con el SQL de AUTHENTICATION.md §5, desde el panel de Supabase |

## 7. Registro de mantenimiento

| Fecha | Persona | Actividad | Resultado |
|---|---|---|---|
| 23/11/2026 | Desarrollo | Puesta en marcha (fases 0–6, 8, 9). Pruebas: 119 unitarias, 54 SQL, E2E por fase | OK |
| 23/11/2026 | Desarrollo | `npm audit`: 3 vulnerabilidades altas y 2 bajas en producción (react-router, zod, auth-js). Actualizadas a react-router-dom 7.18.5, zod 4.6.7, supabase-js 2.119.0 y resolvers 5.9.2, también en las Edge Functions. Producción: **0 vulnerabilidades**. Quedan avisos solo en herramientas de desarrollo (vite, vitest, glob de workbox) | OK; revisar herramientas de desarrollo en la próxima actualización semestral |
| 02/12/2026 | Desarrollo | Eliminada la cuenta `prueba@gmail.com` (sin registros; tenía 1 asignación a SIM-03). Creada la cuenta interna `admin@admin` a pedido de la administración | OK; **eliminar `admin@admin` antes del uso real** |
| | | Primer respaldo real y simulacro de restauración | **Pendiente** |
