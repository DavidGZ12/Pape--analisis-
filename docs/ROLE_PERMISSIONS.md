# Matriz de permisos de base de datos

Esta matriz describe las políticas y RPC de las migraciones 001–014 para la interfaz del entorno Supabase local de pruebas. DEMO LOCAL y Supabase siguen siendo modos separados; no existe conexión comercial ni producción habilitada.

| Operación                                                                      | Propietario | Administrador | Vendedor |
| ------------------------------------------------------------------------------ | ----------: | ------------: | -------: |
| Consultar catálogo, precio de venta y servicios                                |          Sí |            Sí |       Sí |
| Leer costo promedio, historial de costos/precios y partidas de venta con costo |          Sí |            Sí |       No |
| Consultar sus propios encabezados de venta                                     |          Sí |            Sí |       Sí |
| Consultar partidas propias sin costo mediante seller_sale_items                |          Sí |            Sí |       Sí |
| Crear/modificar productos, cambiar precios y ajustar existencias               |          Sí |            Sí |       No |
| Recibir compras y registrar finanzas                                           |          Sí |            Sí |       No |
| Abrir/cerrar su caja                                                           |          Sí |            Sí |       Sí |
| Cancelar/devolver una venta propia                                             |          Sí |            Sí |       Sí |
| Cancelar/devolver ventas ajenas                                                |          Sí |            Sí |       No |
| Cambiar roles de usuarios                                                      |          Sí |            No |       No |
| Asignar o transferir el rol propietario por RPC de roles                       |          No |            No |       No |

## Controles aplicados

- Las tablas base deniegan escrituras directas a clientes autenticados; las operaciones permitidas usan RPC con SECURITY DEFINER, validación de rol, límites e idempotencia.
- El propietario inicial se establece mediante bootstrap_first_owner, exclusivamente en contexto service_role; se permite una sola vez bajo bloqueo advisory.
- El alta Auth asigna seller por defecto. rpc_set_profile_role solo permite seller/admin y exige actor owner; no puede crear ni transferir owner.
- product_costs tiene política de lectura admin/owner. Los vendedores reciben cero filas, aunque consulten la tabla con PostgREST.
- sale_items conserva unit_cost histórico con política administrativa. seller_sale_items es la superficie seller que omite unit_cost y se filtra por dueño de venta.
- Las ventas, partidas, ledger, movimientos de stock, cortes cerrados y auditoría no admiten cambios directos. Las funciones autorizadas preservan snapshots y agregan reversas.
- Las RPC privadas internas no otorgan EXECUTE a anon ni authenticated. Las RPC públicas autorizadas revocan PUBLIC/anon y conceden solo authenticated; la función bootstrap se reserva a service_role.
- Las operaciones que afectan inventario bloquean filas por SKU en orden estable. La prueba concurrente demuestra que con 10 unidades dos ventas de 7 no producen inventario negativo.

## Cambio propuesto pendiente de aprobación

La política existente permite a un vendedor cancelar o devolver su propia venta. La propuesta de auditoría para que el vendedor solicite la operación y un administrador/propietario la autorice no se implementó ni modificó en esta rama. Antes de adoptarla deben definirse estados de solicitud, límites de tiempo, motivo obligatorio, devolución parcial, autorizador y transacción/idempotencia. Las cancelaciones/devoluciones administrativas existentes conservan su autorización SQL actual.

## Alcance de la verificación

La validación de Fase 5.3.2 ejecutó Supabase local completo con Auth/JWT reales de prueba, PostgREST, RLS/RPC y Playwright de roles (CI 47631268946). El stack local efímero no representa una instancia hospedada ni habilita datos comerciales.


## Extensión Fase 5.3.2 (migraciones 012–014; verificada en CI local)

| Operación | Propietario | Administrador | Vendedor |
|---|---:|---:|---:|
| Consultar y registrar otros ingresos/gastos/inversiones/capital | Sí | Sí | No |
| Consultar costos directos y rentabilidad de servicios | Sí | Sí | No |
| Cobrar servicios y solicitar devolución propia según política vigente | Sí | Sí | Sí |
| Corregir movimiento financiero con motivo, conservando original | Sí | Sí | No |
| Crear/invitar cuentas, activar/desactivar y restablecer acceso | Sí | No | No |
| Cambiar roles seller/admin | Sí | No | No |
| Desactivar perfil propietario | No desde la interfaz | No | No |

