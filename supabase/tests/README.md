# Pruebas de base de datos y de extremo a extremo

| Archivo | Qué prueba | Cómo se ejecuta |
|---|---|---|
| `security_and_rules.sql` | 54 reglas de seguridad, pluviometría, correcciones y desactivación, suplantando cada rol. Se revierte solo | Pegar en el SQL Editor de Supabase. El informe aparece como mensaje de error (es lo esperado) |
| `e2e/fase4.ts` | 23 comprobaciones de los **servicios reales del frontend** contra Supabase: estados de lectura, idempotencia, continuidad, superposición, fotos privadas, moderación | 1) `e2e/fase4_setup.sql` en el SQL Editor. 2) `E2E_STATION_ID=<id> npx vite-node supabase/tests/e2e/fase4.ts`. 3) `e2e/fase4_cleanup.sql` |
| `e2e/fase5_public_data.ts` | Datos públicos como **visitante** con la capa real del frontend: cantidades, columnas privadas ausentes, estados sin valor intactos y acumulado (se compara con SQL) | `npx vite-node supabase/tests/e2e/fase5_public_data.ts` (no requiere cuenta) |
| `e2e/fase5_real_vs_simulated.ts` | Convivencia de datos reales y simulados: filtro por defecto "Solo datos reales" y acumulados sin mezclar | `e2e/fase4_setup.sql` → script → `e2e/fase4_cleanup.sql` |
| `e2e/fase6_offline.ts` | Cola offline real con cortes de red simulados: guardar sin señal, cierre del navegador, reintento sin señal, sincronización al volver, respuesta perdida (sin duplicar), sesión vencida y cuenta desactivada | `e2e/fase6_setup.sql` → `E2E_STATION_ID=<id> npx vite-node supabase/tests/e2e/fase6_offline.ts` → `e2e/fase6_cleanup.sql` |
| `e2e/fase8_admin.ts` | Administración: moderación (foto limpia publicada; foto con EXIF de un cliente malicioso **rechazada por el servidor**; retiro al rechazar; aclaración visible al observador), estaciones (ubicación exacta oculta; cambios en la bitácora), corrección versionada, parámetros, limpieza protegida y consultas de los paneles | `e2e/fase6_setup.sql` → `E2E_STATION_ID=<id> npx vite-node supabase/tests/e2e/fase8_admin.ts` → `e2e/fase8_cleanup.sql` |

Las cuentas de prueba usan el dominio `@example.invalid`, que no recibe correos.
`fase4_cleanup.sql` desactiva las protecciones contra borrado **solo dentro de su transacción** y solo para la cuenta de prueba.
