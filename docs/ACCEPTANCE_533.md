# Validación definitiva de aceptación 5.3.3

## Inspección de la evidencia aprobada

[Artefacto original de CI #265](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49189301045/artifacts/16708320011). Se revisaron las 36 capturas y las 15 páginas de los seis PDF. Las capturas documentan el estado visible en Chromium. Los flujos Playwright aportan evidencia de navegación y permisos.

| Archivo | Resultado original | Observación |
|---|---|---|
| `analytics-desktop-dark.png` | Conforme para lo visible | Leyenda, filtros y rankings completos en oscuro. |
| `analytics-desktop-light.png` | Conforme para lo visible | Tarjetas e importes conservan separación en claro. |
| `analytics-mobile-dark.png` | Conforme para lo visible | Filtros y enlaces apilados; rankings sin recorte exterior. |
| `analytics-mobile-light.png` | Conforme para lo visible | Importes y enlaces visibles en una columna. |
| `analytics-tablet-dark.png` | Conforme para lo visible | Gráfica y leyenda conservadas; filtros en varias columnas. |
| `analytics-tablet-light.png` | Conforme para lo visible | Tarjetas, barras de filtros y tablas distinguibles. |
| `inventory-intelligence-desktop-dark.png` | Hallazgo ABC | Pareto legible; aparecen encabezados ABC partidos en la tabla. |
| `inventory-intelligence-desktop-light.png` | Hallazgo ABC | Barras y acumulado visibles; columnas numéricas demasiado estrechas. |
| `inventory-intelligence-mobile-dark.png` | Hallazgo ABC | Pareto visible; tabla ABC comprime etiquetas y cifras. |
| `inventory-intelligence-mobile-light.png` | Hallazgo ABC | Pareto y alertas visibles; lectura de tabla ABC dificultada. |
| `inventory-intelligence-tablet-dark.png` | Hallazgo ABC | Barras y porcentajes visibles; encabezados de tabla comprimidos. |
| `inventory-intelligence-tablet-light.png` | Hallazgo ABC | Filtros y alertas visibles; se parten encabezados y valores de tabla. |
| `planning-desktop-dark.png` | Conforme para lo visible | Tabla de metas e importes legibles; simulación sin supuestos. |
| `planning-desktop-light.png` | Conforme para lo visible | Metas, resultado real y simulador distinguibles. |
| `planning-mobile-dark.png` | Conforme para lo visible | Campos y acciones apilados; tabla con desplazamiento propio. |
| `planning-mobile-light.png` | Conforme para lo visible | Resultados y formulario visibles; tabla con desplazamiento propio. |
| `planning-tablet-dark.png` | Conforme para lo visible | Metas y simulación se conservan en dos columnas. |
| `planning-tablet-light.png` | Conforme para lo visible | Importes y campos de simulación se distinguen. |
| `reports-desktop-dark.png` | Conforme para lo visible | Tarjetas e importes con signo y gráficas visibles. |
| `reports-desktop-light.png` | Conforme para lo visible | Resumen, caja e indicadores legibles sobre fondo claro. |
| `reports-mobile-dark.png` | Conforme para lo visible | Tarjetas y demás secciones aparecen en una columna. |
| `reports-mobile-light.png` | Conforme para lo visible | Flujos y comparativo permanecen bajo las tarjetas. |
| `reports-tablet-dark.png` | Conforme para lo visible | Resumen y gráficas conservan separación en oscuro. |
| `reports-tablet-light.png` | Conforme para lo visible | Indicadores, comparativo y diccionario visibles. |
| `reports-downloads-desktop-dark.png` | Conforme para lo visible | Botón CSV contrastado y filtros completos. |
| `reports-downloads-desktop-light.png` | Conforme para lo visible | Módulo, fechas y método visibles. |
| `reports-downloads-mobile-dark.png` | Conforme para lo visible | Navegación envuelve; controles y botón visibles. |
| `reports-downloads-mobile-light.png` | Conforme para lo visible | Filtros y botón se apilan sin recorte. |
| `reports-downloads-tablet-dark.png` | Conforme para lo visible | Formulario en dos columnas y acción visible. |
| `reports-downloads-tablet-light.png` | Conforme para lo visible | Filtros completos y texto de alcance visible. |
| `reports-supplier-insights-desktop-dark.png` | Conforme para lo visible | Rango y estado vacío explicados. |
| `reports-supplier-insights-desktop-light.png` | Conforme para lo visible | Fechas y estado sin incrementos visibles. |
| `reports-supplier-insights-mobile-dark.png` | Conforme para lo visible | Título en dos líneas y acción Consultar visible. |
| `reports-supplier-insights-mobile-light.png` | Conforme para lo visible | Campos y estado vacío legibles. |
| `reports-supplier-insights-tablet-dark.png` | Conforme para lo visible | Rango y fórmula visibles. |
| `reports-supplier-insights-tablet-light.png` | Conforme para lo visible | Estado vacío y explicación del impacto visibles. |
| `analytics-print.pdf` | Conforme, 4 páginas | Se conservan gráficas, rankings y resultados. El título de vendedores queda al final de una página y su tabla en la siguiente. |
| `inventory-intelligence-print.pdf` | Conforme, 2 páginas | Primer plano de Pareto, tabla e importes completos; controles de pantalla sin interacción en papel. |
| `planning-print.pdf` | Conforme, 2 páginas | Importes y metas legibles. Supuestos vacíos en el fixture. |
| `reports-print.pdf` | Hallazgo, 5 páginas | El comparativo financiero se parte entre páginas 3 y 4. |
| `reports-downloads-print.pdf` | Conforme, 1 página | Fechas, método y descripción de alcance en una página. |
| `reports-supplier-insights-print.pdf` | Conforme, 1 página | Periodo, regla de impacto y estado vacío visibles. |

Correcciones verificables por el nuevo recorrido visual: ancho mínimo de tabla ABC con desplazamiento local en pantalla y regla de impresión para mantener completa la gráfica financiera. El PDF de proveedores de referencia corresponde al estado sin incrementos; el CSV positivo se prueba con dos compras a costos distintos.

## Matriz de las 14 secciones

La asociación entre el head, el resultado ejecutado y los artefactos se publica en el [PR #1](https://github.com/DavidGZ12/Pape--analisis-/pull/1).

| Sección | Requisito y módulo | Prueba o evidencia de aceptación | Límite |
|---|---|---|---|
| 1 | Entorno aislado y migraciones | Comparación de rama y los jobs verify, database y supabase-integration | Datos ficticios |
| 2 | Dashboard ejecutivo | Capturas de reportes y conciliación de resumen y flujo | Fixture disponible |
| 3 | Fechas, filtros y comparación | Analítica/CSV, código HTTP de entradas inválidas y SQL de filtros combinados | Filtros según dominio |
| 4 | Ventas, rankings y reversas | CSV comercial y partidas, SQL de devoluciones y cancelación efectiva | Rankings de interfaz Top 20 |
| 5 | Inventario, ABC, Pareto, movimientos y reposición | Tablas revisadas, desplazamiento local, exportaciones y fixtures de volumen | Proyección depende de supuestos |
| 6 | Rentabilidad y reportes financieros | CSV de seis variantes comerciales, flujo, ingresos y resumen; pruebas de costos | Servicios históricos sin ID conservan descripción |
| 7 | Planeación y metas | Tres escenarios, revisión única, alertas de meta cerrada e idempotencia | Escenarios con supuestos explícitos |
| 8 | Insights | Inventario, costos de proveedor y alertas de finanzas y caja; estados vacíos controlados | Reglas dependen de evidencia disponible |
| 9 | Exportaciones seguras | CSV positivo, filtros, fórmulas, duplicados, concurrencia, volúmenes y errores controlados | Memoria proporcional al conjunto materializado |
| 10 | Visual e impresión | 36 PNG y seis PDF inspeccionados individualmente y prueba de regresión | Chromium y tres anchos |
| 11 | Seguridad y rendimiento | Matriz JWT/RLS y EXPLAIN ANALYZE de referencia #265 | Mediciones del entorno de CI |
| 12 | Pruebas de aceptación | Suites preservadas y recorrido adicional de exportación | Se exceden 1,000 filas donde el fixture representa volumen operativo |
| 13 | Evidencia | Historial, matriz, permisos, diccionario y PR actualizados | Dictamen a cargo de Dirección |
| 14 | Restricciones | PR abierto en borrador y ejecución efímera | Fase 5.3.4 reservada |

## Mejoras opcionales reservadas

Optimización con perfiles amplios de carga, auditoría avanzada de contraste, otros motores de navegador y migración a un mecanismo de exportación con menor memoria si el volumen registrado lo requiere.
