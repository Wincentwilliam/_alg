import { haversine } from './roadGraph.js'
import { shortestPath } from './algorithms.js'

/* ------------------------------------------------------------------ *
 *  Courier simulation with road incidents and live rerouting
 *  Every courier follows the A* route that planFleet() produced.
 *  Speed on each road segment = the assumed speed of that road type,
 *  reduced while the segment is inside an active incident.
 *  1x speed = TIME_SCALE simulated seconds per real second.
 * ------------------------------------------------------------------ */
export const TIME_SCALE = 15
export const DWELL_S = 20 // simulated seconds spent handing over each package
export const REROUTE_FLASH_S = 60 // how long a courier is shown as "rerouting"
export const MAX_INCIDENTS = 4 // at most this many incidents at the same time; the oldest clears first

/*  pen   = weight multiplier used by A* when it plans a route (Infinity = blocked)
 *  slow  = real speed factor for a courier that still drives through it
 *  life  = simulated seconds until the road is cleared again               */
export const INCIDENT_TYPES = {
  construction: { pen: 12, slow: 0.2, life: 240, length: 180, height: 65, color: '#ffc400' },
  jam:          { pen: 4, slow: 0.3, life: 200, length: 260, height: 42, color: '#ff7a2e' },
  accident:     { pen: Infinity, slow: 0.1, life: 260, length: 90, height: 95, color: '#ff2d55' },
}

function bestEdge(g, u, v) {
  let best = null
  for (const e of g.adj[u]) {
    if (e.to !== v) continue
    if (!best || e.len / e.speed < best.len / best.speed) best = e
  }
  return best
}

// geometry of a route: coordinates, meters from the start, and m/s on every segment
function buildRoute(g, nodes) {
  const n = nodes.length
  const lat = new Float64Array(n)
  const lon = new Float64Array(n)
  const cum = new Float64Array(n)
  const speed = new Float64Array(Math.max(n - 1, 0))
  for (let i = 0; i < n; i++) { lat[i] = g.lat[nodes[i]]; lon[i] = g.lon[nodes[i]] }
  for (let i = 0; i < n - 1; i++) {
    const e = bestEdge(g, nodes[i], nodes[i + 1])
    const len = e ? e.len : haversine(lat[i], lon[i], lat[i + 1], lon[i + 1])
    cum[i + 1] = cum[i] + len
    speed[i] = (e ? e.speed : 30) / 3.6
  }
  return { lat, lon, cum, speed }
}

// index in the path where each leg of the tour ends (the last leg ends at the hub)
function legEnds(path, stops) {
  const m = stops.length
  const ends = []
  let from = 0
  for (let i = 0; i < m; i++) {
    const target = stops[(i + 1) % m]
    let k = from + 1
    while (k < path.length && path[k] !== target) k++
    if (k >= path.length) k = path.length - 1
    ends.push(k)
    from = k
  }
  return ends
}

export function createCourier(g, p, color) {
  const nodes = Array.from(p.path)
  const route = buildRoute(g, nodes)
  const stopsAt = legEnds(nodes, p.stops).slice(0, -1).map((idx) => route.cum[idx])
  return {
    id: p.id,
    color,
    assigned: p.packages,
    delivered: 0,
    nodes,
    ...route,
    stopsAt,
    stopNodes: p.stops.slice(1),
    hub: p.stops[0],
    total: nodes.length ? route.cum[nodes.length - 1] : 0,
    seg: 0,
    dist: 0,
    travelled: 0,
    nextStop: 0,
    dwell: 0,
    status: p.packages > 0 && nodes.length > 1 ? 'delivering' : 'done',
    speedKmh: 0,
    rerouteUntil: -1,
    reroutes: 0,
  }
}

