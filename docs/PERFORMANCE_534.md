# Rendimiento 5.3.4

Línea base técnica aprobada: `329e970f626916cd142d282dcd0427656fb5fd4d`. Partida documental: `944c9a58184491afee22fdad1aaaf1fad93c7988`. La instrumentación se publica antes de las optimizaciones en `8156df91b353c71651209550a7a15b597d53efb2`. Se ejecuta con Node 22, Supabase local, Chromium y datos ficticios en GitHub Actions. Playwright usa servidor Next.js de desarrollo. El build independiente contabiliza los bytes en disco de `.next/static/chunks`.

## Metodología

- `LAB534` registra tiempo hasta encabezado visible, TTFB, solicitudes observadas y transferencia de JavaScript de cada navegación medida. El fixture reutiliza la sesión para el recorrido.
- La búsqueda mide desde la escritura de SKU hasta su control visible. La confirmación POS mide desde el clic hasta la confirmación del servidor. El CSV mide respuesta completa y bytes. Las cifras incluyen ruido del runner y no representan tráfico de producción.
- Los planes históricos [CI #265](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49189301045/job/151320410312) y [CI #270](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49366382828) conservan el referente SQL de 5.3.3. La prueba de carga nueva registra planes y buffers de sus propios fixtures.
- El PR enlaza resultados con el SHA y los jobs que los generaron.

## Cambios evaluados

El POS obtiene servicios en paralelo, omite proveedores y solicita los detalles de sus últimos diez tickets en un lote autorizado. Con diez tickets, la ruta pasa de diez RPC de detalle a una. El catálogo calcula el orden y las claves de búsqueda cuando cambia el conjunto y renderiza hasta treinta productos por página. Precios, existencias y saldos siguen consultándose en servidor. Los importes y reglas de idempotencia siguen a cargo de las operaciones aprobadas.

La exportación conserva una lectura materializada y libera la referencia al conjunto al finalizar o cancelar el flujo. El tamaño JSON observado aproxima el volumen serializado; el pico de memoria de PostgreSQL, PostgREST y Next.js sigue pendiente de cuantificación por proceso.

## Alcance de las cifras

LCP, INP y CLS requieren un protocolo de build servido, repeticiones y navegación comparable. Los tiempos de esta suite de desarrollo no certifican Core Web Vitals. La separación diferida de gráficas y la carga de imágenes siguen sujetas a un comparativo reproducible de paquetes.

## Comparación inicial de laboratorio

Mediciones individuales del mismo recorrido Chromium/Next.js dev en [CI #272, línea base](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49475162761/job/152304848393) y [CI #273, POS optimizado](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49475285134/job/152305267497). Se registraron antes y después del cambio POS. La regresión de CSV en esas dos corridas cruzó la medianoche de Ciudad de México. La corrección posterior usa un rango que abarca ambos días.

| Indicador | Línea base | Primer cambio POS |
|---|---:|---:|
| POS hasta encabezado visible | 1,220 ms | 1,084 ms |
| TTFB del POS | 955 ms | 784 ms |
| Solicitudes desde el navegador para POS | 24 | 24 |
| Transferencia JS del POS | 21,147 B | 21,905 B |
| Reportes hasta encabezado visible | 2,612 ms | 2,013 ms |
| Inventario hasta encabezado visible | 2,036 ms | 1,615 ms |
| Búsqueda por SKU a control visible | 86 ms | 85 ms |
| Confirmación POS a acuse visible | 1,040 ms | 476 ms |
| CSV de flujo a cuerpo completo | 1,391 ms | 1,268 ms |

El conteo del navegador excluye las llamadas Supabase servidor a servidor. Una observación por corrida no aísla variaciones de arranque, compilación o carga entre runners, ni atribuye a este cambio las diferencias observadas en reportes.

## Segundo incremento — comparación Next.js servida

El benchmark `@production` ejecuta `next build` y `next start` para el head aprobado y el candidato en el mismo job con el mismo catálogo ficticio y orden fijo referencia-candidato. Seis contextos por build, cada uno con visita del POS con caché de navegador fría, repetición caliente y navegación a reportes. El servidor ya está listo al comenzar ambos recorridos. El servidor de Supabase es el mismo para las dos compilaciones. La instrumentación de red se copia a ambas fuentes antes de compilar y registra solo un marcador por petición del cliente de servidor, sin URLs ni credenciales. El conteo no incluye el middleware de renovación de sesión.

El artefacto contiene muestras, medianas, IQR, bytes de chunks, TTFB, LCP, CLS observado y la mayor interacción de teclado que supera el umbral del observador. Esta última es una aproximación en laboratorio, de alcance más estrecho que INP de campo. Un valor ausente significa que el observador no registró una entrada adecuada. El orden fijo puede afectar cachés del servidor. La comparación de cobro y arranque de proceso frío por separado sigue pendiente.

### Referencia CI #277

La ejecución aprobada anterior midió 1,422 ms hasta encabezado POS, 950 ms de TTFB, 366 ms de búsqueda, 350 ms hasta el acuse de venta, 24 solicitudes visibles y 21,900 bytes JS transferidos para la navegación al POS. El build tenía 2,116,159 bytes en chunks. Son observaciones individuales en modo de desarrollo, separadas del benchmark servido. [Job de integración](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49476076819/job/152307865841)

La migración 042 filtra y cuenta en PostgreSQL por nombre/SKU, categoría y favorito antes de limitar a 30 filas. El orden incluye favorito, nombre, SKU e ID. El navegador usa una espera de 220 ms, cancela solicitudes desplazadas y expone reintento al fallar o alcanzar 10 segundos. Se conserva el carrito y su estimación decimal. Los módulos de gráficas se dividen en chunks cargados desde sus rutas y las imágenes del POS se solicitan con carga diferida nativa.

El [job PostgreSQL #289](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601/job/152512238796) confirmó concordancia de filas, IDs e importes entre 1,000 y 100,000 partidas. La comparación con una consulta de filas sobre la misma visión y sin agregado JSON se registra en [LOAD_TESTS_534.md](LOAD_TESTS_534.md). La diferencia entre ejecuciones con runners distintos de #277 y #289 se conserva como variación de laboratorio.

### Primera comparación servida, CI #287

Mediana / IQR en ms, salvo las filas de bytes y conteos. Cada celda temporal tiene seis observaciones. Referencia `0c555c69`, candidato `2884fcb`.

| Métrica | Referencia fría | Candidato frío | Referencia caliente | Candidato caliente |
|---|---:|---:|---:|---:|
| Encabezado POS | 492 / 54 | 503 / 33 | 494 / 29 | 433 / 9 |
| Búsqueda POS | 81 / 7 | 378 / 4 | 69 / 5 | 367 / 8 |
| Navegación a reportes | 268 / 15 | 203 / 10 | 189 / 9 | 221 / 13 |
| TTFB | 38 / 10 | 39 / 9 | 50 / 7 | 48 / 13 |
| LCP | 460 / 23 | 468 / 34 | 418 / 7 | 394 / 18 |
| CLS acumulado observado | 0.002 | 0.002 | 0 | 0 |
| Interacción controlada | 28 / 8 | 32 / 12 | 32 / 0 | 32 / 12 |
| JS transferido | 148,824 B | 194,643 B | 0 B | 0 B |
| Solicitudes iniciales visibles | 44 | 46 | 48 | 49 |

La espera de búsqueda configurada es de 220 ms en el candidato. La línea base filtra en memoria solo los productos ya cargados y por eso da una referencia de latencia que no cubre el universo completo. La navegación caliente y el JavaScript transferido empeoraron en esta comparación. Los chunks completos ocupaban 2,116,159 B en la referencia y 2,134,580 B en el candidato. El cliente de servidor registró 262 y 299 llamadas totales en el guion completo respectivamente. Next informó 107 y 108 ms hasta estar listo, una observación por proceso. El CSV de 1,055 artículos filtrados tuvo 97,120 B en cada ejecución. [Muestras y resumen](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842).

## Tercer incremento

La referencia apareada es `e6161226` de CI #294. Seis procesos nuevos por compilación miden el tiempo desde la ejecución de Next.js hasta la primera respuesta completa a /mode y la segunda respuesta del mismo proceso. El montaje conserva la caché de disco disponible en el runner. Seis confirmaciones por compilación usan cuentas y flotantes de caja ficticios separados, el mismo SKU y transferencia. La sonda POS informa la espera desde la interacción hasta el inicio de la petición y el tiempo de la petición. Enter salta la espera configurada de 220 ms. El tiempo previo incluye digitación, eventos y despacho.

La identidad se reutiliza solo dentro de una solicitud React cuando el entorno admite su caché. El cálculo exacto con Decimal se solicita al mostrar un carrito con partidas. La consulta compartida de catálogo limita el conjunto transmitido a 30 productos. El costo se consulta por los ID de la página para cuentas administrativas. Las regresiones de JavaScript, solicitudes y búsquedas se evalúan en los artefactos del nuevo CI. La comparación usa el mismo runner y documentación de orden de ejecución. El plan SQL y el perfil comparado de índices de búsqueda quedan pendientes antes de adoptar un índice.

El laboratorio de exportación mide PostgREST, Next.js y Chromium por etapas. Consulta PostgreSQL con EXPLAIN ANALYZE y BUFFERS y compara un cursor de solo lectura en una transacción REPEATABLE READ. El cursor diagnostica trabajo del motor, incluyendo una primera lectura de 500 filas y el avance hasta el final. La exportación de aplicación sigue materializando la vista consistente. Las mediciones de Docker y RSS son muestras observadas del proceso o contenedor, con resolución dependiente de la herramienta. La prueba de interrupción por AbortSignal distingue consulta pendiente y lectura iniciada. Queda pendiente la evidencia de una descarga nativa terminada por desconexión externa bajo carga.


### Corrida CI #300 sobre el head 71239ced

El job de comparación de producción completó ambas compilaciones sobre el mismo runner y los datos ficticios del workflow. La medición incluye seis arranques por build, seis cobros, interacción de búsqueda, LCP, CLS, solicitudes a Supabase y bytes transferidos. El artefacto de la repetición está disponible en [CI #300](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49636363319/artifacts/16927496686). La comparación sigue siendo de laboratorio y no representa usuarios ni infraestructura de producción. El análisis comparativo de paquetes y navegación permanece limitado a las rutas instrumentadas.


### Repetición CI #301

La compilación de referencia y la candidata completaron el recorrido instrumentalizado sobre el runner aislado. El artefacto de comparación corresponde al [head b1cf96d](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49641761719/artifacts/16929205751). Las cifras siguen limitadas a los recorridos y a la infraestructura efímera descritos arriba.


### Comparación pareada CI #309

Se compararon builds de referencia y candidato en el mismo runner, seis muestras por build y condición, con el mismo fixture aislado. La evidencia JSON completa está en el [artefacto de CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937452349). Medianas e IQR de la navegación fría: preparación 454.967/26.978 ms frente a 449.546/13.951 ms; búsqueda 352.928/23.795 frente a 352.103/27.090 ms; navegación a módulo 173.853/24.234 frente a 119.519/45.212 ms; TTFB 30.550/3.350 frente a 25.200/2.200 ms; JavaScript transferido 194,636 frente a 186,004 bytes; LCP 426/10 frente a 418/4 ms; CLS 0.002 frente a 0.002; interacción controlada 24/6 frente a 28/8 ms. La latencia de interacción candidata fue mayor en esta muestra, por lo que no se presenta como mejora general.

En caché caliente, navegación 186.430/18.376 frente a 167.848/19.520 ms, TTFB 37.650/7.200 frente a 45.250/2.425 ms, LCP 382/12 frente a 388/9 ms, búsqueda 347.431/4.478 frente a 348.106/7.424 ms. Los bytes JS transferidos fueron cero en ambos casos por caché. Solicitudes servidor→Supabase del recorrido: 504 frente a 444. Tamaño total de chunks 2,135,145 frente a 2,155,729 bytes. Las métricas no son resultados de producción y el total de chunks no disminuyó.

El POS de laboratorio registró confirmación en 137.979 ms; las seis muestras de confirmación en el probe pareado se encuentran en el artefacto. Se mantienen las limitaciones de runner efímero y rutas instrumentadas. Las seis descargas de 97,129 bytes midieron 98.7–112.5 ms de tiempo total en referencia y 94.3–125.9 ms en candidato. No se obtuvo medición independiente de pico de memoria por proceso/capa.


### Comparación repetida CI #315

Referencia y candidato se ejecutaron seis veces por condición en el mismo runner y fixture aislado. El artefacto reproducible está en [CI #315](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931/artifacts/16943516955). Medianas/IQR en caché fría, referencia→candidato: preparación 480.722/4.285→470.623/20.870 ms; búsqueda 362.356/4.881→363.001/3.785 ms; navegación 198.181/23.633→190.449/12.584 ms; TTFB 33.650/2.875→30.100/10.725 ms; JavaScript transferido 194,635→186,000 bytes; LCP 454/10→438/22 ms; CLS 0.002→0.002; interacción controlada 28/14→40/12 ms. La interacción del candidato fue mayor.

En caché caliente, mediana/IQR de navegación 223.286/23.206→208.226/6.691 ms; búsqueda 357.151/5.848→357.672/2.771 ms; TTFB 53.500/14.825→49.800/4.525 ms; LCP 400/15→394/19 ms; CLS 0→0; interacción 24/6→36/8 ms. Se observaron 49 solicitudes por cada build caliente. El recorrido completo registró 504 llamadas servidor→Supabase en referencia y 444 candidato. Tamaño total de chunks 2,135,145→2,155,729 bytes. No se presenta una mejora global porque algunas métricas candidatas empeoraron y los chunks crecieron.

Seis descargas de 97,129 bytes midieron 116.7–150 ms en referencia y 112–140.9 ms en candidato. La cancelación de consulta/transferencia en el escenario de 1,000 filas reportó 63,050 bytes parciales. La suite no capturó pico de memoria por capa. Son mediciones de laboratorio efímero, no de producción.


## Medición pareada CI #319

Se compararon seis repeticiones por condición sobre builds de producción, fixture Supabase ficticio y el mismo runner. Referencia y candidato tienen seis muestras por condición. Resultados mediana (IQR):

| Medida | Frío referencia → candidato | Caliente referencia → candidato |
|---|---:|---:|
| Preparación del navegador | 544.275 (19.232) → 555.329 (42.374) ms | 419.302 (18.112) → 413.492 (9.483) ms |
| Búsqueda extremo a extremo | 890.155 (4.122) → 881.339 (6.433) ms | 883.561 (16.018) → 879.835 (6.523) ms |
| Espera previa a solicitud | 272.250 (4.125) → 266.900 (4.675) ms | 264.450 (6.675) → 258.550 (5.200) ms |
| Respuesta de búsqueda | 127.950 (9.300) → 123.750 (10.150) ms | 125.150 (4.300) → 124.000 (2.850) ms |
| Navegación a reportes | 217.443 (2.959) → 215.930 (13.330) ms | 245.369 (10.372) → 242.058 (3.977) ms |
| TTFB | 35.250 (1.950) → 36.550 (7.075) ms | 51.200 (5.975) → 45.850 (1.675) ms |
| LCP | 482 (36) → 484 (55) ms | 406 (19) → 396 (12) ms |
| CLS | 0.002 → 0.002 | 0 → 0 |
| Interacción controlada | 40 (6) → 28 (14) ms | 40 (6) → 36 (8) ms |
| JavaScript transferido | 194,637 → 186,007 bytes | 0 → 0 bytes en caché |
| Solicitudes del recorrido | 46 → 46 | 49 → 49 |

El tiempo mediano de entrada inmediata por Enter fue 924.935 ms en la referencia y 310.130 ms en el candidato, con seis cobros pareados. La confirmación de venta fue 276.980 ms y 107.480 ms respectivamente. El total de chunks fue 2,135,145 → 2,155,729 bytes y las llamadas servidor→Supabase 519 → 450. No se afirma una mejora global: preparación fría, TTFB frío, LCP frío y tamaño de chunks no mejoraron todos a la vez. Artefacto: [comparación CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374/artifacts/16947004503). Exportación de 97,129 bytes: seis muestras referencia 169.3–197 ms total y candidato 167.7–210.9 ms. La memoria máxima por capa no está instrumentada.

## Cuarto incremento — candidato

La comparación de producción del CI usa como referencia el head aprobado 0b2f2607ff3de58851851811e44440280e0233bc. Se mantienen las condiciones del laboratorio y el resumen de medianas e intervalo intercuartílico. Los resultados del candidato se publican en el artefacto de CI.

Para reportes se eligió materializar filas en tablas privadas dentro de un único INSERT SELECT y leer el corte inmutable en bloques de 500. La alternativa de cursor requiere mantener una conexión y transacción abiertas entre solicitudes HTTP. La agregación JSON original concentra el resultado en una respuesta. La paginación directa de las tablas permite cambios entre páginas. El corte agrega almacenamiento temporal y trabajo de escritura, con límites y caducidad. Las demás exportaciones analíticas conservan sus rutas existentes.

El laboratorio registra memoria de contenedores PostgreSQL y PostgREST mediante cgroup y RSS del árbol de procesos Next.js y Chromium. El RSS sumado puede contar páginas compartidas más de una vez. Los valores ausentes se conservan como null. Los intervalos reales de muestreo se incluyen en el artefacto. Los picos observados son límites inferiores del pico real. La causa de los errores del RPC anterior se contrasta con la respuesta de PostgREST en cada escala grande. El dictamen depende de la corrida de CI.

### Comparación de producción CI #322

[Artefacto](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50123300551/artifacts/17150085733). Seis muestras por condición. Valores en ms, mediana / rango intercuartílico. Referencia 0b2f260 y candidato e842fc1.

| Métrica | Referencia | Candidato |
|---|---:|---:|
| Búsqueda inmediata | 434.5 / 0.8 | 409.7 / 62.2 |
| Confirmación de venta | 106.3 / 44.4 | 98.5 / 6.2 |
| Inicio frío | 392.962 / 171.007 | 470.263 / 9.382 |
| Búsqueda fría | 397.109 / 78.061 | 358.105 / 4.788 |
| Navegación fría | 184.802 / 7.564 | 184.184 / 5.795 |

La búsqueda fría tuvo una mediana mayor en el candidato. Las muestras describen este laboratorio y no acreditan mejora general.

### Comparación CI #323

[Artefacto de producción](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830/artifacts/17150616563). Seis muestras por condición. Referencia 0b2f260, candidato 601fe3d. Mediana / RIQ en ms.

| Métrica | Referencia | Candidato |
|---|---:|---:|
| Búsqueda inmediata | 429.3 / 5.5 | 427.9 / 11.8 |
| Confirmación de venta | 82.5 / 12.4 | 92.6 / 13.5 |
| Inicio frío | 453.203 / 146.458 | 464.768 / 12.582 |
| Búsqueda fría | 381.172 / 63.724 | 350.787 / 27.905 |
| Navegación fría | 169.654 / 38.569 | 169.163 / 40.844 |

La confirmación de venta tuvo mayor mediana en el candidato. Las peticiones del servidor fueron 444 y 468 respectivamente. Los tamaños de paquetes fueron 2155729 y 2155797 bytes. Las diferencias del laboratorio no acreditan mejora general.
