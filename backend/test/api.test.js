const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { createInterface } = require('node:readline')
const { test } = require('node:test')
const { MongoClient } = require('mongodb')
const crearApp = require('../server')

const uri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017'
const origen = 'https://taskflow-pruebas.netlify.app'

async function iniciarProceso(baseDatos) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: require('node:path').join(__dirname, '..'),
    env: {
      ...process.env,
      MONGODB_URI: uri,
      MONGODB_DB: baseDatos,
      PORT: '0',
      NODE_ENV: 'production',
      FRONTEND_URL: origen,
      NETLIFY_URL: ''
    },
    stdio: ['ignore', 'pipe', 'pipe']
  })

  const lineas = createInterface({ input: child.stdout })
  const puerto = await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', code => reject(new Error(`La API de prueba terminó con código ${code}`)))
    lineas.on('line', linea => {
      const log = JSON.parse(linea)
      if (log.evento === 'servidor_listo') resolve(log.puerto)
    })
  })
  return {
    url: `http://127.0.0.1:${puerto}`,
    async cerrar() {
      if (child.exitCode !== null || child.signalCode !== null) return
      const salida = once(child, 'exit')
      child.kill()
      await salida
    }
  }
}

test('API sobre MongoDB: CRUD, CORS, recuperación, concurrencia y reinicio', { timeout: 25000 },
  async t => {
    const baseDatos = `taskflow_test_${randomUUID().replaceAll('-', '')}`
    const cliente = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
    t.after(async () => {
      try {
        await cliente.db(baseDatos).dropDatabase()
      } finally {
        await cliente.close()
      }
    })

    await cliente.db(baseDatos).collection('tareas')
      .insertOne({ _id: 2, titulo: 'Tarea de U3', completada: false })

    let proceso = await iniciarProceso(baseDatos)
    t.after(() => proceso.cerrar())

    async function pedir(ruta, method = 'GET', body, headers = {}) {
      const respuesta = await fetch(proceso.url + ruta, {
        method,
        headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
        body: body ? JSON.stringify(body) : undefined
      })
      return {
        status: respuesta.status,
        headers: respuesta.headers,
        json: respuesta.status === 204 ? undefined : await respuesta.json()
      }
    }

    const ruta = '/api/tareas'
    assert.deepEqual((await pedir('/health')).json, { ok: true, baseDatos: 'disponible' })

    const preflight = await pedir(ruta, 'OPTIONS', undefined, {
      Origin: origen,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type'
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), origen)
    assert.equal((await pedir(ruta, 'GET', undefined, { Origin: 'https://otro.example' })).status, 403)
    assert.equal((await pedir(ruta, 'POST', { titulo: '  ' })).status, 400)

    const original = await pedir(`${ruta}/2`, 'PUT', { completada: true })
    assert.equal(original.json.datos.id, 2)
    assert.equal(original.json.datos.completada, true)

    const creadas = await Promise.all(
      Array.from({ length: 8 }, (_, i) => pedir(ruta, 'POST', { titulo: `Tarea ${i}` }))
    )
    assert.ok(creadas.every(creada => creada.status === 201))
    assert.equal(new Set(creadas.map(creada => creada.json.datos.id)).size, 8)
    const tarea = creadas[0].json.datos
    const individual = `${ruta}/${tarea.id}`
    assert.equal(creadas[0].headers.get('location'), individual)
    assert.equal((await pedir(individual, 'PUT', { titulo: 'Inválida', completada: 'sí' })).status, 400)
    assert.equal((await pedir(individual, 'PUT', {})).json.datos.titulo, tarea.titulo)

    const [titulo, estado] = await Promise.all([
      pedir(individual, 'PUT', { titulo: 'Editada' }),
      pedir(individual, 'PUT', { completada: true })
    ])
    assert.equal(titulo.status, 200)
    assert.equal(estado.status, 200)
    const borrada = await pedir(individual, 'DELETE')
    assert.deepEqual(borrada.json.datos, { ...tarea, titulo: 'Editada', completada: true })
    assert.equal((await pedir(individual, 'DELETE')).status, 404)

    const intentos = await Promise.all(Array.from({ length: 2 },
      () => pedir(`${ruta}/restaurar`, 'POST', borrada.json.datos)))
    assert.deepEqual(intentos.map(intento => intento.status).sort(), [201, 409])

    await proceso.cerrar()
    proceso = await iniciarProceso(baseDatos)
    const lista = await pedir(ruta)
    assert.equal(lista.status, 200)
    assert.equal(lista.headers.get('cache-control'), 'no-store')
    assert.equal(lista.json.datos.length, 9)
    assert.ok(lista.json.datos.some(item => item.id === 2 && item.completada))
    assert.deepEqual(lista.json.datos.find(item => item.id === tarea.id), borrada.json.datos)
  })

test('health informa 503 si falla MongoDB y omite el detalle interno', async t => {
  const app = crearApp({
    collection() {},
    async command() { throw new Error('detalle interno') }
  }, { logger: { info() {}, error() {} } })
  const servidor = app.listen(0, '127.0.0.1')
  await once(servidor, 'listening')
  t.after(() => new Promise(resolve => servidor.close(resolve)))

  const respuesta = await fetch(`http://127.0.0.1:${servidor.address().port}/health`)
  assert.equal(respuesta.status, 503)
  assert.deepEqual(await respuesta.json(), { ok: false, baseDatos: 'no disponible' })
})
