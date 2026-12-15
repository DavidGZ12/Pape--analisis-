# Carga 5.3.4

El job `database` ejecuta `supabase/tests/load_534.sql` con 1,000, 10,000, 50,000 y 100,000 ventas ficticias, una partida de 15 MXN por venta y fechas distribuidas en catorce días. Cada escala comienza y termina en una transacción con rollback. El origen es PostgreSQL 17 aislado de CI, con timeout de sentencia de 90 segundos.

El script concilia IDs únicos y suma de importes. Registra bytes JSON, EXPLAIN ANALYZE con buffers y p50/p95/p99 del exportador SQL. Las escalas pequeñas toman 16 muestras; las grandes toman dos observaciones exploratorias. Estos percentiles pequeños no permiten inferir colas reales. Los logs del PR registran las escalas completadas y sus mediciones.

El ejercicio mide consultas secuenciales. La suite previa de Auth/PostgREST/RPC y concurrencia sigue verificando reintentos, reversas, stock y consistencia de exportación. Queda pendiente ejecutar una mezcla concurrente con tasas definidas por tipo de operación y monitoreo de memoria por proceso. La capacidad de un despliegue requiere su propia medición.

## Medición de referencia ejecutada

[CI #274, job database](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49475493835/job/152305971637) concilió las cuatro escalas. Tiempos en ms, bytes de JSON en la respuesta SQL.

| Filas ficticias | Muestras | Bytes | p50 | p95 | p99 |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 16 | 405,000 | 128 | 131 | 132 |
| 10,000 | 16 | 4,050,000 | 1,240 | 1,316 | 1,325 |
| 50,000 | 2 | 20,250,000 | 6,076 | 6,232 | 6,246 |
| 100,000 | 2 | 40,500,000 | 11,828 | 11,985 | 11,999 |

El volumen de 100,000 filas evidencia que el tamaño de la representación JSON crece con el conjunto. Rebanar el CSV en Next.js contiene el tamaño de cada bloque, pero no reduce la materialización en PostgreSQL y PostgREST. Un cursor transaccional de solo lectura conservaría la visión de datos si la infraestructura permitiera una conexión fijada durante toda la descarga. Un snapshot temporal podría permitir reintentos, con controles de propietario, TTL y limpieza. Antes de adoptar cualquiera, se requiere una prueba comparativa de memoria y concurrencia de extremo a extremo.

## Segundo incremento — carga mixta y exportaciones

El script de integración usa el mismo actor administrativo ficticio y un SKU exclusivo para evaluar contención deliberada con 1, 5, 10 y 20 usuarios virtuales. Cada usuario opera seis ciclos por etapa. Incluye compra, venta, reenvío idempotente simultáneo, devolución parcial, cancelación, búsqueda, historial, reporte y exportación. Verifica IDs, conteo de ventas revertidas, stock y diferencia de caja. Registra RSS muestreado del proceso generador, latencias y errores. Los percentiles p95 y p99 se omiten cuando faltan 20 y 100 muestras respectivamente. Esta carga representa concurrencia de solicitudes sobre un actor, no veinte sesiones independientes.

CI #277 concilió 1k, 10k, 50k y 100k con p50 SQL de 379, 3,645, 17,620 y 34,714 ms respectivamente. A 100k se materializaron 40,500,000 bytes. [Plan y muestras CI #277](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49476076819/job/152307865928)

El laboratorio agrega el plan de ejecución de un conjunto ordenado candidato a cursor contra la misma vista autorizada. Mide la ejecución SQL del conjunto y permite compararla con la agregación JSON, sin atribuir al cursor hipotético costos de transmisión, protección CSV o memoria. Captura por separado encabezados, primer bloque, duración y bytes del CSV en Chromium para 1,055 SKU ficticios. La alternativa exige una conexión PostgreSQL fijada y una transacción de solo lectura con aislamiento suficiente, autenticación por usuario, interrupción y rollback. La comparación por proceso de PostgreSQL, PostgREST, Next.js y navegador a 10k, 50k y 100k sigue pendiente. El CSV productivo conserva el snapshot materializado aprobado.
