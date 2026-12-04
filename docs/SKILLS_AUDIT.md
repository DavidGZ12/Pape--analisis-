# Auditoría de skills y repositorios

**Fecha de consulta:** 2026-12-03  
**Resultado:** no se copió ni instaló ninguna skill externa. Se revisaron metadatos del repositorio y el contenido de las skills candidatas enumeradas abajo. Los repositorios `main` son mutables; todavía no se fijaron commits porque no se incorporó código de ellos.

## Hallazgos

| Fuente/candidato | Licencia visible | Utilidad para Papelería | Decisión |
|---|---|---|---|
| `anthropics/skills` — `skills/xlsx` | El encabezado remite a `skills/xlsx/LICENSE.txt`; el repositorio no declara licencia en metadatos. Falta validar texto exacto de términos del subdirectorio. | Está enfocada a tareas de edición de hojas de cálculo con Python/openpyxl/pandas. No coincide con la app web y la dependencia ExcelJS ya cubre exportación desde Node. | No incorporar. Consultar licencia exacta antes de reutilizar scripts en futuras tareas Excel. |
| `openai/skills` — `playwright` | El repo no declara licencia en metadatos y el archivo de skill no declara licencia propia. | Está orientada al uso CLI interactivo y desaconseja usar Playwright Test salvo petición explícita. Este proyecto sí requiere pruebas automatizadas. | No incorporar la skill; se utiliza `@playwright/test` como dependencia de pruebas, sin copiar la skill. |
| `openai/skills` — skills de seguridad | Licencia de repositorio/archivo pendiente. | Podrían servir como checklist, pero no son necesarias para implementar autorización de forma verificable. | No copiar. Mantener controles y pruebas dentro del proyecto. |
| `vercel-labs/agent-skills` — `react-best-practices` | MIT declarada en el encabezado; versión de skill `1.0.0`. | Recomendaciones de rendimiento React/Next pertinentes; es una guía, no código de aplicación. | Referencia útil; no copiar contenido. Puede orientar una futura revisión de rendimiento. |
| `addyosmani/agent-skills` — `security-and-hardening`, `incremental-implementation` | MIT declarada en el repositorio. Las skills consultadas recomiendan modelado de amenazas, seguridad desde diseño e incrementos probables. | Relevantes como proceso, pero las instrucciones del proyecto ya exigen seguridad, verificación y avance por etapas. | No incorporar archivos duplicados. Se conserva la disciplina equivalente en `AGENTS.md`. |
| `openaccountant/skills` — `profit-loss`, `break-even-calc` | MIT declarada en el repositorio. | Las fórmulas conceptuales de resultados y punto de equilibrio son relevantes, pero las skills dependen de herramientas Wilson y mezclan clasificación contable con categorías del usuario. No son ejecutables aquí y no se deben asumir como fuente de datos. | No incorporar; definir fórmulas propias sobre movimientos reales y validar con pruebas. |
| `glichtenthal/the-quorum` | MIT declarada en el repositorio. | La skill solo debe invocarse cuando el usuario convoca explícitamente The Quorum; no aporta funcionalidad a la aplicación. | No incorporar. |
| `iCodeCraft/anti-slop` | No se pudieron recuperar metadatos/árbol de archivos en esta consulta. | Candidatos mencionados previamente (kill-slop, security-review y pr-hygiene) no están auditados en contenido, licencia ni versión. | Pendiente; no ejecutar ni incorporar hasta inspección efectiva. |
| `microsoft/playwright` | Apache-2.0 declarada en metadatos del repositorio. | Framework de pruebas de navegador. La app usa `@playwright/test` de su ecosistema para un smoke test. | Dependencia de desarrollo; la versión instalada sigue sin comprobarse y no hay lockfile. |

## Seguridad y control de cadena de suministro
- No se ejecutaron scripts externos ni herramientas Trivy/Gitleaks.
- Los metadatos de licencia del repositorio no garantizan que cada archivo, skill o script tenga el mismo permiso de reutilización.
- Antes de copiar una skill se debe registrar URL, ruta, commit SHA, licencia aplicable y lista de archivos revisados.
- La revisión de dependencias y vulnerabilidades está pendiente de que la instalación pueda completarse y corra CI.


## Addendum — Fase 4
- Fase 3.1 ya reportó lockfile reproducible y ejecución de dependencias/auditoría aprobada en GitHub Actions; el registro fuente es el run de Actions documentado en `PROJECT_STATUS.md`. Las notas anteriores que dicen “sin lockfile” o “versiones no comprobadas” corresponden al estado previo y quedan superadas por aquella ejecución.
- En Fase 4 no se descargó ni incorporó ninguna skill externa. Se reutilizaron dependencias de código ya presentes en el proyecto: Apache ECharts para la gráfica, Decimal.js y Zod para cálculos/validación, Lucide para iconos.
- Anti-Slop sigue sin estar auditada de forma suficiente en contenido, licencia, commit y seguridad; no se ejecutó ni copió.
- No se ejecutaron herramientas de seguridad adicionales en esta rama. La auditoría de dependencias de la rama debe verificarse mediante CI; no se cambia su umbral.

- Validación de dependencias de esta iteración: `npm ci` y `npm audit` pasaron en [GitHub Actions run 47258573122](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/47258573122). No se agregó ni actualizó ninguna dependencia.

## Revisión de Fase 5 — 2026-12-04

No se incorporaron skills externas ni se descargaron repositorios de skills para esta fase. Se conservaron los resultados previos y se añadieron solamente archivos propios de migraciones y pruebas. El job de base de datos consume la imagen oficial postgres:17-alpine en un servicio efímero de GitHub Actions y el cliente postgresql-client del runner Ubuntu; esta automatización ejecuta SQL del repositorio, no scripts de skills externas.

La auditoría de licencias y contenido de skills externas no se reabrió porque no se incorporaron skills nuevas; no deben considerarse descargadas ni instaladas. Queda pendiente revisar Gitleaks, Trivy y axe-core antes de integrarlos. No se añadieron dependencias npm y no se redujo npm audit.
