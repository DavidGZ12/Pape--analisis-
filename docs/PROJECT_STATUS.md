# Estado del proyecto

## Referencia vigente para preparar el cierre 5.3.4

El head técnico aprobado es `f348d21976883e393c2b7dd8e4ec276503db3e77` con [CI #327](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51386891484). Se prepararon scripts y una guía para revisar accesibilidad con cuentas ficticias. La ejecución del entorno Supabase local requiere Docker. La revisión humana, sus evidencias y el dictamen formal siguen pendientes. El PR #1 continúa en borrador.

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

## Fase 5 — base de datos y seguridad (incremento en revisión)

**Estado:** implementación parcial; el PR #1 sigue abierto como borrador. Esta sección es la referencia vigente para el avance de Fase 5 y complementa, sin borrar, la evidencia histórica de Fases 3.1 y 4.

### Cambios implementados en esta iteración

- Corregida la separación de importes monetarios a centavos y costos/precios unitarios a cuatro decimales en las funciones financieras. El costo de mercancía vendida conserva cuatro decimales hasta multiplicar unidades, y después redondea a dos decimales con regla half-up.
- Los cortes de caja demo guardan una fotografía al cerrarse; la vista de sesión cerrada usa esos valores congelados.
- Los respaldos demo validan identificadores únicos, referencias de productos, consistencia de stock contra movimientos, totales de compras y ventas, sesiones y libros de caja. El respaldo inválido se rechaza antes de restaurar. Se corrigieron expresiones regulares monetarias y de CSV descubiertas al ampliar estas validaciones.
- Corregidos controles de triggers de ventas/caja para rechazar contexto RPC ausente y bloqueo incorrecto de filas en devoluciones.
- Se agregó migración 004 para alta de perfil autenticado con rol vendedor por defecto, movimientos de caja, devoluciones parciales, clave idempotente, vista de partidas sin costo y datos de corte. Se agregó migración 005 con RPC de caja, venta, compra y cancelación; y migración 006 con operaciones controladas de catálogo, precio, ajustes, movimientos financieros, cambios de rol y devolución parcial.
- La secuencia se diseñó para ejecutarse desde cero. Conforme al estado documentado antes de esta Fase 5, las migraciones anteriores no se habían aplicado a ninguna base comercial.
- Se agregó validación automatizada en PostgreSQL 17 como servicio efímero de GitHub Actions, incluyendo aplicación ordenada de migraciones, pruebas básicas de RLS/idempotencia y una prueba concurrente de dos vendedores. El fixture crea una auth.uid() de prueba; no es Supabase Auth ni acredita una conexión de aplicación.
- Las pruebas de demo se ampliaron para aceptar solamente respaldos con inventario, compra y movimientos reconciliados.

### Archivos añadidos o modificados

- Migraciones: supabase/migrations/202612030001_initial_schema.sql, 202612030003_historical_and_cost_security.sql, 202612040004_phase5_schema_auth_cash.sql, 202612040005_phase5_atomic_operations.sql, 202612040006_phase5_admin_returns_finance.sql.
- Pruebas aisladas: supabase/tests/bootstrap.sql, supabase/tests/verify.sql, supabase/tests/concurrency.sh.
- Validación: .github/workflows/ci.yml incorpora job PostgreSQL 17 separado; src/lib/finance/phase4.test.ts, src/lib/demo/backup.ts, src/app/page.tsx y módulos relacionados incorporan validación financiera/corte/respaldo.
- Documentación: docs/SUPABASE_SETUP.md y el presente estado.
- Dependencias: no se añadieron dependencias de npm. CI instala postgresql-client desde Ubuntu para probar PostgreSQL aislado; no se instala Supabase CLI en el proyecto.

### Evidencia real disponible

- El run final de GitHub Actions [47267205221](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47267205221), para el head `e70f94f83caedcb7def4746a233064d217f9c3d3`, terminó **exitoso** en los jobs `verify` y `database`.
- `npm ci` pasó; npm encontró cero vulnerabilidades. Typecheck, ESLint, build, Playwright (1 flujo) y Vitest (23 pruebas en 2 archivos) pasaron.
- PostgreSQL 17.12 aplicó 001–006 desde cero. Pasaron transferencia exacta del costo legacy, bootstrap de propietario, permisos/RLS vendedor, venta y cancelación idempotentes, snapshots de caja, compra con costo promedio ponderado, conservación de precio/costo histórico, devolución posterior al corte y dos vendedores concurrentes intentando vender 7 de 10 piezas.
- Runs previos fallaron durante el desarrollo por errores TS, datos semilla mal ordenados, comillas SQL y el permiso administrativo de lectura de partidas. Se corrigieron y la ejecución final pasó todos los jobs; no se han ocultado ni saltado controles.
- El runner de trabajo no tiene Docker, psql ni Supabase CLI local. La prueba usa el servicio PostgreSQL aislado de Actions y un shim Auth; no se conectó un proyecto Supabase remoto.

### Limitaciones y pendientes explícitos

- La interfaz continúa en DEMO LOCAL. No existe integración de Supabase JS, autenticación de usuario en UI, sesión segura de aplicación, selección explícita de modo en UI ni repositorio de datos productivo; por tanto, las RPC preparadas no están conectadas desde la aplicación.
- La migración 004 otorga SELECT autenticado a ciertas tablas financieras y depende de RLS para filtrar costos. La vista seller_sale_items excluye costo; vendedores no reciben SELECT sobre la tabla sale_items. El test valida ambos límites. No usar datos reales hasta una revisión independiente de políticas y una prueba contra una instancia Supabase local.
- La prueba de base de datos usa PostgreSQL 17 con un shim mínimo de auth.users y auth.uid(). No prueba GoTrue, JWT reales, Storage, Realtime ni configuración específica de Supabase.
- El test concurrente requiere confirmación en el próximo CI. Devoluciones posteriores al cierre conservan la fila de corte y se registran en ledger nuevo cuando hay una sesión nueva, pero falta una prueba E2E dedicada para este escenario.
- Compras con la misma SKU en varias partidas a diferentes costos dentro de una sola solicitud RPC se rechazan; se permite una línea consolidada por SKU/costo y costo promedio ponderado entre compras sucesivas. Falta ampliar a múltiples precios por SKU en una compra.
- Faltan integración real Auth/API, administración de usuarios en interfaz, gestión RPC de proveedores/categorías/servicios, recibos y pagos más completos, auditoría manual de recuperación, reportes avanzados y pruebas de accesibilidad/seguridad automatizadas con axe-core, Trivy y Gitleaks.
- Ningún dato ficticio de DEMO se transferirá automáticamente a una futura base.

### Pendientes antes de cerrar Fase 5

1. Obtener CI verde para el estado corregido; reparar cualquier fallo real y volver a validar.
2. Probar todos los escenarios de concurrencia, permisos, reembolso posterior al corte y costo/precio histórico.
3. Revisar matriz de permisos, consultas de reportes e idempotencia con prueba Supabase aislada.
4. Implementar cliente Auth, modo de persistencia explícito y repositorios transaccionales; conservar el demo completamente separado.
5. Ampliar compras multiartículo/proveedor y reportes avanzados; añadir accesibilidad y escaneo de secretos/dependencias de contenedor.
6. Mantener la evidencia ligada a ejecuciones reales. El run 47267205221 es exitoso; PR sigue borrador y sin fusionar.

## Fase 5 — guía de conexión

Consulta [SUPABASE_SETUP.md](SUPABASE_SETUP.md). Describe el uso de una instancia dedicada y de prueba; no habilita producción ni reemplaza la auditoría pendiente.

### Actualización de seguridad y CI — 2026-12-04

- Head probado: `f0107ae21bda1ec6db0245ea86e978e7e1ab76f0`.
- GitHub Actions [run 47446848013](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47446848013) terminó con éxito en `verify` y `database`.
- `verify`: `npm ci`, typecheck, ESLint, Vitest (23 pruebas), build, Playwright (1 flujo E2E) y `npm audit` aprobaron. El paso de auditoría reportó cero vulnerabilidades.
- `database`: PostgreSQL 17 aplicó las migraciones desde cero; pasaron la transferencia del costo previo, pruebas de bootstrap/RLS/idempotencia y venta concurrente.
- Se añadieron comprobaciones de que solo la primera identidad puede completar el bootstrap de propietario, un vendedor no puede leer costos, partidas de venta ni entradas financieras, y ni vendedor ni administrador pueden elevar roles a propietario.
- El escenario concurrente emplea dos perfiles vendedores distintos que intentan vender 7 unidades cada uno de un stock de 10; únicamente una operación se completa y el remanente se mantiene en 3.
- Durante esta corrección hubo un run intermedio fallido por delimitadores de bloque SQL mal formados; se corrigieron y el run indicado arriba valida el head corregido. No se desactivaron ni redujeron controles.

**Estado de alcance:** este es un incremento verificado de base de datos y seguridad, no la finalización de Fase 5. La aplicación continúa en DEMO LOCAL. CI valida PostgreSQL con un fixture mínimo de `auth.uid()`, no GoTrue/JWT ni una instalación completa de Supabase. La UI todavía no tiene inicio de sesión Supabase, selector de modo, repositorios productivos ni llamadas a estas RPC. No se utilizó información comercial real.

**Pendientes para el siguiente incremento:** integración de Auth y API de aplicación con modo explícito, pruebas contra Supabase aislado completo, gestión de usuarios/proveedores/servicios desde UI, módulos financieros y reportes restantes, pruebas E2E de devoluciones posteriores al cierre, accesibilidad automatizada y controles Gitleaks/Trivy tras validar sus versiones y configuración.

- Confirmación documental posterior: el commit `c0f265cd0f1e8af448f3d273b3c6c215a1284861`, que actualizó esta bitácora, también pasó ambos jobs en [run 47447107545](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47447107545). Incluyó `npm ci`, typecheck, ESLint, Vitest (23), build, Playwright (1 flujo), npm audit (cero vulnerabilidades) y las pruebas PostgreSQL aisladas.

## Fase 5.2 — Auth, API y operación multiusuario (2026-12-04)

### Implementación de este incremento

- Se conservó la rama `phase4/cash-reports-insights` y el head de partida `91d226f4e00b647ff04d9febd170249d6a637d01`; `main` no se modificó.
- Se añadieron acceso explícito a DEMO LOCAL, SUPABASE DE PRUEBAS solo en loopback y producción bloqueada. Configuración inválida o URL hospedada no habilita el cliente; el navegador nunca recibe `service_role`.
- Se añadieron login, logout, restablecimiento de contraseña, renovación/validación de sesión, callback de Auth y páginas protegidas que consultan el perfil/rol desde el servidor. El registro público está deshabilitado en `supabase/config.toml`; el primer propietario se inicializa mediante un script administrativo que verifica Auth y llama al bootstrap SQL protegido.
- La UI de pruebas ahora lee catálogo/stock, caja, proveedores (solo roles administrativos) y ventas permitidas mediante repositorio de servidor; vendedor pide únicamente campos de catálogo sin costos. Caja, cobro y compra usan RPC existentes con validación Zod e idempotencia. Fallos de red se presentan como fallos de Supabase y no cambian a localStorage.
- Se añadió un job CI con Supabase CLI fijado, GoTrue/JWT/PostgREST, migraciones, semilla ficticia y pruebas de roles, compra, venta, concurrencia, idempotencia, visibilidad de costos, corte inmutable, devolución posterior y sesión expirada. El job PostgreSQL actual se mantiene.
- La propuesta de autorización administrativa para cancelaciones/devoluciones está documentada como pendiente de aprobación; no se cambió la política SQL vigente.

### Archivos principales añadidos o modificados

- Aplicación: `src/proxy.ts`, `src/app/mode/`, `src/app/database/`, `src/lib/supabase/` y `src/app/page.tsx`.
- Automatización/fixtures: `.github/workflows/ci.yml`, `supabase/config.toml`, `supabase/tests/integration.mjs`, `supabase/tests/local_seed.sql`, `scripts/bootstrap-owner.mjs`, `package.json`, `.env.example`.
- Documentación: `AGENTS.md`, `docs/SUPABASE_SETUP.md`, `docs/ROLE_PERMISSIONS.md`, `docs/SKILLS_AUDIT.md` y este registro.
- No se añadieron dependencias npm; `package-lock.json` se conserva sin cambios.

### Validación ejecutada en el entorno de trabajo

- `npm run typecheck`: aprobado.
- `npm test -- --run`: aprobado, 30 pruebas.
- `npm audit --audit-level=low`: aprobado, cero vulnerabilidades.
- El entorno local no tiene Docker disponible; no se afirma que GoTrue, JWT, PostgREST ni las pruebas completas de Supabase hayan sido ejecutadas localmente. Estas validaciones se prepararon para el job aislado de GitHub Actions.
- `npm run build` compiló y terminó TypeScript, pero Next.js no pudo crear `.next/server/app/_not-found.segments/_not-found` en este runner Windows aislado (`EPERM`), incluso tras limpiar el artefacto de build. El resultado de build local es fallido por ese bloqueo del entorno; debe verificarse en Linux CI.
- Playwright se inició localmente, pero el único flujo terminó fallando durante la carga inicial y el proceso no produjo un reporte diagnóstico antes de interrumpirlo. No se marca como aprobado; el resultado de CI es necesario para determinar el estado E2E del head.

### Límites y pendientes

- El entorno Supabase de la aplicación solo se habilita con una instancia local de pruebas en loopback; producción está bloqueada y no se conectaron datos reales.
- El PR sigue como borrador y no se fusiona. El job completo de Supabase y Playwright debe ejecutarse en GitHub Actions antes de reportar evidencia de esta revisión.
- La interfaz conectada cubre catálogo de lectura, caja, ventas y compra de una línea. Siguen pendientes administración de usuarios, escritura de productos/proveedores/precios, cancelaciones y devoluciones desde UI, finanzas e informes conectados y pruebas completas con proyecto Supabase aislado autorizado por el usuario.
- Recuperación de propietario queda documentada; requiere intervención administrativa protegida y no se ensayó con una cuenta real.
- No se ha cambiado el modo automáticamente ni se transfiere información demo.


## Fase 5.2.1 — recuperación y validación CI (2026-12-05)

### Recuperación y referencia remota

- Se recuperó localmente el commit reportado `93de0a7588ee462f7e565ff2120e6560c6aef16c` en `phase4/cash-reports-insights`; el árbol contenía la integración de Fase 5.2 y estaba limpio. Se creó la referencia de respaldo `backup/phase5.2-93de0a7` antes de actualizar la rama remota.
- El origen remoto era `91d226f4e00b647ff04d9febd170249d6a637d01`, antecesor del commit local. La escritura mediante GitHub API creó primero `ba7b9462f8789eb0378709895b5a3a833c44e9b7` con el contenido del commit recuperado. El SHA difiere porque la API reconstruyó metadatos del commit.
- La corrección del workflow de Supabase se registró como `96d1cc181789851093713901b7c1298130c17a77`. El PR [#1](https://github.com/DavidGZ12/Pape--analisis-/pull/1) apunta a ese SHA, sigue abierto y como borrador; no está fusionado.

### Corrección pendiente de validación

- En el run [47454734025](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47454734025), los jobs `verify` y `database` terminaron correctamente. El job `supabase-integration` inició el stack, aplicó migraciones y cargó la semilla ficticia, pero falló antes de las pruebas de Auth/API porque `supabase status --output env` no proporcionó una URL y `SUPABASE_TEST_URL` quedó vacío.
- Se corrigió el workflow para usar el endpoint loopback declarado por la configuración local: `http://127.0.0.1:54321`. Esto evita depender de que `supabase status -o env` exponga `API_URL`; no apunta a un servicio hospedado.
- El cambio está en el head `96d1cc181789851093713901b7c1298130c17a77`, pero no hay una ejecución CI asociada. La integración GitHub autorizada pudo escribir archivos/commits y verificar PR/refs, pero no expone `workflow_dispatch`; el runner local no está disponible en esta sesión y Git Credential Manager ya había fallado por restricciones de entorno. El run anterior no valida este cambio y no se atribuye resultado exitoso a Auth/JWT/PostgREST/RLS/RPC.
- El resultado build local anterior fue `EPERM` al crear un directorio generado de Next.js; no se atribuye a un defecto de código sin evidencia. En el run 47454734025, el build Linux sí pasó.

### Estado verificable de validaciones

| Validación | Evidencia actual |
|---|---|
| `npm ci`, typecheck, ESLint, 30 Vitest, build, Playwright, `npm audit` | Aprobadas en el job `verify` del run 47454734025. |
| PostgreSQL aislado | Aprobado en `database` del run 47454734025. |
| Supabase completo (Auth/JWT/PostgREST/RLS/RPC) | No aprobado: el run falló por URL ausente antes de ejecutar la suite; corrección sin run posterior. |
| Funcionalidad conectada desde interfaz | Implementación presente en el commit recuperado; requiere el job Supabase verde y prueba funcional posterior. No se declara aceptada en esta etapa. |
| Protección contra fallback silencioso a DEMO al fallar Supabase | Revisada en el código recuperado; las pruebas integrales de Supabase que la confirman siguen pendientes. |

### Estado al cierre de Fase 5.2.1

La ejecución posterior y el SHA vigente se registran en la sección **Fase 5.2.2** de este documento. Esa sección sustituye el pendiente de validación descrito arriba; el run 47454734025 sigue siendo evidencia únicamente de su propio commit.


## Fase 5.2.2 — corrección Auth/JWT y bootstrap Supabase (2026-12-05)

### Causa raíz confirmada

- En el run [47552343991](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47552343991), el bootstrap respondió con el error sanitizado `P0001: Only the Supabase service role may bootstrap the first owner`. La función usaba la claim JWT JSON y aún rechazaba la llamada permitida de `service_role`; se mantuvieron la función `SECURITY DEFINER`, el `search_path` seguro, el bloqueo asesor transaccional y el permiso `EXECUTE` exclusivo de `service_role`.
- La migración correctiva `202612050007_auth_claim_compat.sql` adapta las funciones al contexto JWT de Supabase mediante `auth.jwt()->>'role'`. La suite completa confirmó el primer bootstrap, rechazo del segundo propietario y rechazo a anon, vendedor y administrador.
- La ejecución [47553905987](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47553905987) confirmó después `email_provider_disabled`: `auth.email.enable_signup=false` deshabilitaba el proveedor de correo local, y por ello bloqueaba también el inicio de sesión. La configuración ahora conserva `auth.enable_signup=false` para impedir el registro público y usa `auth.email.enabled=true` para permitir el acceso con correo a cuentas ficticias creadas administrativamente.
- En [47554004438](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47554004438), el job PostgreSQL reveló que el fixture concurrente perdía comillas de JSON al interpolar comandos SQL en Bash. Se sustituyó por `set_config(..., json_build_object(...)::text, false)`. El job de prueba ahora demuestra el escenario de dos vendedores intentando descontar stock en paralelo.
- Se ajustó la prueba PostgREST anónima para que trate una denegación API explícita como acceso rechazado, igual que una respuesta vacía. La aserción falla si el usuario anónimo obtiene filas.
- Tras el dictamen **Aprobado con observaciones** de CEREBRO IA, `integration.mjs` ahora exige códigos HTTP/PostgreSQL y mensajes esperados en los rechazos de permisos, registro público, bootstrap, elevación de rol y JWT expirado. Las comprobaciones de `cash_sessions` exigen lecturas exitosas y un snapshot válido antes y después de la devolución, con apertura $100, entradas $105, salidas $0, esperado/contado $205, diferencia $0 y responsable, antes de comparar el corte.
- El workflow aplica `::add-mask::` al JWT efímero local antes de exportarlo al entorno del job. Una ejecución anterior mostró el valor de prueba en los logs; no era una credencial de producción y no hay conexiones ni datos reales.

### Archivos corregidos

- `supabase/migrations/202612050007_auth_claim_compat.sql`: compatibilidad JWT en bootstrap y protección de roles.
- `supabase/config.toml`: proveedor email activo; registro público global desactivado.
- `supabase/tests/bootstrap.sql`, `verify.sql`, `concurrency.sh` e `integration.mjs`: claims JSON, permisos, denegación anónima y diagnósticos sanitizados.
- `.github/workflows/ci.yml`: migraciones correctivas en PostgreSQL y ocultamiento del JWT temporal.

### Evidencia final

- Commit funcional con aserciones de integración reforzadas: `424b3823f1b46ec41a88ce84883dab70b2e977cc`.
- Run que validó ese código: [47558532988](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47558532988), con los tres jobs aprobados. La actualización documental se añadió después; el CI del head documental se registrará en la descripción del PR cuando concluya.
- El run [47554495771](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47554495771) valida el código anterior y no se presenta como evidencia del head nuevo.
- `verify`: aprobado — `npm ci`, typecheck, ESLint, 30 pruebas Vitest, build, 1 flujo Playwright y `npm audit` con cero vulnerabilidades. ESLint reportó 2 advertencias no bloqueantes en `postcss.config.mjs` y `prettier.config.mjs` sobre exportaciones anónimas.
- `database`: aprobado — migraciones, transferencia de costos, políticas/bootstrap/idempotencia y concurrencia PostgreSQL.
- `supabase-integration`: aprobado — stack Supabase local completo; usuarios ficticios por Auth, JWT reales, bootstrap seguro, rechazo de segundo propietario y escalamiento, registro público deshabilitado, protección de costos vía PostgREST, compra/venta por RPC, caja, idempotencia, concurrencia, JWT expirado y devolución posterior al cierre preservando el corte.
- No se reutilizó una ejecución antigua para validar el head nuevo.

### Estado y límites

- El PR [#1](https://github.com/DavidGZ12/Pape--analisis-/pull/1) sigue abierto y en borrador; no está fusionado.
- Las comprobaciones Supabase usan únicamente el stack local y usuarios/datos ficticios en GitHub Actions. No se conectó una instancia hospedada, no se utilizaron datos comerciales reales ni se habilitó producción.
- El entorno local Windows no estuvo disponible en esta sesión; no se declara `npm ci` local ejecutado. Los resultados de compilación y pruebas citados proceden del runner de Actions.
- Las 2 advertencias ESLint y las advertencias de deprecación emitidas por dependencias/Actions quedaron registradas; los jobs concluyeron correctamente y no se redujeron criterios.
- La suite no prueba el flujo de recuperación de contraseña desde el navegador ni una instancia Supabase hospedada. El proveedor/Auth se valida contra el stack local de prueba; esas verificaciones quedan fuera del alcance y pendientes antes de cualquier integración hospedada.
- La revisión de CEREBRO IA fue **Aprobado con observaciones** y autorizó pasar a revisión final; no autoriza fusionar, desplegar ni iniciar Fase 5.3.
- Fase 5.3 no iniciada. No fusionar ni desplegar sin autorización y revisión de CEREBRO IA.

## Recuperación de entorno y verificación de Fase 5.2.1 (2026-12-05)

### Recuperación y divergencia

- El commit local reportado `93de0a7588ee462f7e565ff2120e6560c6aef16c` existe en la copia de trabajo y contiene la integración Supabase Auth/API (31 archivos, 2,078 inserciones y 46 eliminaciones). Se creó la referencia local `backup/phase521-before-recovery-20261205` antes de cualquier operación sobre ramas.
- Ese SHA no está publicado como objeto del repositorio remoto. La comparación encontró que es divergente del head vigente del PR. No se hizo push ni se integró a la fuerza: la copia local conserva cambios pendientes en `supabase/tests/bootstrap.sql`, `concurrency.sh`, `integration.mjs`, `verify.sql` y la migración local `202612050007_auth_claim_compat.sql`.
- El head remoto del PR #1 es `f637e84ff8908406d2223af29249de3503c085f3`. La verificación de archivos remotos confirmó que este head ya contiene la migración 007 y las rutas de selección de entorno/Supabase de pruebas que forman parte de la integración recuperada. No se sobrescribió la copia local ni se descartaron cambios.
- La referencia `origin/phase4/cash-reports-insights` de la copia local no coincide con el head que devuelve GitHub para el PR. No se tomó esa referencia local obsoleta como base para publicar.

### Autenticación Git y entorno local

- El remoto local apunta al repositorio correcto. Git tiene configurado el helper `manager`, pero `gh` no está instalado y la consulta Git directa al remoto no terminó; no se pudo confirmar un push autenticado desde esta máquina. No se mostraron ni guardaron credenciales.
- El repositorio permite escritura en su raíz, no había procesos Node activos y una creación directa posterior dentro de `node_modules` funcionó. Aun así, `npm ci` local falló con `EPERM: mkdir node_modules/@babel/code-frame`; por eso no se ejecutaron localmente typecheck, lint, Vitest, build, Playwright ni audit.
- La instalación local tiene Node `v24.21.0`, fuera del rango declarado por el proyecto (`>=22.12.0 <23`). No se atribuye el EPERM a un defecto de código: el error no se reprodujo con una creación directa de directorio y no se encontró un proceso Node bloqueándolo. El motivo exacto del rechazo durante `npm ci` queda sin determinar.

### Validación remota efectiva

- El run [47558723261](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47558723261), correspondiente al head `f637e84`, concluyó con los tres jobs en verde:
  - `verify`: `npm ci`, typecheck, ESLint, 30 pruebas Vitest, build, 1 flujo Playwright y `npm audit`.
  - `database`: migraciones, políticas/RLS, bootstrap, idempotencia y concurrencia en PostgreSQL aislado.
  - `supabase-integration`: Supabase local completo con Auth, JWT, PostgREST, RLS, RPC, idempotencia, concurrencia y caja.
- Este run valida el head remoto indicado; no valida el SHA local `93de0a7` ni los cambios sin confirmar.

### Estado de entrega

- El PR #1 permanece abierto y en borrador. No se fusionó ni desplegó. No se conectaron datos reales ni se inició Fase 5.3.
- El SHA local `93de0a7` queda recuperable en la copia local y protegido por la referencia de respaldo indicada; su publicación queda pendiente hasta disponer de una ruta Git autenticada y revisar sus diferencias contra el head remoto vigente.


## Fase 5.3.1 — Catálogo, inventario, compras y POS (2026-12-05)

### Implementación de este incremento

- Trabajo basado en el head remoto aprobado de Fase 5.2.2 en la misma rama del PR #1. No se integró el commit divergido 93de0a7; la copia divergida y los respaldos no se tocaron.
- Se añadieron páginas independientes de catálogo/inventario, proveedores, compras, punto de venta e historial, administración/cobro de servicios. Navegación y componentes conservan español, identidad forest/jade/dorado/marfil y entorno explícito «Supabase de pruebas».
- Catálogo: alta/edición, clave automática, búsqueda/filtros, categoría, favorito, URL opcional de fotografía, stock mínimo y movimientos. Vendedor consulta catálogo sin solicitar costo; solo roles administrativos consultan el costo por una llamada server-side.
- Proveedores: edición y consulta; precios de proveedor registrados en histórico.
- Compras: captura de múltiples partidas por pieza/caja/paquete y equivalencia en unidades base. La RPC convierte cantidades, valida límites, calcula costo promedio, guarda compra y empaquetado original de forma atómica/idempotente.
- Precios: ganancia sobre costo, margen sobre venta y precio manual se mantienen en funciones existentes; la RPC cambia el precio vigente y deja inmutables precios/costos históricos de ventas.
- POS: búsqueda por SKU/nombre, filtro de categorías, favoritos, imagen, cantidades y método de pago; el servidor recalcula el precio/stock. Incluye historial, cancelación completa y devoluciones parciales mediante RPC existentes. No se modificó la política autorizadora.
- Servicios: migración 010 crea catálogo y RPC de administración/cobro. Un cobro de servicio guarda snapshot de precio y costo cero en la partida, no crea movimientos de stock, y es idempotente. La interfaz permite administrar, cobrar y cancelar completamente un servicio; la devolución parcial se limita a partidas de inventario.
- Se corrigió el estado visible de apertura/cierre de caja después de revalidar la página.
- CI separa el E2E demo del E2E Supabase, que solo se ejecuta en el job con stack local completo y credenciales temporales.

### Archivos principales

- Nueva migración: `supabase/migrations/202612050010_services.sql`.
- Catálogo, inventario y acciones: `src/app/database/(secure)/catalog/`.
- Proveedores: `src/app/database/(secure)/suppliers/`.
- Compras: `src/app/database/(secure)/purchases/`.
- POS, servicios e historial: `src/app/database/(secure)/sales/`, `services/`, `DatabaseOperations.tsx`.
- Pruebas actualizadas: `supabase/tests/integration.mjs`, `e2e/supabase-workspace.spec.ts`.
- CI: `.github/workflows/ci.yml`. No se agregaron paquetes npm ni se alteró package-lock.

### Resultados reales y errores durante desarrollo

- El runner de esta sesión no proporcionó una copia de trabajo local; las ediciones se hicieron sobre el repositorio GitHub. No se afirman comandos locales ejecutados.
- En run [47567067774](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47567067774), `npm ci`, typecheck, ESLint, 30 Vitest, build y el E2E demo pasaron; el job PostgreSQL pasó. El E2E Supabase llegó a Auth/RPC pero falló porque el estado de Caja no se encontraba tras el refresco; se movieron los mensajes de acción fuera de la rama condicional del formulario. En `verify`, inicialmente la prueba Supabase se ejecutó sin variables de Auth; el workflow se corrigió para aislar suites.
- En run [47567333230](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47567333230), `verify` y `database` pasaron. El E2E demo pasó. La prueba Supabase falló por un selector ambiguo para «Presentación»; el selector ahora exige coincidencia exacta.
- El run anterior también confirmó migraciones hasta la 009. Migración 010, pantallas/acciones de servicio y pruebas de servicios se añadieron después.
- Esta nota reflejaba el estado al redactar inicialmente la sección. La validación final posterior se registra en «Validación final Fase 5.3.1» más abajo; el run 47567333230 no se presenta como evidencia del head final.
- El lint del run 47567333230 no mostró advertencias. Esto corrige las dos advertencias previas de `postcss.config.mjs` y `prettier.config.mjs`.

### Límites y pendientes

- Las fotografías se guardan como URL HTTPS; no se configuró almacenamiento de archivos.
- Compras, inventario, productos, proveedores, precios, servicios, ventas, cancelaciones y devoluciones se conectan a Supabase local de prueba; no a Supabase hospedado.
- No se implementaron servicios con devolución parcial. La cancelación completa usa la regla SQL vigente.
- No se cambió ningún método de autorización de devoluciones. No hay sincronización a DEMO ante fallos de red.
- No se publicó ni fusionó el PR. Fase 5.3.2 no iniciada.


### Validación final Fase 5.3.1 — 2026-12-05

- Head funcional validado: `cb212596c486e207d84a8d8d5c80f9c9aa052f35`. Commit anterior de esta iteración: `3ab4bde163d120f01d23955eddd4ad8757057c9a`.
- CI final del head: [GitHub Actions run 47569180540](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47569180540); los tres jobs terminaron correctamente:
  - `verify`: `npm ci`, typecheck, ESLint, Vitest (30 pruebas), build, Playwright DEMO y `npm audit`.
  - `database`: esquema, migraciones, RLS, bootstrap, idempotencia y concurrencia en PostgreSQL aislado.
  - `supabase-integration`: stack Supabase local efímero, Auth/JWT, PostgREST, RLS, RPC/concurrencia y prueba Playwright autenticada de compra, venta, cancelación y stock.
- Run [47568896926](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47568896926) pasó `verify` y `database`, pero falló la prueba E2E Supabase porque el mensaje exitoso de cancelación estaba dentro del formulario que desaparece al revalidar la venta cancelada. Se movió el mensaje de confirmación al nivel de la tarjeta de venta. No se debilitó la aserción ni la política de autorización.
- En el run final 47569180540 la prueba de navegador autenticada pasó. Los mensajes de la prueba verifican compra, venta y cancelación; el catálogo refleja el stock después de la operación.
- No se añadieron paquetes; no cambió el lockfile. Las dos advertencias de ESLint anteriores no aparecen en el run final.
- El trabajo se realizó mediante la API de GitHub porque esta sesión no tiene copia local del repositorio. No se afirman validaciones locales.
- PR #1 sigue abierto y en borrador. No se fusionó ni desplegó, no se conectó Supabase hospedado ni datos reales, y Fase 5.3.2 no se inició.


## Fase 5.3.2 — implementación en revisión (no validar hasta CI)

**Base de trabajo:** commit aprobado de Fase 5.3.1 `4fc8402b3e37daac25d7dbe73dbec10be5056b28`, rama `phase4/cash-reports-insights`. Se conserva el PR #1 como borrador. La copia local divergida y sus respaldos no se usaron.

### Código preparado

- Rutas independientes para Ingresos, Gastos, Inversiones, Capital y Caja; tablas con filtros por fecha, método de pago, categoría/concepto/referencia. Ingresos lee las ventas del POS sin duplicarlas en el ledger. Compras se muestran como capital en inventario y no como gasto operativo.
- Gastos, otros ingresos, inversiones en equipo, aportaciones, retiros y correcciones auditadas mediante RPC. Las correcciones preservan la fila original y proyectan los valores corregidos desde una tabla append-only; los ajustes de efectivo generan movimientos en la sesión abierta y no reescriben cortes cerrados.
- Costos directos opcionales por unidad de servicio, restringidos a propietario/administrador. El cobro congela costo/precio conocidos; sin costo definido la UI no afirma rentabilidad real. Las devoluciones parciales de servicios conservan la política autorizada, son idempotentes y no mueven inventario.
- Administración Auth de usuarios en el servidor para propietario: invitaciones, cambio entre vendedor/administrador, recuperación de acceso, estado activo/inactivo y registro de actividad. Un rol interno inactive bloquea RPC y RLS para tokens existentes; el único propietario no puede desactivarse desde la interfaz.
- Migraciones aditivas 012–014; fixtures SQL para finanzas, costos de servicio, devolución parcial, snapshots, correcciones, permisos y cuentas inactivas. Playwright de Supabase añade contextos independientes de propietario, administrador y vendedor y consulta directa a PostgREST para validar aislamiento de costos.
- El workflow de PostgreSQL incluye las nuevas migraciones/pruebas. El workflow Supabase crea usuarios efímeros solo en el stack local.

### Dependencias y validación

- Dependencias npm nuevas: ninguna; package.json y package-lock.json no requieren cambios.
- No se ejecutaron comprobaciones locales porque esta sesión no tiene checkout del repositorio. El CI remoto final del código de Fase 5.3.2, commit `8799d4b7efbbffe4bdc75cfefddb5c2a22f3199a`, aprobó `verify`, `database` y `supabase-integration` en [run 47631268946](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47631268946).

### Límites conocidos

- Validación prevista en Supabase local con información ficticia; no se conecta Supabase hospedado ni datos reales.
- Fotografías siguen siendo URL HTTPS, sin almacenamiento binario en Storage.
- Los costos de servicios son estimaciones directas configuradas por unidad; no hay modelo automático de consumo de inventario ni depreciación contable de equipo.
- Recuperación de contraseña genera enlace Auth para la sesión del propietario; el envío de correo hospedado no se ha probado.
- La validación es de CI y Supabase local con datos ficticios; no prueba alojamiento ni datos reales. PR #1 sigue en borrador, no fusionado ni desplegado.


### Correcciones encontradas en CI de Fase 5.3.2

- Run [47628759292](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47628759292): typecheck encontró expresiones regulares mal escapadas en el E2E de roles/rutas; PostgreSQL y Supabase local detectaron delimitadores dollar-quoted incompletos en una función trigger. Se corrigieron.
- Run [47629070727](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47629070727): TypeScript encontró más funciones SQL con delimitadores incompletos y una forma de corrección financiera ligada directamente a una acción con estado. Se normalizaron los delimitadores de las funciones PL/pgSQL y la corrección ahora usa useActionState.
- Run [47629374295](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47629374295) confirmó que la base migraba, pero ejecutó aún la versión SQL anterior a la normalización final y reportó el error en una función RPC; typecheck señaló la firma de acción del formulario. Las correcciones posteriores están en commits 68fce73 y bc9216a; falta un run CI completo sobre el head actualizado antes de declarar la fase validada.


### Validación final de Fase 5.3.2

- Código validado: `8799d4b7efbbffe4bdc75cfefddb5c2a22f3199a`.
- [CI 47631268946](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47631268946): los tres jobs terminaron aprobados. `verify` ejecutó npm ci, typecheck, ESLint, 35 pruebas Vitest en 4 archivos, build, 1 prueba Playwright DEMO y npm audit con 0 vulnerabilidades; `database` ejecutó migraciones y pruebas SQL aisladas; `supabase-integration` ejecutó Supabase local completo con Auth/JWT, PostgREST, RLS/RPC y Playwright autenticado para roles.
- Errores de CI corregidos durante el incremento: delimitadores PL/pgSQL; firma y feedback de acciones de formularios; sesión de caja de fixture; construcción del payload JSONB; firma vigente del RPC de servicios; selector E2E para formulario duplicado; lectura de JWT desde cookies SSR; y persistencia visible de confirmación de cancelación.
- La prueba de navegador de roles verificó la consulta PostgREST de costos con vendedor (respuesta 200 filtrada por RLS), además de rutas permitidas/denegadas para propietario, administrador y vendedor. La prueba de flujo comercial recorrió servicio con costo directo, compra, venta, cancelación y stock.
- Sin dependencias nuevas ni cambios de lockfile. No se ejecutaron pruebas locales; la evidencia reportada es GitHub Actions.
- Límites: instancia Supabase local efímera, cuentas y datos ficticios; no hospedado ni datos comerciales; costo directo de servicios configurable, no consumo de stock; sin depreciación de activos ni correo de recuperación hospedado. PR abierto y en borrador; sin merge ni deploy. Fase 5.3.3 no iniciada.


## Fase 5.3.2.1 — agregaciones financieras, historial e impresión

**Base de trabajo:** head aprobado 2b7deb9d5bd534ecea2c18ce0272650e83f9bad8; se conservaron sus controles de cuenta activa y recuperación administrativa. El PR #1 continúa en borrador.

### Implementado

- Migración aditiva 016 agrega rpc_financial_summary, índices de lectura y conteos por periodo. La función valida fechas, limita su horizonte, exige rol propietario/administrador y aplica America/Mexico_City.
- Reportes de Supabase consultan ventas netas, cancelaciones y devoluciones por fecha efectiva, costo congelado, utilidad bruta/neta administrativa, gastos, otros ingresos, inversión en inventario/equipo, aportaciones, retiros, flujo neto, ticket promedio e inventario actual. Se distingue la valuación puntual actual de los resultados del periodo.
- Migración correctiva 017 conserva los datos históricos y evita presentar costos/utilidades/márgenes como reales si hay partidas de servicios sin costo directo conocido: esos campos quedan no disponibles y la interfaz explica el motivo. Flujo de efectivo e ingresos de ventas siguen visibles. No se modifican ventas pasadas.
- Paginación server-side con conteo/RLS en ingresos POS y otros ingresos, gastos, compras de mercancía, inversión en equipo, capital y sesiones de caja. Los libros cargan 25 registros por página; caja 10 sesiones. Historial de corrección expone motivo, responsable y fecha.
- Caja muestra todos los componentes guardados del snapshot cerrado y el botón imprime solo el comprobante congelado, ocultando la actividad de pantalla. No se recalcula ni actualiza un corte histórico.
- DEMO continúa separado de Supabase. El nuevo reporte no utiliza cifras escritas en la UI ni hace fallback local.

### Pruebas y evidencia

Código funcional validado: 60c0d2e2aac45faa219e29e28eff007d5d2274d6.

[GitHub Actions run 47678139772](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47678139772): los tres jobs aprobaron en este commit.

- verify: npm ci, typecheck, ESLint, 38 pruebas Vitest en 5 archivos, build, 1 flujo Playwright DEMO y npm audit con 0 vulnerabilidades.
- database: migraciones 001–017 y pruebas PostgreSQL aisladas; las pruebas confirman la denegación al vendedor, el periodo/zona horaria y que costos, utilidad bruta/neta y márgenes quedan nulos cuando existe una venta de servicio con costo desconocido.
- supabase-integration: Supabase local efímero con Auth/JWT, PostgREST, RLS/RPC, idempotencia/concurrencia y 3 flujos Playwright autenticados. Se verifican reporte financiero propietario, página de historial, impresión del corte, ausencia de acceso financiero para vendedor y los flujos comerciales existentes.
- Dependencias npm y lockfile no cambiaron.

En el primer intento del incremento, CI detectó una expresión de URL mal escapada y el fixture SQL usó el usuario administrador en una aserción de vendedor; ambos se corrigieron. Un segundo intento detectó un selector Playwright ambiguo al inspeccionar dos elementos ocultos en impresión; se corrigió verificando los dos elementos. El run citado valida el head funcional resultante.

### Límites comprobados

- Validación exclusivamente con PostgreSQL/Supabase local, cuentas y datos ficticios. No se probó una instancia hospedada ni se conectaron datos comerciales.
- Las tablas muestran 25/10 filas por página. Los filtros de texto, categoría y método de las tablas se aplican a la página cargada; queda pendiente trasladar esos filtros a la consulta remota para filtrar todos los registros en grandes historiales.
- Este reporte cubre agregados administrativos, no clasificaciones ABC, rotación, cobertura, rankings por SKU/categoría ni proyecciones. El valor y venta potencial del inventario son una fotografía/estimación actual, no un resultado histórico.
- Si hay al menos un costo de servicio desconocido dentro del periodo, COGS y utilidades/márgenes se ocultan para el periodo completo; se requiere completar costos directos para futuras ventas. No hay retrocálculo de las antiguas.
- No se fusionó ni desplegó el PR; no se inició Fase 5.3.3.

## Fase 5.3.2.1 — cierre correctivo autorizado (2026-12-06)

**Base aprobada:** `64c6d00b09dc9f5dd889d5a396c6489311809863`; rama `phase4/cash-reports-insights`. Se conservaron las migraciones 001–017. Este incremento no inicia Fase 5.3.3.

### Cambios implementados en este incremento

- Migración aditiva 018 corrige la cancelación posterior a devoluciones parciales: valida que reembolsos y partidas históricas concilien con la venta, impide superar importes/cantidades originales, devuelve solo el saldo pendiente y restaura solo las unidades todavía no devueltas. Se conservan los permisos de cancelación vigentes. Los agregados revierten el saldo/COGS en la fecha efectiva sin duplicar la devolución previa.
- La misma migración incorpora `rpc_income_breakdown`, con importes brutos, cancelaciones, devoluciones y netos separados por mercancía, servicios y cada categoría de otros ingresos. El módulo de Ingresos muestra este desglose para `America/Mexico_City` y mantiene las ventas del POS en solo lectura, sin duplicarlas.
- Los filtros de historial de ingresos, gastos, capital, equipo y compras se agregan a las consultas PostgREST antes de `.range()`; se sanitizan fechas y texto para evitar inyección en la gramática `.or()` de PostgREST. La paginación conserva los filtros.
- La vista de historial financiero presenta comprobante, responsable, valores originales y corregidos, motivo y actor/fecha de corrección, respetando RLS.
- Migración aditiva 019 crea una bitácora durable e idempotente de alta administrativa con estados Auth/PostgreSQL y transición explícita de compensación. Alta, rol, auditoría y cierre de operación se coordinan con la misma clave de solicitud. Los fallos intentan revertir Auth y dejan estado `compensation_pending` si la compensación necesita reintento. Las llamadas administrativas de Auth se reintentan solo ante fallos transitorios; alta y enlace no se reintentan a ciegas.
- Se agregaron pruebas de alta real con GoTrue local, repetición con la misma clave, asignación de rol y compensación Auth/PostgreSQL; administración de usuarios y enlace de recuperación en Playwright; gastos/ingresos/capital/retiros/equipo, cierre de caja y corrección después del corte. También una prueba SQL para >300 movimientos, historial de correcciones y protección del proceso de altas.
- Se añadió el escenario financiero encadenado en Supabase local: aportación $2,000, compra 100 piezas a $10, venta de 10 a $15, gasto $20, retiro $100 y equipo $300; compara deltas de reporte, stock/costo por SKU y snapshot de caja.

### Pruebas y evidencia

- `npm ci`: aprobado localmente con Node 22.20.0; lockfile sin cambios.
- `npm run typecheck`: aprobado localmente.
- `npm run lint`: aprobado localmente sin errores ni advertencias.
- Vitest: 45 pruebas aprobadas en 7 archivos.
- `npm run build`: aprobado localmente.
- `npm audit --audit-level=high`: cero vulnerabilidades reportadas.
- `node --check supabase/tests/integration.mjs`: aprobado.
- Playwright DEMO no se pudo completar en este runner: Next.js terminó en `uv_interface_addresses returned Unknown system error 1` al descubrir interfaces de red. No se marca como prueba aprobada. Playwright autenticado con Supabase se debe confirmar en el job `supabase-integration`.
- El runner no tiene Docker ni PostgreSQL local; las migraciones y el SQL aislado no se reportan como ejecutados localmente. Esperando CI de GitHub Actions para la validación real en los servicios efímeros.
- No se agregaron dependencias. `package.json` y `package-lock.json` permanecen sin cambios.

### Correcciones detectadas en CI del primer commit correctivo

- En [run 47708178104](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47708178104), `verify` pasó. `database` detectó ambigüedad entre los nombres de salida PL/pgSQL y columnas del CTE en `rpc_income_breakdown`; la consulta ahora califica todas las columnas del agregado. `supabase-integration` expuso que el fixture de otros ingresos intentaba usar efectivo después del cierre del escenario; se cambió a transferencia. Se añadieron además la reproducción del reembolso parcial previo a cancelación en Supabase local y la búsqueda filtrada de un movimiento situado después de los primeros 300 registros en Playwright.
- El run 47708178104 **no** valida el head final; el commit posterior ejecuta de nuevo los tres jobs. Los resultados del head final se añadirán cuando terminen.

### Pendientes y límites

- La validación de base de datos/GoTrue/PostgREST se limita al stack local efímero de CI con información ficticia; no se probó Supabase hospedado ni se conectaron datos reales.
- No se fusionó ni desplegó el PR. La Fase 5.3.3 permanece sin iniciar.


## Continuidad correctiva — historial de correcciones financieras (2026-12-07)

### Hallazgo y corrección

- En el head inicial `7b27fcb472d1d05373ce35c863c7d6889b8fd625`, la prueba E2E de administración financiera falló al consultar `Original: 8.00 MXN`: el elemento existía dentro de un detalle contraído y Playwright lo reportaba oculto.
- Se reprodujo el problema. La interfaz usaba un elemento nativo `<details>` que no quedaba expandido mediante las activaciones probadas en Chromium. Se sustituyó únicamente el despliegue del historial por un botón explícito con estado accesible `aria-expanded`; el botón alterna entre “Ver historial” y “Ocultar historial”.
- La prueba ahora activa el botón, verifica `aria-expanded="true"` y conserva las aserciones de visibilidad de los importes original ($8.00 MXN) y corregido ($9.00 MXN). No se eliminaron ni debilitaron aserciones.

### Evidencia de validación

Head funcional probado: `fc9e246cecd4a3cbb602ac9a036d6f76a252170c`.

[GitHub Actions run 47907855698](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47907855698): los tres jobs finalizaron aprobados.

- `verify`: npm ci, typecheck, ESLint, 45 pruebas Vitest en 7 archivos, build, Playwright DEMO y npm audit con 0 vulnerabilidades.
- `database`: migraciones 001–019 y pruebas PostgreSQL aisladas aprobadas.
- `supabase-integration`: Auth/JWT, PostgREST, RLS/RPC y concurrencia aprobados; 5 pruebas Playwright autenticadas en Supabase local, incluida la administración financiera, cierre y corrección posterior al corte.
- La validación usó exclusivamente Supabase local efímero y datos ficticios. No se conectaron datos reales ni una instancia hospedada.

El PR #1 continúa abierto y en borrador; no se fusionó ni desplegó. Fase 5.3.3 no iniciada. El dictamen de cierre sigue pendiente.


## Fase 5.3.3 — primer incremento comercial (2026-12-07)

Base 4d3e441227b32a47ec49c0cf7136fbce0fe528e2. Migración aditiva 020: analítica por eventos efectivos, filtros, series y rankings administrativos; ruta /database/analytics separada de DEMO. Diccionario inicial en docs/ANALYTICS_533.md. Pruebas de periodos y prueba SQL transaccional de 1001 ventas, devolución parcial seguida de cancelación, conciliación y denegación por rol. CI pendiente; no se ejecutaron pruebas locales: sin DNS GitHub, Docker ni PostgreSQL. Sin cambios de dependencias ni migraciones anteriores. Resto de 5.3.3 pendiente; no iniciar 5.3.4 ni fusionar/desplegar.


## Fase 5.3.3 — Dashboard ejecutivo

Desde `2ceb1c6`, el dashboard financiero de Supabase incorpora ventas brutas, desglose de ingresos, ticket, stock bajo y productos sin movimiento. La migración aditiva 021 agrega conteos administrativos e índice de movimientos por producto y fecha. Stock bajo usa existencias actuales; sin movimiento cuenta productos activos con stock positivo y sin movimientos en el intervalo de Ciudad de México. La prueba Playwright existente comprueba la carga del panel y el conteo. Validación pendiente en el CI de este incremento.

Se incorporaron los filtros comerciales v2 (022), CSV numérico protegido y una primera vista de inteligencia de inventario (023). Se agregaron una prueba unitaria del escape CSV y comprobaciones Playwright de descarga y carga del inventario. CI pendiente para estos cambios. Continúan pendientes los criterios de inventario restantes, análisis y planeación financiera, Insights, exportaciones restantes y validación integral.

Planeación financiera disponible para administración. Calcula tres escenarios mensuales con supuestos ingresados, margen de contribución, ventas de equilibrio y ventas para llegar a la meta. Las fórmulas usan Decimal.js. La recuperación de inversión y metas persistidas siguen pendientes.

El dashboard incluye reglas iniciales de Leon Bauer Insights para caídas de ventas y utilidad, alzas de gastos y costos de servicios desconocidos. El resumen financiero se descarga en CSV con importes numéricos y campos vacíos cuando falta costo. Quedan pendientes las demás reglas y exportaciones por módulo.

### Consolidación de ABC

La migración 024 amplía el ABC a unidades netas, ingresos netos y utilidad histórica. La gráfica ECharts usa acumulados globales y los productos de la página visible. Se amplió el escenario PostgreSQL de 1,001 ventas para comprobar los tres criterios. Evidencia pendiente para este incremento.

Metas mensuales persistidas con revisiones inmutables para ventas, utilidad y margen. La planeación muestra metas y resultados reales a la fecha de consulta. Se agregaron comprobaciones SQL de revisiones, actor y permisos. CI pendiente para el head de esta entrega.

### Estado por sección de la autorización 5.3.3

| Sección | Evidencia disponible y pendientes |
|---|---|
| 1. Condiciones iniciales | Cadena aditiva hasta 025. Aplicación y CI de Supabase local separados de DEMO. |
| 2. Dashboard ejecutivo | Indicadores financieros e inventario disponibles. Falta conciliación integral por cada dimensión. |
| 3. Filtros globales | Rango y filtros comerciales disponibles. Pendientes preajustes y alcance uniforme. |
| 4. Análisis de ventas | Series y rankings por producto disponibles. Incluye acumulados y ranking por vendedor. |
| 5. Inventario | ABC de tres criterios, Pareto y cobertura disponibles. Pendientes reconstrucción verificable de rotación, historial y reposición por plazo. |
| 6. Análisis financiero | Resumen, comparaciones iniciales y rentabilidad por SKU. Incluye utilidad y margen por categoría. Pendientes detalle de servicios, gastos y flujo por método. |
| 7. Planeación | Metas auditadas, seguimiento y punto de equilibrio disponibles. Incluye factores configurables, cambios de precio/costo y recuperación estimada con flujos manuales atribuibles. |
| 8. Insights | Reglas iniciales sobre ventas, gastos, utilidad y servicios. Incluye alertas de inventario por página. Pendientes caja, proveedores y metas. |
| 9. Exportaciones | CSV comerciales, resumen financiero, metas y proyecciones. Pendientes demás módulos. |
| 10. Diseño | Pareto ECharts y tabla. Pendiente revisión visual integral. |
| 11. Rendimiento y seguridad | RPC administrativas y RLS para metas. Pendientes EXPLAIN y pruebas de carga y cuenta inactiva de toda la fase. |
| 12. Pruebas | Verificaciones nuevas de 1,001 ventas, ABC, persistencia y exportación. Pendiente matriz integral, incluida concurrencia de reversas. |
| 13. Entregables | Código y documentación de este incremento. Evidencia final pendiente hasta completar CI y el alcance restante. |
| 14. Restricciones | PR en rama de trabajo. La fase 5.3.4 queda fuera de este incremento. |

### Historial, reposición y metas (027–028)

Se captura stock, costo promedio y precio junto con cada cambio y se registra una base inicial fechada durante la migración. La rotación por SKU se publica solo con cierres diarios completos y valuación promedio positiva. La reposición por plazo usa supuestos explícitos. La revisión de meta enviada desde la web usa una clave idempotente por actor.

La migración 029 agrega rentabilidad de servicios por descripción histórica, gastos por categoría y flujo monetario por método. PostgreSQL compara la suma por medio con el resumen financiero y ejecuta EXPLAIN ANALYZE del cierre histórico por SKU en la prueba de 1,001 ventas. La revisión de CI corresponde al nuevo head.

El centro de descargas administrativas transmite CSV por lotes de hasta 500 filas para inventario activo, compras, ventas originales, otros ingresos, gastos, inversión en equipo, capital y sesiones de caja. Se mantienen los CSV de analítica comercial. Pendiente exportar las dimensiones de rentabilidad, ABC y el detalle de Insights desde el servidor.

### Continuidad de las 14 secciones

Se amplían las secciones 5–9 con historial verificable y reposición, desglose financiero, idempotencia, alertas de metas de meses cerrados y exportación administrativa por servidor. La validación 11–12 agrega conciliación del flujo, escenarios de costo de servicios y EXPLAIN ANALYZE de la búsqueda del cierre. Quedan abiertos historial de mermas/daños/ajustes en la vista, reposición con parámetros persistidos por proveedor, Insights de proveedores y diferencias de caja, refinamiento de filtros/presentación, descargas completas de ABC/rentabilidad/Insights y la matriz de pruebas restante. Los cambios se conservan en PR borrador.

### Cierre funcional 5.3.3 (en desarrollo)

030 deshabilita la RPC anterior de metas y añade historial de movimientos con pérdidas a costo registrado. 031 guarda el identificador de servicio en ventas futuras y usa ese identificador para agrupar rentabilidad. Las partidas anteriores conservan sus descripciones históricas, sin asignar identificadores por coincidencia.

032 agrega parámetros persistentes de abastecimiento por producto y proveedor. La vista usa demanda neta diaria y muestra punto de reposición, compra sugerida, excedente y riesgo durante el plazo. Fixture SQL comprueba idempotencia y permisos. La validación de cierre continúa con el nuevo CI.

### Matriz vigente de aceptación 5.3.3

| Sección autorizada | Evidencia del alcance y pendientes |
|---|---|
| 1. Condiciones | Migraciones aditivas hasta 038 y separación DEMO/Supabase. |
| 2. Dashboard | Indicadores de ventas, gastos, caja e inventario. Fixture de 1,001 ventas para conciliación comercial y financiera. |
| 3. Filtros | Fechas, SKU, categoría, proveedor, vendedor y estados en analítica comercial. Rangos de hoy, semana, mes, trimestre, año y personalizado en reportes, analítica e inteligencia de inventario. |
| 4. Ventas | Acumulados, comparativo y rankings. Reversas por fecha efectiva. |
| 5. Inventario | ABC, cierres verificables, movimientos, pérdidas, cobertura y abastecimiento persistido. |
| 6. Finanzas | Identidad futura de servicio, rentabilidad por SKU/categoría/servicio, flujo y capital por intervalo. Comparación gráfica de entradas y salidas con el intervalo anterior de igual duración. |
| 7. Planeación | Punto de equilibrio, objetivos auditados, escenarios, metas idempotentes, avance y brechas. |
| 8. Insights | Ventas, gastos, utilidad, caja, metas e inventario. Incluye costos de proveedor y pérdidas o costos faltantes de servicios. 038 agrega el universo de alertas de inventario antes de paginar, incluida alta demanda, excedente, riesgo y reposición según parámetros de suministro. La evaluación de esas alertas se prueba en PostgreSQL. |
| 9. Exportaciones | Admin, analítica, planeación y flujo. Prueba de 1,051 filas únicas de gastos. CSV de inventario incluye ABC/Pareto completo, valuación, movimientos, pérdidas e Insights de inventario. Incluye partidas de compras y ventas, devoluciones efectivas y saldo cancelado. Analítica comercial y rentabilidad de servicios y categorías se descargan desde servidor con los filtros visibles. El servidor también entrega ingresos por origen y las alertas financieras comparativas del resumen; las alertas de caja, metas y proveedores disponen de descargas por módulo. |
| 10. Presentación | Gráficas interactivas y tablas. Falta revisión visual integral de temas e impresión. |
| 11. Rendimiento y seguridad | RLS y guardas. EXPLAIN ANALYZE de cierre histórico, ABC/Pareto, detalle de inventario, rentabilidad, flujo, Insights de proveedor y exportación de partidas. Falta medir con distribución y volumen representativos y completar la matriz de roles. |
| 12. Pruebas | SQL, pruebas API y Playwright para conciliación, reintentos y exportación. Se añade cobertura unitaria para límites temporales, umbrales financieros, importes con signo y bases no calculables. Integración fuerza una devolución parcial y cancelación concurrentes sobre la misma venta con conciliación de efectivo, existencias y CSV de cancelaciones. Falta ampliar las pruebas de descarga al resto de módulos. |
| 13. Entrega | Código, documentación y CI asociado al head de la rama. |
| 14. Restricciones | PR de trabajo en borrador. Se mantiene el alcance de entorno aislado. |

### Validación de cierre 5.3.3

039–040 materializan la exportación en una lectura PostgreSQL y evalúan la autorización de vistas por sentencia. Rentabilidad completa aplica los filtros comerciales a todas las partidas. Las pruebas agregan un catálogo de 1,051 productos ficticios, concurrencia de escritura, matriz Auth y artefactos PNG/PDF. El cierre técnico se contrasta con la evidencia del CI vigente.

### Matriz de verificación de cierre

La evidencia de ejecución y resultados por commit queda en el PR #1. La suite anterior se conserva.

| Sección y requisito | Estado | Archivo o módulo | Prueba y evidencia | Límite |
|---|---|---|---|---|
| 1. Condiciones y separación de entornos | Verificación automatizada | Migraciones, workflow CI | PostgreSQL aislado, Supabase local, DEMO y comparación de migraciones | Alcance de pruebas |
| 2. Dashboard y exposición de métricas | Verificación automatizada | Reportes y diccionario | Conciliación comercial/financiera SQL; captura dashboard en seis configuraciones | Los costos desconocidos se muestran explícitamente |
| 3. Rangos y filtros consistentes | Verificación automatizada | Analítica y rutas CSV | SQL de filtros combinados y Playwright de filtros en exportación | Cada módulo acepta los filtros de su dominio |
| 4. Ventas, descuentos, rankings y reversas | Verificación automatizada | Analítica e integración | 1,001 partidas por SKU; devoluciones y cancelación parcial y concurrente | Ranking visual mantiene Top 20 |
| 5. Inventario, ABC, Pareto, histórico y reposición | Verificación automatizada | Inventario y SQL | ABC y alertas sobre 1,051 nuevos SKU, movimientos únicos, cierres históricos y pantallas | Estimación excluye tránsito y requiere datos observados |
| 6. Finanzas y rentabilidad completa | Verificación automatizada | Analítica, flujo, exportación | 26 SKU con importe conciliado, servicios con y sin costo, flujo y cierre | Operaciones históricas sin ID de servicio siguen legadas |
| 7. Planeación, metas y escenarios | Verificación automatizada | Planeación, RPC y Vitest | Reintentos concurrentes, auditoría, escenarios, capturas y PDF | Escenarios dependen de supuestos manuales |
| 8. Insights y evidencia de regla | Verificación automatizada | Inventario, finanzas, proveedores y metas | SQL de universo y fórmulas; Playwright de pantallas | Los hallazgos requieren información suficiente |
| 9. Exportaciones estables, numéricas y protegidas | Verificación automatizada | 039–040, rutas CSV | Prueba de bloques, integración ante escrituras y SQL de volumen | Materialización en memoria; duración y tamaño limitados por el entorno |
| 10. Diseño, claridad e impresión | Verificación automatizada | Workspace y Playwright | Anchos de 1440, 820 y 390 px; claro/oscuro y PDF | Inspección manual de todas las capturas y otros motores queda por registrar |
| 11. Seguridad y rendimiento | Verificación automatizada | RLS, 039–040 y SQL | Matriz de perfiles/JWT y EXPLAIN ANALYZE | Fixture ficticio con concentración en un SKU; auditoría avanzada en 5.3.4 |
| 12. Pruebas de aceptación | Inicia en CI | Vitest, PostgreSQL, integración y Playwright | Resultado de los tres jobs en el PR | Cobertura de gran volumen de todas las familias queda por contrastar |
| 13. Evidencia y entregables | Vinculado en el PR | Estado, permisos y diccionario | Commit, CI y artefactos asociados | El dictamen se emite con los resultados verificados |
| 14. Restricciones | Aplicado | Rama de trabajo y CI local | PR en borrador, entorno efímero | Fase 5.3.4 reservada para dictamen posterior |

### Evidencia de aceptación de 5.3.3

El [registro de aceptación](ACCEPTANCE_533.md) documenta las 42 evidencias originales, los dos defectos verificados, sus regresiones y la matriz de las 14 secciones. La descripción del PR #1 enlaza los resultados del head de entrega. Se conservan las migraciones 001–040.

### Dictamen definitivo de la Fase 5.3.3

**Dictamen de Dirección General del 14 de diciembre de 2026.** La Fase 5.3.3 queda **aprobada y cerrada** en el entorno aislado de desarrollo y pruebas. Se aceptan las 14 secciones de analítica comercial, inteligencia de inventarios, planeación financiera, reportes, Insights y exportaciones, con las limitaciones operativas documentadas.

La referencia técnica de cierre es [`329e970f626916cd142d282dcd0427656fb5fd4d`](https://github.com/DavidGZ12/Pape--analisis-/commit/329e970f626916cd142d282dcd0427656fb5fd4d) en la rama `phase4/cash-reports-insights`. [CI #270](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49366382828) aprobó `verify`, `database` y `supabase-integration`. La línea base conserva las migraciones 001–040, 58 pruebas unitarias, un flujo Playwright DEMO y nueve flujos Playwright Supabase. También conserva las funcionalidades, los controles financieros, RLS, permisos, auditoría, idempotencia y evidencia de las fases anteriores.

El PR #1 permanece abierto en borrador. El alcance autorizado se limita al entorno aislado con datos ficticios, al repositorio indicado y a la preparación documental. La implementación de 5.3.4 requiere su orden específica. Siguen vigentes las restricciones de fusión, despliegue en producción, conexión de datos reales y contratación de servicios de pago.

### Preparación de la Fase 5.3.4

La Fase 5.3.4, Optimización, rendimiento y accesibilidad, queda habilitada para preparación. Su punto de partida es la referencia técnica de cierre anterior. La orden específica de trabajo debe definir los casos y criterios de aceptación antes de iniciar la implementación.

- Usar los planes `EXPLAIN ANALYZE` y el fixture de volumen de [CI #265](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49189301045/job/151320410312) como referencia para comparar tiempos y buffers con datos ficticios.
- Tomar las 36 capturas y seis PDF de [CI #270](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49366382828/artifacts/16795464749) como referencia visual. Los escenarios de teclado, foco, contraste avanzado y compatibilidad de navegador se reservan para la futura orden.
- Incluir en la futura orden los límites operativos documentados de memoria, tamaño de respuesta y tiempo de las exportaciones. Preservar el corte consistente de las descargas, los controles aprobados y sus pruebas de regresión.

## Fase 5.3.4 en ejecución

La autorización del 14 de diciembre de 2026 habilitó implementación. El incremento introduce la migración aditiva 041, paginación y búsqueda POS, carga anunciada, navegación mediante teclado, limpieza del flujo CSV y pruebas de carga y compatibilidad. Consultar [rendimiento](PERFORMANCE_534.md), [accesibilidad](ACCESSIBILITY_534.md), [carga](LOAD_TESTS_534.md) y [matriz](ACCEPTANCE_534.md). El cierre queda pendiente de los criterios de aceptación.

## Segundo incremento 5.3.4

El head aprobado de continuidad es `0c555c69e5061e6afc874ce4cd8d4ecaf297e9e7` ([CI #277](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49476076819)). Se incorpora 042: catálogo POS paginado en PostgreSQL, carrito persistente durante búsquedas y reintentos, y prueba de venta posterior al límite de 1,000 filas. El incremento agrega comparación de builds servidos, pruebas mixtas, auditoría axe y escrituras multinavegador. Las métricas, alcance y pendientes de aceptación se registran en los documentos 534 y en el PR. La fase sigue abierta.

La [regresión de interfaz #289](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601/job/152512238670) incluyó la venta del SKU posterior a la fila 1,000, una solicitud de consulta interrumpida y un cobro reintentado desde un carrito recuperado tras recargar. El carrito de un cobro pendiente se vincula a la cuenta autenticada para que otro operador en la misma pestaña no herede la operación. En #289 aprobaron las 59 pruebas unitarias, DEMO y el job PostgreSQL. La aceptación del incremento requiere verificar los resultados del head final.

[CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842) produjo el comparativo servido, el resultado de estrés hasta 20 VU y los hallazgos de axe usados en las correcciones. [CI #290](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49537199082/job/152516516868) aprobó el paso de escritura en los tres motores. Quedan documentados los límites de rendimiento, accesibilidad y recuperación. La Fase 5.3.4 continúa abierta.

## Fase 5.3.4 · tercer incremento

Continuidad desde `e6161226`, referencia de CI #294. Las migraciones 043 y 044 añaden paginación de catálogo y recuperación de escrituras por comprobante transaccional. POS, compras, caja, servicios, devoluciones, cancelaciones y movimientos financieros conservan la solicitud original por cuenta y pestaña. El artículo posterior al límite de 1,000 se prueba en catálogo, movimiento de stock y compras.

La matriz 534 registra las pruebas previstas, resultados ejecutados y límites. Se inspeccionaron 47 capturas y 26 páginas de siete PDF de CI #294. La fase continúa abierta.


### Resultado adicional de CI #300

El head 71239ced5972f70e07c3c1414345610e86ea5b3f confirmó la cuenta administrativa separada para la prueba del catálogo, paginación más allá de 1,000 registros, recuperación de una venta confirmada con respuesta perdida, escaneos axe, comparación apareada, estrés y mediciones de exportación. En la segunda corrida, verify y database aprobaron. El único fallo restante fue el límite de cinco segundos en la aserción del timeout de WebKit. Se amplió a 15 segundos para cubrir el timeout interno de 10 segundos, manteniendo la verificación de error y recuperación. El nuevo CI debe validar el ajuste. Fase 5.3.4 abierta.


### Observaciones de CI #301

El head b1cf96dd0f0359a93eba3dd6b1cb2f04c92301fe aprobó verify y database. Se encontraron dos defectos funcionales en integración. El patrón HTML de SKU de servicio no era válido para Chromium actual y la simulación de timeout WebKit no confirmaba que la ruta hubiera interceptado la búsqueda. Se escapó el guion del patrón conservando la validación y se cambió la interceptación a una condición explícita por ruta, con aserción de que la solicitud se capturó. Performance, axe, carga y exportación completaron. El siguiente CI debe confirmar las correcciones y la fase permanece abierta.


### Seguimiento de CI #302

El head dce1d9d7c3cf9f69d57848fea0d3ce801d747333 aprobó verify y database. La interfaz Supabase principal también aprobó, incluida la creación de servicios. En compatibilidad, Chromium y Firefox completaron sus recorridos. En WebKit la ruta de prueba no alcanzó a interceptar la búsqueda dentro del periodo observado y el contador de intercepción permaneció falso. La prueba ahora presiona Enter para activar la búsqueda inmediata por SKU y espera hasta 15 segundos el resultado explícito de la interceptación. Se conserva la aserción del mensaje de error y la recuperación. El nuevo head debe validar este cambio. La fase permanece abierta.


## Seguimiento de CI #303

El head 991837041ac62a06ed6e1afa9c9a6cbb3e3b54ec aprobó verify y database. La interfaz autenticada, incluida la creación de servicios, y la recuperación tras pérdida de respuesta en Chromium, Firefox y WebKit aprobaron. El único fallo de compatibilidad estuvo en la espera de cinco segundos para mostrar la confirmación de compra en WebKit. Las mismas aserciones de compra, servicio, venta, devolución, cancelación, cobro y cierre ahora permiten hasta 15 segundos y continúan exigiendo cada confirmación. La comparación de producción, axe, carga y exportación completaron. El nuevo CI debe validar la espera ampliada. La fase permanece abierta.


### Estado actualizado tras CI #309

Head `041f6a4f69bfa1900e398b10cbff98653b720159`. CI #309 aprobó los tres jobs. Se preservaron las 59 pruebas unitarias y pasaron 13 flujos Supabase, nueve recorridos de compatibilidad en Chromium, Firefox y WebKit, 17 escaneos axe y las pruebas de carga/exportación. Se corrigió el patrón HTML de SKU de servicio con un escape hexadecimal válido para el modo `v`; la suite Supabase que comparte cuenta de propietario ahora corre con un trabajador, sin cambiar la cobertura de concurrencia con identidades independientes. La interceptación de timeout de búsqueda se registra en el contexto antes de la navegación.

Limitaciones abiertas: revisión manual completa WCAG, captura homogénea de memoria por capa, y exportación HTTP/navegador de 100,000 filas. No hay migraciones nuevas. La Fase 5.3.4 continúa abierta y sin despliegue. Evidencia en [CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065), [comparación de producción](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937452349) y [evidencia visual](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937297700).


### CI #315 y estado del incremento

CI #315 aprobó los tres jobs en el head `18688bdfa64e1e817425a8da2b5069d1df61c889`. Se conservaron las migraciones 001–044, 59 pruebas unitarias, flujos de interfaz y evidencia aprobada. En esta corrida aprobaron 13 pruebas Supabase autenticadas, nueve recorridos de compatibilidad Chromium/Firefox/WebKit, 17 axe, comparación pareada, carga y exportación. Sin migraciones nuevas.

La prueba de timeout de catálogo ahora usa un mock de navegador limitado al SKU de escenario y el recorrido de compra confirma la disponibilidad de la interfaz de servicio antes del cobro. La batería Supabase con sesión de propietario compartida corre secuencialmente para aislar estado. Las pruebas concurrentes permanecen separadas por usuario ficticio. Los pendientes continúan documentados: memoria por capa, revisiones manuales WCAG y respuestas de exportación HTTP para volúmenes grandes. [CI #315](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931). Fase 5.3.4 abierta, sin despliegue ni datos reales.


### Estado vigente CI #319

La rama \`phase4/cash-reports-insights\` quedó en el head \`66092f3bbcd04333827db99317eaae72fc8674a6\`. CI #319 aprobó \`verify\`, \`database\` y \`supabase-integration\`. Pasaron 59 pruebas unitarias, 13 pruebas UI Supabase, nueve escenarios de compatibilidad en Chromium/Firefox/WebKit, 17 pruebas axe, recuperación de resultado posterior a una venta confirmada y pruebas de concurrencia/carga/exportación. Se conservaron las migraciones 001–044 y no se añadió migración.

El catálogo y las compras/operaciones administrativas continúan paginados y consultados desde servidor con permisos de costo. La recuperación de escritura mantiene actor y clave originales. El timeout de catálogo en WebKit pasó tras sincronizar la interacción con el espacio cargado, sin retirar aserciones.

No se considera cerrada la Fase 5.3.4. Continúan documentadas las revisiones manuales WCAG, la instrumentación de pico de memoria por capa y el límite operativo de exportaciones HTTP de 50,000/100,000 filas. El PR #1 sigue abierto en borrador, sin fusionar, despliegue o datos reales. [CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374).

## Fase 5.3.4 — cuarto incremento

Base autorizada 0b2f2607ff3de58851851811e44440280e0233bc, CI #320. Se incorporó la migración aditiva 045 para cortes de reportes, lectura paginada y liberación por cuenta. El job database descubre todas las migraciones y conserva la verificación histórica de las tres iniciales. Se añadieron pruebas de permisos, recuperación, orden, conciliación y cancelación. El laboratorio incluye medición de memoria por capa y descargas hasta 100,000 filas. La revisión manual de accesibilidad sigue pendiente. Validación completa en CI y dictamen de Dirección pendientes. No se despliega ni se fusiona el PR.

### Seguimiento CI #322

La nueva exportación completó 100k filas en tres muestras y registró memoria de las cuatro capas. El RPC anterior devolvió SQLSTATE 57014 en 50k y 100k. Se corrigieron dos hallazgos de axe. El job de integración falló por una compra WebKit sin confirmación. Se añadió protección durante hidratación y diagnóstico de validación del formulario. Se requiere una nueva corrida completa. [CI #322](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50123300551).

### Candidato técnico CI #323

[CI #323](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830) aprobó los tres jobs para 601fe3db72f68a3f03f54cf3faa37c4aa5d3e501. Pasaron 13 recorridos Supabase, nueve de compatibilidad, 17 pruebas automatizadas de accesibilidad y exportaciones hasta 100k. Se conservaron 65 pruebas unitarias, incluidas seis nuevas de streaming. El formulario de compras espera hidratación y la prueba comprueba validez antes de confirmar. La revisión manual WCAG y el dictamen final de Dirección siguen pendientes. Este registro se incorpora en un commit documental.
## Fase 5.3.4 — seguimiento final

Se añadió la migración 046 para programar la limpieza de cortes caducados mediante Supabase Cron. Se incorporaron pruebas de permisos, eliminación de filas y ejecución programada sin nuevas exportaciones. La revisión humana de accesibilidad continúa pendiente según `ACCESSIBILITY_534.md`. El resultado de la nueva corrida de CI queda por confirmar. La fase sigue abierta y el PR permanece en borrador.

### Validación de limpieza CI #326

Los tres jobs de [CI #326](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51371393612) aprobaron. La integración local de Supabase confirmó la ejecución del programador sin nuevas exportaciones. La revisión manual WCAG sigue pendiente. La fase permanece abierta.
