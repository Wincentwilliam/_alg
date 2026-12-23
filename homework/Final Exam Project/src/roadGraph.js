const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]
const TIMEOUT_MS = 30000
const ROUNDS = 2

// assumed speed in km/h by road type, not the signposted limit (also tells us which roads are drivable)
const SPEED = {
  motorway: 70, motorway_link: 50, trunk: 60, trunk_link: 45,
  primary: 50, primary_link: 40, secondary: 45, secondary_link: 35,
  tertiary: 40, tertiary_link: 30, unclassified: 35, residential: 30,
  living_street: 15, service: 20,
}

const R = 6371000
export function haversine(aLat, aLon, bLat, bLon) {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLon = (bLon - aLon) * rad
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function buildQuery(lat, lon, radius) {
  const dLat = radius / 111320
  const dLon = radius / (111320 * Math.cos((lat * Math.PI) / 180))
  const bbox = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((v) => v.toFixed(5)).join(',')
  return (
    `[out:json][timeout:25];` +
    `way["highway"]` +
    `["highway"!~"^(footway|path|pedestrian|steps|cycleway|track|bridleway|corridor|construction|proposed|raceway|bus_guideway|platform|elevator|services|rest_area)$"]` +
    `["access"!~"^(private|no)$"]["motor_vehicle"!~"^(no|private)$"]` +
    `["service"!~"^(parking_aisle|driveway|drive-through)$"](${bbox});` +
    `out geom qt;`
  )
}

async function queryOverpass(url, q, signal) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(q),
      signal: ctrl.signal,
    })
    const text = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    if (!text.trimStart().startsWith('{')) {
      const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
      throw new Error(`Error page: ${plain}`)
    }
    const json = JSON.parse(text)
    if (!json.elements?.length) {
      if (json.remark) throw new Error(json.remark) // an overloaded server: try the next one
      return [] // a real answer: there are no roads here
    }
    return json.elements
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function fetchWays(lat, lon, radius, signal) {
  const q = buildQuery(lat, lon, radius)
  let lastErr
  for (let round = 0; round < ROUNDS; round++) {
    for (const url of ENDPOINTS) {
      try {
        return await queryOverpass(url, q, signal)
      } catch (e) {
        if (signal?.aborted) throw e
        console.warn(`Overpass failed (${url}): ${e.message}`)
        lastErr = e
      }
    }
    if (round < ROUNDS - 1) await sleep(2500)
  }
  throw lastErr
}

// ways -> directed graph (adjacency lists, one node per OSM node)
function buildRaw(ways) {
  const idx = new Map()
  const lat = [], lon = [], adj = [], radj = []
  const nodeOf = (id, p) => {
    let i = idx.get(id)
    if (i === undefined) {
      i = lat.length
      idx.set(id, i)
      lat.push(p.lat); lon.push(p.lon); adj.push([]); radj.push([])
    }
    return i
  }
  for (const w of ways) {
    if (w.type !== 'way' || !w.nodes || !w.geometry) continue
    const tags = w.tags || {}
    const speed = SPEED[tags.highway]
    if (!speed) continue
    const ow = tags.oneway
    const reverse = ow === '-1'
    const oneway = reverse || ow === 'yes' || ow === 'true' || ow === '1' || tags.junction === 'roundabout'
    for (let k = 0; k < w.nodes.length - 1; k++) {
      const pa = w.geometry[k], pb = w.geometry[k + 1]
      if (!pa || !pb) continue
      const a = nodeOf(w.nodes[k], pa)
      const b = nodeOf(w.nodes[k + 1], pb)
      if (a === b) continue
      const len = haversine(pa.lat, pa.lon, pb.lat, pb.lon)
      const link = (u, v) => { adj[u].push({ to: v, len, speed }); radj[v].push(u) }
      if (reverse) link(b, a)
      else { link(a, b); if (!oneway) link(b, a) }
    }
  }
  return { lat, lon, adj, radj, n: lat.length }
}

