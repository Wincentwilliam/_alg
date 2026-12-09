// Downloads a city's road network and saves it to public/graphs/<name>.json
// Usage:  node scripts/fetch-graph.mjs kinmen
import { mkdir, writeFile } from 'node:fs/promises'
import { loadRoadGraph, serializeGraph } from '../src/roadGraph.js'

const PLACES = {
  kinmen:  { lat: 24.4367, lon: 118.3186, radius: 1800 },
  taipei:  { lat: 25.0330, lon: 121.5654, radius: 1200 },
  jakarta: { lat: -6.2088, lon: 106.8456, radius: 1200 },
}

const name = process.argv[2]
const place = PLACES[name]
if (!place) {
  console.error(`Usage: node scripts/fetch-graph.mjs ${Object.keys(PLACES).join(' | ')}`)
  process.exit(1)
}

const MAX_TRIES = 30
const WAIT_MS = 20000
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

for (let i = 1; i <= MAX_TRIES; i++) {
  console.log(`\nAttempt ${i} of ${MAX_TRIES} for ${name}...`)
  try {
    const res = await loadRoadGraph(place.lat, place.lon, { radius: place.radius })
    await mkdir('public/graphs', { recursive: true })
    await writeFile(`public/graphs/${name}.json`, JSON.stringify(serializeGraph(res.graph)))
    console.log(`\nSaved public/graphs/${name}.json  (${res.graph.n} nodes, ${res.graph.edges} edges)`)
    process.exit(0)
  } catch (e) {
    console.log(`Failed: ${e.message}`)
    console.log(`Waiting ${WAIT_MS / 1000} seconds before the next attempt...`)
    await sleep(WAIT_MS)
  }
}

console.error('\nAll attempts failed. Try again later.')
process.exit(1)