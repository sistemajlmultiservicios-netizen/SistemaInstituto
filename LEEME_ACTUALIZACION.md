# Instituto JLOPEZ — actualización 1.4: acceso simplificado

No requiere variables de entorno, Prisma, Docker ni instalar programas. Vercel solo sirve la web.
La base continúa siendo Supabase y se mantienen los alumnos, cursos, cuotas, caja y movimientos.

## Instalación (solo dos pasos)
1. En Supabase, proyecto Instituto JLOPEZ, SQL Editor > New query: pegá y ejecutá todo el archivo 04_ACTUALIZACION_COMPLETA.sql. Incluye las mejoras de intensivos de la versión 1.3, así que no ejecutes SQL anteriores. Es una única transacción. Si falla, no continúes: la transacción revierte los cambios.
2. Descomprimí el ZIP y reemplazá los archivos/carpetas coincidentes en la raíz de tu repositorio GitHub (public, api, vercel.json). Vercel desplegará la web automáticamente. Esperá Ready y recargá con Ctrl+F5.

No agregues ADMIN_EMAIL ni SUPABASE_SECRET_KEY. Si estaban configuradas, podés dejarlas; la versión 1.4 no las utiliza.
El administrador conserva su usuario admin y contraseña anterior (se importa su hash bcrypt, no la contraseña).
Por seguridad, todos deberán volver a iniciar sesión después de actualizar. Si un usuario antiguo no tenía alias, su perfil histórico permanece; un administrador puede crear una nueva cuenta desde el sistema.

## Usuarios
Menú Usuarios > Nuevo usuario: usuario, nombre, contraseña (mínimo 8 caracteres), rol.
No se crean identidades nuevas en Authentication. La tabla instituto_usuarios guarda el alias y hash bcrypt; jl_users conserva rol, nombre, estado e ID histórico.
Editar permite cambiar permisos, activar o desactivar; Contraseña permite cambiarla incluso para admin. Los cambios revocan las sesiones del usuario afectado.
Las sesiones duran 12 horas y se guardan solo en la pestaña. Cinco intentos fallidos bloquean temporalmente el usuario. No compartir contraseñas ni claves secretas.
Las tablas de negocio no se pueden consultar directamente con la clave pública: cada petición verifica una sesión y los permisos. La actualización deshabilita los endpoints anteriores del instituto, sin borrar los usuarios que existían en Authentication.

## Cursos intensivos
Se mantienen las funciones de v1.3: fechas libres, descuentos, identificación de alumnos existentes, cobros parciales y mixtos, archivo y restauración sin eliminar movimientos de caja.
Para comprobar, usá una cuenta de prueba con rol caja y verificá que no pueda administrar usuarios. No ingreses cobros ficticios como reales.

## Importante
La modificación debe ejecutarse en la base existente de Instituto JLOPEZ, no en otro proyecto.
El SQL está fuera de public y no se expone como página web. No requiere subir contraseñas al repositorio.
