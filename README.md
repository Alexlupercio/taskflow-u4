# TaskFlow · Aplicaciones Web U4

**Autor:** Alex Sebastian Lupercio Calderon  
**Universidad:** Universidad Politécnica Salesiana  
**Asignatura:** Aplicaciones Web  
**Unidad:** 4 · Despliegue y publicación de aplicaciones

TaskFlow permite agregar tareas, marcarlas como completadas, eliminarlas y recuperarlas mediante la opción Deshacer. Esta versión utiliza MongoDB Atlas para conservar los datos después de reiniciar o desplegar nuevamente la API.

## Enlaces del proyecto

| Recurso | URL |
|---|---|
| Repositorio | https://github.com/Alexlupercio/taskflow-u4 |
| Demostración | https://superb-mooncake-457dec.netlify.app/ |
| API de tareas | https://taskflow-u4-production.up.railway.app/api/tareas |
| Health check | https://taskflow-u4-production.up.railway.app/health |

## Arquitectura

| Componente | Tecnología | Plataforma |
|---|---|---|
| Frontend | Vue 3, Vite y Vue Router | Netlify |
| Backend | Node.js y Express | Railway |
| Base de datos | MongoDB | MongoDB Atlas |

El navegador carga el frontend desde Netlify y realiza peticiones HTTPS a la API de Railway. La API consulta y modifica los documentos de la colección `taskflow.tareas` en Atlas.

El acceso a la base de datos utiliza el usuario `taskflow_api`, con el rol `readWrite` limitado a la base `taskflow`.

## Organización del proyecto

| Ruta | Contenido |
|---|---|
| `src/` | Componentes, vistas y servicio de comunicación con la API |
| `backend/server.js` | Inicio del servidor, conexión a MongoDB, CORS, logs y health check |
| `backend/tareas.js` | Operaciones de la API sobre MongoDB |
| `backend/importar.js` | Importación de tareas antiguas desde JSON |
| `backend/test/` | Pruebas de integración de la API |
| `public/` | Recursos públicos, PWA, redirecciones y cabeceras |
| `scripts/rendimiento-api.mjs` | Medición de latencia de la API |
| `evidencias/` | Capturas y resultados de las verificaciones |
| `netlify.toml` | Configuración de construcción para Netlify |

## Configuración del entorno

El proyecto declara Node.js 24 para el backend. Railway ejecuta esa versión. Las pruebas realizadas en la computadora del autor utilizaron Node.js 26 y generaron una advertencia de versión durante la instalación.

### Backend

Copiar `backend/.env.example` como `backend/.env` y configurar:

| Variable | Uso |
|---|---|
| `MONGODB_URI` | Cadena de conexión de MongoDB |
| `MONGODB_DB` | Nombre de la base, `taskflow` |
| `PORT` | Puerto local, normalmente `3000` |
| `NODE_ENV` | `production` en Railway |
| `FRONTEND_URL` | Origen HTTPS autorizado del frontend |
| `NETLIFY_URL` | Origen HTTPS de Netlify, también admitido por CORS |

En Railway, estas variables se configuran desde el panel del servicio. La plataforma asigna `PORT` y el servidor utiliza `process.env.PORT`.

### Frontend

Crear `.env.local` en la raíz del proyecto, al mismo nivel que `package.json`:

```env
VITE_API_URL=https://taskflow-u4-production.up.railway.app/api/tareas
```

Vite incorpora este valor al ejecutar el build. Si cambia la URL de la API, se debe compilar y publicar nuevamente el frontend.

Los archivos `.env` y `.env.local` están excluidos mediante `.gitignore`. Las plantillas `.env.example` contienen valores de ejemplo.

## Ejecución local

Desde la raíz del proyecto, abrir dos terminales.

### Terminal del backend

```powershell
cd backend
npm.cmd ci
npm.cmd start
```

Comprobar la conexión en:

```text
http://localhost:3000/health
```

La respuesta esperada es:

```json
{"ok":true,"baseDatos":"disponible"}
```

### Terminal del frontend

Desde la raíz:

```powershell
npm.cmd ci
npm.cmd run dev
```

Abrir la dirección que indique Vite.

Para trabajar contra la API local, establecer en `.env.local`:

```env
VITE_API_URL=http://localhost:3000/api/tareas
```

Reiniciar Vite después de cambiar la variable.

### Importación de tareas anteriores

Desde `backend`:

```powershell
npm.cmd run importar
```

El comando lee `backend/tareas.json`, conserva sus identificadores numéricos y omite los registros que ya existen. Las tareas nuevas reciben identificadores de MongoDB.

## Endpoints

