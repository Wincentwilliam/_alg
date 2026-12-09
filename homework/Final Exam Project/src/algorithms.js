import { haversine } from './roadGraph.js'

/* ------------------------------------------------------------------ *
 *  Cost model
 *  cost of an edge = travel time in seconds = length / speed
 *  penalties (Step 5): Map(u * n + v -> multiplier). Infinity = blocked.
 * ------------------------------------------------------------------ */
export const MAX_SPEED_MPS = 70 / 3.6 // fastest road type in the graph

export function edgeCost(g, u, e, pen) {
  const t = e.len / (e.speed / 3.6)
  if (!pen) return t
  const f = pen.get(u * g.n + e.to)
  return f === undefined ? t : t * f
}

/* ------------------------------------------------------------------ *
 *  Binary min-heap (parallel arrays: keys and values)
 * ------------------------------------------------------------------ */
class MinHeap {
  constructor() { this.k = []; this.v = [] }
  get size() { return this.k.length }

  push(key, val) {
    const k = this.k, v = this.v
    let i = k.length
    k.push(key); v.push(val)
    while (i > 0) {
      const p = (i - 1) >> 1
      if (k[p] <= key) break
      k[i] = k[p]; v[i] = v[p]
      i = p
    }
    k[i] = key; v[i] = val
  }

  pop() {
    const k = this.k, v = this.v
    const top = v[0]
    const lastK = k.pop(), lastV = v.pop()
    const n = k.length
    if (n > 0) {
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && k[c + 1] < k[c]) c++
        if (k[c] >= lastK) break
        k[i] = k[c]; v[i] = v[c]
        i = c
      }
      k[i] = lastK; v[i] = lastV
    }
    return top
  }
}

/* ------------------------------------------------------------------ *
 *  Shortest path: Dijkstra (astar = false) and A* (astar = true)
 *  A* heuristic = straight-line distance / fastest speed. It never
 *  overestimates, so both algorithms return the same optimal cost.
 * ------------------------------------------------------------------ */
export function shortestPath(g, src, dst, { astar = true, pen = null } = {}) {
  const t0 = performance.now()
  const dist = new Float64Array(g.n).fill(Infinity)
  const prev = new Int32Array(g.n).fill(-1)
  const plen = new Float64Array(g.n)
  const done = new Uint8Array(g.n)
  const heap = new MinHeap()
  const dLat = g.lat[dst], dLon = g.lon[dst]
  const h = astar
    ? (v) => haversine(g.lat[v], g.lon[v], dLat, dLon) / MAX_SPEED_MPS
    : () => 0

  dist[src] = 0
  heap.push(h(src), src)
  let explored = 0

  while (heap.size) {
    const u = heap.pop()
    if (done[u]) continue
    done[u] = 1
    explored++
    if (u === dst) break
    for (const e of g.adj[u]) {
      const w = edgeCost(g, u, e, pen)
      if (w === Infinity) continue
      const nd = dist[u] + w
      if (nd < dist[e.to]) {
        dist[e.to] = nd
        prev[e.to] = u
        plen[e.to] = e.len
        heap.push(nd + h(e.to), e.to)
      }
    }
  }

  const ms = performance.now() - t0
  if (dist[dst] === Infinity) return { found: false, path: [], seconds: Infinity, meters: 0, explored, ms }

  const path = []
  let meters = 0
  for (let v = dst; v !== -1; v = prev[v]) {
    path.push(v)
    if (v !== src) meters += plen[v]
  }
  path.reverse()
  return { found: true, path, seconds: dist[dst], meters, explored, ms }
}

/* One-to-many Dijkstra: stops as soon as every target is settled. */
export function dijkstraToTargets(g, src, targets, pen = null) {
  const t0 = performance.now()
  const dist = new Float64Array(g.n).fill(Infinity)
  const done = new Uint8Array(g.n)
  const heap = new MinHeap()
  const want = new Set(targets)
  let remaining = want.size
  let explored = 0

  dist[src] = 0
  heap.push(0, src)
  while (heap.size && remaining > 0) {
    const u = heap.pop()
    if (done[u]) continue
    done[u] = 1
    explored++
    if (want.has(u)) remaining--
    for (const e of g.adj[u]) {
      const w = edgeCost(g, u, e, pen)
      if (w === Infinity) continue
      const nd = dist[u] + w
      if (nd < dist[e.to]) {
        dist[e.to] = nd
        heap.push(nd, e.to)
      }
    }
  }
  return { dist, explored, ms: performance.now() - t0 }
}

/* ------------------------------------------------------------------ *
 *  K-Means clustering (packages -> couriers)
 *  Farthest-point initialisation, then Lloyd iterations.
 * ------------------------------------------------------------------ */
