# Cuentas de acceso de FootFisio

La tabla `Usuarios` contiene el directorio del personal que se muestra en el módulo de administración. La tabla `UsuariosAuth` es independiente y almacena únicamente las credenciales necesarias para iniciar sesión.

## Crear la tabla en NocoDB

Crea una tabla llamada `UsuariosAuth` en la misma base y añade estas columnas (respetando mayúsculas y nombres):

| Columna | Tipo | Requisito |
|---|---|---|
| `Correo` | Email o texto | Obligatoria; guardar en minúsculas |
| `Nombre` | Texto | Obligatoria |
| `Rol` | Texto | `Administrador`, `Fisioterapeuta` o `Recepcionista` |
| `Estado` | Texto | `Activo` o `Inactivo` |
| `PasswordHash` | Texto largo | Obligatoria; nunca guardar la contraseña en claro |

La tabla no debe exponerse públicamente ni añadirse a las tablas consultadas por el navegador. Solo la función de autenticación de Netlify debe acceder a ella con `NOCODB_API_TOKEN`.

## Configurar Netlify

En Site configuration → Environment variables, configura como variables privadas:

- `NOCODB_BASE_ID`: ID de la base de NocoDB.
- `NOCODB_API_TOKEN`: token de servidor con permisos de lectura y escritura en `UsuariosAuth` y los permisos mínimos necesarios para el resto de tablas.
- `AUTH_USERS_TABLE_ID`: ID de la tabla `UsuariosAuth`.
- `AUTH_SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres (se recomiendan 64 bytes aleatorios en hexadecimal).
- `NOCODB_UPSTREAM_URL`: `https://app.nocodb.com` para NocoDB Cloud.

No uses prefijo `VITE_` en estas variables. No las guardes en Git ni compartas capturas donde aparezcan sus valores.

Para generar el secreto de sesión desde una terminal con Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
```

## Crear la primera cuenta administradora

La creación de nuevas cuentas desde la interfaz requiere una sesión de administrador. Por eso, la primera cuenta `admin` debe insertarse una sola vez manualmente en `UsuariosAuth`:

1. En la carpeta del proyecto, ejecuta `node scripts/hash-password.mjs`.
2. Escribe una contraseña de al menos 12 caracteres en la terminal (no se mostrará).
3. Copia el valor `pbkdf2$...` que genera el script.
4. Crea un registro en `UsuariosAuth` con tu correo en minúsculas, tu nombre, `Rol = Administrador`, `Estado = Activo` y ese valor en `PasswordHash`.
5. Despliega la aplicación y entra seleccionando el acceso de administrador.

No introduzcas la contraseña original en NocoDB.

## Crear una cuenta de recepción después

Una vez dentro como administrador, abre Usuarios → Añadir usuario. Completa nombre, correo, rol Recepcionista, contraseña inicial (mínimo 12 caracteres) y estado. La aplicación crea el registro de personal en `Usuarios` y la credencial protegida en `UsuariosAuth`. La recepcionista podrá entrar eligiendo “Soy recepcionista” e introduciendo ese correo y contraseña.

La API rechaza la creación si no hay una sesión válida de administrador, si el correo ya existe o si los datos no cumplen las validaciones.
