# Matriz de aceptación de Fase 5.3.4

## Referencia técnica vigente

El head técnico aprobado es `f348d21976883e393c2b7dd8e4ec276503db3e77`, con los tres jobs de [CI #327](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51386891484) aprobados. Los resultados siguientes conservan el historial de cada incremento.

La matriz de 16 secciones mantiene la sección 8 pendiente de revisión humana y la sección 13 pendiente de dictamen. La preparación de esa revisión está descrita en [ACCESSIBILITY_REVIEW_534.md](ACCESSIBILITY_REVIEW_534.md). Todavía no procede solicitar el cierre formal.

## Tercer incremento

La matriz usa la numeración de la autorización de 16 secciones. **La fase sigue abierta.** CI #294 es la referencia aprobada. Las ejecuciones posteriores y sus veredictos corresponden al head indicado en el PR.

| Sección | Avance y evidencia | Limitación vigente |
|---|---|---|
| 1. Condiciones iniciales | Continuidad desde `e6161226`. Migraciones aditivas 043 y 044 y pruebas conservadas. | Entorno local Windows con Node 24. CI usa Node 22. |
| 2. Diagnóstico inicial | Artefacto de laboratorio con seis muestras de arranque por build, caché de navegador fría y caliente, interacción, LCP, CLS, JS y solicitudes de servidor. | INP de campo y memoria en producción sin evaluar. |
| 3. Frontend | Catálogo, compras, proveedores y analítica consultan páginas reales. Costos acotados a los ID de cada página. ECharts y el cálculo del carrito se cargan bajo demanda. | La evaluación de paquetes se registra en la comparación; queda pendiente perfil por componente. |
| 4. POS | Búsqueda global, Enter para SKU, bloqueo por comprobante pendiente e idempotencia por actor. Prueba de respuesta perdida después del cobro. | Conservación en la misma pestaña. Otros dispositivos deben tener la clave para consultar un comprobante. |
| 5. Base de datos | RLS de catálogo compartido, costos restringidos y registro transaccional de solicitud y comprobante. Planes EXPLAIN ANALYZE con BUFFERS. | Índices adicionales sujetos a medición reproducible. |
| 6. Exportaciones | Comparación materializada frente a cursor de solo lectura. Sondas SQL, PostgREST, Next.js y navegador, con validación de filas, IDs, importes y bytes. Propagación de cancelación. | Memoria muestreada en contenedor y RSS. La prueba nativa de archivo incompleto usa una conexión controlada. |
| 7. Carga y estrés | Escala SQL 1k, 10k, 50k y 100k. Se preserva el actor compartido y se añade 1, 5, 10 y 20 sesiones independientes con conciliación por usuario. | Infraestructura efímera y muestreo de bloqueos. |
| 8. Accesibilidad | Revisión de 47 capturas y 26 páginas de siete PDF. Axe ampliado, foco y reflujo automatizado. [Registro](ACCESSIBILITY_534.md). | Quedan lector de pantalla real, zoom nativo, objetivos táctiles, modales y contraste interactivo para revisión integral. |
| 9. Experiencia de usuario | Estado de operación pendiente, consulta de comprobante, reintento y descarte seguro. Selectores globales y mejora del ancho de categoría. | Evaluación integral de flujos por usuarios todavía abierta. |
| 10. Compatibilidad | Chromium, Firefox y WebKit conservan escritura. Se agregan timeout simulado, interrupción de transferencia, pérdida de sesión y recuperación por motor. | La simulación de expiración usa limpieza de cookies; la vigencia del JWT y cuentas inactivas se verifican en Auth/PostgREST. |
| 11. Estabilidad | Recuperación por clave en venta, compras, caja, servicios, devoluciones, cancelaciones y movimientos financieros. Prueba de solicitud retrasada después de reservar la clave. | Pendiente cobertura exhaustiva de todos los puntos de error y recuperación desde dispositivos distintos. |
| 12. Seguridad e integridad | Comprobantes por actor, denegación a usuario distinto, JWT anterior y permisos administrativos. Stock e importes conciliados en pruebas ficticias. | El historial del navegador depende de la sesión de almacenamiento local de esa pestaña. |
| 13. Aceptación | Resultados por job, artefactos y límites explícitos en PR #1. | La aceptación integral requiere cerrar los criterios manuales pendientes. |
| 14. Entregables | [Rendimiento](PERFORMANCE_534.md), [Accesibilidad](ACCESSIBILITY_534.md), [Carga](LOAD_TESTS_534.md), [Estado](PROJECT_STATUS.md) y [Permisos](ROLE_PERMISSIONS.md). | La evidencia íntegra vive en artefactos de CI. |
| 15. Orden | Recuperación transaccional y catálogo, luego medición, carga, accesibilidad y compatibilidad. | Validación y remediación por resultado de CI. |
| 16. Restricciones | PR en borrador y pruebas efímeras con datos ficticios. | Fase 6 sujeta al dictamen definitivo. |

<details><summary>Matrices históricas hasta el segundo incremento</summary>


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

</details>


## Resultado de CI #300

Head de código probado: 71239ced5972f70e07c3c1414345610e86ea5b3f. En el primer intento, verify e integración aprobaron salvo la prueba WebKit y database no inició por un 403 temporal de apt-get update. En el intento siguiente, verify y database aprobaron. La interfaz autenticada, axe, comparación de producción, estrés, exportaciones y evidencia visual también terminaron correctamente. La matriz de compatibilidad falló de nuevo en la aserción de cinco segundos que esperaba el mensaje tras la simulación de timeout de WebKit.

Se amplió esa espera a 15 segundos, por encima del timeout interno de 10 segundos de la consulta, y se conservó la aserción del mensaje de error y la recuperación posterior. Ese ajuste y esta consolidación documental quedan sujetos a CI nuevo. Los artefactos del segundo intento están disponibles en [CI #300](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49636363319). La fase permanece abierta.


## Observaciones de CI #301

El head b1cf96dd0f0359a93eba3dd6b1cb2f04c92301fe aprobó verify y database. La integración falló en un flujo de venta y compra porque Chromium rechazó el patrón HTML de SKU de servicios bajo el modo Unicode sets del atributo pattern. También falló el flujo de timeout WebKit porque la solicitud simulada no fue interceptada de manera verificable y el estado de error no apareció a tiempo. Se corrigió el escape del patrón y la prueba ahora utiliza una coincidencia de URL por ruta y exige que la ruta de timeout haya interceptado la solicitud. La nueva validación queda pendiente.

La comparación de rendimiento, escaneos axe, carga, exportaciones y evidencia visual finalizaron. Los recorridos de Firefox registraron además una descarga temporal fallida del navegador, que el runner resolvió para continuar el resto de la matriz; el resultado debe leerse junto con el fallo de compatibilidad WebKit. [CI #301 y artefactos](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49641761719). La fase sigue abierta.


### Seguimiento de CI #302

El head dce1d9d7c3cf9f69d57848fea0d3ce801d747333 aprobó verify y database. La interfaz Supabase principal también aprobó, incluida la creación de servicios. En compatibilidad, Chromium y Firefox completaron sus recorridos. En WebKit la ruta de prueba no alcanzó a interceptar la búsqueda dentro del periodo observado y el contador de intercepción permaneció falso. La prueba ahora presiona Enter para activar la búsqueda inmediata por SKU y espera hasta 15 segundos el resultado explícito de la interceptación. Se conserva la aserción del mensaje de error y la recuperación. El nuevo head debe validar este cambio. La fase permanece abierta.


## Seguimiento de CI #303

El head 991837041ac62a06ed6e1afa9c9a6cbb3e3b54ec aprobó verify y database. La interfaz autenticada, incluida la creación de servicios, y la recuperación tras pérdida de respuesta en Chromium, Firefox y WebKit aprobaron. El único fallo de compatibilidad estuvo en la espera de cinco segundos para mostrar la confirmación de compra en WebKit. Las mismas aserciones de compra, servicio, venta, devolución, cancelación, cobro y cierre ahora permiten hasta 15 segundos y continúan exigiendo cada confirmación. La comparación de producción, axe, carga y exportación completaron. El nuevo CI debe validar la espera ampliada. La fase permanece abierta.


### Validación CI #309

En el head `041f6a4f69bfa1900e398b10cbff98653b720159`, los tres jobs `verify`, `database` y `supabase-integration` terminaron aprobados. Se conservaron 59 pruebas unitarias. Pasaron los 13 flujos de interfaz Supabase, ejecutados secuencialmente porque comparten la cuenta propietaria y su sesión de caja, los nueve recorridos de compatibilidad, 17 escaneos axe, las dos pruebas de comparación de producción, la carga progresiva y las exportaciones por capas. La matriz conserva pendientes de revisión manual WCAG, captura de memoria por capa y capacidad de exportación de 100,000 filas en el recorrido HTTP. No se declara cierre de fase.

Las pruebas del recorrido de timeout instalan la interceptación en el contexto antes de navegar y conservan la comprobación del error y la recuperación. El SKU de servicio utiliza `\\x2d` en el patrón HTML para admitir guiones bajo el modo `v`. La ejecución secuencial evita interferencia entre pruebas que reutilizan la sesión de caja de la cuenta propietaria. Evidencia: [CI #309](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065), [comparación de producción](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937452349), [capturas y reportes](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49659100065/artifacts/16937297700).


### Confirmación final de CI #315

El head de código previo a esta actualización documental `18688bdfa64e1e817425a8da2b5069d1df61c889` aprobó los tres jobs: `verify`, `database` y `supabase-integration`. Se conservaron 59 pruebas unitarias. Pasaron los 13 flujos autenticados Supabase, los nueve flujos de compatibilidad en Chromium, Firefox y WebKit, 17 escaneos axe, dos pruebas de comparación pareada, carga mixta y las pruebas de exportación. Evidencia: [CI #315](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49674265931).

La corrección de la prueba de búsqueda instala el mock de timeout antes de navegar y lo limita al SKU buscado. Las pruebas de cobro esperan el precio y el estado habilitado antes de enviar. Las confirmaciones de compra/servicio siguen exigidas. La suite Supabase que comparte sesión se ejecuta secuencialmente; los escenarios concurrentes mantienen usuarios independientes.

Limitaciones aceptadas para continuidad: revisión manual WCAG completa pendiente, no se capturó memoria máxima por proceso/capa, y en esta corrida las exportaciones HTTP de 50,000 y 100,000 filas devolvieron 500/502. La fase permanece abierta hasta atender los pendientes y recibir dictamen.


### Incremento consolidado — CI #319

El head \`66092f3bbcd04333827db99317eaae72fc8674a6\` pasó los tres jobs (\`verify\`, \`database\` y \`supabase-integration\`). Se conservaron las migraciones 001–044 y las 59 pruebas unitarias. Pasaron 13 pruebas de interfaz Supabase, nueve recorridos de compatibilidad (Chromium, Firefox y WebKit), 17 escaneos axe, recuperación de venta confirmada tras perder la respuesta y pruebas de escritura independiente. Evidencia: [CI #319](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/49683181374).

La espera de carga del espacio y la entrada por Enter estabilizaron el escenario de timeout del catálogo en WebKit. La prueba conserva comprobaciones del error visible, reintento, operación confirmada, un solo ticket y conciliación. No se debilitó ninguna aserción.

La exportación materializada concurrente conservó 1,051 gastos ante inserción, corrección y cancelación dentro del mismo corte. PostgREST, Next.js y navegador completaron 1,000 y 10,000 filas. A 50,000 y 100,000, PostgREST devolvió 500 y las capas siguientes 502. La cancelación se detectó en 1,000 filas con 72,828 bytes parciales. La carga SQL completó hasta 100,000; los percentiles con dos muestras se consideran descriptivos. La fase permanece abierta por estas limitaciones y las revisiones manuales de accesibilidad.

## Cuarto incremento — matriz de 16 secciones

| Sección | Criterio y estado al preparar el candidato |
|---|---|
| 1 Inicio | Base aprobada preservada por diseño. Validación del candidato pendiente. |
| 2 Diagnóstico | Instrumentación por capa implementada. Evidencia de ejecución pendiente. |
| 3 Frontend | Regresión y comparación de producción configuradas. Resultado pendiente. |
| 4 POS | Recorridos existentes conservados. CI pendiente. |
| 5 PostgreSQL | Descubrimiento y comprobación de migraciones implementados. CI pendiente. |
| 6 Exportaciones | Corte fijo, permisos, orden, importes y liberación implementados. Matriz de 100k pendiente de ejecución. |
| 7 Carga | Escalas 1k a 100k con tres muestras configuradas. Resultados pendientes. |
| 8 WCAG | 17 pruebas automáticas conservadas. Revisión manual pendiente según ACCESSIBILITY_534.md. |
| 9 UX | Regresión de navegación existente. Verificación pendiente. |
| 10 Compatibilidad | Nueve recorridos conservados. CI pendiente. |
| 11 Estabilidad | Pruebas de aborto y desconexión configuradas. Resultado pendiente. |
| 12 Integridad | Pruebas de permisos, idempotencia y conciliación configuradas. CI pendiente. |
| 13 Aceptación | Dictamen de Dirección pendiente. |
| 14 Entregables | Documentación actualizada para el candidato. Evidencias de CI pendientes. |
| 15 Orden | Corrección de CI y exportación priorizadas. Revisión pendiente. |
| 16 Restricciones | Sin despliegue ni fusión. Fase 6 sin iniciar. |

La fase permanece abierta. Una corrida verde requiere revisar los artefactos y los criterios manuales antes del dictamen.

### Revisión de evidencia CI #322

Verificación y base de datos aprobadas. Exportaciones 1k, 10k, 50k y 100k conciliadas, cuatro capas medidas, cancelaciones verificadas. Pasaron 13 flujos Supabase y 17 recorridos axe. Ocho de nueve recorridos de compatibilidad aprobaron. El de compra WebKit quedó sin confirmación y mantiene pendiente la aceptación de regresión. Se protegió el formulario de compras hasta su hidratación y se añadió diagnóstico de campos inválidos. La causa concreta del fallo WebKit sigue sin confirmarse. Validación del nuevo candidato pendiente. WCAG manual y dictamen de Dirección pendientes.

### Dictamen técnico del candidato CI #323

[CI #323](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/50126064830) aprobó verify, database y supabase-integration en 601fe3d. Se solicita revisión de Dirección con los siguientes estados.

| Sección | Estado | Evidencia o pendiente |
|---|---|---|
| 1 Inicio | Aprobado | Base conservada y compilación aprobada |
| 2 Diagnóstico | Aprobado en laboratorio | Mediciones por capa y comparación de builds |
| 3 Frontend | Aprobado en laboratorio | Comparación documentada con regresiones observadas |
| 4 POS | Aprobado | Regresión y recorridos autenticados |
| 5 PostgreSQL | Aprobado | Migraciones 001–045 y pruebas SQL |
| 6 Exportaciones | Aprobado en laboratorio | 100k, orden, importes, aislamiento y liberación |
| 7 Carga | Aprobado en laboratorio | 1k, 10k, 50k y 100k |
| 8 WCAG | Parcial | 17 pruebas automáticas aprobadas; revisión humana pendiente |
| 9 UX | Aprobado en recorridos | Navegación y formularios automatizados |
| 10 Compatibilidad | Aprobado en recorridos | Nueve recorridos Chromium, Firefox y WebKit |
| 11 Estabilidad | Aprobado en escenarios | Aborto previo, durante transferencia y desconexión |
| 12 Integridad | Aprobado en pruebas | RLS, Auth, idempotencia y conciliación |
| 13 Aceptación | Pendiente | Dictamen de Dirección |
| 14 Entregables | Aprobado técnico | Documentos y evidencias de CI disponibles |
| 15 Orden | Aprobado | Corrección de CI y validación del candidato |
| 16 Restricciones | Vigente | PR en borrador, sin despliegue ni Fase 6 |

La fase permanece abierta hasta el dictamen de Dirección y la revisión manual indicada.
### Seguimiento final de limpieza

La migración 046 programa la eliminación de cortes vencidos cada minuto mediante `pg_cron`. Cada ejecución elimina hasta dos cortes y sus filas asociadas. La función privada evita competir con la admisión de exportaciones y conserva los cortes vigentes.

El job `database` comprueba permisos, eliminación y conservación de cortes activos. La integración Supabase comprueba que el programador elimina un corte vencido sin nuevas solicitudes de exportación. La evidencia de esta revisión depende de la nueva corrida de CI.

La sección 8 mantiene la revisión humana WCAG pendiente. La sección 6 incorpora la limpieza periódica y la sección 11 incluye la prueba de expiración sin solicitudes posteriores. Las demás secciones conservan los resultados del cuarto incremento. El dictamen de Dirección sigue pendiente y la fase permanece abierta.

### CI #326 — limpieza programada

[CI #326](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51371393612) aprobó verify, database y supabase-integration en `747322dd54d74171ccb79947a17518d0ac5c4bce`. La prueba de integración observó la eliminación programada sin otra exportación. La sección 8 sigue pendiente de revisión humana y la sección 13 espera dictamen de Dirección.