export function courierPosition(c) {
  const n = c.lat.length
  if (n === 0) return [0, 0]
  if (c.seg >= n - 1) return [c.lon[n - 1], c.lat[n - 1]]
  const a = c.cum[c.seg], b = c.cum[c.seg + 1]
  const f = b > a ? (c.dist - a) / (b - a) : 0
  return [
    c.lon[c.seg] + f * (c.lon[c.seg + 1] - c.lon[c.seg]),
    c.lat[c.seg] + f * (c.lat[c.seg + 1] - c.lat[c.seg]),
  ]
}

// point on the route at a given distance from the start
export function pointAt(c, d) {
  const n = c.lat.length
  if (n === 0) return [0, 0]
  let i = 0
  let hi = n - 1
  while (i < hi) { const mid = (i + hi + 1) >> 1; if (c.cum[mid] <= d) i = mid; else hi = mid - 1 }
  if (i >= n - 1) return [c.lon[n - 1], c.lat[n - 1]]
  const f = (d - c.cum[i]) / (c.cum[i + 1] - c.cum[i] || 1)
  return [c.lon[i] + f * (c.lon[i + 1] - c.lon[i]), c.lat[i] + f * (c.lat[i + 1] - c.lat[i])]
}

// a little further along the road; shows where the vehicle is heading
export const pointAhead = (c) => pointAt(c, Math.min(c.total, c.dist + 25))

// the first `d` meters of the planned route
export function routeUpTo(c, d) {
  const out = []
  for (let i = 0; i < c.lat.length && c.cum[i] <= d; i++) out.push([c.lon[i], c.lat[i]])
  out.push(pointAt(c, d))
  return out
}

// the part of the route already driven (drawn brighter than the rest)
export function trailCoords(c) {
  const out = []
  const last = Math.min(c.seg, c.lat.length - 1)
  for (let i = 0; i <= last; i++) out.push([c.lon[i], c.lat[i]])
  out.push(courierPosition(c))
  return out
}

// the whole planned route, or only the part after node index `from`
export function routeCoords(c, from = 0) {
  const out = []
  for (let i = from; i < c.lat.length; i++) out.push([c.lon[i], c.lat[i]])
  return out
}

// index of the path node where a new route can begin (the next node the courier reaches)
export function startIndex(c) {
  const n = c.nodes.length
  if (c.seg >= n - 1) return n - 1
  return c.dist - c.cum[c.seg] < 1e-6 ? c.seg : c.seg + 1
}

export function stepCourier(c, dt, slow, n) {
  const events = []
  const lastSeg = c.lat.length - 1
  let t = dt
  while (t > 1e-9 && c.status !== 'done') {
    if (c.dwell > 0) {
      const d = Math.min(c.dwell, t)
      c.dwell -= d
      t -= d
      c.speedKmh = 0
      continue
    }
    if (c.seg >= lastSeg) { c.status = 'done'; break }

    const factor = slow && slow.size ? (slow.get(c.nodes[c.seg] * n + c.nodes[c.seg + 1]) ?? 1) : 1
    const sp = c.speed[c.seg] * factor
    const stopAt = c.nextStop < c.stopsAt.length ? c.stopsAt[c.nextStop] : Infinity
    const target = Math.min(c.cum[c.seg + 1], stopAt)
    const need = Math.max(0, (target - c.dist) / sp)
    c.speedKmh = sp * 3.6

    if (need > t) {
      c.dist += sp * t
      c.travelled += sp * t
      t = 0
    } else {
      c.travelled += Math.max(0, target - c.dist)
      c.dist = target
      t -= need
      while (c.seg < lastSeg && c.dist >= c.cum[c.seg + 1] - 1e-9) c.seg++
      if (c.dist >= stopAt - 1e-9) {
        c.delivered++
        c.nextStop++
        c.dwell = DWELL_S
        events.push({ type: 'delivered', courier: c.id, index: c.nextStop - 1 })
        if (c.nextStop >= c.stopsAt.length) c.status = 'returning'
      }
      if (c.seg >= lastSeg && c.dwell <= 0) c.status = 'done'
    }
  }
  if (c.status === 'done') c.speedKmh = 0
  return events
}

