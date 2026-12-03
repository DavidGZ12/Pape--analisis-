# Papelería Leon Bauer — instrucciones maestras

## Alcance y seguridad
- Este repositorio es exclusivo de Papelería Leon Bauer. No incorporar datos, credenciales ni código de otros proyectos.
- No publicar despliegues sin autorización expresa.
- Nunca guardar secretos. Usa `.env.example` con valores vacíos y excluye `.env*` (salvo el ejemplo).
- Distingue datos demostrativos de datos reales en interfaz y documentación.
- No presentar módulos, conexiones o pruebas como terminados sin evidencia.
- Inspecciona scripts y dependencias antes de ejecutarlos; usa versiones estables fijadas en el lockfile.

## Arquitectura
- Next.js App Router, React, TypeScript estricto y Tailwind.
- Supabase/PostgreSQL para persistencia real cuando haya credenciales; RLS y operaciones monetarias en servidor/funciones SQL.
- Decimal.js para dinero. Nunca usar cálculos monetarios binarios sin redondeo definido.
- Zod valida entradas en servidor; React Hook Form para formularios.
- UI accesible, responsive, en español y con identidad visual del proyecto.
- Transacciones de inventario/venta deben ser atómicas e idempotentes; historial de ventas inmutable.

## Finanzas
- Separar ventas, costo de ventas, gastos, compras de inventario, capital, retiros e inversiones.
- No contabilizar compras de mercancía como gasto operativo y nuevamente como costo de venta.
- Conservar costos y precios históricos en cada línea de venta.
- Insights deben explicar periodo, fuente y regla usados; cualquier proyección debe etiquetarse como estimación.

## Flujo de trabajo
- Actualizar `docs/PROJECT_STATUS.md` con avances, archivos, dependencias, pruebas reales, limitaciones y pendientes.
- No afirmar que se ejecutaron pruebas o escaneos que no se llevaron a cabo.
- Añadir pruebas para cálculos de dinero, existencias, autorizaciones y reportes antes de cerrar los módulos.
