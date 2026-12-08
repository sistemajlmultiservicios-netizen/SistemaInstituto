# Instituto JLOPEZ — Gestión administrativa
Versión 1.1 — inicio con usuario y contraseña. Versión web estática preparada para GitHub + Vercel. No necesita Prisma, Docker, Node.js ni Visual Studio Code para desplegar. Supabase PostgreSQL y Auth se utilizan directamente desde el navegador.

## 1. Crear la base de datos
1. Abrí https://supabase.com/dashboard/project/vomdvvsmlzyfkkttfdjn y confirmá que corresponde al Instituto (no al taller).
2. Si ya ejecutaste la instalación, comprobá en Table Editor que existan las tablas jl_students, jl_teachers, jl_courses, jl_editions, jl_enrollments, jl_installments, jl_users, jl_expenses, jl_cash_sessions y jl_movements. No vuelvas a ejecutar el script si la instalación ya terminó.
3. En SQL Editor > New query, copiá todo el contenido de 01_CREAR_BASE_INSTITUTO.sql y presioná Run. Ejecuta una transacción: si hay un error, no continúes; enviá el mensaje de error. No elimina ni reemplaza tablas existentes.
4. En Authentication > Users > Add user > Create new user, creá tu cuenta con el correo interno admin@instituto-jlopez.example y una contraseña fuerte, elegida por vos. Activá Auto Confirm User (el correo interno no recibe mensajes).
5. En SQL Editor ejecutá 02_ACTIVAR_ADMINISTRADOR.sql sin modificarlo.
6. En Authentication, deshabilitá el registro público (Allow new users to sign up). Creá los demás usuarios desde el panel con el formato nombre@instituto-jlopez.example (ej. caja@instituto-jlopez.example para entrar como caja); luego habilitalos y asignales roles en el sistema. Si ya creaste una cuenta con correo real, también podés escribir ese correo en Usuario para entrar. Para habilitar un administrador con correo real, sustituí el correo interno en el SQL 02. Los alias internos requieren confirmación manual y no reciben correos de recuperación.
7. No compartas contraseña, service_role, secret key ni acceso administrativo. La aplicación solo contiene la clave pública publishable.

Si ya instalaste la versión 1.0, no vuelvas a ejecutar el script 01; creá o habilitá el usuario admin como se explicó.

## 2. Subir a GitHub
1. Descomprimí el ZIP.
2. Creá un repositorio nuevo, preferiblemente privado, en https://github.com/new.
3. Abrí Add file > Upload files. Subí los archivos de la raíz DESCOMPRIMIDOS, incluida la carpeta public completa. No subas el ZIP como un único archivo.
4. Guardá con Commit changes.

## 3. Vercel
1. Entrá en https://vercel.com/new y elegí Import Git Repository.
2. Seleccioná el repositorio que acabás de crear.
3. Usá Framework Preset: Other. Root Directory: raíz del repositorio (.). Output Directory: public. No hace falta Build Command ni Install Command. El archivo vercel.json ya define estas opciones.
4. Presioná Deploy. Vercel servirá public/index.html al entrar a la dirección del proyecto.
5. Abrí la URL que Vercel te asignó e ingresá con el usuario admin y la contraseña que elegiste en Supabase.

No necesitás configurar variables de entorno en Vercel: la dirección y la clave pública del proyecto ya están en public/app.js. Los SQL quedan fuera de la carpeta publicada.

## 4. Verificación antes de usar datos reales
- Confirmá que sin iniciar sesión no se puedan ver datos.
- Ingresá como administrador.
- Cargá un profesor, un curso y una edición de prueba.
- Cargá un alumno de prueba e inscribilo; comprobá que se generen sus cuotas.
- Abrí una caja de prueba, registrá un cobro parcial y un egreso; verificá los saldos y cierra la caja.
- Probá otro usuario con rol de cajero o secretaría; verificá los permisos.
- Usá un ambiente de prueba o registros claramente identificados y no contabilices operaciones ficticias como reales. La app registra el medio de pago; no procesa pagos bancarios ni genera facturas fiscales.

## Archivos
- public/index.html: pantalla de entrada.
- public/app.js: aplicación, autenticación y conexión a Supabase.
- public/style.css: interfaz.
- vercel.json: configuración de despliegue.
- 01_CREAR_BASE_INSTITUTO.sql: tablas, funciones, políticas de seguridad.
- 02_ACTIVAR_ADMINISTRADOR.sql: habilitación de un usuario existente.
- README.md: esta guía.

La aplicación no incluye datos reales, ni claves administrativas. La creación del esquema y la prueba de funcionamiento en Supabase se deben completar en el proyecto del usuario.
