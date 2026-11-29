# TaskFlow · Aplicaciones Web U4

Gestor de tareas de Alex Lupercio para la Universidad Politécnica Salesiana. Vue 3 y Vite generan el sitio estático para Netlify. El navegador llama por HTTPS a la API Express de Railway. La API almacena las tareas en MongoDB Atlas mediante el driver de Node.js.

## Ejecutar y probar en local

Usa Node.js 24 y una instancia local de MongoDB. Desde la raíz, en dos terminales:

| Terminal | Comandos |
|---|---|
| API | `cd backend`, `npm ci`, copia `.env.example` a `.env`, `npm start` |
| Vue | `npm ci`, `npm run dev` |

Abre la URL que indica Vite. La API local usa `http://localhost:3000/api/tareas`. Para cargar el archivo de ejemplo de la U3, ejecuta `npm run importar` desde `backend`. La importación conserva los identificadores numéricos y omite los que ya existen. Las tareas nuevas reciben un identificador generado por MongoDB. El frontend acepta ambos formatos y conserva el ID al deshacer una eliminación.

Ejecuta estas comprobaciones antes de publicar:

| Prueba | Comando y resultado esperado |
|---|---|
| Frontend | En la raíz, `npm run test:unit -- --run` y `npm run build`. El build genera `dist/`. |
| API | En `backend`, `npm test`. Comprueba CRUD, concurrencia, restauración, CORS, health y persistencia tras reiniciar el proceso. Usa MongoDB de pruebas en `127.0.0.1:27017` o define `TEST_MONGODB_URI`. El usuario de pruebas debe poder crear y eliminar una base temporal. Usa una instancia dedicada a pruebas. |

En PowerShell se copian los archivos con `Copy-Item .env.example .env`. En la raíz, el ejemplo del frontend se copia a `.env.local`. La variable del frontend se incorpora al compilar. Para comprobar el build local contra la API local, usa `npm run preview` y abre la URL que imprime Vite.

## Despliegue

### 1. MongoDB Atlas

Crea un proyecto y un clúster para la U4. Crea un usuario exclusivo de la API con el rol `readWrite` limitado a la base `taskflow`. Conserva el usuario de administración para tareas administrativas. En **Network Access**, autoriza temporalmente tu IP de trabajo para Compass y, cuando esté disponible, agrega la IP de salida fija de Railway como IPv4 individual. Retira el acceso de tu estación de trabajo al terminar.

Railway ofrece IP de salida fija según el plan. Si el servicio carece de IP estable, el material del curso admite `0.0.0.0/0` temporalmente para la demostración académica. Esa regla permite intentos de conexión desde cualquier IP. Si se usa, conserva TLS, una contraseña exclusiva y fuerte y permisos acotados a `taskflow`. Registra la limitación y retira la regla al cerrar la demo o disponer de una IP estable. Usa datos ficticios para la demo compartida.

### 2. Railway

1. Sube esta copia a un repositorio nuevo, por ejemplo `taskflow-u4`. Vincula ese repositorio en Railway y configura `/backend` como directorio raíz del servicio. Railway identifica Node por `package.json`, cuyo script de arranque es `npm start`.
2. Configura `NODE_ENV=production`, `MONGODB_DB=taskflow` y `MONGODB_URI` con la cadena generada por Atlas. Deja que Railway asigne `PORT`.
3. En el servicio configura **Healthcheck Path** como `/health` y genera el dominio público. Abre por HTTPS `/health` y `/api/tareas`. Un health check correcto devuelve HTTP 200 y `baseDatos: disponible`. El endpoint devuelve 503 cuando el ping a MongoDB falla.
4. Después de desplegar Netlify, registra el origen HTTPS exacto de la demo en `FRONTEND_URL` y `NETLIFY_URL` y aplica el despliegue. La API admite ambos nombres y deduplica si apuntan al mismo origen.

La API registra método, ruta, estado y duración en milisegundos. Los logs de errores registran el tipo de error y omiten la URI, las cabeceras y el contenido de las tareas.

### 3. Netlify

