# OFFLINE.md — Funcionamiento sin conexión (PWA)

En el Cajón del Maipo la señal es irregular. La aplicación permite **registrar sin internet**. Los registros quedan guardados en el teléfono y se envían solos cuando vuelve la conexión, sin duplicarse y sin cambiar de autor (PROMPT §8).

## Piezas

| Pieza | Archivo | Qué hace |
|---|---|---|
| Service Worker (Workbox) | `vite.config.ts` | Precarga el "esqueleto" de la app, que así abre sin conexión. Las rutas de la app reciben el esqueleto; las URLs con extensión (`.html`, `.pdf`…) van a la red. Guarda una caché moderada de teselas del mapa ya vistas (300, 30 días) |
| Base local | `src/pwa/offline-storage/db.ts` | IndexedDB `sjm-offline`: almacén `queue` (cola) y `kv` (datos descargados) |
| Cola | `src/pwa/offline-storage/queue.ts` | Registros pendientes, con id = `external_id`, dueño, estado, intentos y último error |
| Motor de sincronización | `src/pwa/synchronization/syncEngine.ts` | Envía la cola del usuario de la sesión actual |
| Clasificación de errores | `src/pwa/synchronization/classify.ts` | Distingue sin conexión, sesión vencida, rechazo del servidor y duplicado |
| Disparadores | `src/hooks/useAutoSync.ts` | Sincroniza al abrir la app, al volver la conexión, al volver a la pestaña y cada 60 s |
| Datos para ver sin señal | `src/pwa/offline-storage/queryPersister.ts` | Guarda en IndexedDB las estaciones asignadas, los datos públicos y los parámetros (7 días) |

## Flujo

1. Al guardar un formulario, el registro se escribe **primero en IndexedDB** (`pending`), con un UUID que también es su `external_id`.
2. Si hay señal, se envía de inmediato. Si no, queda pendiente y la persona ve **"Guardado en este teléfono"**.
3. Cuando vuelve la conexión, el motor:
   - sube la foto si la hay (ruta fija por registro, así que un reintento no la duplica);
   - inserta el registro. El servidor fija el autor (`auth.uid()`) y la fecha de recepción.
4. Solo cuando **el servidor confirma**, el registro pasa a `synced`. Se conserva 7 días como comprobante y se libera la foto local.

## Estados (PROMPT §8.5)

| Estado | Significado | Qué hace la app |
|---|---|---|
| Pendiente de sincronización | Guardado en el teléfono | Se reintenta en cada disparo |
| Sincronizando | Enviándose | Si la app se cerró a mitad del envío, al reabrir vuelve a "pendiente" |
| Sincronizado | Confirmado por el servidor | Comprobante por 7 días |
| Error de sincronización | Fallo transitorio (por ejemplo, error 500) | Reintenta con espera creciente: 30 s, 1 min, 2 min… hasta 30 min |
| Requiere revisión | El servidor lo rechazó por sus reglas (cuenta desactivada, estación retirada, dato inválido) | **Se conserva**: nunca se borra solo. La persona avisa a la administración |

Los elementos pendientes, con error o en revisión **nunca se eliminan automáticamente**.

## Garantías y cómo se cumplen

| Garantía | Mecanismo |
|---|---|
| No duplicar | `UNIQUE (external_id)` en la base de datos. Si llega "ya existe" (23505), el registro se marca como sincronizado |
| No atribuir a otra persona | Antes de cada envío se compara el uid de la sesión actual con el dueño de la cola. Si no coinciden, no se envía. Además, el autor lo fija el servidor con `auth.uid()` |
| Sesión vencida | El registro queda pendiente y aparece el aviso "Ingrese nuevamente… No se perderán". Al ingresar con la **misma** cuenta se envía. Cerrar sesión **no borra la cola**, pero sí borra del dispositivo los datos personales en caché |
| Cuenta desactivada o estación retirada | El servidor rechaza el registro (42501) y queda en "Requiere revisión" en el teléfono |
| Peticiones colgadas por señal débil | Cada operación tiene un límite de 30 s. Al vencer, el registro vuelve a "pendiente" |
| El navegador no debe borrar los datos | Se pide `navigator.storage.persist()` al guardar |
| Panel público separado de la cola local | La cola vive solo en IndexedDB. El panel muestra solo lo recibido por el servidor (§8.6) |

## Indicadores para la persona

- **Encabezado**: "N por enviar" o "N en revisión", que llevan a *Registros en este teléfono* (`/pendientes`).
- **Conexión**: "Sin conexión" (el teléfono no tiene red) o **"Sin conexión al servidor"** (tiene red, pero el servidor no responde, algo común en montaña).
- **Panel sin señal**: "Se muestran los datos descargados el …".

## Pruebas realizadas (23/11/2026)

**Unitarias (26, en `syncEngine.test.ts`, con IndexedDB simulada):**
- persistencia al cerrar y reabrir;
- no se encola dos veces;
- la limpieza nunca borra pendientes;
- envío solo con confirmación;
- sin red;
- duplicado;
- tres envíos concurrentes;
- sesión vencida;
- sin sesión;
- otra cuenta;
- 42501;
- un rechazo no bloquea a los demás;
- la foto se sube una sola vez;
- espera creciente;
- recuperación de un envío interrumpido;
- petición colgada (límite de tiempo);
- comprobante de 7 días.

**De extremo a extremo contra Supabase (13/13, `supabase/tests/e2e/fase6_offline.ts`), con cortes de red simulados:**
- guardar sin señal (incluida una foto);
- cierre del navegador;
- reintento sin señal;
- envío exacto al volver la señal (1 copia);
- respuesta perdida sin duplicar;
- sesión vencida, que se envía al volver a ingresar;
- cuenta desactivada, que se conserva en el teléfono.

**Navegador real (Firefox, perfil propio):**
1. Con conexión: se ingresa y se instala el Service Worker.
2. Supabase inalcanzable (proxy inexistente): el registro queda "Pendiente de sincronización", con el aviso "Sin conexión al servidor".
3. Servidor local apagado y Supabase inalcanzable, con un proceso nuevo del navegador: **la app abre desde la caché** con la sesión y el registro conservados.
4. Vuelve la conexión: el registro llega **una vez** al servidor. Reenviar el mismo registro desde el navegador **no lo duplica**.

> Lección de la prueba: `firefox --screenshot` captura al cargar la página y cierra el navegador. Mantener la página "cargando" para esperar hizo que Firefox postergara las peticiones nuevas. Esto **no ocurre en uso normal**: con Firefox abierto de forma normal, el envío se completó. Ese diagnóstico motivó dos mejoras: el límite de tiempo por operación y la regla para URLs con extensión en el Service Worker.

## Limitaciones conocidas

- **iOS/Safari** no permite sincronizar en segundo plano: el envío ocurre al abrir la app o al volver a ella.
- **La primera vez se necesita conexión** para ingresar y descargar las estaciones asignadas.
- **Los datos públicos guardados pueden tener hasta 7 días de antigüedad** y se indica su fecha. Las teselas del mapa solo están disponibles sin conexión si ya se vieron antes.
- Si el teléfono borra los datos del navegador (limpieza manual o falta de espacio), los registros **no enviados** se pierden. Por eso la app pide almacenamiento persistente y muestra los pendientes en el encabezado.
