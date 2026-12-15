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

| Área | Evidencia esperada en CI | Límite |
|---|---|---|
| POS | Filtro global y venta de POS042-1055, retención de dos artículos, fallo y reintento de búsqueda y doble clic | Validación financiera y disponibilidad en servidor |
| Comparativo | Dos builds en el mismo runner, seis pares de muestras y resumen de medianas e IQR | Inicio de proceso y cobro aún pendientes de comparación apareada |
| Frontend | Chunks de ECharts, imágenes diferidas y recuperación del catálogo | Tablas no POS requieren revisión adicional |
| Exportación | CSV de 1,055 por navegador y planes comparables a 100k SQL | Pico por capa a 100k pendiente |
| Estrés | Escrituras mixtas con 1, 5, 10 y 20 VU, idempotencia y conciliación | Un actor compartido y memoria del generador |
| Accesibilidad | Axe por módulo y tema, teclado | Auditoría integral manual y corrección de hallazgos restantes |
| Compatibilidad | Escrituras con usuarios y productos independientes por motor | Timeout y sesión expirada requieren escenarios adicionales |
| Entrega | Documentos, PR, resultados por head y matriz vigente | Fase abierta |

El PR registra los resultados ejecutados y los enlaces a artefactos. Se preservan los criterios y evidencias del primer incremento.
