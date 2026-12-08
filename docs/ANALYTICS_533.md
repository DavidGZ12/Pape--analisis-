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
