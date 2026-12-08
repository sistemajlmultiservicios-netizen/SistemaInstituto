# Instituto JLOPEZ — actualización 1.3
Actualiza el sistema que ya está operando. No borra ni reinicia la base.

## Instalar
1. Supabase: en SQL Editor > New query, pegá y ejecutá 03_ACTUALIZACION_v1.3.sql UNA vez. Está dentro de una transacción; si falla, no publiques la actualización y conservá el error.
2. Supabase: Settings > API Keys > Secret keys. Copiá una clave sb_secret_... de este proyecto. No la envíes por chat ni la subas a GitHub.
3. Vercel: Settings > Environment Variables. Agregá SUPABASE_SECRET_KEY con esa clave, para Production (y Preview si lo usás). Conservá ADMIN_EMAIL que ya configuraste.
4. GitHub: descomprimí este paquete y subí las carpetas public y api y los demás archivos a la raíz de tu repositorio existente, reemplazando los que tengan el mismo nombre. Vercel realizará un nuevo despliegue. No borres la versión anterior de la base.
5. Ingresá como admin con tu contraseña actual. No se modifica el administrador ni su contraseña.

## Usuarios
En Usuarios > Nuevo usuario se eligen nombre de usuario, nombre completo, rol y contraseña (8–72 caracteres). El sistema crea la identidad y el perfil jl_users automáticamente. Editar permite cambiar nombre, rol y habilitación. Contraseña permite restablecer la de otro usuario. Solo un administrador habilitado puede gestionar usuarios. No se ingresan correos en la interfaz. Las identidades internas de nuevas cuentas no reciben correos; el administrador restablece sus contraseñas. Supabase Auth mantiene las contraseñas protegidas y autentica los usuarios. No cambies los correos internos en el dashboard. Mantener el registro público de Supabase deshabilitado.

## Intensivos
Cursos > Cursos intensivos (o menú lateral). Creá un intensivo con nombre, edición, docente, precio total, fechas y cupo opcional. Tres fechas iniciales editables, agregá o quitá días.
En Alumnos / Inscribir se busca por nombre o DNI. Si existe otra inscripción activa o finalizada, se muestra el aviso de alumno del instituto. Marcá la bonificación y elegí un porcentaje de 0–100 y motivo; se guarda el precio original, descuento y total. El saldo vence el primer día. Se puede abonar en partes, antes del curso y liquidar saldos vencidos después.
Cobrar usa los medios existentes (efectivo contado, transferencia, débito, crédito, Mercado Pago, otro); Mixto permite repartir un abono en dos o más medios sin duplicar la caja. Cada parte es un movimiento, todos se registran juntos o ninguno. Los importes se validan contra el saldo. Las anulaciones conservan el historial.
Una vez terminado (marcá Finalizada o esperá a que pase la fecha del último día), Archivar o Eliminar de activos lo retiran del listado operativo sin eliminar datos. Se pueden ver y restaurar desde Ver archivo. Las inscripciones, importes, cobros, saldos y movimientos permanecen. Los reportes incluyen los históricos.

## Verificación
Probá un caso de usuario de caja separado y un alumno/curso identifícados como pruebas en un entorno de prueba antes de operar. No registres cobros ficticios como reales.
Los archivos SQL quedan fuera de public y no se publican en la web.
