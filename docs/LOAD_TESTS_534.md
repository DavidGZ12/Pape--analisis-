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
