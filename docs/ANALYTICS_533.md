# Fase 5.3.3 — Diccionario inicial de analítica comercial

Fecha efectiva: venta = sales.created_at, devolución = returns.created_at, cancelación = sales.cancelled_at, en America/Mexico_City. Agregación por partidas sin paginación previa; montos se devuelven como texto decimal. Se incluyen reversas de ventas originadas fuera del periodo.

| Indicador | Fórmula / fuente |
|---|---|
| Ventas brutas | Suma de sale_items.line_total al registrar ventas; después de descuentos de partida |
| Cancelaciones | Saldo de partidas canceladas menos devoluciones previas |
| Devoluciones | Suma de return_items.refund_amount por fecha de retorno |
| Ventas netas | Brutas − cancelaciones − devoluciones |
| Unidades netas | Cantidad vendida menos unidades devueltas/canceladas |
| Ticket promedio neto | Ventas netas / ventas registradas dentro del intervalo; no disponible sin ventas |
| Costo directo | Snapshot quantity × unit_cost; revierte solo mercancía restituida |
| Utilidad bruta | Ventas netas − costo directo; no disponible si hay eventos de servicios con costo desconocido |
| Rankings | Top 20 mercancía con movimiento por neto, unidades y utilidad; desempate UUID |
| Comparación | Intervalo anterior de igual número de días; variación no disponible si base <= 0 |

SKU exacto, tipo, pago y fechas son filtros remotos. Categoría actual, no histórica. Servicios carecen de SKU histórico en partidas y no se incluyen en rankings de mercancía. El gráfico omite intervalos sin eventos; Number se usa para representar la gráfica, no para calcular dinero. Los reportes financieros generales permanecen separados sin filtros de SKU.

Pendientes: dashboard ejecutivo integral, filtros restantes, ABC, cobertura y rotación, inventario, proyecciones, Insights, exportaciones, pruebas E2E, EXPLAIN y optimización. No se declara cierre.


## Filtros adicionales e inteligencia de inventario

La RPC comercial v2 filtra categoría exacta, producto, proveedor y vendedor por UUID, y estado actual del ticket. Se usa la categoría y el proveedor actuales del catálogo. Los CSV incluyen filtros y conservan importes decimales en las columnas de series y rankings. El texto pasa por el escape de fórmulas.

La vista de inventario usa productos activos y movimientos físicos de venta por fecha efectiva. ABC se calcula por unidades brutas de salida, con Pareto acumulado y umbrales configurables (80 y 95 por defecto). Orden numérico descendente con desempate por UUID. Cobertura en días = existencia actual × días del periodo ÷ unidades brutas de salida. Sin salidas no hay estimación. Capital inmovilizado = stock actual × costo promedio actual para productos sin movimientos. Reposición sugerida en unidades = máximo de cero y mínimo menos stock. No se estima rotación financiera con existencias puntuales. ABC por ingresos/utilidad y gráfica Pareto siguen pendientes.

### ABC por contribución efectiva (024)

La pantalla usa la RPC v2. Unidades netas = unidades de venta menos las unidades efectivamente revertidas. Ingreso neto = importe histórico de la partida menos reembolsos efectivos. Utilidad bruta = ingreso neto menos costo directo histórico neto. Los importes y las cantidades se agregan por fecha de evento en America/Mexico_City. La cobertura mantiene la demanda bruta física como denominador. El Pareto suma únicamente contribuciones positivas sobre todos los productos activos antes de paginar. La gráfica muestra la página visible. Empates se ordenan por UUID. Cada umbral se aplica al acumulado previo a incorporar el producto. Pérdidas y aportes cero se reportan aparte. El margen se calcula solo con ingreso neto positivo.

### Metas mensuales (025)

La meta vigente corresponde a la última revisión registrada del mes. El seguimiento usa ventas netas, utilidad administrativa y margen neto del resumen financiero mensual de Ciudad de México. El mes actual se corta a la fecha de consulta; los meses futuros carecen de resultado real. Cuando Supabase no informa el costo histórico, los resultados derivados permanecen no disponibles. Los escenarios conservan supuestos independientes.

Las descargas de metas y proyecciones salen de una ruta de servidor autenticada. Metas recorre las revisiones persistidas por identificador descendente y usa el mes seleccionado. Proyecciones exporta resultados simulados y no escribe en Supabase.

