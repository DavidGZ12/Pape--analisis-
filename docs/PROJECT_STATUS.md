# Estado del proyecto

**Actualización:** 2026-12-03  
**Etapa:** Fase 3.1 — primera versión funcional de demostración y validación de CI.  
**Repositorio exclusivo:** https://github.com/DavidGZ12/Pape--analisis-

## Resultado de esta etapa

Se implementó una primera versión operable, persistente y claramente identificada como **DEMO LOCAL**. Usa información ficticia almacenada en el navegador mediante `localStorage`; no se conecta a Supabase y no se usaron datos comerciales reales.

Las pantallas independientes disponibles son Dashboard, Punto de venta, Inventario, Compras y precios, Ingresos y gastos, y Reportes. La interfaz conserva la paleta aprobada y está en español, con moneda MXN y navegación responsive.

### Operaciones implementadas

- Alta y edición de productos, SKU automático, categoría, código de barras opcional, costo, precio, stock mínimo, búsqueda, favoritos y ajustes de existencias.
- Registro de compras que actualiza existencias y costo promedio ponderado.
- Cálculo de precio por ganancia sobre costo, margen sobre venta y precio manual. Los cambios se aplican al producto actual y las ventas existentes guardan precio y costo congelados al momento del cobro.
- Punto de venta con carrito, cantidades, efectivo/tarjeta/transferencia, cálculo de cambio, confirmación de cobro, historial y cancelación con restitución de stock.
- Historial persistente de movimientos por compra, venta, ajuste y cancelación.
- Registro de ingresos, gastos, aportaciones de capital y retiros con categoría editable.
- Dashboard y reporte administrativo calculados a partir de movimientos demo: ventas, costo de ventas, utilidad bruta, utilidad neta administrativa, gastos y valor de inventario.
- Decimal.js para cálculos de precios y límites alineados con `numeric(14,2)`, `numeric(14,4)` y `numeric(14,3)` en PostgreSQL.

## Dependencias y lockfile

Versiones fijadas y validadas en GitHub Actions:

- Node.js 22 mediante `actions/setup-node`.
- `@types/node 22.20.7`; el conflicto ERESOLVE con Vite/Vitest quedó corregido.
- `@playwright/test 1.65.2`, compatible con el peer opcional de Next.js.
- ESLint 9.39.5 con configuración plana oficial de Next.js 16.
- `@supabase/supabase-js 2.120.0`, actualizado para corregir el aviso de `@supabase/auth-js`.
- Las demás dependencias usan las versiones exactas registradas en `package.json`.

`package-lock.json` fue generado en GitHub Actions, revisado y confirmado en el repositorio. El workflow definitivo utiliza `npm ci`; ya no regenera el lockfile durante la ejecución. `npm audit --json` se ejecuta sin umbral reducido.

## Evidencia de validación

**GitHub Actions run:** https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47230273037  
**Commit validado:** `bec59272c70c7332b9c97f1932db802c85efef9a`

Resultados observados en el run:

- `npm ci`: pasó.
- `npm run typecheck`: pasó.
- `npm run lint`: pasó.
- Vitest: 1 archivo y 15 pruebas aprobadas.
- `npm run build`: pasó.
- Playwright: 1 flujo E2E aprobado (6.7 s).
- `npm audit`: pasó, 0 vulnerabilidades.

El flujo E2E registra un producto ficticio, compra 100 unidades a $10, aplica 50% sobre costo ($15), vende 10, registra un gasto de $20, confirma ingresos de $150, costo de venta de $100, utilidad bruta de $50 y utilidad neta de $30, cambia el precio a $18, verifica que la venta anterior conserve $15, comprueba 90 unidades restantes e historial de movimiento, recarga la aplicación y valida persistencia.

## Errores corregidos durante la validación

- ERESOLVE de `@types/node 22.10.5` frente a Vite 8: fijada la versión compatible 22.20.7, sin `--force` ni `--legacy-peer-deps`.
- Peer opcional de Playwright declarado por Next.js: actualizado `@playwright/test`.
- ESLint: se eliminó el adaptador de configuración antigua que provocaba error circular; se adoptó la configuración plana de Next.js 16 y ESLint 9.39.5.
- Lint encontró una actualización de estado impropia dentro de un efecto y un `any` explícito; la persistencia migró a `useSyncExternalStore` y las tarjetas usan un tipo de icono definido.
- Playwright reveló que el campo de precio manual no aplicaba el valor escrito; corregido y cubierto por el flujo E2E.
- La ejecución integral detectó una actualización de precio que no persistía correctamente al recargar; se corrigió la sincronización del almacén demo.
- npm audit encontró 2 avisos bajos en Supabase SDK; se actualizó a la versión publicada con corrección. La auditoría final quedó en cero vulnerabilidades.
- Se permitió el origen local de Playwright en la configuración de desarrollo de Next.js.

## Archivos clave modificados

- `src/app/page.tsx`: módulos demo, navegación, persistencia, operaciones y reportes.
- `src/lib/finance/pricing.ts` y `src/lib/finance/pricing.test.ts`: reglas decimales y pruebas de límites.
- `e2e/dashboard.spec.ts`: escenario de aceptación funcional y persistencia.
- `playwright.config.ts`: servidor y proyecto Chromium.
- `eslint.config.mjs`: configuración plana de Next.js.
- `next.config.ts`: origen local de pruebas.
- `package.json`, `package-lock.json`: versiones reproducibles.
- `.github/workflows/ci.yml`: instalación reproducible, typecheck, lint, unit tests, build, Playwright y auditoría completa.
- `supabase/migrations/202612030003_historical_and_cost_security.sql`: migración correctiva de seguridad ya existente de esta etapa; las migraciones no se ejecutaron contra una base de datos.

## Límites y pendientes

- El modo demo guarda datos solamente en el navegador actual. No es una base de datos multiusuario, no comparte información entre equipos y puede perderse si se borran los datos del navegador.
- Supabase permanece desconectado. No se afirma que exista una conexión o una base de datos real.
- La migración de seguridad aún requiere revisión y prueba en una instancia Supabase aislada; no se aplicó ni se probaron roles/RLS/RPC en PostgreSQL.
- No se debe conectar información comercial real hasta completar la prueba de permisos, transacciones e idempotencia en Supabase.
- Caja/cortes, inversiones, Insights, administración de usuarios, devoluciones independientes, sesiones de caja y transacciones atómicas de base de datos siguen pendientes.
- La carga de fotografías, importación/exportación Excel y gráficas analíticas interactivas todavía no están implementadas.
- El catálogo y el reporte actual son una primera versión; requieren ampliar filtros, tablas, consultas por periodo y cálculos administrativos antes de considerarse módulos completos.
- Skills externas: no se instalaron skills adicionales en esta etapa. La investigación pendiente y las decisiones anteriores permanecen en `docs/SKILLS_AUDIT.md`.
- No hubo despliegue público ni contratación de servicios.

## Siguiente etapa recomendada

1. Probar las migraciones en una instancia Supabase aislada con matrices de propietario, administrador y vendedor.
2. Diseñar y probar RPC idempotentes para compra, venta, cancelación y devolución, con bloqueos de existencias y auditoría.
3. Implementar autenticación y mantener protegidas las columnas de costo/margen.
4. Ampliar caja, finanzas, inversiones, Insights, reportes y exportación después de aprobar la base de seguridad.
