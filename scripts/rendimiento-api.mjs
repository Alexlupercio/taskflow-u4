import { performance } from 'node:perf_hooks'

const endpoint = process.argv[2]
const muestras = Number(process.argv[3] ?? 30)

if (!endpoint || !Number.isInteger(muestras) || muestras < 2 || muestras > 100) {
  console.error('Uso: node scripts/rendimiento-api.mjs https://API/api/tareas [2–100 muestras]')
  process.exit(1)
}

async function medir() {
  const inicio = performance.now()
  const respuesta = await fetch(endpoint, { signal: AbortSignal.timeout(10000) })
  const cuerpo = await respuesta.json()
  if (!respuesta.ok || cuerpo.ok !== true || !Array.isArray(cuerpo.datos)) {
    throw new Error(`Respuesta inesperada (${respuesta.status})`)
  }
  return performance.now() - inicio
}

const tiempos = []
let errores = 0
try {
  await medir()
} catch {
  console.error('Falló la petición inicial. Se continuará para medir los errores.')
}
for (let i = 0; i < muestras; i++) {
  try {
    tiempos.push(await medir())
  } catch {
    errores++
  }
}

tiempos.sort((a, b) => a - b)
function percentil(p) {
  if (!tiempos.length) return null
  return Number(tiempos[Math.ceil(tiempos.length * p) - 1].toFixed(2))
}

console.log(JSON.stringify({
  muestras, exitosas: tiempos.length, errores,
  mediana_ms: percentil(0.50), p95_ms: percentil(0.95)
}, null, 2))
if (errores) process.exitCode = 1
