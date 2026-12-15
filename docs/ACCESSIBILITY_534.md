# Accesibilidad 5.3.4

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
