const { readFile } = require('node:fs/promises')
const { MongoClient } = require('mongodb')

async function importar() {
  const archivo = process.argv[2] || 'tareas.json'
  if (!process.env.MONGODB_URI) {
    console.error('Falta configurar MONGODB_URI')
    process.exitCode = 1
    return
  }

  const tareas = JSON.parse(await readFile(archivo, 'utf8'))
  if (!Array.isArray(tareas) || tareas.some(tarea =>
    !tarea || !Number.isSafeInteger(tarea.id) ||
    typeof tarea.titulo !== 'string' || !tarea.titulo.trim() ||
    typeof tarea.completada !== 'boolean'
  ) || new Set(tareas.map(tarea => tarea.id)).size !== tareas.length) {
    console.error('El archivo debe contener tareas válidas con IDs numéricos únicos')
    process.exitCode = 1
    return
  }
  if (!tareas.length) {
    console.info('No hay tareas para importar')
    return
  }

  const cliente = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 10000 })
  try {
    const { upsertedCount } = await cliente.db(process.env.MONGODB_DB || 'taskflow')
      .collection('tareas')
      .bulkWrite(tareas.map(({ id, titulo, completada }) => ({
        updateOne: {
          filter: { _id: id },
          update: { $setOnInsert: { titulo, completada } },
          upsert: true
        }
      })), { ordered: false })
    console.info(`Importadas: ${upsertedCount}. Ya existentes: ${tareas.length - upsertedCount}.`)
  } finally {
    await cliente.close()
  }
}

importar().catch(error => {
  console.error(`No se pudo completar la importación (${error.name})`)
  process.exitCode = 1
})
