# Matriz de avance y aceptación 5.3.4

La resolución del 14 de diciembre de 2026 autoriza implementación en entorno aislado. La evidencia por head y estado de cada job se publica en el [PR #1](https://github.com/DavidGZ12/Pape--analisis-/pull/1).

| Sección | Evidencia del incremento | Pendiente o límite |
|---|---|---|
| 1. Inicio | Head documental y migración aditiva 041 | Módulos de fases cerradas preservados |
| 2. Diagnóstico | Logs LAB534 y build de paquetes, antes y después | Core Web Vitals y memoria por proceso |
| 3. Frontend | Paginación POS y estado de carga | División de gráficas e imágenes y perfil de otros módulos |
| 4. POS | Índice de búsqueda en memoria y RPC por lote, regresión de cobro y reversas | Revisión completa de objetivos táctiles y carga concurrente |
| 5. PostgreSQL | Planes previos y progresivos, una RPC de detalles | Comparativos SQL por ruta con set idéntico |
| 6. Exportaciones | MVCC preservado, limpieza del stream y prueba de cancelación | Perfil de memoria por capa y cortes de red reales |
| 7. Carga | Escalas de 1k, 10k, 50k y 100k en fixture reversible | Estrés concurrente mixto y errores bajo saturación |
| 8. WCAG | Foco, enlace de salto, búsqueda por teclado y gráficas sin animación de entrada | axe, lectores de pantalla, zoom y auditoría manual integral |
| 9. UX | Navegación existente, POS adaptable y carga anunciada | Revisión integral de módulos y temas |
| 10. Compatibilidad | Matriz Playwright en tres motores y tres anchos, PDF Chromium | Cobertura completa de escrituras en cada motor |
| 11. Estabilidad | Recuperación de errores de lectura y cancelación de descarga | Fallas de red y tiempo agotado por operación |
| 12. Integridad | Regresión previa y paridad de detalles POS autorizados | Mantener guardas y auditoría en siguientes cambios |
| 13. Aceptación | Evidencia del incremento en CI | La fase se mantiene en ejecución |
| 14. Entregables | Bitácoras de medición, accesibilidad y carga | Completar evidencia para solicitar cierre |
| 15. Orden | Línea base instrumentada antes del primer cambio funcional | Continuar por pendientes verificados |
| 16. Restricciones | PR en borrador y datos ficticios | Fase 6 sujeta a dictamen posterior |

## Segundo incremento

| Área | Resultado y evidencia verificada | Límite de aceptación |
|---|---|---|
| POS | [CI #289](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601/job/152512238670). Venta de POS042-1055, navegación y filtros con dos partidas, fallo de consulta, recuperación del cobro por cuenta y doble clic con un solo ticket. | Conserva validación definitiva de importes y existencias en PostgreSQL. |
| Comparativo | [CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842). Dos builds servidos sobre el mismo fixture y runner, seis observaciones por estado de caché y build. | Pendientes las repeticiones de arranque de proceso y cobro, y la validación de INP fuera del laboratorio. |
| Frontend | ECharts y fotos POS cargados bajo demanda. El catálogo administrativo monta 30 tarjetas por página. | La paginación administrativa opera sobre el conjunto que recupera esa pantalla. El POS busca y pagina en PostgreSQL. |
| Exportación | [CI #289](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601/job/152512238796) concilió cuatro volúmenes SQL hasta 100k. [CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842) midió por navegador el CSV de 1,055. | Pendientes el pico de memoria por capa y la interrupción de descargas grandes. |
| Estrés | [CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842). 1, 5, 10 y 20 VU con 216 ventas, idempotencia concurrente y conciliación de ventas, inventario y caja. | Cuenta compartida, RSS del generador y sin perfil de bloqueos por servicio. |
| Accesibilidad | [CI #287](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535370559/artifacts/16878915842) registró 14 escaneos en dos temas y el defecto de contraste corregido en el incremento. [CI #290](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49537199082/job/152516516868) aprobó los recorridos de teclado y escritura en los tres motores. | Revisiones integrales con lector de pantalla, zoom, movimiento reducido y controles táctiles pendientes. |
| Compatibilidad | [CI #290](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49537199082/job/152516516868). Chromium, Firefox y WebKit completaron apertura, compra, venta, devolución, cancelación, cobro de servicio y cierre con datos independientes. | Timeout y sesión expirada en cada motor requieren escenarios adicionales. |
| Seguridad y regresión | [CI #289](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49535977601), PostgreSQL, Auth/PostgREST, RLS, RPC y regresión UI. Se conservan 59 pruebas unitarias y DEMO. | Verificar los tres jobs en el head de entrega. |
| Entrega | Documentos 534, matriz y PR #1 actualizados. | Fase abierta. |
