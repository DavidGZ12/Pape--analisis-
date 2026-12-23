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

### PostgreSQL en CI #289

| Partidas ficticias | Muestras | Materializado p50 | JSON | Plan materializado, toma única | Plan sin agregación JSON, toma única |
|---:|---:|---:|---:|---:|---:|
| 1,000 | 16 | 128 ms | 405,000 B | 127 ms | 113 ms |
| 10,000 | 16 | 1,248 ms | 4,050,000 B | 1,158 ms | 1,106 ms |
| 50,000 | 2 | 6,105 ms | 20,250,000 B | 6,197 ms | 5,610 ms |
| 100,000 | 2 | 11,996 ms | 40,500,000 B | 12,132 ms | 11,148 ms |

Las cuatro escalas conciliaron filas, IDs únicos e importes. A 100k, el plan materializado registró 1,002,723 hits compartidos y 1,618/1,622 bloques temporales leídos/escritos frente a 1,002,556 hits y 1,606/1,610 en la consulta de filas. El plan alternativo se ejecutó después del materializado y pudo beneficiarse de buffers calientes. Aún requiere un cursor con transacción de solo lectura, autorización propia de la sesión y liberación al cancelar. La prueba termina en PostgreSQL antes de serializar o transferir las filas. Dos muestras a 50k y 100k delimitan alcance y tamaño sin caracterizar percentiles de estrés. [Planes y registros SQL](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601/job/152512238796).

### Carga mixta ejecutada, CI #287

216 ventas distintas de prueba, cada una con un reintento concurrente usando la misma clave, devolución parcial y cancelación del resto. El guion verificó stock final y diferencia de caja cero. Usa una cuenta administrativa de laboratorio y un SKU compartido para concentrar la concurrencia en el mismo producto.

| Usuarios virtuales | Muestras por operación | Venta p50/p95/p99 (ms) | Exportación p50/p95/p99 (ms) | RSS pico generador |
|---:|---:|---|---|---:|
| 1 | 6 | 6 / — / — | 62 / — / — | 100 MB |
| 5 | 30 | 14 / 21 / — | 214 / 367 / — | 107 MB |
| 10 | 60 | 46 / 109 / — | 377 / 530 / — | 134 MB |
| 20 | 120 | 72 / 461 / 570 | 415 / 831 / 1,087 | 148 MB |

Sin errores de aplicación en el escenario. El RSS corresponde al proceso Node generador. Queda por medir memoria y bloqueos por servicio, cancelación del lado de la red y cuentas virtuales independientes. [Muestras y operaciones](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842).

## Tercer incremento

La carga compartida de 216 ventas se conserva. La segunda ejecución usa 20 identidades ficticias independientes y escala 1, 5, 10 y 20 cajas, con seis iteraciones por usuario activo. Compra, venta y reversas alternan tres SKU. Cada vuelta cobra también un servicio en efectivo. Se comprueban claves reutilizadas, existencias finales, importe neto de servicios, responsable y diferencia de cada corte. El muestreo de bloqueos usa el estado visible en pg_stat_activity y puede omitir esperas breves.

Las exportaciones usan 1k, 10k, 50k y 100k partidas, con una fecha ficticia propia por escala y UUID únicos. El laboratorio verifica IDs y suma en PostgREST y Next.js cuando se obtiene la respuesta completa y compara bytes entre Chromium y Next.js. Los tiempos de primer byte se miden desde la solicitud completa de cada capa. Los resultados son del entorno aislado y se adjuntan a la ejecución de CI.


### Ejecución CI #300

