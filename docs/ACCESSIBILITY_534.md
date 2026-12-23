# Accesibilidad 5.3.4

La referencia técnica vigente es [CI #327](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51386891484), head `f348d21976883e393c2b7dd8e4ec276503db3e77`. La revisión humana continúa pendiente. La guía de arranque, rutas y registro está en [ACCESSIBILITY_REVIEW_534.md](ACCESSIBILITY_REVIEW_534.md).

## Cambios y protocolo

- El workspace ofrece un enlace de salto visible al enfocar y un destino de contenido principal. El foco de teclado tiene indicador visible en tema claro y oscuro.
- El POS conserva etiquetas de búsqueda, categoría, cantidad y pago. La paginación publica página actual y controles deshabilitados. La lista adapta columnas en pantallas estrechas y conserva cantidades al buscar o cambiar de página.
- Las gráficas comercial y Pareto son estáticas al entrar. El Pareto conserva nombre accesible y su tabla de valores. El estado de carga del POS se anuncia como estado.
- Playwright recorre con teclado el salto a contenido y la búsqueda por SKU. El recorrido prueba 1440, 820 y 390 píxeles en Chromium, Firefox y WebKit. La impresión PDF se verifica en Chromium. Los trabajos y capturas se enlazan en el PR.

## Pendientes para dictamen WCAG 2.2 AA

Evaluación con axe-core o equivalente tras revisar dependencias, contraste con medición por componente, recorrido manual completo de errores, modales, tablas, pagos, temas, objetivos táctiles, zoom y lectores de pantalla. La cobertura semántica automatizada de los recorridos es parcial y no acredita conformidad WCAG.

## Segundo incremento — auditoría automatizada

`axe-core` 4.11.3 es una dependencia de desarrollo fijada con integridad en el lockfile. El registro npm indica MPL-2.0, Node >=4 y lista de dependencias npm vacía. El paquete declara licencias de componentes incluidos en su distribución. [Registro](https://www.npmjs.com/package/axe-core/v/4.11.3)

El recorrido produce un inventario de reglas, gravedad, selectores y comprobaciones incompletas para ocho rutas en claro y oscuro. La prueba automática exige nombres accesibles de campos, selectores y botones del POS. Se conservan la prueba por teclado y los tamaños de pantalla y PDF del primer incremento. Los resultados completos se vinculan al PR. Las comprobaciones de lector de pantalla, zoom y contraste manual de todos los módulos siguen pendientes de evaluación independiente.

En [CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842) se completaron 14 escaneos de siete módulos. Axe detectó seis instancias de contraste insuficiente en el formulario de cancelación del POS en tema oscuro, con gravedad seria. El catálogo agotó el tiempo al renderizar cientos de tarjetas editables. Se corrigió el color del formulario y se limitó el montaje del catálogo a 30 tarjetas por página, con nombres accesibles en tipo y motivo de movimiento. El nuevo escaneo verifica estos criterios. El paginado administrativo de presentación conserva el conjunto actualmente recuperado. La búsqueda global por servidor corresponde al POS.

En [CI #291](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49537889031/artifacts/16878757564), axe completó los 16 escaneos. El POS quedó sin infracciones automáticas confirmadas. El catálogo mostró 30 instancias serias de contraste insuficiente en la etiqueta de edición en tema oscuro. El formulario usa ahora el fondo secundario del tema y la prueba exige ausencia de infracciones de contraste en ambos módulos. Las revisiones manuales sugeridas por axe incluyen encabezados de caja y contrastes no evaluados automáticamente en caja y POS. La cobertura manual de lector de pantalla, zoom y movimiento reducido sigue pendiente.

## Tercer incremento

Revisión del [artefacto de CI #294](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49539560094/artifacts/16879412957). Se inspeccionaron 47 capturas y las 26 páginas de siete PDF. Las capturas largas se revisaron a escala reducida para detectar cortes y problemas de composición. La legibilidad de cada celda requiere la vista original.

| Evidencia | Archivo | Resultado |
|---:|---|---|
| 1 | `sales-dark.png` | La opción de categoría se recorta en el ancho capturado. Se amplió la columna. |
| 2 | `cash-dark.png` | Encabezado claro sobre la tabla oscura. Se aplicó el fondo del tema, encabezados con alcance de columna y estado vacío independiente. |
| 3 | `catalog-dark.png` | Paginación y movimientos visibles. La captura inferior no cubre el encabezado de la pantalla. |
| 4 | `planning-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 5 | `purchases-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 6 | `analytics-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 7 | `inventory-intelligence-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 8 | `reports-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 9 | `keyboard-pos.png` | Foco visible en el buscador (Chromium). |
| 10 | `reports-print.pdf` | Páginas renderizadas y revisadas. |
| 11 | `keyboard-pos.png` | Foco visible en el buscador (Firefox). |
| 12 | `keyboard-pos.png` | Foco visible en el buscador (WebKit). |
| 13 | `analytics-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 14 | `analytics-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 15 | `analytics-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 16 | `analytics-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 17 | `analytics-print.pdf` | Páginas renderizadas y revisadas. |
| 18 | `analytics-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 19 | `analytics-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 20 | `inventory-intelligence-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 21 | `inventory-intelligence-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 22 | `inventory-intelligence-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 23 | `inventory-intelligence-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 24 | `inventory-intelligence-print.pdf` | Páginas renderizadas y revisadas. El paginador aparece impreso. Se excluyeron sus enlaces de la impresión. |
| 25 | `inventory-intelligence-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 26 | `inventory-intelligence-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 27 | `planning-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 28 | `planning-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 29 | `planning-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 30 | `planning-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 31 | `planning-print.pdf` | Páginas renderizadas y revisadas. |
| 32 | `planning-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 33 | `planning-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 34 | `reports-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 35 | `reports-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 36 | `reports-downloads-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 37 | `reports-downloads-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 38 | `reports-downloads-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 39 | `reports-downloads-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 40 | `reports-downloads-print.pdf` | Páginas renderizadas y revisadas. |
| 41 | `reports-downloads-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 42 | `reports-downloads-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 43 | `reports-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 44 | `reports-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 45 | `reports-print.pdf` | Páginas renderizadas y revisadas. |
| 46 | `reports-supplier-insights-desktop-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 47 | `reports-supplier-insights-desktop-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 48 | `reports-supplier-insights-mobile-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 49 | `reports-supplier-insights-mobile-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 50 | `reports-supplier-insights-print.pdf` | Páginas renderizadas y revisadas. |
| 51 | `reports-supplier-insights-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 52 | `reports-supplier-insights-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 53 | `reports-tablet-dark.png` | Composición revisada en la captura. Validación interactiva aparte. |
| 54 | `reports-tablet-light.png` | Composición revisada en la captura. Validación interactiva aparte. |

Las cuatro comprobaciones pendientes de axe en CI #294 comprendían encabezados en caja en ambos temas y contraste en caja y POS en oscuro. Caja usa encabezados con alcance de columna, un aviso de sesión sin movimientos y el fondo del tema en la tabla. El incremento amplía axe a proveedores, servicios, usuarios, ingresos, gastos, inversiones, capital y descargas. El recorrido interactivo comprueba el enlace de salto, el foco y el reflujo a 640 y 320 CSS px con movimiento reducido emulado.

| Criterio WCAG 2.2 AA | Evidencia del incremento | Estado |
|---|---|---|
| 1.3.1 Información y relaciones | Alcance de columna en tablas de caja y finanzas. Casos de tabla vacía y encabezados en axe. | Verificar artefacto nuevo. |
| 1.4.3 Contraste mínimo | Corrección de caja oscura y comprobación automática en ambos temas. | Revisión manual de estados interactivos pendiente. |
| 1.4.4 Cambio de tamaño de texto y 1.4.10 Reflujo | Prueba de anchos 640 y 320 CSS px en POS y compras. | Pendiente zoom real en cliente y revisión de tablas extensas. |
| 2.1.1 Teclado, 2.4.3 Orden, 2.4.7 Foco visible | Playwright, enlace de salto y captura de foco. | Foco en errores, todos los formularios y modales pendientes. |
| 2.5.8 Tamaño del objetivo | Controles de recuperación con mínimo 44 px. | Falta muestreo manual del resto de módulos. |
| 3.3.1 Identificación de errores y 4.1.3 Mensajes de estado | Alerta de red, recuperación de operación y mensajes anunciados por roles de estado. | Pendiente validación con lector de pantalla real. |
| 1.1.1 Contenido no textual | Se preservan tablas y alternativas textuales de las gráficas. | Revisión manual de todas las gráficas pendiente. |

La evaluación completa por criterio, el uso de lectores de pantalla y las comprobaciones manuales pendientes siguen abiertos. Los escaneos sirven como evidencia automatizada.


### Escaneos de CI #300

La corrida completó los recorridos automatizados axe de módulos operativos y administrativos en temas claro y oscuro, además de foco y reflujo existentes. La evidencia visual de los dos intentos está adjunta a [CI #300](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49636363319). No acredita por sí sola conformidad WCAG 2.2 AA. Siguen pendientes la validación con lector de pantalla real y las verificaciones manuales de zoom nativo, objetivos táctiles y contraste de estados interactivos.


### CI #301

Los escaneos automatizados y la evidencia de pantallas completaron. Se detectó además que el navegador rechazaba el patrón HTML de SKU de servicio con la expresión regular moderna del atributo pattern. El patrón se escapó para mantener la misma validación funcional y se añadió una prueba del flujo de servicio. La evidencia visual está en [CI #301](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49641761719/artifacts/16929270719). La corrección espera nuevo CI. La revisión manual WCAG sigue abierta.


### Evidencia axe CI #309

El job de integración ejecutó y aprobó 17 pruebas automatizadas axe en pantallas operativas y administrativas, incluyendo POS/compras, catálogo, caja, reportes, planeación, analítica, inventarios, proveedores, servicios, usuarios, ingresos, gastos, inversiones y capital. También pasó la comprobación automatizada de reflujo y foco en POS/compras. Capturas y reportes se conservaron en el [artefacto visual de CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937297700).

Esto no acredita conformidad WCAG 2.2 AA integral. Continúan pendientes pruebas manuales con lector de pantalla, contraste de estados interactivos, zoom nativo al 200%, objetivos táctiles y la revisión de preferencias de movimiento reducido en todos los módulos y temas.


### CI #315

Pasaron 17 escaneos automatizados axe, incluidas pantallas operativas/administrativas, los temas y la prueba de reflujo/foco ya descrita. Las evidencias están en el [artefacto visual de CI #315](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931/artifacts/16942938121). La ejecución no sustituye evaluación manual ni acredita conformidad integral WCAG 2.2 AA. Permanecen pendientes lector de pantalla real, zoom nativo al 200%, contraste de estados interactivos y objetivos táctiles en todos los módulos/temas.


## Evidencia automatizada CI #319

Pasaron 17 escaneos axe en Chromium, incluyendo controles POS/compra, pantallas administrativas y reflujo/foco a anchura móvil. La batería de compatibilidad verificó navegación y escrituras independientes en Chromium, Firefox y WebKit. La evidencia visual se conserva en [artefacto CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374/artifacts/16949185054).

El resultado automatizado no certifica WCAG 2.2 AA integral. Siguen pendientes la revisión manual con lector de pantalla, contraste de estados interactivos, zoom nativo al 200%, objetivos táctiles y verificación completa de movimiento reducido/temas. Esos puntos impiden afirmar conformidad total.

## Revisión manual del cuarto incremento

La evidencia automatizada previa y los escaneos axe del nuevo CI cubren parte de la revisión. La conformidad WCAG 2.2 AA integral sigue pendiente de validación humana. Registrar módulo, tema, navegador, fecha, responsable, resultado y evidencia por cada fila. Repetir en ventas, catálogo, compras, caja, reportes, descargas, analítica, planeación, inventario, proveedores, servicios, usuarios, ingresos, gastos, inversiones y capital, en claro y oscuro.

| Criterio | Estado manual | Procedimiento de validación |
|---|---|---|
| 2.1.1 Teclado | Pendiente | Recorrer y operar controles con Tab, Shift+Tab, Enter y espacio. |
| 2.4.3 y 2.4.7 Foco | Pendiente | Registrar orden y visibilidad del indicador en cada estado. |
| 2.4.11 Foco no oculto | Pendiente | Revisar cabeceras fijas y controles al desplazarse. |
| 2.1.2 Sin trampas | Pendiente | Abrir y cerrar cada modal existente con teclado y verificar retorno del foco. |
| 1.4.3 y 1.4.11 Contraste | Pendiente | Medir texto, bordes, foco, selección, error y deshabilitado en ambos temas. |
| 1.3.1 y 3.3.1 Formularios | Pendiente | Provocar errores y comprobar asociación de etiquetas y mensajes. |
| 4.1.2 y 4.1.3 Lector de pantalla | Pendiente | Usar NVDA con Firefox o VoiceOver con Safari y registrar anuncios reales. |
| 1.4.4 Zoom | Pendiente | Configurar zoom nativo al 200% y verificar contenido y operación. |
| 1.4.10 Reflujo | Pendiente | Revisar a 320 CSS px y verificar excepciones de tablas bidimensionales. |
| 2.5.8 Objetivos | Pendiente | Medir objetivos de 24 × 24 CSS px o comprobar excepciones aplicables. |
| Movimiento reducido | Pendiente | Activar la preferencia del sistema y revisar transiciones. |
| 1.3.1 Tablas y gráficas | Pendiente | Verificar encabezados y alternativas textuales con lector. |
| 4.1.3 Estados | Pendiente | Escuchar confirmaciones, errores y operaciones pendientes. |

Marcar aprobado, no aprobado, no aplicable con justificación o pendiente. Conservar capturas, grabaciones o notas de tecnología asistiva sin datos reales.

### Resultado automatizado CI #322

Los 17 recorridos axe aprobaron con exigencia de cero violaciones en ambos temas para las pantallas escaneadas. CI #321 había registrado selectores de rol sin nombre en usuarios y contraste en etiquetas de proveedores. Se añadieron nombres accesibles y se corrigió el color de fondo de edición. [Evidencia CI #322](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50123300551/artifacts/17150195594). La revisión humana de la tabla anterior continúa pendiente.

### CI #323

[Escaneos y evidencia visual](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830/artifacts/17151330111). Los 17 recorridos automatizados aprobaron tras corregir nombres de selectores y contraste de etiquetas. La auditoría manual con lector real, zoom nativo y revisión interactiva completa permanece pendiente. Aplicar la tabla de validación anterior.
# Seguimiento del incremento final

Los 17 recorridos axe de CI #323 siguen siendo evidencia automatizada. La revisión humana completa continúa pendiente. No se ha realizado una sesión con lector de pantalla real en este incremento.

| Criterio | Estado | Validación humana |
|---|---|---|
| Teclado, foco y modales | Pendiente | Recorrer cada módulo con Tab y Shift+Tab, abrir y cerrar modales y comprobar el retorno del foco. |
| Etiquetas, errores y estados | Pendiente | Provocar errores y operaciones pendientes con NVDA y Firefox o VoiceOver y Safari. Registrar los anuncios. |
| Contraste y objetivos | Pendiente | Medir texto, controles y foco en ambos temas. Comprobar objetivos de 24 × 24 CSS px y sus excepciones. |
| Zoom y reflujo | Pendiente | Usar zoom nativo al 200% y ancho de 320 CSS px. Revisar tablas y formularios. |
| Gráficas, tablas y movimiento | Pendiente | Verificar encabezados y alternativas textuales con lector. Activar movimiento reducido. |

Registrar módulo, tema, navegador, fecha, responsable, resultado y evidencia en la tabla de revisión existente. La conformidad integral permanece pendiente hasta completar esas comprobaciones.

La limpieza de cortes se validó en [CI #326](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51371393612). Este resultado no modifica los pendientes de revisión humana indicados en el protocolo.