- Los costos directos de servicios están en tablas separadas protegidas por RLS; no se exponen desde el catálogo de vendedor.
- SUPABASE_TEST_SERVICE_ROLE_KEY solo se consume del lado servidor después de comprobar que el modo y URL corresponden a localhost; nunca se entrega al navegador.
- El alta de cuentas usa Supabase Auth Admin desde acción de servidor; el registro público permanece deshabilitado. La asignación de rol usa rpc_set_profile_role.
- Las correcciones financieras crean una fila de auditoría y una proyección efectiva; la fila original es inmutable. Si el ajuste cambia efectivo, genera un movimiento de diferencia en la sesión abierta actual y no modifica cortes ya cerrados.
- La autorización para cancelar/devolver ventas no cambia: el vendedor conserva la política previa para sus propias operaciones.

- `inactive` es un estado interno no asignable por `rpc_set_profile_role`; las RPC que exigen owner/admin/seller lo rechazan. La reactivación restaura el rol anterior guardado por la operación segura del propietario.


Evidencia: [CI 47631268946](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47631268946), tres jobs aprobados. La prueba E2E autenticó propietario, administrador y vendedor y verificó que el vendedor no obtiene costos mediante PostgREST. No se probó Supabase hospedado.


## Fase 5.3.2.1 — controles correctivos pendientes de CI

La migración 015 añade una condición restrictiva de cuenta activa a las tablas comerciales, así como a la vista de partidas propias y RPC de detalle; el helper de idempotencia rechaza perfiles no activos. El restablecimiento de acceso consulta el correo autorizado por UUID en Auth Admin. Las nuevas pruebas de JWT previo a desactivación quedan pendientes de validación CI. No se altera la autorización de cancelaciones/devoluciones.




## Fase 5.3.2.1 — reportes financieros y visibilidad

- La RPC de agregados financieros solo la pueden ejecutar propietario y administrador; el vendedor no puede consultar esos datos por interfaz ni PostgREST.
- Las métricas de costo/utilidad/margen quedan no disponibles para el periodo si hay una partida de servicio sin costo histórico conocido. La UI muestra el motivo; no se asigna rentabilidad de 100%.
- La impresión del corte incluye solo la fotografía inmutable guardada al cierre y oculta la actividad viva de pantalla.
- Los libros financieros y caja usan paginación, manteniendo RLS y límites de lectura. El detalle de correcciones es administrativo e incluye motivo, responsable y fecha.

### Altas administrativas recuperables — migración 019

La creación de cuentas corresponde exclusivamente al propietario. `user_admin_operations` conserva solicitud, responsable, correo, rol limitado a vendedor/administrador, usuario Auth asociado y etapa de reconciliación. Solo propietario puede consultar la tabla o ejecutar sus RPC; vendedor y administrador no pueden crear, elevar ni consultar operaciones de cuentas. La interfaz utiliza service role únicamente del lado servidor para Auth; nunca se entrega al navegador. Operaciones fallidas conservan un estado compensable para reintento y no se aceptan roles propietario desde el alta.


## Fase 5.3.3 — analítica comercial inicial

rpc_commercial_analytics y /database/analytics: lectura exclusiva de propietario y administrador activos. Vendedor, cuenta inactiva y anon no reciben costos ni agregados administrativos. Sin cambios de autorizaciones transaccionales. Validación CI pendiente.


### Dashboard ejecutivo

`/database/reports` y `rpc_executive_inventory(date,date)` requieren propietario o administrador activo. La RPC devuelve conteos agregados de productos y no concede acceso adicional a tablas ni a costos.

`/database/inventory-intelligence`, `rpc_inventory_intelligence` y `rpc_commercial_analytics_v2` requieren propietario o administrador activo. El reporte conserva el costo promedio actual solo en resultados administrativos.

