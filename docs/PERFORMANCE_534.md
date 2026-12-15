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
