# Matriz de permisos de base de datos

Esta matriz describe las políticas y RPC que están implementadas en las migraciones 001–006 y verificadas por el job PostgreSQL 17. No implica que la interfaz esté conectada a Supabase: la aplicación sigue en DEMO LOCAL.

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

La validación previa con PostgreSQL usa un shim de auth.uid(). El nuevo job de integración local está preparado para probar GoTrue/JWT y PostgREST reales; consulta la sección Fase 5.2 en PROJECT_STATUS.md para el último run verificado. El stack local no representa una instancia hospedada ni habilita datos comerciales.
