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


## Fase 5.3.2.1 — agregaciones e historial

- La RPC `rpc_financial_summary(date,date)` queda disponible únicamente para propietario y administrador mediante verificación de rol en PostgreSQL; vendedor no puede usarla por PostgREST.
- Los reportes presentan agregados calculados en la base de datos sobre el periodo America/Mexico_City. No consultan costos en el navegador del vendedor.
- Las vistas de ingresos/gastos y sesiones usan paginación con conteo bajo las políticas RLS existentes. La tabla de movimientos financieros y sus correcciones solo se presenta en pantallas administrativas.
- La impresión del corte usa el snapshot persistido (responsable, fecha, fondo, entradas/salidas, esperado, contado y diferencia); la actividad asociada se excluye del comprobante impreso y no modifica el corte.
