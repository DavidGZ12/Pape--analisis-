# Carga 5.3.4

El job `database` ejecuta `supabase/tests/load_534.sql` con 1,000, 10,000, 50,000 y 100,000 ventas ficticias, una partida de 15 MXN por venta y fechas distribuidas en catorce días. Cada escala comienza y termina en una transacción con rollback. El origen es PostgreSQL 17 aislado de CI, con timeout de sentencia de 90 segundos.

El script concilia IDs únicos y suma de importes. Registra bytes JSON, EXPLAIN ANALYZE con buffers y p50/p95/p99 del exportador SQL. Las escalas pequeñas toman 16 muestras; las grandes toman dos observaciones exploratorias. Estos percentiles pequeños no permiten inferir colas reales. Los logs del PR registran las escalas completadas y sus mediciones.

El ejercicio mide consultas secuenciales. La suite previa de Auth/PostgREST/RPC y concurrencia sigue verificando reintentos, reversas, stock y consistencia de exportación. Queda pendiente ejecutar una mezcla concurrente con tasas definidas por tipo de operación y monitoreo de memoria por proceso. La capacidad de un despliegue requiere su propia medición.