La simulación aplica variaciones manuales de volumen, precio y costo unitario. Recuperación simple estimada = inversión inicial atribuible / flujo mensual atribuible positivo. Ambos importes proceden de los supuestos del usuario. Insights de inventario evalúa las filas de la página con el margen objetivo indicado, pérdidas, capital inmovilizado, cobertura mayor a 90 días y reposición al mínimo.

### Totales comerciales v3 (026)

Ventas acumuladas = suma de ventas netas por intervalo desde el inicio del rango. Ranking por vendedor = ingreso neto por responsable del ticket original, incluidas sus reversas. Utilidad por categoría = ingreso neto menos costo directo histórico; si cualquier evento de la categoría tiene costo desconocido, utilidad y margen permanecen vacíos. El margen requiere ingreso neto positivo. No se atribuyen gastos operativos a categorías.

Rotación financiera por SKU = costo directo neto de mercancía del periodo / promedio del stock valorizado al cierre de cada día local. Se exige una observación al inicio del periodo y cierres con costo conocido. Las observaciones comienzan con 027. Reposición proyectada = máximo de cero y salidas brutas promedio diarias × plazo + stock de seguridad − stock actual. Plazo y stock de seguridad son supuestos ingresados para la consulta.

Rentabilidad de servicios agrupa la descripción del ticket. Los abonos por devolución reducen ingreso; los costos de servicios ya prestados se conservan. El resultado por servicio queda sin utilidad si el costo de algún evento es desconocido. El flujo neto por método conserva la fecha efectiva e incluye ventas, compras, correcciones de gastos, inversiones y movimientos de capital según el resumen administrativo.

Pérdida registrada por merma o daño = valor absoluto de cantidad × costo unitario histórico del movimiento, si existe. En servicios nuevos se agrupa por identificador persistente; los legados se agrupan por descripción y se identifican como tales. El costo y el precio permanecen en la partida original.

Abastecimiento por proveedor: demanda diaria = unidades netas del SKU / días del periodo. Punto de reposición = demanda diaria × plazo persistido + stock de seguridad. Compra sugerida y excedente son diferencias positivas en sentidos opuestos frente al punto de reposición. Riesgo proyectado compara demanda durante el plazo con existencia actual. La estimación requiere demanda positiva y parámetros persistidos; no contempla tránsito ni crea órdenes.

Serie de flujo (033): entradas = suma de importes positivos; salidas = valor absoluto de importes negativos; saldo = entradas menos salidas. Los periodos usan fecha efectiva local. Capital aportado y retirado se separa por intervalo. El avance es resultado dividido entre meta positiva; la brecha monetaria es resultado menos meta, y el margen se expresa en puntos porcentuales.

Insight de proveedor: la última compra recibida de cada combinación producto/proveedor se compara con su compra previa. Se pondera el costo unitario por unidades dentro de cada compra. Impacto de comparación = diferencia de costo por unidades de la última compra. No estima un cambio general de precios ni crea pedidos.

### Medición reproducible en CI

El fixture de analítica ejecuta `EXPLAIN (ANALYZE, BUFFERS)` con 1,001 ventas del mismo SKU, cierres de inventario históricos sintéticos y ventas y compras de prueba. Ejecuta como propietario para medir las mismas RPC que consume la aplicación. La salida de las RPC informa latencia y buffers agregados. Las búsquedas directas de cierre y partidas muestran el plan de cada nodo. Los resultados dependen de la distribución del fixture y del caché del runner.

Las alertas de inventario (038) evalúan todos los productos activos antes de paginar. Alta demanda usa el percentil 90 de unidades netas entre SKU con demanda positiva. Para cada pareja producto/proveedor se toma la revisión vigente de plazo y seguridad. Cobertura, faltante, excedente y compra sugerida se marcan como estimaciones. El exceso se mide frente al punto de reposición y requiere demanda neta positiva. Las recomendaciones consideran existencias observadas en la consulta y excluyen mercancía en tránsito.

