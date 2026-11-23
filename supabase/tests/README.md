# Pruebas de base de datos y de extremo a extremo

| Archivo | Qué prueba | Cómo se ejecuta |
|---|---|---|
| `security_and_rules.sql` | 54 reglas de seguridad, pluviometría, correcciones y desactivación, suplantando cada rol. Se revierte solo | Pegar en el SQL Editor de Supabase. El informe aparece como mensaje de error (es lo esperado) |
| `e2e/fase4.ts` | 23 comprobaciones de los **servicios reales del frontend** contra Supabase: estados de lectura, idempotencia, continuidad, superposición, fotos privadas, moderación | 1) `e2e/fase4_setup.sql` en el SQL Editor. 2) `E2E_STATION_ID=<id> npx vite-node supabase/tests/e2e/fase4.ts`. 3) `e2e/fase4_cleanup.sql` |

Las cuentas de prueba usan el dominio `@example.invalid`, que no recibe correos.
`fase4_cleanup.sql` desactiva las protecciones contra borrado **solo dentro de su transacción** y solo para la cuenta de prueba.