export function nearestNode(g, lat, lon) {
  const k = Math.cos((lat * Math.PI) / 180)
  let best = -1, bestD = Infinity
  for (let i = 0; i < g.n; i++) {
    const dy = g.lat[i] - lat
    const dx = (g.lon[i] - lon) * k
    const d = dx * dx + dy * dy
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

function reach(start, n, neighbors) {
  const seen = new Uint8Array(n)
  const stack = [start]
  seen[start] = 1
  while (stack.length) {
    const u = stack.pop()
    for (const v of neighbors(u)) if (!seen[v]) { seen[v] = 1; stack.push(v) }
  }
  return seen
}

// keep only nodes that can reach the center AND be reached from it
// (= the strongly connected component around the center, respects one-way streets)
function keepStrongComponent(raw, lat, lon) {
  // The road nearest to the center can be an isolated stub (a gated lane, a car park).
  // Start there, but move on to the next nearest road until the component is a real network.
  const k = Math.cos((lat * Math.PI) / 180)
  const d2 = (i) => (raw.lat[i] - lat) ** 2 + ((raw.lon[i] - lon) * k) ** 2
  const order = Array.from({ length: raw.n }, (_, i) => i).sort((a, b) => d2(a) - d2(b))
  const tried = new Uint8Array(raw.n)
  let f = null, r = null, bestSize = 0, tries = 0
  for (const s of order) {
    if (tried[s]) continue
    const fs = reach(s, raw.n, (u) => raw.adj[u].map((e) => e.to))
    const rs = reach(s, raw.n, (u) => raw.radj[u])
    let size = 0
    for (let i = 0; i < raw.n; i++) if (fs[i] && rs[i]) { tried[i] = 1; size++ }
    if (size > bestSize) { bestSize = size; f = fs; r = rs }
    if (bestSize >= raw.n * 0.3 || ++tries >= 200) break
  }
  const remap = new Int32Array(raw.n).fill(-1)
  let m = 0
  for (let i = 0; i < raw.n; i++) if (f[i] && r[i]) remap[i] = m++
  const g = { n: m, lat: new Array(m), lon: new Array(m), adj: Array.from({ length: m }, () => []), edges: 0 }
  for (let i = 0; i < raw.n; i++) {
    const ni = remap[i]
    if (ni < 0) continue
    g.lat[ni] = raw.lat[i]
    g.lon[ni] = raw.lon[i]
    for (const e of raw.adj[i]) {
      const nj = remap[e.to]
      if (nj >= 0) { g.adj[ni].push({ to: nj, len: e.len, speed: e.speed }); g.edges++ }
    }
  }
  return g
}

// ---- save / load a graph as a file in /public/graphs ----
export function serializeGraph(g) {
  const e = []
  for (let u = 0; u < g.n; u++) {
    for (const x of g.adj[u]) e.push(u, x.to, Math.round(x.len * 10) / 10, x.speed)
  }
  return {
    v: 1,
    n: g.n,
    lat: g.lat.map((d) => +d.toFixed(6)),
    lon: g.lon.map((d) => +d.toFixed(6)),
    e,
  }
}

function deserializeGraph(d) {
  const g = { n: d.n, lat: d.lat, lon: d.lon, adj: Array.from({ length: d.n }, () => []), edges: 0 }
  for (let i = 0; i < d.e.length; i += 4) {
    g.adj[d.e[i]].push({ to: d.e[i + 1], len: d.e[i + 2], speed: d.e[i + 3] })
    g.edges++
  }
  return g
}

export function downloadGraphFile(g, name) {
  const blob = new Blob([JSON.stringify(serializeGraph(g))], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${name}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

async function loadFromFile(name) {
  try {
    const res = await fetch(`/graphs/${name}.json`)
    if (!res.ok) return null
    const text = await res.text()
    // for a missing file Vite answers with index.html, so check it is really JSON
    if (!text.trimStart().startsWith('{')) return null
    return deserializeGraph(JSON.parse(text))
  } catch {
    return null
  }
}

// the same place is only downloaded once per page session
const cache = new Map()

export async function loadRoadGraph(lat, lon, { radius = 1500, name = null, signal } = {}) {
  const t0 = performance.now()
  const elapsed = () => Math.round(performance.now() - t0)

  if (name) {
    const fromFile = await loadFromFile(name)
    if (fromFile) return { graph: fromFile, ms: elapsed(), source: 'file' }
  }

  const key = `${lat.toFixed(3)},${lon.toFixed(3)},${radius}`
  if (cache.has(key)) return { graph: cache.get(key), ms: elapsed(), source: 'network' }

  const ways = await fetchWays(lat, lon, radius, signal)
  const raw = buildRaw(ways)
  if (raw.n === 0) throw new Error('No roads found')
  const graph = keepStrongComponent(raw, lat, lon)
  console.log(`GRAPH ways=${ways.length} rawNodes=${raw.n} keptNodes=${graph.n} keptEdges=${graph.edges}`)
  cache.set(key, graph)
  return { graph, ms: elapsed(), source: 'network' }
}

// for drawing: every road once (two-way roads are not drawn twice)
export function graphToGeoJSON(g) {
  const lines = []
  const points = []
  for (let u = 0; u < g.n; u++) {
    points.push([g.lon[u], g.lat[u]])
    for (const e of g.adj[u]) {
      const v = e.to
      if (u < v || !g.adj[v].some((x) => x.to === u)) {
        lines.push([[g.lon[u], g.lat[u]], [g.lon[v], g.lat[v]]])
      }
    }
  }
  return {
    lines: { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } },
    nodes: { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: points } },
  }
}