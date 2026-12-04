# Conexión y validación de Supabase

## Estado

La aplicación todavía no tiene cliente Supabase ni autenticación conectada. La persistencia operativa sigue siendo DEMO LOCAL en el navegador. Las migraciones son una preparación técnica y no se han aplicado a un proyecto Supabase con datos reales. El CI valida PostgreSQL 17 con un shim de Auth mínimo, no el producto Supabase completo.

## Reglas para el entorno de prueba

1. Crear una instancia Supabase dedicada exclusivamente a Papelería Leon Bauer y marcada como prueba. No reutilizar una base de otro proyecto.
2. Guardar las URL y claves solo en el almacén de secretos del entorno autorizado. Nunca pegar una service_role key en la interfaz, archivos del repositorio, variables NEXT_PUBLIC o consola del navegador.
3. Usar primero la instancia local/aislada; el procedimiento de CI en .github/workflows/ci.yml ejecuta las migraciones SQL ordenadas sobre un PostgreSQL efímero desde cero.
4. Comparar el esquema Supabase real con el shim de CI. La prueba actual no cubre GoTrue/JWT reales, Storage, Realtime ni políticas específicas de una instancia hospedada.
5. No transferir datos DEMO al entorno. No ejecutar supabase db push ni migraciones contra producción durante esta fase.

## Migraciones

Los archivos supabase/migrations/ están numerados y deben aplicarse de menor a mayor a una base Supabase dedicada vacía. Las migraciones 001–003 corresponden a la secuencia previa no aplicada; 004–006 extienden seguridad, caja y operaciones. No editar migraciones que ya hayan sido aplicadas en otro entorno: generar una migración correctiva posterior y respaldar primero el esquema.

La validación automatizada utiliza:

- supabase/tests/bootstrap.sql: roles anon, authenticated, service_role y funciones/tablas mínimas de Auth para PostgreSQL.
- supabase/tests/verify.sql: creación de perfiles, bootstrap de propietario, permisos, RLS, idempotencia de venta/cancelación y cierre de caja.
- supabase/tests/concurrency.sh: dos vendedores venden en paralelo sobre existencias limitadas.

No interpretar la prueba de CI como configuración completa de Supabase.

## Primer propietario

El trigger asigna seller por defecto a cuentas nuevas. El primer propietario se establece una sola vez mediante public.bootstrap_first_owner(uuid), que exige contexto service_role y bloquea la elección con un advisory lock. Esta llamada debe ejecutarse desde un backend/entorno de administración confiable que use la clave service_role sin exponerla al cliente. No llamar desde SQL Editor de producción ni habilitar la función a usuarios autenticados hasta confirmar el contexto real de JWT Supabase y el procedimiento de recuperación.

La función no permite crear un segundo propietario. rpc_set_profile_role permite al propietario asignar roles seller y admin, pero no transferir el rol owner.

## Respaldo y recuperación

- DEMO: exportar el JSON versionado desde la pantalla correspondiente. Restaurar valida estructura, referencias, movimientos, cantidades, totales y cortes antes de sustituir los datos; el flujo guarda un respaldo local previo.
- Supabase: no existe todavía un comando de respaldo/restauración productivo de esta aplicación. Para una futura prueba, usar el mecanismo oficial de backup del proyecto Supabase o pg_dump sobre la instancia aislada, guardar el archivo cifrado y verificar restauración en otra base vacía antes de usarlo.
- No importar un respaldo DEMO a la base real: son formatos y fuentes distintas.

## Pendientes para conexión de la aplicación

- Añadir Auth UI y middleware del lado servidor.
- Diseñar configuración de modo que muestre y confirme DEMO o BASE DE DATOS; impedir cambios automáticos.
- Implementar repositorios Supabase y llamadas RPC desde el servidor, manteniendo claves privilegiadas fuera del navegador.
- Probar perfiles/roles con JWT reales y lectura directa REST/PostgREST.
- Añadir procedimiento de rotación de claves, recuperación y restauración ensayada.
- Solo después de una auditoría de seguridad independiente, autorizar una instancia piloto sin datos comerciales hasta aprobar sus pruebas.
