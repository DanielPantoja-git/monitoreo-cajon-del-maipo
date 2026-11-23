# STATIONS.md — Estaciones y asignaciones

## Qué es una estación
Un **punto físico de medición**, como un pluviómetro artesanal o un nodo automático. No es una persona: una estación puede tener varios observadores, y una persona puede tener varias estaciones (PROMPT §5).

## Ficha (Administración → Estaciones)

| Campo | Uso | Público |
|---|---|---|
| Código (`EST-01`) | Identificador corto y único | Sí |
| Nombre, sector, descripción | Identificación | Sí |
| **Ubicación exacta** | Mantenimiento y calidad del dato | **No** (solo administración y observadores asignados) |
| **Ubicación pública** | Mapa | Sí: generalizada (botón *Generalizar* ≈ 1 km). Aviso si queda a < 300 m de la real |
| Elevación y "verificada" | Contexto (la lluvia y la temperatura cambian con la altura) | Sí |
| Tipo de pluviómetro, capacidad (mm) | Interpretar lecturas y rebalses | Sí |
| Método de calibración y "calibración documentada" | Cómo se convierte la lectura a mm. Sin calibración aparece el aviso "Sin calibración documentada" | Sí |
| Fecha de instalación, exposición, observaciones de instalación | Condiciones del punto (obstáculos, aleros, árboles) | Sí |
| Estado: en funcionamiento / mantención / fuera de servicio / retirada | Operación | Sí |
| Activa | Si está inactiva, no acepta registros nuevos | — |
| Visible para el público | Si no lo es, sus datos no aparecen en vistas públicas | — |

**Cada cambio queda en la bitácora con el valor anterior y el nuevo** (por ejemplo, un traslado de la ubicación exacta). Así se cumple el registro de cambios de ubicación o instalación (§6.2).

## Instalación (criterios por validar)
Ver `PRECIPITATION_PROTOCOL.md` §2. La altura, las distancias a obstáculos y la nivelación **deben validarse técnicamente** para cada instrumento. Esta plataforma no impone valores arbitrarios.

## Asignaciones (Administración → Cuentas)
- Se asignan al invitar o después, con *Asignar estación*.
- **Retirar** una estación cierra la asignación: queda en el historial con quién la retiró y cuándo. No se borra ni se reactiva; si corresponde, se crea una nueva.
- Los registros históricos **conservan su estación y su autor** aunque cambie el responsable.
- Lo controla el servidor: un observador solo puede registrar en estaciones con asignación **activa** y si su cuenta está **activa**.

## Datos simulados
Las estaciones `SIM-01` a `SIM-04` y su nodo `SIM-001` son de prueba (etiqueta "Simulada"). Antes del uso real: *Administración → Datos simulados → Eliminar*.