El escenario mixto con sesiones ficticias independientes completó las escalas configuradas de 1, 5, 10 y 20 usuarios virtuales y la conciliación de ventas, compras, devoluciones, servicios, existencias y caja. La prueba heredada de 216 ventas se conserva. Las exportaciones probaron la consistencia materializada, PostgREST, Next.js, Chromium, interrupciones y tamaños hasta 100,000 filas cuando cada capa pudo completar la respuesta. En este runner los recorridos de 50,000 y 100,000 filas a través de PostgREST/Next.js/navegador alcanzaron límites de respuesta o memoria, por lo que solo la carga SQL progresiva llega a 100,000 de manera completa. Los límites y las mediciones están en el [artefacto de CI #300](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49636363319/artifacts/16927496686). El estrés de laboratorio no certifica capacidad de producción.


### CI #301

El job completó el escenario de carga, exportación por capas y comparación de producción. Los criterios de consulta, conciliación y abortado siguen sujetos a los límites de volumen documentados para este runner. Los resultados se adjuntaron a [CI #301](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49641761719/artifacts/16929205751). El job de integración no quedó aprobado por fallos separados de interfaz y compatibilidad que se corrigen en el incremento siguiente.


### Resultados progresivos CI #309

El job `database` aprobó los fixtures PostgreSQL ficticios. La consulta instrumentada registró 1,000 filas/16 muestras, p50 234.170 ms, p95 239.328 ms, p99 245.489 ms, 405,000 bytes JSON; 10,000/16, 2,242.165/2,474.474/2,494.608 ms, 4,050,000 bytes; 50,000/2, 10,789.800/11,211.936/11,249.459 ms, 20,250,000 bytes; 100,000/2, 20,911.127/21,121.941/21,140.680 ms, 40,500,000 bytes. Las muestras de 50,000 y 100,000 son dos observaciones y sus percentiles son descriptivos, no representativos de estrés.

Las exportaciones integrales por PostgREST, Next.js y navegador devolvieron 200 para 1,000, 10,000 y 50,000 filas. Para 100,000, PostgREST devolvió 500 y las capas Next.js/navegador 502, por límite del entorno. A 1,000 filas, las pruebas cancelaron la consulta y transferencia y detectaron respuesta parcial de 72,814 bytes. Los resultados se registran en los logs del [CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065). La medición de pico de memoria de cada capa no quedó instrumentada. El job mixto de carga concurrente terminó aprobado. Estos resultados no certifican capacidad de producción.


### Repetición de carga y exportaciones CI #315

En SQL PostgreSQL, el fixture de 1,000 filas tuvo 16 muestras, p50/p95/p99 145.896/151.636/154.906 ms y 405,000 bytes JSON. Con 10,000 filas/16 muestras, 1,377.987/1,562.030/1,578.520 ms y 4,050,000 bytes. Con 50,000 filas/2 muestras, 6,378.474/6,683.265/6,710.358 ms y 20,250,000 bytes. Con 100,000 filas/2 muestras, 12,420.656/12,643.333/12,663.127 ms y 40,500,000 bytes. Los percentiles con dos muestras son solo descriptivos.

En recorrido PostgREST→Next.js→navegador, 1,000 y 10,000 filas devolvieron 200. En esta corrida, 50,000 y 100,000 devolvieron 500 desde PostgREST y 502 en Next.js/navegador, en contraste con algunas corridas previas que completaron 50,000. El límite depende del runner y la respuesta por capa, no se certifica capacidad de producción. A 1,000 filas las interrupciones de consulta/transferencia se detectaron, con 63,050 bytes parciales. El job mixto de carga completó; los rechazos por inventario insuficiente son restricciones esperadas de negocio y no errores del job. Ver [CI #315](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931).


### CI #319 — repetición SQL, exportaciones y concurrencia

El fixture transaccional de PostgreSQL llegó a 100,000 filas. La consulta tuvo: 1,000 filas/16 muestras p50/p95/p99 144.939/147.318/147.741 ms, 405,000 bytes JSON; 10,000/16 1,323.061/1,504.511/1,508.541 ms, 4,050,000 bytes; 50,000/2 6,230.022/6,548.527/6,576.838 ms, 20,250,000 bytes; 100,000/2 12,041.643/12,260.928/12,280.420 ms, 40,500,000 bytes. Dos observaciones a 50k/100k no dan percentiles representativos.

\`EXPLAIN ANALYZE\` a 100,000 partidas observó un escaneo secuencial en \`sale_items\` (~7,103 ms), búsquedas indexadas a \`sales_pkey\` en 100,005 ciclos, unas 1,002,556 páginas compartidas en el plan completo y uso temporal de 1,606 páginas leídas/1,610 escritas. No se añadió índice sin comparación controlada que acredite beneficio.

Las exportaciones por capas devolvieron 200 para 1,000 y 10,000 filas, y 500/502 para PostgREST/Next.js/navegador en 50,000 y 100,000. La interrupción de 1,000 filas fue detectada y registró 72,828 bytes parciales. La exportación concurrente de 1,051 filas se mantuvo estable al insertar, corregir y cancelar durante el corte. Carga heredada: 216 ventas revertidas conciliadas. Escenario con sesiones independientes: 216 tickets revertidos, 216 cobros de servicios y cierres de caja conciliados. Estas pruebas no certifican capacidad de producción. [CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374), comparación y evidencia visual en artefactos [rendimiento](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374/artifacts/16947004503) y [visual](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374/artifacts/16949185054).

## Cuarto incremento — aceptación de exportación

La prueba obligatoria `export_final_534.mjs` exige HTTP 200, orden estricto e identificadores únicos, número de filas e importe exacto en 1,000, 10,000, 50,000 y 100,000 registros ficticios. Ejecuta dos descargas HTTP y una de navegador por escala. La respuesta del RPC materializado anterior es diagnóstica y se registra por separado. Comprueba interrupción antes de recibir datos, aborto durante lectura y desconexión del socket. Espera liberación de cortes y registra conexiones y estados. Una excepción falla el job. Los datos de medición se guardan en `lab534/export-final.json` como artefacto.

El proceso requiere el Supabase local efímero del job. Los límites son 150,000 filas por corte, dos cortes por usuario y diez globales, con caducidad de 15 minutos. La limpieza se ejecuta al liberar y al crear un corte. Si un proceso termina abruptamente, los cortes vencidos se eliminan en la siguiente creación. Queda pendiente verificar el límite real y el diagnóstico en CI.

### Evidencia CI #322

[CI #322](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50123300551) · [Mediciones completas](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50123300551/artifacts/17150415253). El job de integración falló en una compra WebKit. La matriz de exportación terminó correctamente. Cada escala incluye dos solicitudes HTTP y una de Chromium. Las medianas mezclan ambos recorridos y son descriptivas.

| Filas | Bytes CSV | TTFB mediana / RIQ ms | Total mediana / RIQ ms | RPC anterior |
|---|---:|---:|---:|---|
| 1000 | 199156 | 212.2 / 88.7 | 232.2 / 102.0 | Sin medición |
| 10000 | 1990156 | 204.1 / 32.0 | 460.2 / 29.1 | Sin medición |
| 50000 | 9950156 | 967.5 / 175.8 | 2177.6 / 183.9 | 500 |
| 100000 | 19900156 | 2038.0 / 116.9 | 4046.9 / 241.2 | 500 |

El RPC anterior devolvió HTTP 500 con SQLSTATE 57014 y mensaje de cancelación por statement timeout en 50k y 100k, cerca de 8 s. En CI #321 el mismo RPC completó 50k y falló a 100k. La evidencia identifica el timeout de la sentencia en esas corridas. No demuestra agotamiento de memoria ni explica por sí sola el origen de todos los 502 históricos.

Memoria observada durante la descarga de navegador de 100k, en MiB. PostgreSQL y PostgREST se miden por cgroup o Docker, Next y Chromium mediante RSS de sus árboles. Los valores pueden incluir caché y páginas compartidas.

| Capa | Inicial | Pico | Incremento | Después | Muestras |
|---|---:|---:|---:|---:|---:|
| postgresql | 1187.19 | 1356.06 | 168.87 | 1333.95 | 40 |
| postgrest | 45.86 | 49.60 | 3.74 | 45.93 | 40 |
| next | 209.47 | 210.09 | 0.61 | 209.55 | 40 |
| browser | 1989.88 | 2087.40 | 97.53 | 2060.80 | 40 |

Intervalo máximo observado en esta muestra 119.8 ms. La prueba verificó identificadores ordenados, importes y liberación de cortes después de abortar y desconectar.

### Validación CI #323

[CI #323](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830) · [Artefacto de exportación](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830/artifacts/17150272067). Tres muestras por escala, dos HTTP y una de navegador. RIQ indica rango intercuartílico.

| Filas | Bytes | TTFB mediana / RIQ ms | Total mediana / RIQ ms |
|---|---:|---:|---:|
| 1000 | 199156 | 76.5 / 57.6 | 91.0 / 68.8 |
| 10000 | 1990156 | 152.2 / 10.4 | 329.8 / 18.7 |
| 50000 | 9950156 | 637.0 / 11.3 | 1452.9 / 36.0 |
| 100000 | 19900156 | 1288.5 / 9.6 | 2865.0 / 71.0 |

El RPC materializado anterior devolvió 500, SQLSTATE 57014 por statement timeout, en ambas escalas grandes alrededor de 8 s. El nuevo corte completó 100k con conciliación y sin cortes abandonados. En la prueba de aborto previo, aborto durante transferencia y desconexión se verificó liberación. Conexiones y estados se registraron antes y después en el artefacto.

Memoria durante la muestra de navegador de 100k, en MiB. El muestreo nominal es de 100 ms y el intervalo máximo observado fue 112.6 ms. Los picos son observados.

| Capa | Inicial | Pico | Incremento | Después |
|---|---:|---:|---:|---:|
| postgresql | 1311.51 | 1479.88 | 168.37 | 1474.77 |
| postgrest | 69.67 | 71.63 | 1.96 | 69.54 |
| next | 212.71 | 217.30 | 4.59 | 217.30 |
| browser | 1967.28 | 2040.71 | 73.43 | 2040.45 |