export function kmeans(g, nodes, k, { balanced = true, maxIter = 60 } = {}) {
  const t0 = performance.now()
  const n = nodes.length
  k = Math.max(1, Math.min(k, n))
  const cosLat = Math.cos((g.lat[nodes[0]] * Math.PI) / 180)
  const px = nodes.map((v) => g.lon[v] * cosLat)
  const py = nodes.map((v) => g.lat[v])
  const d2 = (i, cx, cy) => (px[i] - cx) ** 2 + (py[i] - cy) ** 2

  // farthest-point init: first center = point nearest the mean, then the farthest from all chosen
  const mx = px.reduce((a, b) => a + b, 0) / n
  const my = py.reduce((a, b) => a + b, 0) / n
  let first = 0
  for (let i = 1; i < n; i++) if (d2(i, mx, my) < d2(first, mx, my)) first = i
  const cx = [px[first]], cy = [py[first]]
  while (cx.length < k) {
    let best = -1, bestD = -1
    for (let i = 0; i < n; i++) {
      let dmin = Infinity
      for (let c = 0; c < cx.length; c++) dmin = Math.min(dmin, d2(i, cx[c], cy[c]))
      if (dmin > bestD) { bestD = dmin; best = i }
    }
    cx.push(px[best]); cy.push(py[best])
  }

  const assign = new Int32Array(n).fill(-1)
  let iterations = 0
  for (; iterations < maxIter; iterations++) {
    let changed = false
    for (let i = 0; i < n; i++) {
      let bc = 0, bd = Infinity
      for (let c = 0; c < k; c++) {
        const d = d2(i, cx[c], cy[c])
        if (d < bd) { bd = d; bc = c }
      }
      if (assign[i] !== bc) { assign[i] = bc; changed = true }
    }
    if (!changed) break
    for (let c = 0; c < k; c++) {
      let sx = 0, sy = 0, cnt = 0
      for (let i = 0; i < n; i++) if (assign[i] === c) { sx += px[i]; sy += py[i]; cnt++ }
      if (cnt) { cx[c] = sx / cnt; cy[c] = sy / cnt }
    }
  }

  // balanced loads: no courier gets more than ceil(n / k) packages.
  // Surplus packages move to the nearest cluster that still has room.
  let moved = 0
  if (balanced) {
    const cap = Math.ceil(n / k)
    const size = new Array(k).fill(0)
    assign.forEach((c) => size[c]++)
    for (;;) {
      let over = -1
      for (let c = 0; c < k; c++) if (size[c] > cap) { over = c; break }
      if (over < 0) break
      let bi = -1, bc = -1, bcost = Infinity
      for (let i = 0; i < n; i++) {
        if (assign[i] !== over) continue
        const own = d2(i, cx[over], cy[over])
        for (let c = 0; c < k; c++) {
          if (c === over || size[c] >= cap) continue
          const cost = d2(i, cx[c], cy[c]) - own
          if (cost < bcost) { bcost = cost; bi = i; bc = c }
        }
      }
      if (bi < 0) break
      assign[bi] = bc; size[over]--; size[bc]++; moved++
    }
  }
  return { assign, k, iterations: iterations + 1, moved, ms: performance.now() - t0 }
}

/* ------------------------------------------------------------------ *
 *  TSP: Nearest Neighbor construction + 2-Opt improvement
 *  D[i][j] = travel time from stop i to stop j. Stop 0 is the hub.
 *  The road network has one-way streets, so D is not symmetric; 2-Opt
 *  uses prefix sums of forward and backward costs to stay O(1) per move.
 * ------------------------------------------------------------------ */
export function tourCost(D, t) {
  let s = 0
  for (let i = 0; i < t.length; i++) s += D[t[i]][t[(i + 1) % t.length]]
  return s
}

export function nearestNeighbor(D, start = 0) {
  const t0 = performance.now()
  const m = D.length
  const seen = new Uint8Array(m)
  const tour = [start]
  seen[start] = 1
  let cur = start
  for (let step = 1; step < m; step++) {
    let best = -1, bd = Infinity
    for (let j = 0; j < m; j++) {
      if (!seen[j] && D[cur][j] < bd) { bd = D[cur][j]; best = j }
    }
    tour.push(best)
    seen[best] = 1
    cur = best
  }
  return { tour, ms: performance.now() - t0 }
}

