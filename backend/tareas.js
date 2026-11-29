const express = require('express')
const { ObjectId } = require('mongodb')

function documentoATarea({ _id, titulo, completada }) {
  return {
    id: _id instanceof ObjectId ? _id.toHexString() : _id,
    titulo,
    completada
  }
}

function idDesdeTexto(valor) {
  if (/^[a-f\d]{24}$/i.test(valor)) return new ObjectId(valor)

  const id = Number(valor)
  return /^-?\d+$/.test(valor) && Number.isSafeInteger(id) ? id : null
}

function crearRutasTareas(coleccion) {
  const router = express.Router()

  router.get('/', async (req, res) => {
    const documentos = await coleccion.find().sort({ _id: 1 }).toArray()
    res.json({ ok: true, datos: documentos.map(documentoATarea) })
  })

  router.post('/', async (req, res) => {
    const { titulo } = req.body ?? {}
    if (typeof titulo !== 'string' || !titulo.trim()) {
      return res.status(400).json({ ok: false, mensaje: 'El título de la tarea es obligatorio' })
    }

    const documento = { _id: new ObjectId(), titulo: titulo.trim(), completada: false }
    await coleccion.insertOne(documento)
    res.location(`/api/tareas/${documento._id}`)
    res.status(201).json({
      ok: true, mensaje: 'Tarea creada correctamente', datos: documentoATarea(documento)
    })
  })

  router.post('/restaurar', async (req, res) => {
    const { id, titulo, completada } = req.body ?? {}
    const idValido = typeof id === 'string' && /^[a-f\d]{24}$/i.test(id)
      ? new ObjectId(id)
      : Number.isSafeInteger(id) ? id : null

    if (idValido === null || typeof titulo !== 'string' || !titulo.trim() ||
      typeof completada !== 'boolean') {
      return res.status(400).json({ ok: false, mensaje: 'Los datos de la tarea no son válidos' })
    }

    const documento = { _id: idValido, titulo: titulo.trim(), completada }
    try {
      await coleccion.insertOne(documento)
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ ok: false, mensaje: 'La tarea ya existe' })
      }
      throw error
    }

    res.status(201).json({
      ok: true, mensaje: 'Tarea recuperada correctamente', datos: documentoATarea(documento)
    })
  })

  router.param('id', (req, res, next, valor) => {
    req.tareaId = idDesdeTexto(valor)
    if (req.tareaId === null) {
      return res.status(404).json({ ok: false, mensaje: 'Tarea no encontrada' })
    }
    next()
  })

  router.put('/:id', async (req, res) => {
    const { titulo, completada } = req.body ?? {}
    if (titulo !== undefined && (typeof titulo !== 'string' || !titulo.trim())) {
      return res.status(400).json({ ok: false, mensaje: 'El título no puede estar vacío' })
    }
    if (completada !== undefined && typeof completada !== 'boolean') {
      return res.status(400).json({ ok: false, mensaje: 'El estado debe ser verdadero o falso' })
    }

    const cambios = {}
    if (titulo !== undefined) cambios.titulo = titulo.trim()
    if (completada !== undefined) cambios.completada = completada

    const filtro = { _id: req.tareaId }
    const documento = Object.keys(cambios).length
      ? await coleccion.findOneAndUpdate(filtro, { $set: cambios }, { returnDocument: 'after' })
      : await coleccion.findOne(filtro)

    if (!documento) return res.status(404).json({ ok: false, mensaje: 'Tarea no encontrada' })
    res.json({
      ok: true, mensaje: 'Tarea actualizada correctamente', datos: documentoATarea(documento)
    })
  })

  router.delete('/:id', async (req, res) => {
    const documento = await coleccion.findOneAndDelete({ _id: req.tareaId })
    if (!documento) return res.status(404).json({ ok: false, mensaje: 'Tarea no encontrada' })
    res.json({
      ok: true, mensaje: 'Tarea eliminada correctamente', datos: documentoATarea(documento)
    })
  })

  return router
}

module.exports = crearRutasTareas
