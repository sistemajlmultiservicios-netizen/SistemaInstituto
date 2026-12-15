# Instituto JLOPEZ · versión 1.7
## Actualización de un sistema existente v1.5 / v1.5.1 / v1.6
1. Conservá una copia de respaldo del proyecto Supabase (base de datos y repositorio).
2. En Supabase, abrí **SQL Editor → New query**, copiá todo el contenido de `07_INSCRIPCION_Y_TARJETAS.sql` y presioná **Run**. El archivo es acumulativo: no hace falta ejecutar 06 antes si ya tenés 1.5 o 1.6.
3. Si la consulta termina sin errores, descomprimí este ZIP y subí sus archivos al repositorio actual de GitHub, reemplazando los del sistema. Las carpetas `public` y `api` y el archivo `vercel.json` deben quedar en la raíz.
4. Esperá el despliegue automático de Vercel. Recargá con Ctrl+F5 e ingresá con tus usuarios existentes.
**No volver a ejecutar migraciones antiguas después de instalar 07. No se necesitan nuevas claves ni variables de Vercel.**

## 1. Inscripción y curso separados
En **Ediciones** se configuran dos importes distintos: Valor de inscripción y Valor total del curso (sin inscripción), además de la cantidad de cuotas. La cuota se calcula automáticamente.
- Nueva inscripción: seleccioná alumno, edición, turno y eventualmente bonificación. El descuento afecta solo el curso.
- Cobro de inscripción: completo, parcial o pendiente.
- Cobro del curso: completo, primera cuota, anticipo, o sin cobro hasta el inicio.
- Elegí medios por separado para inscripción y curso. Se admiten contado, transferencia, tarjeta de débito/crédito, Mercado Pago, otros y mixto.
- El sistema genera una deuda de inscripción independiente (número 0) y las cuotas del curso. Si una inscripción se paga hoy, no descuenta importe alguno de las cuotas del curso.
- Caja, cuotas, ficha del alumno y comprobantes diferencian ambos conceptos.
- La participación del profesor se calcula sobre la base del curso efectivamente cobrada, sin cuotas nuevas de inscripción ni recargos de tarjeta. Los importes históricos mantienen su categoría y reparto anterior. Los planes de pago refinancian únicamente cuotas vencidas del curso.
- Las ediciones ya existentes conservan su configuración. Las inscripciones previas NO reciben cargos adicionales ni se reinterpretan anticipos históricos. Revisá y actualizá el valor de inscripción de cada edición para las altas futuras.

## 2. Configuración de tarjetas
Ingresá como administrador y abrí **Configuración → Nueva tarjeta / plan**.
- Nombre de tarjeta, por ejemplo Naranja X.
- Nombre del plan, por ejemplo Plan Z.
- Coeficientes desde 1 hasta 12 cuotas, cada uno editable. Un casillero vacío significa que esa cantidad no está disponible.
- Los coeficientes son multiplicadores: 1,00 = sin recargo; 1,25 = 25% adicional. Hasta 6 decimales. Configurá los valores reales que te informa tu operador de cobros.
- Se pueden crear varios planes para la misma tarjeta, y desactivar los que ya no se usan.
- No hay valores reales precargados para evitar inventar condiciones de financiación.

## 3. Cobrar con tarjeta
Al registrar una inscripción, una cuota, un anticipo o el curso completo:
- Seleccioná tarjeta de crédito/débito; si corresponde, seleccioná la tarjeta y el plan configurados.
- Elegí las cuotas de la tarjeta. El sistema propone aplicar el coeficiente, pero podés desactivarlo.
- Podés activar o desactivar un interés adicional (%) independiente. Se suma sobre el mismo importe base, no se capitaliza sobre el coeficiente.
- Antes de confirmar verás importe base, recargo por coeficiente, interés adicional, total a cobrar y valor aproximado de cada cuota de tarjeta.
- En un pago mixto distribuí el importe base entre los medios; el recargo se aplica solo a la parte pagada con tarjeta.
- El monto base se aplica a la deuda del alumno; el recargo no crea deuda adicional ni genera comisión docente. Caja registra el importe efectivamente cobrado (base + recargo). El detalle de tarjeta/plan/cuotas/coeficiente queda congelado en el movimiento aunque cambies la configuración luego.
- Las cuotas de tarjeta son independientes de las cuotas internas del curso. El sistema registra el pago; no procesa cargos ni liquida comisiones o acreditaciones del proveedor, y no devuelve dinero automáticamente. Los comprobantes son administrativos, no fiscales.

### Ejemplos ficticios
Inscripción $20.000 + curso $300.000 en 6 cuotas de $50.000.
- Solo inscripción en efectivo: caja +$20.000, inscripción $0 pendiente, curso $300.000 pendiente.
- Curso completo con coeficiente ficticio 1,25 en 3 cuotas: base $300.000, recargo $75.000, total $375.000, 3 cuotas de tarjeta de aproximadamente $125.000; curso $0 pendiente.
- Si además se aplica interés manual de 5%: $15.000 extra, total $390.000.
- Si se desactivan ambos intereses: se cobran $300.000.
- El 30% docente del curso completo es $90.000 en cualquiera de estos casos; no participa en la inscripción ni en recargos.

## 4. Conservación de funciones
Se mantienen los pagos parciales, mixtos, adelantados, comprobantes y WhatsApp, las bajas sin borrar caja, cursos intensivos, gastos fijos, honorarios, refinanciación, informes y usuarios. Los nuevos cobros agrupados se anulan completos y conservan su historial. No existe integración con una pasarela de pago ni devolución automática.

## 5. Validación
Se verificó la sintaxis JavaScript, la integridad del paquete, los cálculos y las reglas de saldo/reparto con datos ficticios. No se ejecutó el SQL en el proyecto real ni se completó una prueba integral de navegador. Antes de usarlo con datos reales, revisá que la migración termine sin errores y realizá un cobro de control.
