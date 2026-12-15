# Rendimiento 5.3.4

Línea base técnica: `944c9a58184491afee22fdad1aaaf1fad93c7988`. La instrumentación se publica antes de las optimizaciones en `8156df91b353c71651209550a7a15b597d53efb2`. Se ejecuta con Node 22, Supabase local, Chromium y datos ficticios en GitHub Actions. Playwright usa servidor Next.js de desarrollo. El build independiente contabiliza los bytes en disco de `.next/static/chunks`.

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