/* ------------------------------------------------------------------ *
 *  Incidents and rerouting
 * ------------------------------------------------------------------ */
function rebuildPenalties(sim) {
  sim.pen = new Map()
  sim.softPen = new Map() // same, but "blocked" becomes very expensive so a route always exists
  sim.slow = new Map()
  for (const inc of sim.incidents) {
    const T = INCIDENT_TYPES[inc.type]
    for (const key of inc.keys) {
      sim.pen.set(key, Math.max(sim.pen.get(key) ?? 1, T.pen))
      sim.softPen.set(key, Math.max(sim.softPen.get(key) ?? 1, Math.min(T.pen, 100)))
      sim.slow.set(key, Math.min(sim.slow.get(key) ?? 1, T.slow))
    }
  }
}

function usesIncident(c, inc, n) {
  for (let k = startIndex(c); k < c.nodes.length - 1; k++) {
    if (inc.keys.has(c.nodes[k] * n + c.nodes[k + 1])) return true
  }
  return false
}

// pick a stretch of road ahead of a random active courier
function makeIncident(sim, type) {
  const T = INCIDENT_TYPES[type]
  const n = sim.n
  const cands = sim.couriers.filter(
    (c) => c.status !== 'done' && startIndex(c) < c.nodes.length - 2 && c.total - c.dist > 300)
  if (!cands.length) return null
  const c = cands[Math.floor(Math.random() * cands.length)]
  const s = startIndex(c)
  const base = c.cum[s]
  const len = Math.max(60, Math.min(T.length, c.total - base - 230))
  const lo = base + 130
  const hi = c.total - 90 - len
  if (hi < lo) return null
  const d0 = lo + Math.random() * (hi - lo)

  let k0 = s
  while (k0 < c.nodes.length - 2 && c.cum[k0] < d0) k0++
  let k1 = k0 + 1
  while (k1 < c.nodes.length - 1 && c.cum[k1] - c.cum[k0] < len) k1++

  const keys = new Set()
  const coords = []
  for (let k = k0; k <= k1; k++) coords.push([c.lon[k], c.lat[k]])
  for (let k = k0; k < k1; k++) {
    keys.add(c.nodes[k] * n + c.nodes[k + 1])
    keys.add(c.nodes[k + 1] * n + c.nodes[k])
  }
  return {
    id: sim.nextIncidentId++,
    type,
    keys,
    coords,
    center: coords[Math.floor(coords.length / 2)],
    bornAt: sim.time,
    expiresAt: sim.time + T.life,
    courier: c.id,
  }
}

// plan a new route for the rest of the trip, keeping the order of the remaining stops
function rerouteCourier(g, sim, c, inc) {
  const s = startIndex(c)
  if (s >= c.nodes.length - 1) return null
  const startNode = c.nodes[s]
  const targets = [...c.stopNodes.slice(c.nextStop), c.hub]

  let cur = startNode
  const newPath = [startNode]
  const ends = []
  let explored = 0
  let ms = 0
  for (const target of targets) {
    if (target !== cur) {
      let r = shortestPath(g, cur, target, { astar: true, pen: sim.pen })
      explored += r.explored; ms += r.ms
      if (!r.found) {
        r = shortestPath(g, cur, target, { astar: true, pen: sim.softPen })
        explored += r.explored; ms += r.ms
      }
      if (!r.found) return null
      for (let i = 1; i < r.path.length; i++) newPath.push(r.path[i])
    }
    ends.push(newPath.length - 1)
    cur = target
  }

  const oldRest = c.nodes.slice(s)
  if (oldRest.length === newPath.length && oldRest.every((v, i) => v === newPath[i])) return null

  const oldRemain = c.total - c.cum[s]
  const nodes = c.nodes.slice(0, s).concat(newPath)
  const route = buildRoute(g, nodes)
  const delivered = c.stopsAt.slice(0, c.nextStop)
  const upcoming = ends.slice(0, -1).map((idx) => route.cum[s + idx])

  c.nodes = nodes
  c.lat = route.lat; c.lon = route.lon; c.cum = route.cum; c.speed = route.speed
  c.stopsAt = delivered.concat(upcoming)
  c.total = route.cum[nodes.length - 1]
  c.rerouteUntil = sim.time + REROUTE_FLASH_S
  c.reroutes++

  const deltaMeters = (c.total - route.cum[s]) - oldRemain
  sim.reroute.count++
  sim.reroute.explored += explored
  sim.reroute.ms += ms
  sim.reroute.extra += deltaMeters
  return {
    type: 'reroute',
    courier: c.id,
    incidentId: inc.id,
    incidentType: inc.type,
    deltaMeters,
    explored,
    ms,
    time: sim.time,
    coords: routeCoords(c, s),
  }
}

