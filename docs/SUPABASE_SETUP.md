# Conexión y validación de Supabase

## Estado

La rama ahora incorpora una ruta separada para SUPABASE DE PRUEBAS con Supabase SSR, cookies seguras, Auth, middleware de sesión y RPC de caja, compra y venta. El modo está deshabilitado si no se configura explícitamente; no hay fallback a localStorage. DEMO LOCAL continúa en / y la selección está en /mode. Producción permanece deshabilitada.

El workflow conserva las pruebas PostgreSQL y añade un job con Supabase CLI, GoTrue, JWT y PostgREST reales sobre un stack efímero en GitHub Actions. La aplicación solo usa URL pública y clave anon. No usa la clave service_role en el navegador.

## Reglas para el entorno de prueba

1. Crear una instancia Supabase dedicada exclusivamente a Papelería Leon Bauer y marcada como prueba. No reutilizar una base de otro proyecto.
2. Guardar las URL y claves solo en el almacén de secretos del entorno autorizado. Nunca pegar una service_role key en la interfaz, archivos del repositorio, variables NEXT_PUBLIC o consola del navegador.
3. Para levantar la instancia local, instalar Docker y Node 22, configurar únicamente variables de prueba desde .env.example, y ejecutar npx supabase start en este repositorio. supabase/config.toml deshabilita el registro público y limita el stack al proyecto ficticio de Papelería Leon Bauer.
4. supabase start utiliza la configuración local; luego npx supabase db reset aplica 001–006 desde cero. Las fixtures de supabase/tests/local_seed.sql son ficticias.
5. GitHub Actions verifica GoTrue, sesiones/JWT, PostgREST, RLS, RPC, concurrencia e idempotencia con el stack local completo. El job PostgreSQL simple se conserva como verificación independiente.
6. No transferir datos DEMO al entorno. No ejecutar supabase db push ni migraciones contra producción durante esta fase.

## Migraciones

Los archivos supabase/migrations/ están numerados y deben aplicarse de menor a mayor a una base Supabase dedicada vacía. Las migraciones 001–003 corresponden a la secuencia previa no aplicada; 004–006 extienden seguridad, caja y operaciones. No editar migraciones que ya hayan sido aplicadas en otro entorno: generar una migración correctiva posterior y respaldar primero el esquema.

La validación automatizada utiliza:

- supabase/tests/bootstrap.sql: roles anon, authenticated, service_role y funciones/tablas mínimas de Auth para PostgreSQL.
- supabase/tests/verify.sql: creación de perfiles, bootstrap de propietario, permisos, RLS, idempotencia de venta/cancelación y cierre de caja.
- supabase/tests/concurrency.sh: dos vendedores venden en paralelo sobre existencias limitadas.

No interpretar la prueba de CI como configuración completa de Supabase.

## Primer propietario

El trigger asigna seller por defecto a cuentas nuevas y la configuración local deshabilita el registro público. Crea al primer usuario desde un entorno administrativo Supabase dedicado y confirma su UUID Auth. Después, ejecuta npm run supabase:bootstrap-owner desde una terminal administrativa aislada con SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY y PLB_INITIAL_OWNER_AUTH_USER_ID definidos solo en el proceso seguro. El script verifica que el usuario exista, busca un propietario vigente y llama a public.bootstrap_first_owner(uuid), que exige JWT service_role y un bloqueo advisory. El script no imprime la clave.

Para recuperación, usa el mismo procedimiento controlado solo si no existe ningún perfil con rol owner y tras confirmar identidad/UUID del titular. Si aún hay un owner, requiere un procedimiento de transferencia aprobado y una migración/RPC auditada; el bootstrap nunca sustituye ni crea un segundo propietario. No ejecutar este proceso con usuarios de prueba en una base productiva.

La función no permite crear un segundo propietario. rpc_set_profile_role permite al propietario asignar roles seller y admin, pero no transferir el rol owner.

## Respaldo y recuperación

- DEMO: exportar el JSON versionado desde la pantalla correspondiente. Restaurar valida estructura, referencias, movimientos, cantidades, totales y cortes antes de sustituir los datos; el flujo guarda un respaldo local previo.
- Supabase: no existe todavía un comando de respaldo/restauración productivo de esta aplicación. Para una futura prueba, usar el mecanismo oficial de backup del proyecto Supabase o pg_dump sobre la instancia aislada, guardar el archivo cifrado y verificar restauración en otra base vacía antes de usarlo.
- No importar un respaldo DEMO a la base real: son formatos y fuentes distintas.

## Alcance implementado y límites pendientes

- Implementados: selector explícito de entorno, login/logout, renovación/validación de sesión, recuperación de contraseña, perfil/rol en servidor, protección de rutas, catálogo sin pedir costos, caja, ventas y compras mediante RPC.
- Los errores de conexión se muestran y no se repiten en localStorage. La clave idempotente de la venta se conserva junto con el carrito en sessionStorage únicamente para reintentar la solicitud de Supabase.
- CI valida la pila Supabase local. Aún no se ha conectado una instancia hospedada ni datos comerciales.
- Pendiente: gestión/invitación de usuarios en UI, creación/edición de productos y proveedores por RPC, cambio de precio, cancelaciones y devoluciones desde la interfaz, finanzas e informes conectados, validación del modo test con un proyecto aislado de usuario, rotación de claves y recuperación ensayada.
- La propuesta para que vendedor solicite una devolución/cancelación y un administrador la autorice sigue pendiente de aprobación; la política SQL actual no se modificó en esta iteración.
