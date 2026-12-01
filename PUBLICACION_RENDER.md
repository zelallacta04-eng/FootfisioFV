# Publicar FootFisio en Render (sin Netlify)

`server.mjs` sirve la web compilada y las rutas `/api/*` desde un solo servicio. La base de datos sigue siendo NocoDB.

## Pasos
1. Sube el proyecto a GitHub.
2. En https://render.com crea una cuenta con GitHub.
3. **New → Blueprint** y elige el repositorio. Render lee `render.yaml`.
4. Rellena las variables que pide: `NOCODB_API_TOKEN`, `NOCODB_BASE_ID`, `AUTH_USERS_TABLE_ID`.
   `AUTH_SESSION_SECRET` se genera sola.
5. Si tus tablas de trabajo tienen IDs distintos a los de `src/nocodb.config.ts`, agrega también `VITE_NOCODB_BASE_ID` y las `VITE_TABLA_*`
   (y `CLINICAL_RECORDS_TABLE_ID`, `CLINICAL_EVALUATIONS_TABLE_ID`, `CLINICAL_PROGRESS_TABLE_ID` si usas el módulo clínico).
   Las `VITE_*` deben existir antes de compilar: si las cambias, haz **Manual Deploy → Clear build cache & deploy**.
6. Cuando el estado sea **Live**, abre `https://TU-SERVICIO.onrender.com/api/auth/me`. Debe decir `Sesión no válida`.

## Notas
- En el plan gratis el servicio se duerme tras unos minutos sin visitas; la primera carga tarda ~1 minuto.
- Para probar en tu PC: `npm run build`, defina las variables y ejecute `npm start`.