// create an incident, slow the road down, and reroute every courier whose route runs through it
export function addIncident(g, sim, type) {
  const inc = makeIncident(sim, type)
  if (!inc) return []
  const events = []
  while (sim.incidents.length >= MAX_INCIDENTS) {
    const old = sim.incidents.shift()
    events.push({ type: 'cleared', id: old.id, incidentType: old.type, time: sim.time })
  }
  sim.incidents.push(inc)
  rebuildPenalties(sim)
  events.push({ type: 'incident', id: inc.id, incidentType: type, courier: inc.courier, time: sim.time })
  for (const c of sim.couriers) {
    if (c.status === 'done' || !usesIncident(c, inc, sim.n)) continue
    const ev = rerouteCourier(g, sim, c, inc)
    if (ev) events.push(ev)
  }
  return events
}

/* ------------------------------------------------------------------ *
 *  Simulation
 * ------------------------------------------------------------------ */
// The longest route gets the truck, the shortest routes get motorbikes, the rest get cars.
// The vehicle does not change the speed: routing depends on the road only.
function assignVehicles(couriers) {
  const byLength = [...couriers].sort((a, b) => a.total - b.total)
  const bikes = Math.floor(couriers.length * 0.4)
  byLength.forEach((c, i) => {
    c.vehicle = i === byLength.length - 1 ? 'truck' : i < bikes ? 'motorbike' : 'car'
  })
}

export function createSimulation(g, plan, colors, hub) {
  const couriers = plan.map((p) => createCourier(g, p, colors[p.id % colors.length]))
  assignVehicles(couriers)
  const drops = plan.flatMap((p) =>
    p.stops.slice(1).map((node, k) => ({ node, courier: p.id, k, done: false })))
  const sim = {
    g, n: g.n, couriers, drops, hub,
    time: 0,
    finished: false,
    incidents: [],
    nextIncidentId: 1,
    auto: true,
    nextAt: 90 + Math.random() * 60,
    reroute: { count: 0, explored: 0, ms: 0, extra: 0 },
    pen: new Map(), softPen: new Map(), slow: new Map(),
  }
  return sim
}

export function stepSimulation(sim, dtSim) {
  if (sim.finished) return []
  sim.time += dtSim
  const events = []

  for (const c of sim.couriers) {
    for (const ev of stepCourier(c, dtSim, sim.slow, sim.n)) {
      events.push(ev)
      const d = sim.drops.find((x) => x.courier === ev.courier && x.k === ev.index)
      if (d) d.done = true
    }
  }

  // roads reopen
  const expired = sim.incidents.filter((i) => i.expiresAt <= sim.time)
  if (expired.length) {
    sim.incidents = sim.incidents.filter((i) => i.expiresAt > sim.time)
    rebuildPenalties(sim)
    for (const i of expired) events.push({ type: 'cleared', id: i.id, incidentType: i.type, time: sim.time })
  }

  // random incidents
  if (sim.auto && sim.time >= sim.nextAt) {
    if (sim.incidents.length < 2) {
      const r = Math.random()
      const type = r < 0.4 ? 'jam' : r < 0.7 ? 'construction' : 'accident'
      const evs = addIncident(sim.g, sim, type)
      events.push(...evs)
      sim.nextAt = sim.time + (evs.length ? 100 + Math.random() * 80 : 30)
    } else {
      sim.nextAt = sim.time + 30
    }
  }

  if (sim.couriers.every((c) => c.status === 'done')) {
    sim.finished = true
    for (const i of sim.incidents) events.push({ type: 'cleared', id: i.id, incidentType: i.type, time: sim.time })
    sim.incidents = []
    rebuildPenalties(sim)
  }
  return events
}

