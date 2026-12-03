# Estado del proyecto

**Actualización:** 2026-12-03  
**Etapa:** corrección inicial de auditoría y endurecimiento de datos/roles.  
**Repositorio:** https://github.com/DavidGZ12/Pape--analisis-

## Evidencia revisada
- Se leyó `AGENTS.md`, `docs/PROJECT_STATUS.md`, `docs/SKILLS_AUDIT.md` y todos los archivos del árbol antes de estos cambios.
- Run GitHub Actions 47211833471: instalación, typecheck, lint, Vitest, build y Playwright concluyeron exitosamente; falló únicamente `npm audit`. El smoke test reportó 1 passed.
- `npm audit` informó 12 vulnerabilidades (7 moderadas, 3 altas, 2 críticas), incluyendo @vitest/mocker/Vitest/Vite/esbuild, ECharts, PostCSS anidado bajo Next, tinypool, uuid (arrastrado por ExcelJS) y Zod. Las referencias exactas están en el log enlazado en el run.
- Este run validó el commit 5f2648…; no incluye los cambios de esta etapa.

## Cambios en esta etapa
- Se actualizaron versiones según las correcciones ofrecidas por la auditoría: Vitest 5.1.2, ECharts 6.1.0, PostCSS 8.5.23, Zod 4.6.7 y Next/eslint-config-next 16.5.0. Se fijaron versiones sin rangos para que la resolución no cambie silenciosamente.
- Se retiró temporalmente ExcelJS porque la auditoría marcó uuid vulnerable en su árbol de dependencias. Importación/exportación Excel queda bloqueada hasta seleccionar una versión/alternativa que pase auditoría.
- Se ampliaron pruebas de entradas monetarias: negativos, NaN, infinito y límites; aún no se ejecutaron con las dependencias nuevas.
- Nueva migración correctiva 003 separa el costo promedio del catálogo visible a vendedores, bloquea escritura directa en ventas y partidas históricas, y evita que administradores cambien roles/creen propietarios. No modifica migraciones previas.
- No hay funciones RPC de venta todavía. Costos y líneas de venta se deben consultar mediante servicio privilegiado autorizado una vez que se implementen RPC/proyecciones seguras.
- No se conectó Supabase ni se usaron datos reales.

## Lockfile e instalación reproducible
- No hay `package-lock.json`. En este entorno npm no completó la instalación (caché sin paquetes y proceso detenido por falta de progreso visible); por tanto no se generó lockfile ni se pudo ejecutar `npm ci`.
- El workflow de CI actualmente usa `npm install`; debe cambiarse a `npm ci` una vez que exista y esté confirmado el lockfile.
- No se ejecutó la auditoría después de subir las versiones. Las correcciones son propuestas por el log, no resultado verificado.

## Pendientes de seguridad/función
- Revisar con CI las versiones actualizadas y confirmar que no quedan vulnerabilidades; no debilitar el umbral de auditoría.
- Generar/confirmar lockfile desde un entorno con acceso npm y correr `npm ci`.
- Auditar permisos EXECUTE y escribir RPC SECURITY DEFINER con permisos mínimos, idempotencia, locks de stock y auditoría.
- Las migraciones no se aplicaron ni probaron en PostgreSQL. Policies/triggers aún requieren pruebas con roles reales.
- El catálogo, compras, precios, POS, caja, finanzas y reportes siguen sin pantallas independientes; dashboard sigue siendo demo.
- No están implementadas TanStack Table, ECharts en gráficas de datos ni modo de demostración persistente.
- Importación/exportación Excel, escaneos Trivy/Gitleaks y pruebas completas de accesibilidad están pendientes.
- Anti-Slop sigue sin inspección efectiva de licencia/contenido.

## Próxima evidencia requerida
1. Instalar dependencias actualizadas, generar lockfile, correr `npm ci`, pruebas y auditoría completa.
2. Revisar resultado de CI posterior a estos cambios.
3. Probar migraciones/roles en una instancia aislada y desarrollar el primer módulo vertical de catálogo/inventario antes del POS.
