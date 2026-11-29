const { once } = require('node:events')
const { performance } = require('node:perf_hooks')
const express = require('express')
const cors = require('cors')
const { MongoClient } = require('mongodb')
const crearRutasTareas = require('./tareas')

function crearApp(db, { origenes = [], logger = console } = {}) {
  const app = express()
  app.disable('x-powered-by')

  app.use((req, res, next) => {
    const inicio = performance.now()
    res.set('Cache-Control', 'no-store')
    res.on('finish', () => {
      logger.info(JSON.stringify({
        evento: 'peticion_http',
        metodo: req.method,
        ruta: req.route ? (res.locals.rutaBase || '') + req.route.path : 'middleware',
        estado: res.statusCode,
        duracion_ms: Number((performance.now() - inicio).toFixed(2))
      }))
    })
    next()
  })

  const permitirCors = cors({
    origin: origenes,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600
  })
  app.use((req, res, next) => {
    const origen = req.get('Origin')
    if (origen && !origenes.includes(origen)) {
      return res.status(403).json({ ok: false, mensaje: 'Origen no autorizado' })
    }
    permitirCors(req, res, next)
  })

  app.use(express.json({ limit: '16kb' }))
  app.get('/', (req, res) => {
    res.json({ mensaje: 'Servidor de TaskFlow funcionando correctamente' })
  })
  app.get('/health', async (req, res) => {
    try {
      await db.command({ ping: 1 })
      res.json({ ok: true, baseDatos: 'disponible' })
    } catch (error) {
      logger.error(JSON.stringify({ evento: 'health_error', tipo: error.name }))
      res.status(503).json({ ok: false, baseDatos: 'no disponible' })
    }
  })

  app.use('/api/tareas', (req, res, next) => {
    res.locals.rutaBase = req.baseUrl
    next()
  }, crearRutasTareas(db.collection('tareas')))
  app.use((req, res) => {
    res.status(404).json({ ok: false, mensaje: 'Ruta no encontrada' })
  })
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ ok: false, mensaje: 'JSON inválido' })
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ ok: false, mensaje: 'El cuerpo de la petición es demasiado grande' })
    }
    logger.error(JSON.stringify({ evento: 'error_api', tipo: error.name }))
    res.status(500).json({ ok: false, mensaje: 'Error interno del servidor' })
  })

  return app
}

async function iniciar() {
  const {
    MONGODB_URI, MONGODB_DB = 'taskflow', PORT = '3000',
    NODE_ENV, FRONTEND_URL, NETLIFY_URL
  } = process.env

  if (!MONGODB_URI) {
    console.error('Falta configurar MONGODB_URI')
    process.exitCode = 1
    return
  }

  const origenes = new Set()
  for (const url of [FRONTEND_URL, NETLIFY_URL].filter(Boolean)) {
    const origen = new URL(url)
    if (!['http:', 'https:'].includes(origen.protocol) ||
      (NODE_ENV === 'production' && origen.protocol !== 'https:')) {
      throw new Error('El origen configurado debe usar HTTP(S) y HTTPS en producción')
    }
    origenes.add(origen.origin)
  }
  if (NODE_ENV !== 'production') {
    for (const puerto of [4173, 5173, 5174]) {
      origenes.add(`http://localhost:${puerto}`)
      origenes.add(`http://127.0.0.1:${puerto}`)
    }
  }

  const cliente = new MongoClient(MONGODB_URI, {
    serverSelectionTimeoutMS: 5000, socketTimeoutMS: 5000
  })
  try {
    await cliente.connect()
    const db = cliente.db(MONGODB_DB)
    const servidor = crearApp(db, { origenes: [...origenes] }).listen(Number(PORT), '0.0.0.0')
    await once(servidor, 'listening')
    console.info(JSON.stringify({ evento: 'servidor_listo', puerto: servidor.address().port }))

    function cerrar() {
      servidor.close(async () => {
        await cliente.close()
      })
    }
    process.once('SIGTERM', cerrar)
    process.once('SIGINT', cerrar)
  } catch (error) {
    await cliente.close()
    throw error
  }
}

if (require.main === module) {
  iniciar().catch(error => {
    console.error(JSON.stringify({ evento: 'inicio_fallido', tipo: error.name }))
    process.exitCode = 1
  })
}

module.exports = crearApp