| Método | Ruta | Operación |
|---|---|---|
| GET | `/health` | Comprobar la disponibilidad de MongoDB |
| GET | `/api/tareas` | Consultar tareas |
| POST | `/api/tareas` | Crear una tarea |
| PUT | `/api/tareas/:id` | Actualizar título o estado |
| DELETE | `/api/tareas/:id` | Eliminar una tarea |
| POST | `/api/tareas/restaurar` | Recuperar una tarea eliminada |

La API valida los datos recibidos y devuelve respuestas JSON. La restauración conserva el ID, título y estado de la tarea.

## Despliegue reproducible

### 1. MongoDB Atlas

1. Crear un proyecto y un clúster Free.
2. Crear el usuario `taskflow_api`.
3. Asignar `readWrite` sobre la base `taskflow`.
4. Autorizar las conexiones necesarias en la lista de acceso de red.
5. Obtener la cadena de conexión y guardarla en las variables del backend.
6. Probar la conexión mediante MongoDB Compass.

Para la demostración académica se utilizó una regla temporal `0.0.0.0/0`, siguiendo el procedimiento del curso. Esta regla permite intentos de conexión desde cualquier IPv4 y mantiene la autenticación mediante usuario y contraseña.

La regla temporal vence. Antes de la revisión del docente se debe comprobar su vigencia y mantener una configuración de acceso que permita evaluar la demo. Cuando se disponga de una IP de salida estable, se podrá limitar la regla a esa dirección.

### 2. Railway

1. Conectar el repositorio `Alexlupercio/taskflow-u4`.
2. Seleccionar la rama `main`.
3. Configurar `/backend` como Root Directory.
4. Agregar `MONGODB_URI`, `MONGODB_DB=taskflow` y `NODE_ENV=production`.
5. Mantener el puerto asignado por Railway.
6. Configurar `/health` como Healthcheck Path.
7. Generar el dominio público con el puerto indicado en los logs.
8. Agregar `FRONTEND_URL` y `NETLIFY_URL` con este valor:

```text
https://superb-mooncake-457dec.netlify.app
```

Aplicar los cambios y comprobar que `/health` devuelve HTTP 200. Cuando la conexión a MongoDB falla, el endpoint devuelve HTTP 503.

### 3. Netlify

1. Configurar `VITE_API_URL` en el `.env.local` de la raíz.
2. Ejecutar:

```powershell
npm.cmd ci
npm.cmd run test:unit -- --run
npm.cmd run build
```

3. Confirmar que `dist` contiene `index.html`, `_redirects` y `_headers`.
4. Publicar manualmente la carpeta `dist` en Netlify.
5. Configurar el sitio como público.
6. Abrir la demo en incógnito y probar la creación de tareas.
7. Para actualizar, recompilar y subir `dist` al mismo proyecto mediante Drop new files.

La regla de `public/_redirects` permite abrir y recargar rutas de Vue Router, como `/about`.

## Pruebas

Las pruebas de integración del backend se ejecutan desde `backend`:

```powershell
npm.cmd test
```

Necesitan una instancia MongoDB dedicada a pruebas. Por defecto utilizan `mongodb://127.0.0.1:27017`. También se puede definir `TEST_MONGODB_URI`.

El usuario de pruebas necesita permisos para crear y eliminar una base temporal. El comando comprueba CRUD, CORS, recuperación de tareas, concurrencia, health check y persistencia al reiniciar la API.

Las verificaciones manuales en el entorno publicado incluyeron:

- Apertura de la demo desde una ventana de incógnito.
- Creación de una tarea desde Netlify y consulta en Atlas.
- Conservación de las tareas después de reiniciar Railway.
- Respuesta correcta del health check público.
- Revisión de logs de peticiones con estado HTTP 200.
- Exportación de documentos y prueba de restauración.

## Respaldo y restauración

Se realizó una exportación manual de los documentos de `taskflow.tareas` mediante MongoDB Compass.

1. Abrir `taskflow → tareas`.
2. Seleccionar Export the full collection.
3. Elegir JSON y guardar el archivo `taskflow_tareas_respaldo.json`.
4. Conservarlo en `Documentos/Respaldos_TaskFlow`.
5. Crear la colección vacía `taskflow.tareas_restauracion`.
6. Seleccionar Add Data → Import JSON or CSV file.
7. Importar el archivo y comprobar sus documentos.

Se recuperaron las dos tareas con los mismos IDs, títulos y estados de la colección original.

Esta exportación conserva los documentos. Los índices, usuarios y reglas de acceso requieren documentación y respaldo por separado.

Las evidencias están en `15_respaldo_json.png` y `16_restauracion_verificada.png`.

## Logs y disponibilidad

Railway registra el inicio del servidor y las peticiones HTTP, incluyendo método, ruta, estado y duración en milisegundos.

El health check realiza un ping a MongoDB. Railway consulta `/health` para verificar el arranque de los despliegues.