La RPC `rpc_inventory_intelligence_v2` requiere propietario o administrador activo, igual que la vista de inteligencia de inventario. Sus importes históricos se mantienen en el ámbito administrativo.

Metas mensuales: propietario y administrador activos consultan revisiones por RLS y registran cambios mediante `rpc_save_monthly_goal_once`. El actor se deriva de `auth.uid()`. Vendedor e inactivos carecen de lectura y de escritura. El acceso autenticado directo a la tabla es solo lectura.

Las descargas de planeación requieren propietario o administrador activo. Para metas se aplica además RLS en la tabla de revisiones.

La consulta comercial v3 conserva el control de dueño o administrador activo para acumulados, rentabilidad y ranking de vendedores.

La tabla de valuación no concede acceso directo. La RPC de historial se limita a personal administrativo activo. La clave de revisión de metas se limita al actor autenticado y se rechaza su reutilización con un contenido diferente.

Rentabilidad de servicios y flujo por método se consultan por RPC con el mismo control de propietario o administrador activo.

El centro de exportaciones requiere una cuenta administrativa activa. Usa la sesión de Supabase del solicitante y RLS, con consultas limitadas a las columnas indicadas.

La escritura de metas autenticada se concentra en `rpc_save_monthly_goal_once`. La RPC antigua queda sin permiso de ejecución para roles de aplicación. `rpc_inventory_movements` exige una cuenta administrativa activa, al igual que la rentabilidad comercial v5.

El historial de parámetros tiene lectura RLS para propietario/administrador activos. La escritura se hace mediante `rpc_save_supply_parameters`, con motivo y actor autenticado. El registro directo no tiene permisos de escritura.

La RPC de series financieras y su CSV exigen cuenta administrativa activa. La vista conserva el acceso registrado en `monthly_goal_history` y la RPC validada para nuevas escrituras.

Las vistas de partidas y reversas (035) se ejecutan con permisos del invocador y las políticas de las tablas de origen. La migración 037 exige además una cuenta administrativa activa directamente en cada vista. El servidor aplica el mismo requisito a las descargas de analítica y rentabilidad.

Los Insights de costos de proveedores requieren propietario o administrador activo, con denegación dentro de la RPC.

### Exportaciones consistentes (039–040)

Propietario y administrador activos pueden ejecutar `rpc_report_export`, `rpc_goal_export` y `rpc_product_profit_export`. Las dos primeras se ejecutan con permisos del invocador. La última valida cuenta y rol en el núcleo analítico privado. Las vistas de partidas y reversas ejecutan RLS del invocador y evalúan la guarda explícita una vez por sentencia.

### Matriz de aceptación analítica

`supabase/tests/integration.mjs` incluye las variantes comerciales v1 (sin sufijo), v2, v3, v4 y v5; RPC de inventario, movimientos, valuación, reportes, comparativos, metas, abastecimiento y exportación. Repite la matriz con propietario, administrador, vendedor, anónimo, cuenta inactiva y JWT previo a la baja. Comprueba autorización para propietario y administrador activos, denegación para los cuatro contextos restantes y visibilidad restringida de las vistas y tablas sensibles. Playwright comprueba las siete rutas de descarga con cuentas activas, anónimas e inactivas y una sesión preexistente antes de su desactivación. Las políticas de acceso y RLS se conservan.

## Fase 5.3.4 — lectura por lote de tickets

`rpc_recent_sale_details(uuid[])` exige cuenta comercial activa y conserva la autorización por cada ticket de `rpc_sale_items_for_current_user`. Es invocadora, carece de permiso anónimo, limita la solicitud a diez IDs y no devuelve costos. La prueba de integración compara campos e importes y ejerce propietario, administrador, vendedor, anónimo e inactivación con JWT anterior.

## Catálogo POS paginado (042)

`rpc_pos_catalog` es invocadora, aplica RLS y exige cuenta comercial activa. Propietario, administrador y vendedor pueden consultar artículos activos con filtros antes de paginar. Anónimo, cuenta desactivada y JWT de una cuenta desactivada quedan fuera. La respuesta de 30 filas incluye precio de venta, stock y conteo, con una proyección explícita de campos SIN costos. El endpoint autenticado evita almacenamiento en caché y las escrituras siguen en sus RPC transaccionales aprobadas.

