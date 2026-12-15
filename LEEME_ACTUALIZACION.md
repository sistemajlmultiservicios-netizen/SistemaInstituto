# Instituto JLOPEZ · versión 1.8
## Actualización de la instalación existente (v1.5 a v1.7)
1. Antes de actualizar, guardá un respaldo de tu base de datos Supabase y del repositorio GitHub.
2. En Supabase, entrá a **SQL Editor → New query**, copiá y ejecutá TODO el archivo `08_ACTUALIZACION_V18.sql`. Esperá que termine sin errores. Es acumulativo: no ejecutes 06 ni 07 antes o después.
3. Descomprimí el ZIP. En GitHub reemplazá el contenido del proyecto con las carpetas `public`, `api` y el archivo `vercel.json` de este paquete. No anides estos archivos dentro de una carpeta adicional. El SQL se ejecuta en Supabase, no en Vercel.
4. Aguardá el nuevo despliegue de producción en Vercel. Abrí tu sitio y recargá mediante Ctrl+F5 (o actualizá la PWA). Tiene que verse **v1.8** en la portada o en el encabezado. Si ves el menú antiguo o la versión anterior, todavía estás usando el despliegue anterior.
5. Ingresá con la cuenta existente. No hacen falta nuevas variables de Vercel, Prisma ni credenciales. La pantalla comprueba que la base sea v1.8. No vuelvas a aplicar archivos SQL antiguos después de la actualización.

## Inscripción y curso: dos obligaciones independientes
En Ediciones indicá el valor de inscripción, el valor completo del curso SIN inscripción y la cantidad de cuotas. En Nueva inscripción, el descuento afecta exclusivamente al curso.
Ejemplo: curso $350.000, inscripción $20.000, 6 cuotas (ajuste de centavos al principio).
| ¿Qué abona? | Capital cobrado hoy | Saldo inscripción | Saldo curso |
|---|---:|---:|---:|
| Solo inscripción | $20.000 | $0 | $350.000 |
| Inscripción y cuota | $78.333,34 | $0 | $291.666,66 |
| Inscripción y totalidad del curso | $370.000 | $0 | $0 |
| Paga al inicio | $0 | $20.000 | $350.000 |

Los medios aparecen solamente para los conceptos seleccionados. Si cobra inscripción y curso, puede elegir medios distintos para cada uno. Disponibles contado, transferencia, débito, crédito, Mercado Pago, otro y mixto; las tarjetas tienen plan/coeficiente e interés adicional opcionales. El capital aplicado al saldo nunca incluye los recargos.
Si paga al inicio, no se registra movimiento de caja; el vencimiento de inscripción se fija en el inicio de la edición o en la fecha de inscripción si esta es posterior. Las cuotas internas del curso tienen su propio primer vencimiento.
Secretaría puede inscribir sin recaudar, y caja puede cobrar después; por permisos existentes, solamente administración puede hacer la inscripción y el cobro simultáneamente. Abrí caja antes de realizar cobros, salvo cargas históricas autorizadas.

**Importante sobre inscripciones anteriores:** no se modifican ni recategorizan pagos previos automáticamente, porque un anticipo viejo puede corresponder a inscripción o curso y no hay manera segura de adivinarlo. Revisá los registros anteriores que tengan saldos incorrectos. No cobres nuevamente una inscripción ya abonada. En el módulo de cuotas podés consultar los movimientos asociados y, si corresponde, corregir alguna cuota pendiente. Si el cobro anterior quedó registrado con un concepto incorrecto, revisá el comprobante y las anulaciones autorizadas antes de realizar una corrección; no se borran operaciones de caja.

