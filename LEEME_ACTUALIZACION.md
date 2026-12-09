# Instituto JLOPEZ v1.5 — WhatsApp y liquidación por porcentaje
Actualiza la versión 1.4 que ya funciona. No cambia usuarios ni contraseñas, ni requiere variables en Vercel.

## Instalación (2 pasos)
1. Supabase > SQL Editor > New query: ejecutar TODO 05_WHATSAPP_Y_REPARTO.sql. Si falla, la transacción no modifica la base. No volver a ejecutar SQL 01, 02, 03 o 04.
2. GitHub: reemplazar las carpetas public y api y el archivo vercel.json con los incluidos. Esperar el despliegue Ready en Vercel y recargar con Ctrl+F5. Ingresar como siempre.

## WhatsApp
En Alumnos y Profesores, completar Teléfono / WhatsApp (preferentemente formato internacional +54 9 código de área y número sin 15).
- Inscripciones: comprobante y WhatsApp, tanto regular como intensivo.
- Cuotas: Cobrar / Adelantar, Historial de pagos (cada recibo), WhatsApp último pago y Avisar vencimiento para saldos vencidos.
- Caja: WhatsApp por movimiento de cuota u honorario confirmado.
- Pagos a profesores: WhatsApp por cada pago y resumen de liquidación de la edición.
- Después de registrar una inscripción, cobro o pago, se abre el comprobante.
En cada caso se revisa el destinatario, número y texto antes de abrir WhatsApp. El operador confirma el envío dentro de WhatsApp. No hay envío automático, API comercial ni adjuntos PDF automáticos; se comparte el comprobante como texto y se conserva Imprimir.
Los abonos mixtos creados desde esta versión tienen una referencia conjunta; los movimientos mixtos anteriores se muestran individualmente, ya que no tenían una referencia común. No se envían comprobantes de pagos totalmente anulados.

## Reparto docente
Por defecto 30% profesor / 70% instituto en cada edición, incluyendo las existentes. El porcentaje restante se calcula automáticamente. Ej. si se cobran $100.000, docente $30.000, instituto $70.000; si ya se abonaron $20.000 al docente, saldo $10.000.
En Ediciones y Cursos intensivos se puede elegir un porcentaje de 0 a 100 (hasta dos decimales). En Pagos a profesores > Reparto también se modifica (administración).
Se calcula sobre matrículas y cuotas efectivamente cobradas, excluyendo anulaciones y considerando descuentos y abonos parciales. No sobre lo facturado ni el valor futuro de las cuotas. El reparto es acumulado por edición. El saldo es la parte docente menos lo ya pagado; si queda negativo, se muestra como adelanto.
El porcentaje elegido se aplica a TODA la recaudación de esa edición, incluso la anterior al cambio. Los pagos realizados y montos de caja no cambian. Los acuerdos de monto fijo anteriores se conservan en la base como dato histórico, pero la liquidación ahora usa porcentajes; revisá el reparto de las ediciones existentes que tenían condiciones especiales.
Los profesores ya asociados a movimientos nuevos se registran en el pago. Para pagos antiguos se sugiere el docente actualmente asignado; el operador confirma el destinatario antes de enviar.
No se realizan movimientos automáticos de caja: el pago al docente se registra con Abonar o Caja.