El carrito pendiente de un cobro se identifica en la pestaña por la cuenta autenticada. Su recuperación conserva identificador, cantidades y medio de pago para reintentar el mismo envío. PostgreSQL vuelve a validar identidad, caja, inventario, importes e idempotencia. La prueba Playwright de CI #289 verifica recuperación y un solo ticket con el vendedor ficticio.

## Catálogo y comprobantes del tercer incremento

El catálogo compartido usa el RLS del solicitante. El selector ordinario muestra activos y la ficha administrativa recupera costos solo por productos de la página cuando el rol es propietario o administrador. La consulta de comprobante aplica permisos por operación y un filtro por actor, operación y clave. El endpoint exige que la misma cuenta de la solicitud sea la autenticada. Una clave ausente devuelve estado desconocido. Descartar reserva la clave en la misma restricción única que usa la escritura. Una transacción ya confirmada conserva prioridad y devuelve su comprobante. Una llegada posterior con una clave descartada falla en la comprobación de idempotencia.


### Aislamiento de pruebas de catálogo y recuperación

La prueba de catálogo administrativo emplea una cuenta ficticia administrativa distinta de la cuenta usada en recuperación de cobros, evitando sesiones concurrentes compartidas. La búsqueda y paginación aplican RLS del solicitante. Propietario y administrador consultan los costos de los productos presentes en la página actual. El vendedor recibe campos comerciales sin costo. Los comprobantes de escrituras siguen ligados al actor original. CI #300 verificó el escenario de recuperación con una segunda cuenta y denegó su acceso al comprobante ajeno.


### Validación de roles CI #309

Las pruebas de interfaz autenticada y compatibilidad Supabase pasaron en CI #309. La batería de operaciones administrativas que reutiliza al propietario y su sesión de caja se ejecuta con un trabajador para evitar que pruebas paralelas abran o cierren la misma caja. Los escenarios de compatibilidad y carga conservan identidades ficticias independientes. No se cambiaron RLS, permisos, acceso a costos ni endpoints en este incremento. Resultado en [CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065).


### Controles y prueba de sesión CI #315

CI #315 pasó las 13 pruebas de interfaz Supabase con un trabajador para evitar interferencia por la sesión de caja de propietario compartida. Los nueve escenarios de compatibilidad utilizan cuentas independientes por navegador y pasaron en Chromium, Firefox y WebKit. El cambio afecta únicamente aislamiento/orden de tests y espera de UI. No alteró RLS, matriz de roles, columnas visibles, permisos de costos o seguridad de recuperación de comprobantes. [Resultado CI](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931).


### Verificación de autorización y recuperación CI #319

CI #319 aprobó las matrices de roles/RLS y los 13 recorridos de UI Supabase. Nueve recorridos de compatibilidad cubrieron Chromium, Firefox y WebKit con cuentas ficticias independientes. La recuperación después de perder la respuesta de una venta consultó el comprobante con el actor original y comprobó un único ticket. Los flujos de escritura (caja, venta, compra, servicio y devolución/cancelación) aprobaron sin cambiar las políticas ni exponer costos al vendedor. Los 17 escaneos axe y pruebas de carga usaron datos ficticios. No se utilizaron datos comerciales reales ni service_role en el navegador. Evidencia: [CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374).

## Cortes de reportes del cuarto incremento

La creación y lectura de cortes exige cuenta activa de propietario o administrador. Cada corte pertenece al usuario autenticado. Un administrador distinto no puede leerlo ni eliminarlo. La liberación permite eliminar el corte propio aunque la cuenta se haya desactivado. Las tablas privadas no tienen permisos directos para clientes. La selección de fuentes y filtros está fijada en el servidor. El vendedor conserva la denegación de exportaciones administrativas y de comprobantes administrativos.
La migración 046 programa la limpieza desde PostgreSQL. La función de mantenimiento es privada y no concede ejecución a `anon` ni `authenticated`. La limpieza solo elimina cortes caducados y sus filas asociadas.