1. Copia el `.env.example` de la raíz a `.env.local` y asigna `VITE_API_URL=https://TU-SERVICIO.up.railway.app/api/tareas` con el dominio real de la API.
2. Ejecuta `npm ci` y `npm run build` en la raíz. Publica manualmente `dist` en Netlify, como se muestra en la clase. Git es otra opción: asigna `VITE_API_URL` en el sitio y usa la configuración de `netlify.toml`.
3. Guarda la URL estable de Netlify y termina la configuración CORS de Railway. Abre la demo por HTTPS, entra directamente a `/about` y recarga. La regla en `public/_redirects` contempla esa navegación.

### Respaldo y restauración

Crea un respaldo con MongoDB Database Tools antes de cada cambio de datos o entrega. Usa el host que muestra Atlas y un usuario de respaldo con permisos de lectura sobre `taskflow`. Introduce la contraseña cuando la herramienta la solicite. Conserva el archivo en una ubicación privada y fuera del repositorio.

```sh
mongodump --uri "mongodb+srv://HOST/?authSource=admin" --username USUARIO_RESPALDO --db taskflow --gzip --archive=taskflow-respaldo.archive.gz
```

Verifica el respaldo en una base vacía de prueba con un usuario que tenga `readWrite` sobre esa base. Comprueba en Compass el número de documentos, sus IDs y el estado de una tarea conocida.

```sh
mongorestore --uri "mongodb+srv://HOST/?authSource=admin" --username USUARIO_RESTAURACION --gzip --archive=taskflow-respaldo.archive.gz --nsInclude "taskflow.*" --nsFrom "taskflow.*" --nsTo "taskflow_restore.*"
```

## Pruebas de producción y evidencias

- Comprueba `/health` y consulta `/api/tareas` por HTTPS. Desde Netlify crea una tarea de prueba, márcala, elimínala, recupérala y recarga. Reinicia o vuelve a desplegar la API y verifica que la tarea continúa disponible.
- Revisa los logs de despliegue y de peticiones en Railway. Comprueba que la respuesta a una petición desde Netlify incluye su origen exacto en `Access-Control-Allow-Origin`.
- Mide la latencia de `GET /api/tareas` con `node scripts/rendimiento-api.mjs https://TU-SERVICIO.up.railway.app/api/tareas 30`. Guarda el p95 y la cantidad de errores. Para el frontend, ejecuta Lighthouse en Chrome sobre la página pública y registra el LCP en móvil. Tras una mejora, repite las mismas mediciones con condiciones comparables.
- Guarda en `evidencias/` capturas de Atlas (rol y ámbito, red, respaldo y restauración), Railway (variables con valores sensibles ocultos, health y logs), Netlify (demo integrada y persistencia) y los resultados de rendimiento. Revisa lo que muestra cada captura antes de añadirla al repositorio.

## Reversión

Anota los identificadores de los despliegues de Netlify y Railway, y el commit de cada versión comprobada. Conserva el respaldo de la base antes de cambios de datos. Si falla una versión:

1. Revisa si la API previa mantiene el mismo contrato y es compatible con los datos actuales. En Railway, ejecuta **Rollback** sobre el despliegue estable y revisa las variables restauradas. Si ya no está disponible, despliega el commit estable desde el repositorio nuevo.
2. En Netlify, vuelve a publicar un despliegue estable o recompila ese commit con la URL de API que corresponda y sube `dist`.
3. Verifica de nuevo HTTPS, `/health`, CORS y las operaciones principales. Si también hay un incidente de datos, valida primero la restauración en una base de prueba y conserva una copia de la base actual antes de cualquier cambio en producción.

## Referencias de las plataformas

- [Atlas, copias manuales y restauración](https://www.mongodb.com/docs/atlas/backup-restore-cluster/)
- [Railway, health checks](https://docs.railway.com/deployments/healthchecks)
- [Railway, IP de salida fija](https://docs.railway.com/networking/static-outbound-ips)
- [Railway, reversión de despliegues](https://docs.railway.com/deployments/deployment-actions)
- [Netlify, despliegues](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/)
