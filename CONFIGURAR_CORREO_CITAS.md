# Correo de confirmación de citas (opcional)

Cuando una persona solicita una cita en la página pública, puede escribir su correo (es opcional).
Si lo hace, recibe un mensaje con la fecha, la hora y el especialista. Si no escribe correo, la cita se guarda igual.

El correo no incluye el motivo de la consulta, para no exponer datos de salud si alguien escribe mal su dirección.

El envío se hace con **Brevo** (300 correos al día gratis).

## Flujo de recepción
1. El paciente solicita la cita en la web → queda **En espera** y recibe el correo "recibimos tu solicitud" (si dejó correo).
2. En **Inicio** y en **Agenda**, recepción ve la bandeja **Solicitudes por confirmar**, con botones para llamar, abrir WhatsApp, **Confirmar** y **Cancelar**.
3. Al confirmar o cancelar, el paciente recibe automáticamente un correo con la fecha, la hora y el especialista (si tiene correo en su ficha). Si no tiene correo, la bandeja lo indica para avisarle por teléfono.
4. El correo solo se envía cuando el estado **cambia** a Confirmada o Cancelada; volver a guardar la cita no lo reenvía. Si Brevo falla, la cita se actualiza igual y el error queda en los logs (`[email]`).

## Configurar Brevo
1. Crea una cuenta en https://www.brevo.com.
2. En **Senders, domains & dedicated IPs → Senders**, agrega y verifica tu correo remitente.
3. En **SMTP & API → API keys**, crea una clave (empieza por `xkeysib-`).
4. En Render → **Environment**, agrega:
   - `BREVO_API_KEY`: la clave del paso 3.
   - `MAIL_FROM_EMAIL`: el correo verificado en el paso 2.
   - `MAIL_FROM_NAME`: el nombre que verá el paciente (por defecto `FootFisio`).

Si faltan `BREVO_API_KEY` o `MAIL_FROM_EMAIL`, el sistema no envía correos y todo lo demás funciona igual.

## Migración desde Mailjet
Mailjet ya no se usa. Si tenías `MAILJET_API_KEY` y `MAILJET_SECRET_KEY` en Render, bórralas: ya no tienen efecto.

## Notas
- Si el remitente es una cuenta de Gmail, algunos mensajes pueden caer en spam. Con un correo de dominio propio (por ejemplo `citas@tuclinica.com`) la entrega es mejor.
- Límite anti-abuso: una misma dirección no recibe más de un correo cada 10 minutos, y una misma conexión no más de 5 por hora.
- Si Brevo rechaza el envío, el motivo queda en **Logs** de Render, en líneas que empiezan con `[email]`.