| Consulta | Ejecución (ms) | Bloques compartidos en caché |
|---|---:|---:|
| Cierre histórico por SKU | 0.377 | 41 |
| Analítica comercial y rentabilidad agrupada | 6.211 | 123 |
| ABC/Pareto con primer lote | 5.319 | 127 |
| Historial de movimientos por SKU | 2.372 | 2,056 |
| Serie financiera y métodos | 3.250 | 53 |
| Insights de proveedor | 2.183 | 64 |
| Exportación de partidas de venta, 500 filas | 234.263 | 9,085 |

Medición reproducible de referencia del [job database de CI #247](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49015944972/job/150765970129). El cierre utilizó `products_sku_key` e `inventory_valuation_product_time`; la exportación recorrió `sales` y accedió a las partidas por `plb_analytics_sale_items_sale`. El plan de partidas muestra el costo de RLS en el fixture. La distribución concentrada en un SKU limita su extrapolación a catálogos amplios. El job actual también mide las alertas globales de inventario.

### Consistencia de descargas (039–040)

Cada conjunto extenso se obtiene desde una sola sentencia PostgreSQL MVCC. Next.js transmite ese resultado fijo en bloques de hasta 500 filas con protección CSV. Los límites dependen de memoria, tamaño de respuesta de PostgREST y tiempo de consulta. Rentabilidad completa por producto utiliza venta original, devolución y cancelación efectiva, con orden SKU/ID e importes numéricos.

### Planes de exportación con el fixture ampliado

[Corrida de referencia #261, job database](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49188491845/job/151317789420). El conjunto agrega 1,051 SKU en dos categorías y dos proveedores, 2,102 partidas de compra, ocho días históricos con servicios con y sin costo, y 26 SKU adicionales con ventas en el día de la prueba. La venta de gran volumen incluye devolución parcial y cancelación efectiva. La integración también cubre cortes y movimientos financieros ficticios.

| Consulta | Planificación ms | Ejecución ms | Bloques compartidos en caché |
|---|---:|---:|---:|
| Cierre histórico por SKU | 0.067 | 0.331 | 41 |
| Historial de movimientos | 0.046 | 1.767 | 2,056 |
| Flujo financiero | 0.009 | 2.382 | 53 |
| Partidas, consulta de referencia con 500 filas | 0.148 | 137.324 | 9,085 |
| Partidas, snapshot completo | 0.012 | 144.552 | 9,270 |
| ABC y Pareto, snapshot completo | 0.022 | 22.298 | 155 |
| Rentabilidad completa por producto | 0.029 | 4.403 | 212 |
| Resumen ejecutivo en nueve días | 0.011 | 3.338 | 201 |
| Insights de proveedores, snapshot completo | 0.010 | 206.031 | 5,317 |
| Insights de inventario, snapshot completo | 0.031 | 33.350 | 157 |

El plan directo de partidas usa el índice `plb_analytics_sale_items_sale` para las búsquedas por venta. El cierre utiliza `products_sku_key` e `inventory_valuation_product_time`. El plan de las RPC muestra costos agregados. El lote anterior de 162.018 ms y el snapshot completo se midieron sobre conjuntos y corridas diferentes. Estas mediciones describen PostgreSQL aislado con datos ficticios y caché caliente.

### Capacidad operativa de exportación

PostgreSQL materializa un conjunto MVCC y PostgREST devuelve un JSON escalar. Next.js conserva ese resultado y emite fragmentos CSV de 500 filas. El tamaño del lote controla la codificación del CSV. El pico de memoria incluye el resultado PostgreSQL, su representación JSON y las filas validadas en Next.js. Capacidad y tiempo dependen del ancho de fila, concurrencia, límites de respuesta y timeout de la instalación. Filtrar por fecha, SKU o categoría reduce el conjunto. No existe un máximo universal de filas comprobado para un entorno hospedado.

La prueba de 1,051 gastos registra los bytes del CSV y exige menos de 1 MiB con ese fixture. Esa aserción detecta un crecimiento accidental en el formato. Los conjuntos de compras, ventas, devoluciones, cancelaciones e inventario cuentan con pruebas de volumen en PostgreSQL. Planeación, comparativos y alertas agregadas se prueban con el volumen natural de sus resultados, incluidas tres proyecciones y una revisión de meta. Se comprueban errores 400 de filtros y 404 cuando la selección queda vacía. La optimización profunda queda en 5.3.4.
