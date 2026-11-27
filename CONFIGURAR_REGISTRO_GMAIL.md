# Registro de pacientes: código de verificación por Gmail

Se añadió a la portada el botón **Crear cuenta** y un formulario para nombre, Gmail, teléfono y contraseña. El código numérico vence en 10 minutos. Se limita la solicitud de códigos (un envío por minuto por correo) y se permiten hasta 5 intentos de verificación. El registro de cuenta se guarda en Cloudflare KV con la contraseña derivada mediante PBKDF2; no se guarda la contraseña en texto plano.

> Este módulo implementa la verificación y creación de la cuenta de paciente. Todavía no se integra como sesión autenticada dentro del panel ni vincula automáticamente las cuentas registradas a la gestión de citas. Antes de utilizar datos reales de pacientes, se necesita completar autenticación, sesiones y autorización server-side.

## 1. Crear cuenta en Resend
1. Entra a https://resend.com y crea una cuenta.
2. Añade y verifica un dominio para poder enviar desde una dirección propia. La dirección de remitente debe estar autorizada por Resend; no se debe usar el Gmail personal del paciente como remitente.
3. Genera una API key de Resend.

## 2. Crear Cloudflare KV
1. En Cloudflare, abre **Workers & Pages → KV**.
2. Crea un namespace, por ejemplo `FOOTFISIO_ACCOUNTS`.
3. En Pages, conecta el namespace a la binding con nombre exacto `ACCOUNT_KV`.

## 3. Variables/secrets en Cloudflare Pages
En Settings → Variables and secrets, configura:
- `RESEND_API_KEY`: API key de Resend (secreto).
- `RESEND_EMAIL_FROM`: remitente autorizado, por ejemplo `FootFisio <registro@tu-dominio-verificado.com>`.
- Binding `ACCOUNT_KV`: namespace KV creado en el paso anterior.

## 4. Pruebas locales con Wrangler Pages
1. Instala dependencias: `npm install`.
2. Crea un KV local (o usa un namespace de prueba) y configura el binding en Wrangler.
3. Crea un archivo `.dev.vars` con:
   ```
   RESEND_API_KEY=re_...
   RESEND_EMAIL_FROM=FootFisio <registro@tu-dominio-verificado.com>
   ```
4. Configura `ACCOUNT_KV` en Wrangler mediante `wrangler.toml`/`wrangler.jsonc` y usa `wrangler pages dev` para que las Pages Functions se ejecuten. El Vite dev server por sí solo no ejecuta estas funciones.

## 5. Probar
1. Abre la web desplegada.
2. Pulsa **Crear cuenta**, completa el formulario con Gmail y contraseña.
3. Pulsa **Enviar código de verificación**.
4. Introduce el código de seis dígitos del correo y pulsa **Verificar y crear cuenta**.

No subas `.dev.vars`, claves API ni tokens al repositorio. Este módulo no reemplaza un sistema de autenticación completo ni una revisión de seguridad para uso clínico real.
