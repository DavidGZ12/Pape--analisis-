# Revisión humana de accesibilidad 5.3.4

La revisión sigue pendiente. Esta guía prepara datos ficticios y registra resultados por criterio. La referencia técnica aprobada es [CI #327](https://github.com/DavidGZ12/Pape--analisis-/actions/runs/51386891484), head `f348d21976883e393c2b7dd8e4ec276503db3e77`.

## Arranque local

Se requieren Node 22, npm, Docker en funcionamiento y acceso inicial para descargar las imágenes de Supabase. Ejecuta desde la raíz del repositorio en PowerShell.

```powershell
npm.cmd ci
.\scripts\start-accessibility-review.ps1
```

El script crea un proyecto Supabase local llamado `plb-accessibility-534` en `.review-local`, usa los puertos 55321 y 55322 y prepara datos ficticios. La aplicación se abre en [Inicio de sesión](http://127.0.0.1:3000/database/login). Para preparar sin iniciar la aplicación usa `-PrepareOnly` y después ejecuta `npm.cmd run dev -- --hostname 127.0.0.1`.

Las cuentas y contraseñas generadas están en `.review-local/accounts.json` en el equipo local. Usa `owner`, `admin` y `seller` para propietario, administrador y vendedor. El archivo y `.env.local` están excluidos de Git. El script no guarda la clave de servicio en esos archivos. No compartas el archivo de cuentas ni capturas que muestren contraseñas.

El entorno contiene un proveedor, un producto, una compra, ventas de mercancía y servicio, una caja abierta, movimientos financieros y una meta. Se pueden crear más movimientos ficticios mediante la interfaz. Para detener la aplicación usa Ctrl+C. Para detener el proyecto local sin borrar sus datos ejecuta `npx.cmd --yes supabase@3.5.0 --workdir .review-local stop`.

Si la preparación quedó incompleta, conserva los archivos para diagnosticar el error. El script evita sobrescribir cuentas o configuración. Para empezar de cero, detén primero el proyecto, respalda cualquier evidencia necesaria y elimina manualmente el entorno dedicado y su `.env.local` cuando hayas confirmado que contienen solo datos de revisión. El comando `stop --no-backup` elimina los datos locales de ese proyecto. Nunca lo uses sobre otro proyecto.

## Rutas y roles

Todas las rutas requieren sesión salvo las de acceso. Abre una sesión por rol en perfiles de navegador separados.

| Pantalla | Ruta | Roles |
|---|---|---|
| Acceso y recuperación | `/database/login`, `/database/forgot-password`, `/database/reset-password` | Sin sesión |
| Operación, POS, caja | `/database`, `/database/sales`, `/database/cash` | Todos |
| Catálogo | `/database/catalog` | Todos, con permisos distintos |
| Inventario | `/database/inventory-intelligence`, `/database/inventory-intelligence/supply`, `/database/inventory-intelligence/history` | Propietario y administrador |
| Proveedores y compras | `/database/suppliers`, `/database/purchases` | Propietario y administrador |
| Servicios | `/database/services` | Propietario y administrador |
| Finanzas | `/database/income`, `/database/expenses`, `/database/investments`, `/database/capital` | Propietario y administrador |
| Análisis y reportes | `/database/analytics`, `/database/reports`, `/database/reports/downloads`, `/database/reports/supplier-insights`, `/database/planning` | Propietario y administrador |
| Usuarios | `/database/users` | Propietario |
| Demostración y selector | `/`, `/mode` | Sin sesión |

Comprueba las restricciones entrando también por URL directa con los roles sin permiso. Registra la respuesta observada.

## Procedimiento

1. Recorre cada pantalla con Tab y Shift+Tab. Activa enlaces y botones con Enter o Espacio. Comprueba el salto al contenido, el orden, el foco visible y que ningún control quede tapado. Abre y cierra modales y comprueba el retorno del foco.
2. Con NVDA y Firefox o VoiceOver y Safari, revisa nombres, roles, encabezados, etiquetas y mensajes. Provoca errores de formulario y confirma que se anuncian los errores y estados de carga, confirmación y recuperación. Comprueba encabezados de tablas y alternativas de gráficas.
3. Revisa ambos temas. En la consola del navegador se puede aplicar `document.documentElement.dataset.theme = 'dark'` o `'light'` en el espacio de pruebas. Repite tras cada navegación completa. Mide contraste con una herramienta de contraste. Como referencia, el texto normal requiere 4.5:1 y el texto grande 3:1, con las excepciones de WCAG. Comprueba también controles y foco.
4. Usa el zoom nativo al 200%. Revisa el reflujo a 320 píxeles CSS de ancho, la lectura de tablas y el acceso a acciones. Mide objetivos de 24 × 24 píxeles CSS y documenta las excepciones aplicables. Activa movimiento reducido en el sistema.
5. Registra cada resultado por pantalla, tema y criterio. Usa aprobado, no aprobado, no aplicable con motivo o pendiente. Conserva capturas o notas sin claves y enlázalas desde el registro. Repite las comprobaciones afectadas si se corrige un defecto.

La referencia normativa es [WCAG 2.2](https://www.w3.org/TR/WCAG22/). La guía de criterios existente está en [ACCESSIBILITY_534.md](ACCESSIBILITY_534.md). El registro comienza en [ACCESSIBILITY_FINDINGS_534.csv](ACCESSIBILITY_FINDINGS_534.csv). La revisión de todos los criterios A y AA aplicables requiere evaluar páginas y procesos completos.