export function twoOpt(D, tour) {
  const t0 = performance.now()
  const m = tour.length
  const t = tour.slice()
  let evals = 0, passes = 0, improved = m > 2

  while (improved && passes < 200) {
    improved = false
    passes++
    const fwd = [0], bwd = [0]
    for (let k = 0; k < m - 1; k++) {
      fwd.push(fwd[k] + D[t[k]][t[k + 1]])
      bwd.push(bwd[k] + D[t[k + 1]][t[k]])
    }
    search:
    for (let i = 1; i < m - 1; i++) {
      for (let j = i + 1; j < m; j++) {
        evals++
        const a = t[i - 1], b = t[i], c = t[j], d = t[(j + 1) % m]
        const before = D[a][b] + (fwd[j] - fwd[i]) + D[c][d]
        const after = D[a][c] + (bwd[j] - bwd[i]) + D[b][d]
        if (after < before - 1e-9) {
          for (let l = i, r = j; l < r; l++, r--) { const x = t[l]; t[l] = t[r]; t[r] = x }
          improved = true
          break search
        }
      }
    }
  }
  return { tour: t, evals, passes, ms: performance.now() - t0 }
}

/* ------------------------------------------------------------------ *
 *  Test data: random package locations on the road network
 * ------------------------------------------------------------------ */
export function pickPackages(g, hub, count, { minFromHub = 250, maxFromHub = 1300, minBetween = 120 } = {}) {
  const chosen = []
  const far = (a, b, m) => haversine(g.lat[a], g.lon[a], g.lat[b], g.lon[b]) >= m
  let tries = 0
  while (chosen.length < count && tries < 20000) {
    tries++
    const v = Math.floor(Math.random() * g.n)
    if (v === hub || !g.adj[v].length) continue
    if (!far(v, hub, minFromHub)) continue
    if (far(v, hub, maxFromHub)) continue
    if (chosen.some((c) => !far(v, c, minBetween))) continue
    chosen.push(v)
  }
  return chosen
}

/* ------------------------------------------------------------------ *
 *  Fleet planner: K-Means -> distance matrix -> NN -> 2-Opt -> A* legs
 * ------------------------------------------------------------------ */
export function planFleet(g, hub, pkgs, couriers, pen = null) {
  const t0 = performance.now()
  const km = kmeans(g, pkgs, couriers)

  const s = {
    kmeans: { ms: km.ms, iterations: km.iterations, k: km.k, points: pkgs.length },
    matrix: { runs: 0, explored: 0, ms: 0 },
    nn: { ms: 0, seconds: 0 },
    twoOpt: { ms: 0, evals: 0, passes: 0, seconds: 0 },
    astar: { runs: 0, explored: 0, ms: 0 },
    dijkstra: { runs: 0, explored: 0, ms: 0 },
    totalMeters: 0,
    totalSeconds: 0,
    sameCost: true,
  }
  const plan = []

  for (let c = 0; c < km.k; c++) {
    const stops = [hub]
    pkgs.forEach((p, i) => { if (km.assign[i] === c) stops.push(p) })
    if (stops.length === 1) continue
    const m = stops.length

    // pairwise travel times between this courier's stops
    const D = Array.from({ length: m }, () => new Array(m).fill(0))
    for (let i = 0; i < m; i++) {
      const r = dijkstraToTargets(g, stops[i], stops, pen)
      s.matrix.runs++; s.matrix.explored += r.explored; s.matrix.ms += r.ms
      for (let j = 0; j < m; j++) D[i][j] = r.dist[stops[j]]
    }

    const nn = nearestNeighbor(D, 0)
    const opt = twoOpt(D, nn.tour)
    s.nn.ms += nn.ms; s.nn.seconds += tourCost(D, nn.tour)
    s.twoOpt.ms += opt.ms; s.twoOpt.evals += opt.evals; s.twoOpt.passes += opt.passes
    s.twoOpt.seconds += tourCost(D, opt.tour)

    // real road route for every leg of the optimised tour
    const order = opt.tour.map((i) => stops[i])
    let path = [], meters = 0, seconds = 0
    for (let i = 0; i < order.length; i++) {
      const from = order[i], to = order[(i + 1) % order.length]
      const a = shortestPath(g, from, to, { astar: true, pen })
      s.astar.runs++; s.astar.explored += a.explored; s.astar.ms += a.ms
      const d = shortestPath(g, from, to, { astar: false, pen })
      s.dijkstra.runs++; s.dijkstra.explored += d.explored; s.dijkstra.ms += d.ms
      if (Math.abs(a.seconds - d.seconds) > 1e-6) s.sameCost = false
      if (!a.found) continue
      path = path.length ? path.concat(a.path.slice(1)) : a.path
      meters += a.meters
      seconds += a.seconds
    }
    s.totalMeters += meters
    s.totalSeconds += seconds
    plan.push({ id: c, hub, stops: order, path, meters, seconds, packages: m - 1 })
  }

  s.totalMs = performance.now() - t0
  s.improvementPct = s.nn.seconds > 0 ? (1 - s.twoOpt.seconds / s.nn.seconds) * 100 : 0
  return { plan, stats: s }
}