## Editar o eliminar
- En Inscripciones y alumnos, desplegá el curso y la edición: cada alumno tiene **Editar datos**, **Editar inscripción**, **Cuotas** y **Eliminar / baja**.
- Editar inscripción permite corregir alumno, edición, turno, fechas, inscripción, total del curso, cantidad de cuotas y bonificación cuando no hay historial. Si un concepto tiene movimientos (también anulados) o planes de pago, no se reescribe su historial; se permite corregir por separado el otro concepto sin historia y el turno. No se cambia alumno, edición o fecha original de una inscripción con historial.
- En Cuotas se mantiene la edición individual de cuotas pendientes, con las restricciones de lo cobrado y de refinanciaciones. Anular una operación por error es una acción separada y autorizada en Caja; no equivale a una devolución de dinero.
- Administración puede eliminar una inscripción de prueba sin movimientos ni plan de pago y, opcionalmente, la ficha si no pertenece a ninguna otra inscripción. También puede eliminar fichas sin inscripción. No borra otras inscripciones.
- Si hay historial, o si opera Secretaría, la opción da de baja la inscripción y cancela su saldo pendiente; los movimientos y comprobantes quedan intactos, y en caja se identifica al alumno de baja. El filtro De baja permite consultarlo. Las bajas sin historial financiero pueden eliminarse definitivamente desde ese filtro con un administrador.

## Cierre y archivo
En Ediciones configurá duración en meses y, opcionalmente, fecha final explícita. Por defecto se propone la cantidad de cuotas como duración inicial; ajustala si no coincide. El fin automático se toma de esa fecha o de inicio + meses. El día final completo se considera incluido. Las ediciones vencidas pasan a Finalizada/archivada al ingresar o actualizar el sistema (no es una tarea programada en segundo plano). Las ediciones existentes sin fin ni duración requieren que completes uno de esos datos: no se inventan fechas de cierre.
El botón Cerrar y archivar queda disponible para cierres manuales. Ver archivo muestra las ediciones cerradas; Inscripciones y alumnos permite alternar ediciones activas/archivadas. Siguen visibles los cobros, deudas, honorarios e informes, y se puede cobrar una deuda de un alumno activo aunque su edición esté archivada. No se admiten inscripciones nuevas en ediciones cerradas. Se preserva la gestión de archivo de cursos intensivos.

## Tarjetas y comprobantes
En Configuración → Nueva tarjeta / plan: agregá tarjeta, plan (p. ej. Naranja X / Plan Z), coeficientes de 1 a 12 cuotas. Un casillero vacío significa no disponible. Son multiplicadores: 1,00 sin recargo, 1,25 recargo del 25%. Configurá los valores reales del operador. El interés manual adicional se calcula sobre la misma base; es opcional. Se mantienen pagos mixtos, parciales, adelantos, WhatsApp, comprobantes, gestión de docentes y caja. La participación docente se calcula sobre la base del curso cobrada, sin inscripción ni recargo de tarjeta, respetando los importes históricos. El sistema no procesa pagos ni devoluciones de tarjeta y sus comprobantes son administrativos.
 
## Instalar PWA
Con el sitio actualizado y servido por HTTPS, ingresá y tocá Instalar app.
- Chrome/Edge en PC o Android: botón Instalar o menú del navegador → Instalar aplicación/Añadir a pantalla de inicio.
- Safari en iPhone/iPad: Compartir → Añadir a pantalla de inicio.
La PWA tiene nombre, icono, inicio independiente y aviso sin Internet. No guarda datos personales ni operaciones financieras en la caché del service worker. Necesita Internet para iniciar sesión, consultar y registrar cualquier operación.

## Validación previa al uso
Se probó la sintaxis de JavaScript, los cuatro modos de cobro, bonificaciones, centavos, recargos, pagos mixtos, saldos, bajas, filtros de archivo, fechas, permisos e integridad de recursos PWA usando datos ficticios. El script de cálculo se ejecuta opcionalmente con `node tests/calculos.cjs` desde la carpeta del proyecto. No se ejecutó la migración en tu Supabase ni se realizó una prueba de instalación en un navegador real. Verificá la migración y un flujo de inscripción de control antes de utilizar la versión con datos reales.
