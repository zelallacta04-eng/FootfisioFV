# Correo de confirmación de citas (opcional)

Cuando una persona solicita una cita en la página pública, puede escribir su correo (es opcional).
Si lo hace, recibe un mensaje con la fecha, la hora y el especialista. Si no escribe correo, la cita se guarda igual.

El correo no incluye el motivo de la consulta, para no exponer datos de salud si alguien escribe mal su dirección.

Se puede usar **Mailjet** (200 correos al día gratis) o **Brevo** (300 al día gratis). Basta con configurar uno.
Si están los dos, se usa Mailjet.

## Opción A: Mailjet
1. Crea una cuenta en https://www.mailjet.com y confirma tu correo.
2. En **Account settings → Senders & domains**, agrega tu correo como remitente y valídalo con el enlace que te llega.
3. En **Account settings → REST API → API Key Management (Master API key)**, copia la **API Key** y la **Secret Key**.
4. En Render → **Environment**, agrega:
   - `MAILJET_API_KEY`: la API Key.
   - `MAILJET_SECRET_KEY`: la Secret Key.
   - `MAIL_FROM_EMAIL`: el correo validado en el paso 2.
   - `MAIL_FROM_NAME`: el nombre que verá el paciente (por defecto `FootFisio`).

## Opción B: Brevo
1. Crea una cuenta en https://www.brevo.com.
2. En **Senders, domains & dedicated IPs → Senders**, agrega y verifica tu correo.
3. En **SMTP & API → API keys**, crea una clave.
4. En Render → **Environment**, agrega `BREVO_API_KEY`, `MAIL_FROM_EMAIL` y `MAIL_FROM_NAME`.

Si faltan las claves o `MAIL_FROM_EMAIL`, el sistema no envía correos y todo lo demás funciona igual.

## Notas
- Si el remitente es una cuenta de Gmail, algunos mensajes pueden caer en spam. Con un correo de dominio propio (por ejemplo `citas@tuclinica.com`) la entrega es mejor.
- Límite anti-abuso: una misma dirección no recibe más de un correo cada 10 minutos, y una misma conexión no más de 5 por hora.
- Si el proveedor rechaza el envío, el motivo queda en **Logs** de Render, en líneas que empiezan con `[email]`.
