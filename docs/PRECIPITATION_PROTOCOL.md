# PRECIPITATION_PROTOCOL.md — Protocolo de registro de precipitaciones

> **Alcance.** Este documento define **cómo registrar** las lecturas en la plataforma, para que todas las personas observadoras usen los mismos criterios.
>
> Los aspectos técnicos de **instalación y calibración** de cada pluviómetro artesanal **deben ser validados** por la persona responsable técnica del proyecto, según el instrumento real. Aquí se marcan como ⚠️ *por validar*. Este documento no inventa procedimientos de medición (PROMPT §28).

## 1. Qué es una lectura

Una lectura es **la lluvia acumulada en el pluviómetro entre dos momentos**: desde la lectura anterior, cuando se vació el recipiente, hasta esta. No es una medición instantánea.

Cada registro de la plataforma guarda:
- **Inicio del período**: normalmente, la hora en que vació el pluviómetro la vez anterior. La aplicación lo completa sola con el fin de la lectura anterior de la estación.
- **Fin del período**: cuando lee el recipiente.
- **Hora de lectura**: cuando efectivamente mira la escala. Suele coincidir con el fin.

Si un período no empieza donde terminó el anterior, la aplicación avisa: quedaría un **hueco** (lluvia no registrada) o una **superposición** (lluvia que se contaría dos veces). Las lecturas superpuestas se guardan, pero quedan marcadas para revisión y no se suman.

## 2. Cómo leer (criterios comunes)

⚠️ *Por validar según el instrumento:* altura de instalación, distancia a obstáculos, forma de nivelar, escala de conversión del recipiente a milímetros y método de calibración. Esta información queda en la ficha de cada estación (*Mis estaciones*).

Criterios de registro, válidos para cualquier instrumento:
1. Lea a una hora habitual y procure mantenerla. Se sugieren las 08:00, que es la convención usada en los ejemplos.
2. Lea la escala a la altura de los ojos.
3. Anote el valor **antes** de vaciar el recipiente. Después de vaciarlo, déjelo bien instalado de nuevo.
4. Use coma decimal: `12,5`.

## 3. Qué estado elegir

| Situación | Estado en la aplicación | Qué se guarda |
|---|---|---|
| Hay agua y pudo leerla | **Llovió y medí** | Los milímetros leídos |
| Revisó y el recipiente estaba vacío | **No llovió (0 mm)**, confirmando que revisó | 0 exacto |
| Cayeron gotas, pero no alcanzan para leer en la escala | **Traza** | Sin número. **No es 0** |
| Nieve o granizo | **Nieve o granizo** | Sin número, salvo que haya derretido lo recogido y medido el agua (indique cómo lo hizo) |
| El agua superó la capacidad del recipiente | **Rebalsado** | Sin valor exacto. Opcionalmente, un mínimo ("al menos X mm"), normalmente la capacidad |
| No fue a revisar en el período | **No pude revisar** | Sin número. **No es 0** |
| Pluviómetro roto, caído, movido o ausente | **Pluviómetro dañado o ausente** | Sin número, con una descripción obligatoria |
| No está seguro del valor | **Lectura dudosa** | Sin número, con una descripción obligatoria |

**Regla de oro:** si no sabe el valor, **no lo invente**. Un registro sin número también es información valiosa: indica que ese día no hay dato confiable.

## 4. Nieve

Un pluviómetro artesanal no mide bien la nieve, porque puede volarse, acumularse fuera o no derretirse. No escriba un valor estimado.

⚠️ *Por validar:* el procedimiento de fusión (dónde derretir, cómo evitar la evaporación y cómo medir el agua resultante).

## 5. Rebalse

Si el recipiente rebalsó, la lluvia real fue **mayor** que su capacidad y no se sabe cuánto. La plataforma lo muestra como "≥ X mm" y lo marca como información incompleta. Cuando pueda, avise a la administración para evaluar un recipiente más grande o lecturas más frecuentes en temporada de lluvias.

## 6. Fotografías

Son opcionales y útiles para respaldar lecturas dudosas, daños o rebalses. La aplicación quita automáticamente la ubicación GPS y los datos del teléfono antes de subirlas, y las originales no son públicas. Evite fotografiar personas, patentes o fachadas reconocibles.

## 7. Errores

No puede editar un registro ya enviado. Si se equivocó, avise a la administración: ella hará la corrección e indicará el motivo, y la versión original quedará guardada (PROMPT §16). En *Mis estaciones → Mis registros enviados* puede ver el estado de revisión de cada registro.

## 8. Sin señal

Por ahora, para guardar se necesita conexión. Puede completar el formulario y guardarlo cuando tenga señal. El guardado sin internet se habilitará en la Fase 6.