Los logs de errores registran el tipo de error. Las credenciales se configuran en las variables de Railway y se mantienen fuera de las capturas.

## Rendimiento y mejora aplicada

### API

Se ejecutó la siguiente prueba contra Railway:

```powershell
node .\scripts\rendimiento-api.mjs https://taskflow-u4-production.up.railway.app/api/tareas 30
```

| Métrica | Resultado |
|---|---:|
| Solicitudes medidas | 30 |
| Solicitudes exitosas | 30 |
| Errores | 0 |
| Mediana | 33.46 ms |
| Percentil 95 | 52.87 ms |

La prueba realiza peticiones secuenciales después de una petición de calentamiento.

### Frontend

Se utilizó Lighthouse en Chrome, con Navigation, Mobile y Performance. La medición final se realizó en incógnito.

| Métrica | Resultado final |
|---|---:|
| Performance | 99 |
| First Contentful Paint | 1.2 s |
| Largest Contentful Paint | 2.0 s |
| Total Blocking Time | 50 ms |
| Cumulative Layout Shift | 0.003 |
| Speed Index | 1.2 s |

El LCP anterior fue de 1.9 s. La medición posterior fue de 2.0 s, por lo que la carga inicial se mantuvo similar.

Se agregó `public/_headers` con esta configuración:

```text
/assets/*
  Cache-Control: public, max-age=31536000, immutable
```

Los archivos generados por Vite incluyen un identificador en su nombre que cambia con su contenido. Esta configuración permite reutilizarlos desde la caché del navegador en visitas posteriores.

La cabecera aplicada se verificó mediante `curl.exe -I` sobre un archivo JavaScript publicado. La evidencia está en `13_cache_netlify_optimizada.png`.

## Revisión de dependencias

Se ejecutaron:

```powershell
npm.cmd audit
npm.cmd audit --omit=dev
```

La auditoría completa del frontend reportó 7 vulnerabilidades moderadas en dependencias de desarrollo. Al excluir las dependencias de desarrollo, npm reportó 0 vulnerabilidades detectadas.

Queda pendiente actualizar las dependencias afectadas y repetir las pruebas antes de adoptar versiones con cambios incompatibles.

## Reversión

Antes de publicar una actualización, conservar el commit de la versión estable, identificar sus despliegues y exportar los datos si se van a modificar.

Si una actualización presenta problemas:

1. En Railway, volver a un despliegue estable mediante Rollback, si está disponible, y revisar las variables restauradas. También se puede volver a desplegar el commit estable.
2. En Netlify, seleccionar una versión estable en el historial y publicarla nuevamente. Otra opción es compilar ese commit y subir su carpeta `dist`.
3. Verificar HTTPS, `/health`, CORS y las operaciones de la aplicación.
4. Si existen problemas con los datos, conservar primero una copia de su estado actual y verificar la importación del respaldo en una colección de restauración antes de recuperar la colección utilizada por la API.

La prueba de restauración documentada se realizó en `tareas_restauracion`.

## Evidencias

La carpeta `evidencias/` contiene las capturas 01–16 de configuración, conexión, publicación, persistencia, logs, rendimiento, caché, exportación y restauración.

El archivo `verificacion-local.txt` registra las comprobaciones realizadas durante la preparación local de la copia de U4.

## Plan de mejora

- Mantener el acceso de red a Atlas disponible durante la evaluación y limitarlo a una IP de salida estable cuando sea posible.
- Programar respaldos periódicos y repetir las pruebas de restauración.
- Actualizar las dependencias de desarrollo afectadas por los avisos de npm.
- Incorporar autenticación y tareas por usuario si la aplicación se amplía.
- Configurar alertas de disponibilidad y revisar el consumo de los servicios.
- Verificar la vigencia de la prueba y los recursos de Railway durante el periodo de calificación.

## Bibliografía

Brown, E. (2020). *Web development with Node & Express* (2.ª ed.). O’Reilly Media.

Cuomo, S. (2024). *Vue.js 3 for beginners*. Packt.

Frain, B. (2022). *Responsive web design with HTML5 and CSS* (4.ª ed.). Packt.

## Documentación de las plataformas

- [MongoDB Atlas](https://www.mongodb.com/docs/atlas/)
- [Importación y exportación con Compass](https://www.mongodb.com/docs/compass/current/import-export/)
- [Health checks de Railway](https://docs.railway.com/deployments/healthchecks)
- [IP de salida fija de Railway](https://docs.railway.com/networking/static-outbound-ips)
- [Reversión de despliegues en Railway](https://docs.railway.com/deployments/deployment-actions)
- [Despliegues en Netlify](https://docs.netlify.com/deploy/create-deploys/)
- [Cabeceras personalizadas en Netlify](https://docs.netlify.com/manage/routing/headers/)