# Configuración del registro de atención en NocoDB

La actualización de citas de FootFisio guarda quién registró la atención y en qué momento. Para habilitar ese registro, agrega una columna a la tabla **Citas** en NocoDB:

1. Abre tu base de datos de FootFisio en NocoDB.
2. Entra a la tabla **Citas**.
3. Agrega una columna nueva llamada exactamente **Registro de atención**.
4. Selecciona el tipo **Long text / Texto largo**.
5. Guarda los cambios.

No es necesario rellenar esta columna en las citas antiguas. Se completará automáticamente cuando un terapeuta, recepcionista o administrador registre una atención.

## Cómo se utiliza

- **Terapeuta:** puede registrar como atendidas únicamente sus propias citas.
- **Recepción:** puede registrar una atención como corrección, confirmando el mensaje de autorización que muestra FootFisio.
- **Administrador:** también puede registrar la atención.
- Solo se permite pasar a atendida una cita que esté **Confirmada** o **En espera**.
- Una cita atendida no vuelve automáticamente a confirmada ni a otro estado. Si se registró por error, debe solicitarse una corrección administrativa.
- El registro guarda el nombre, rol, correo y fecha/hora del usuario autenticado.
- Las agendas consultan los cambios cada 10 segundos y también al volver a enfocar la pestaña.

## Despliegue

Después de agregar la columna, sube los cambios del proyecto y espera a que Render/Netlify termine el despliegue. Luego prueba con dos sesiones distintas: una de recepción y otra de terapeuta.
