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


## Fase 4 — implementación incremental (rama de trabajo)

### Implementado en esta rama
- Separados los tipos de producto, venta, compra, movimiento e ingreso/gasto en `src/lib/demo/types.ts`.
- La pantalla importa el costo promedio ponderado y el cálculo de precio compartido; editar un producto conserva favorito e imagen existentes.
- La persistencia local valida los datos cargados, conserva compatibilidad con la estructura demo previa y notifica cambios a otras pestañas mediante `storage` y `BroadcastChannel`. La exportación CSV protege celdas que podrían interpretarse como fórmulas.
- Caja demo con apertura, fondo inicial, sesión, efectivo esperado, conteo, diferencia, cierre e impresión. Ventas, compras y movimientos en efectivo quedan asociados a la sesión; no se permite vender, comprar ni registrar movimientos financieros sin una caja abierta.
- Reportes demo con filtros de fecha en zona horaria `America/Mexico_City`, ventas, ticket promedio, costo de venta, utilidad bruta, gastos, utilidad neta administrativa, margen, valor a costo y venta potencial identificada como estimación. Gráfica diaria con Apache ECharts.
- Leon Bauer Insights genera observaciones de comparación cuando existen ambos periodos, incremento de gastos, margen menor a 15%, stock al mínimo y artículos con existencia sin ventas en el periodo; indica criterio, periodo y acción.
- Respaldos JSON versión 1 con validación Zod de estructura/campos y confirmación al restaurar; antes de sustituir los datos se descarga un respaldo de lo existente. Se añadieron exportación CSV de productos y pruebas unitarias para fórmulas, periodos, caja, punto de equilibrio, insights insuficientes y CSV/respaldo.
- Tema oscuro/claro con preferencia local. Se cambió el contenido a Inter y se conserva Manrope para encabezados. Se agregaron estilos de impresión.
- Se amplió el flujo E2E para abrir y cortar caja. La compilación/CI de esta rama sigue pendiente de ejecución remota al momento de esta actualización.

### Archivos agregados o modificados
- Agregados: `src/lib/demo/types.ts`, `src/lib/demo/backup.ts`, `src/lib/finance/phase4.ts`, `src/lib/finance/phase4.test.ts`, `src/components/phase4/CashModule.tsx`, `ReportCharts.tsx`, `InsightsPanel.tsx`, `BackupActions.tsx`.
- Modificados: `src/app/page.tsx`, `src/app/globals.css`, `e2e/dashboard.spec.ts`.
- Dependencias agregadas: ninguna; reutiliza Decimal.js, Zod, ECharts y Lucide existentes.

### Limitaciones y pendientes
- Estos datos siguen en localStorage del navegador. La sincronización entre pestañas actualiza vistas, pero no ofrece bloqueo transaccional ni idempotencia fuerte frente a dos operaciones simultáneas. No conectar con datos comerciales ni tratar este modo como persistencia segura de producción.
- No se levantó PostgreSQL/Supabase local ni se aplicaron migraciones; autenticación, RLS, RPC idempotentes, control concurrente, reversas auditadas y aislamiento de costos continúan pendientes.
- Compras y finanzas todavía se capturan en pantallas demo existentes; pagos distintos de efectivo no modifican efectivo esperado, y aún faltan filtros/métodos de pago por movimiento, devolución parcial, usuarios/roles y auditoría.
- Los reportes avanzados (series por hora/semana/mes/año, comparativos completos, rankings, rotación, ABC, cobertura, flujo de efectivo completo y metas) no están terminados. El punto de equilibrio disponible es una estimación a partir del margen del periodo y los gastos registrados.
- Insights no afirma variaciones de costo o avance de metas porque el modelo actual aún no guarda una historia completa de costos ni metas configuradas.
- No se encontró un archivo de logotipo original dentro del repositorio; el distintivo temporal existente no debe considerarse el logotipo comercial final.
- Las pruebas unitarias, E2E, typecheck, lint, build y audit de esta rama quedaron confirmados por GitHub Actions; la auditoría de accesibilidad dedicada sigue pendiente.

### Evidencia de ejecución
- Base conservada: commit aprobado `e204247fd61810415676cabff41f12e4d0a88a44`; CI anterior: [run 47230694346](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47230694346).
- PR/CI de Fase 4: pendiente; no se declara compilación exitosa en esta etapa.


### Validación final de esta rama
- GitHub Actions: [run 47258573122 — éxito](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47258573122), commit `31958c32a9b8d0b00618a599732e04d9cc8a06ff`.
- Pasaron `npm ci`, typecheck, ESLint, 20 pruebas unitarias, build, 1 prueba E2E y `npm audit` (umbral CI sin cambios).
- Errores detectados y corregidos durante la validación: discriminación de tipos del ledger, estado React de tema actualizado dentro del efecto, patrón CSS inválido, y escapes del esquema monetario/CSV que causaban fallas en pruebas.
- La rama se encuentra en PR borrador [#1](https://github.com/DavidGZ12/Pape--analisis-/pull/1), sin fusionar ni desplegar. No se modificó `package.json` ni `package-lock.json`; no se agregaron dependencias.

- Tras actualizar la documentación, el commit final `fb10c69aeb3589715ced36a0dcd96458e9d41e99` también pasó CI: [run 47258852292](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47258852292).