export function snapshot(sim) {
  return {
    time: sim.time,
    finished: sim.finished,
    delivered: sim.drops.filter((d) => d.done).length,
    total: sim.drops.length,
    meters: sim.couriers.reduce((a, c) => a + c.travelled, 0),
    incidents: sim.incidents.length,
    reroute: { ...sim.reroute },
    couriers: sim.couriers.map((c) => ({
      id: c.id,
      color: c.color,
      vehicle: c.vehicle,
      status: c.status !== 'done' && c.rerouteUntil > sim.time ? 'rerouting' : c.status,
      assigned: c.assigned,
      delivered: c.delivered,
      speedKmh: c.speedKmh,
      travelled: c.travelled,
      reroutes: c.reroutes,
      progress: c.total > 0 ? Math.min(1, c.dist / c.total) : 1,
    })),
  }
}

/* ------------------------------------------------------------------ *
 *  Save and restore a whole simulation (history and resume)
 *  Positions, remaining packages, active incidents and every route are
 *  stored as plain numbers, so the state survives a page refresh.
 * ------------------------------------------------------------------ */
export function serializeSimulation(sim) {
  return {
    v: 1,
    nodes: sim.n,
    time: sim.time,
    hub: sim.hub,
    auto: sim.auto,
    nextAt: sim.nextAt,
    nextIncidentId: sim.nextIncidentId,
    reroute: { ...sim.reroute },
    drops: sim.drops.map((d) => [d.node, d.courier, d.k, d.done ? 1 : 0]),
    incidents: sim.incidents.map((i) => ({
      id: i.id, type: i.type, keys: Array.from(i.keys), coords: i.coords, center: i.center,
      bornAt: i.bornAt, expiresAt: i.expiresAt, courier: i.courier,
    })),
    couriers: sim.couriers.map((c) => ({
      id: c.id, color: c.color, vehicle: c.vehicle, assigned: c.assigned, delivered: c.delivered,
      nodes: Array.from(c.nodes), stopsAt: Array.from(c.stopsAt), stopNodes: c.stopNodes, hub: c.hub,
      seg: c.seg, dist: c.dist, travelled: c.travelled, nextStop: c.nextStop, dwell: c.dwell,
      status: c.status, speedKmh: c.speedKmh, rerouteUntil: c.rerouteUntil, reroutes: c.reroutes,
    })),
  }
}

// returns null when the saved state does not belong to this road graph
export function restoreSimulation(g, data) {
  if (!data || data.v !== 1 || data.nodes !== g.n) return null
  for (const c of data.couriers) if (c.nodes.some((v) => v < 0 || v >= g.n)) return null
  const couriers = data.couriers.map((s) => {
    const route = buildRoute(g, s.nodes)
    return { ...s, vehicle: s.vehicle ?? 'car', ...route, total: s.nodes.length ? route.cum[s.nodes.length - 1] : 0 }
  })
  const sim = {
    g, n: g.n, couriers,
    drops: data.drops.map(([node, courier, k, done]) => ({ node, courier, k, done: !!done })),
    hub: data.hub,
    time: data.time,
    finished: couriers.every((c) => c.status === 'done'),
    incidents: data.incidents.map((i) => ({ ...i, keys: new Set(i.keys) })),
    nextIncidentId: data.nextIncidentId,
    auto: data.auto,
    nextAt: data.nextAt,
    reroute: { ...data.reroute },
    pen: new Map(), softPen: new Map(), slow: new Map(),
  }
  rebuildPenalties(sim)
  return sim
}