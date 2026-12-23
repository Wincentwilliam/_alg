import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import {
  Crosshair, Search, Languages, Route, Download, Truck, Play, Pause,
  Construction, CarFront, TriangleAlert, History, X, Trash2, RotateCcw,
} from 'lucide-react'
import { buildStyle, labelExpr } from './mapStyle'
import { LANGS, makeT } from './i18n'
import { loadRoadGraph, graphToGeoJSON, downloadGraphFile, nearestNode, serializeGraph } from './roadGraph'
import { planFleet, pickPackages } from './algorithms'
import {
  createSimulation, stepSimulation, addIncident, snapshot, courierPosition, trailCoords,
  pointAhead, routeUpTo,
  serializeSimulation, restoreSimulation, TIME_SCALE, INCIDENT_TYPES,
} from './simulation'
import {
  readHistory, readState, saveSession, deleteSession, clearHistory, graphKey, cacheGraph, getCachedGraph,
} from './store'
import { vehicleSvg, createVehicleMarkers, updateVehicleMarkers, removeVehicleMarkers } from './vehicles'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

const PRESETS = [
  { id: 'kinmen',  center: [118.3186, 24.4367], zoom: 14, radius: 3400 },
  { id: 'taipei',  center: [121.5654, 25.0330], zoom: 14, radius: 1900 },
  { id: 'jakarta', center: [106.8456, -6.2088], zoom: 14, radius: 1900 },
]

const PITCH = 58
const DEFAULT_RADIUS = 1900
const INTRO_MS = 1800 // the planned routes are drawn from the hub outwards before the fleet leaves
const RING_MS = 900 // ring around a package that was just delivered
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const PACKAGE_COUNT = 14
const COURIER_COUNT = 5
const SPEEDS = [1, 2, 5]
// one color per courier: orange, cyan, lime, magenta, yellow, violet
const COLORS = ['#ff7a1a', '#35e8ff', '#a6ff3d', '#ff3df0', '#ffd426', '#8a7bff']

const INCIDENT_ORDER = ['construction', 'jam', 'accident']
const INCIDENT_ICON = { construction: Construction, jam: CarFront, accident: TriangleAlert }
const INCIDENT_NAME = { construction: 'incConstruction', jam: 'incJam', accident: 'incAccident' }
// the map label of an incident exists in every language, so switching language only swaps the property
const INCIDENT_LABELS = Object.fromEntries(INCIDENT_ORDER.map((type) => [
  type,
  Object.fromEntries(LANGS.map((l) => [`l_${l.id}`, makeT(l.id)(INCIDENT_NAME[type])])),
]))

const GRAPH_LAYERS = ['graph-casing', 'graph-lines', 'graph-nodes']
const PLAN_LAYERS = [
  'plan-casing', 'plan-lines', 'trail-lines', 'reroute-flash', 'plan-stops', 'plan-hub',
  'delivery-ring', 'courier-glow', 'incident-line', 'incident-prism', 'incident-pulse', 'incident-label',
]
const PLAN_SOURCES = [
  'plan-lines-src', 'trail-src', 'reroute-src', 'plan-stops-src', 'delivery-src', 'courier-src',
  'incident-src', 'incident-area-src', 'incident-line-src',
]

const panel = 'bg-panel backdrop-blur-md border border-line rounded-md'
maplibregl.setWorkerUrl(workerUrl)

const fmtMs = (x) => (x < 10 ? x.toFixed(2) : x.toFixed(1))
const fmtClock = (s) => {
  const t = Math.floor(s)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const fmt = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')

/* ---- history list helpers ---- */
const LOCALES = { en: 'en-GB', 'zh-TW': 'zh-TW', 'zh-CN': 'zh-CN' }
const pad2 = (n) => String(n).padStart(2, '0')
// exact timestamp: date, month, year, hour:minute:second
const fmtStamp = (ms, lang, month = 'short') => new Date(ms).toLocaleString(LOCALES[lang] ?? 'en-GB', {
  day: '2-digit', month, year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
})
const isoStamp = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}
const isPreset = (h) => PRESETS.some((p) => p.id === h.name)
const cityTitle = (h, t) => (isPreset(h)
  ? t(h.name)
  : h.label || `${t('customLocation')} (${h.center[1].toFixed(4)}, ${h.center[0].toFixed(4)})`)
// everything a person might type to find a session: date in several forms, city in every language
const searchText = (h) => [
  fmtStamp(h.startedAt, 'en', 'long'), fmtStamp(h.startedAt, 'en', 'short'), isoStamp(h.startedAt),
  ...LANGS.map((l) => fmtStamp(h.startedAt, l.id)),
  ...(isPreset(h)
    ? LANGS.map((l) => makeT(l.id)(h.name))
    : [h.label || '', makeT('en')('customLocation'), `${h.center[1].toFixed(4)} ${h.center[0].toFixed(4)}`]),
].join(' ').toLowerCase()

/* ---- GeoJSON builders for the live layers ---- */
const fc = (features) => ({ type: 'FeatureCollection', features })

const routeFeatures = (sim) => fc(sim.couriers.map((c) => ({
  type: 'Feature',
  properties: { color: c.color },
  geometry: { type: 'LineString', coordinates: Array.from(c.lat, (la, i) => [c.lon[i], la]) },
})))

const partialRoutes = (sim, drawn) => fc(sim.couriers.map((c) => ({
  type: 'Feature',
  properties: { color: c.color },
  geometry: { type: 'LineString', coordinates: routeUpTo(c, c.total * drawn) },
})))

// only vehicles on the road light it up, not the parked ones
const courierFeatures = (sim) => fc(sim.couriers.filter((c) => c.status !== 'done' && c.dist > 0).map((c) => ({
  type: 'Feature',
  properties: { color: c.color },
  geometry: { type: 'Point', coordinates: courierPosition(c) },
})))

const trailFeatures = (sim) => fc(sim.couriers.map((c) => ({
  type: 'Feature',
  properties: { color: c.color },
  geometry: { type: 'LineString', coordinates: trailCoords(c) },
})))

// `drawn` = share of the routes drawn so far; a package appears when its route reaches it
const stopFeatures = (sim, gr, drawn = 1) => fc([
  ...sim.drops.filter((d) => {
    if (drawn >= 1) return true
    const c = sim.couriers.find((x) => x.id === d.courier)
    return c.stopsAt[d.k] <= c.total * drawn
  }).map((d) => ({
    type: 'Feature',
    properties: { color: COLORS[d.courier % COLORS.length], hub: false, done: d.done },
    geometry: { type: 'Point', coordinates: [gr.lon[d.node], gr.lat[d.node]] },
  })),
  {
    type: 'Feature',
    properties: { color: '#ffffff', hub: true, done: false },
    geometry: { type: 'Point', coordinates: [gr.lon[sim.hub], gr.lat[sim.hub]] },
  },
])

// a ring of points around a place, `r` meters away; extruded later into a holographic column
function circleRing(lon, lat, r, steps = 16) {
  const dLat = r / 111320
  const dLon = r / (111320 * Math.cos((lat * Math.PI) / 180))
  const ring = []
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    ring.push([lon + Math.cos(a) * dLon, lat + Math.sin(a) * dLat])
  }
  return ring
}

const incidentData = (sim) => ({
  points: fc(sim.incidents.map((i) => ({
    type: 'Feature',
    properties: { color: INCIDENT_TYPES[i.type].color, ...INCIDENT_LABELS[i.type] },
    geometry: { type: 'Point', coordinates: i.center },
  }))),
  areas: fc(sim.incidents.map((i) => ({
    type: 'Feature',
    properties: { color: INCIDENT_TYPES[i.type].color, h: INCIDENT_TYPES[i.type].height },
    geometry: { type: 'Polygon', coordinates: [circleRing(i.center[0], i.center[1], 38)] },
  }))),
  lines: fc(sim.incidents.map((i) => ({
    type: 'Feature',
    properties: { color: INCIDENT_TYPES[i.type].color },
    geometry: { type: 'LineString', coordinates: i.coords },
  }))),
})

export default function App() {
  const mapEl = useRef(null)
  const map = useRef(null)
  const graphRef = useRef(null)
  const simRef = useRef(null)
  const runningRef = useRef(false)
  const speedRef = useRef(1)
  const autoRef = useRef(true)
  const langRef = useRef('en')
  const flashRef = useRef(0)
  const introRef = useRef(0)
  const ringsRef = useRef([])
  const vehRef = useRef(null)
  const evId = useRef(1)
  const tokenRef = useRef(0)
  const sessionRef = useRef(null)
  const resultRef = useRef(null)
  const eventsRef = useRef([])
  const cityRef = useRef({
    center: PRESETS[0].center, zoom: PRESETS[0].zoom, name: PRESETS[0].id, radius: PRESETS[0].radius, label: null,
  })

  const [lang, setLang] = useState('en')
  const [active, setActive] = useState('kinmen')
  const [query, setQuery] = useState('')
  const [msg, setMsg] = useState('')
  const [g, setG] = useState({ status: 'loading' })
  const [graphOn, setGraphOn] = useState(false)
  const [result, setResult] = useState(null)
  const [ui, setUi] = useState(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [autoInc, setAutoInc] = useState(true)
  const [tab, setTab] = useState('fleet')
  const [events, setEvents] = useState([])
  const [toasts, setToasts] = useState([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyList, setHistoryList] = useState([])
  const [histQuery, setHistQuery] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [currentId, setCurrentId] = useState(null)
  const t = useMemo(() => makeT(lang), [lang])
  const tileLang = LANGS.find((l) => l.id === lang).tile

  /* ---------------- road graph overlay ---------------- */
  const drawGraph = (m, data) => {
    const lines = m.getSource('graph-lines-src')
    if (lines) {
      lines.setData(data.lines)
      m.getSource('graph-nodes-src').setData(data.nodes)
      return
    }
    m.addSource('graph-lines-src', { type: 'geojson', data: data.lines })
    m.addSource('graph-nodes-src', { type: 'geojson', data: data.nodes })
    m.addLayer({
      id: 'graph-casing', type: 'line', source: 'graph-lines-src',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#050b12',
        'line-opacity': 0.85,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.4, 15, 4.2, 18, 8],
      },
    }, 'place-labels')
    m.addLayer({
      id: 'graph-lines', type: 'line', source: 'graph-lines-src',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffb454',
        'line-opacity': 1,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 2, 18, 4],
      },
    }, 'place-labels')
    m.addLayer({
      id: 'graph-nodes', type: 'circle', source: 'graph-nodes-src', minzoom: 16,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 16, 2, 19, 4],
        'circle-color': '#ffe2b3',
        'circle-opacity': 0.95,
      },
    }, 'place-labels')
  }

  const setGraphVisible = (m, on) => {
    GRAPH_LAYERS.forEach((id) =>
      m.getLayer(id) && m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'))
    setGraphOn(on)
  }

  /* ---------------- routes, packages, couriers and incidents ---------------- */
  const stopSim = () => {
    simRef.current = null
    runningRef.current = false
    flashRef.current = 0
    introRef.current = 0
    ringsRef.current = []
    removeVehicleMarkers(vehRef.current)
    vehRef.current = null
    setRunning(false)
    setUi(null)
    setResult(null)
    setEvents([])
    setToasts([])
    sessionRef.current = null
    resultRef.current = null
    eventsRef.current = []
    setCurrentId(null)
  }

  const clearPlan = () => {
    const m = map.current
    if (m) {
      PLAN_LAYERS.forEach((id) => m.getLayer(id) && m.removeLayer(id))
      PLAN_SOURCES.forEach((id) => m.getSource(id) && m.removeSource(id))
    }
    stopSim()
  }

  const drawPlan = (m, gr, sim) => {
    PLAN_LAYERS.forEach((id) => m.getLayer(id) && m.removeLayer(id))
    PLAN_SOURCES.forEach((id) => m.getSource(id) && m.removeSource(id))

    removeVehicleMarkers(vehRef.current)
    vehRef.current = createVehicleMarkers(maplibregl, m, sim)
    ringsRef.current = []

    const empty = fc([])
    const inc = incidentData(sim)
    m.addSource('plan-lines-src', { type: 'geojson', data: routeFeatures(sim) })
    m.addSource('trail-src', { type: 'geojson', data: trailFeatures(sim) })
    m.addSource('reroute-src', { type: 'geojson', data: empty })
    m.addSource('plan-stops-src', { type: 'geojson', data: stopFeatures(sim, gr) })
    m.addSource('delivery-src', { type: 'geojson', data: empty })
    m.addSource('courier-src', { type: 'geojson', data: courierFeatures(sim) })
    m.addSource('incident-src', { type: 'geojson', data: inc.points })
    m.addSource('incident-area-src', { type: 'geojson', data: inc.areas })
    m.addSource('incident-line-src', { type: 'geojson', data: inc.lines })

    const round = { 'line-cap': 'round', 'line-join': 'round' }
    m.addLayer({
      id: 'plan-casing', type: 'line', source: 'plan-lines-src', layout: round,
      paint: {
        'line-color': '#050b12',
        'line-opacity': 0.9,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 13, 6.5, 15, 10, 18, 18],
      },
    }, 'place-labels')
    // the whole planned route, dimmed
    m.addLayer({
      id: 'plan-lines', type: 'line', source: 'plan-lines-src', layout: round,
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': 0.45,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 13, 3.6, 15, 6, 18, 11],
      },
    }, 'place-labels')
    // the part already driven, bright
    m.addLayer({
      id: 'trail-lines', type: 'line', source: 'trail-src', layout: round,
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2.6, 13, 4.6, 15, 7.4, 18, 13],
      },
    }, 'place-labels')
    // glow along a route that was just replanned; fades out in a few seconds
    m.addLayer({
      id: 'reroute-flash', type: 'line', source: 'reroute-src', layout: round,
      paint: {
        'line-color': ['get', 'color'],
        'line-opacity': 0,
        'line-blur': 3,
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 7, 13, 11, 15, 17, 18, 28],
      },
    }, 'place-labels')
    m.addLayer({
      id: 'plan-stops', type: 'circle', source: 'plan-stops-src',
      filter: ['==', ['get', 'hub'], false],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 5, 14, 6.5, 16, 8, 19, 11],
        'circle-color': ['get', 'color'],
        'circle-opacity': ['case', ['get', 'done'], 0.3, 1],
        'circle-stroke-color': '#050b12',
        'circle-stroke-width': 1.5,
        'circle-stroke-opacity': ['case', ['get', 'done'], 0.3, 1],
      },
    }, 'place-labels')
    m.addLayer({
      id: 'plan-hub', type: 'circle', source: 'plan-stops-src',
      filter: ['==', ['get', 'hub'], true],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 8, 14, 10, 16, 12, 19, 16],
        'circle-color': '#ffffff',
        'circle-stroke-color': '#4fd8ee',
        'circle-stroke-width': 3,
      },
    }, 'place-labels')
    // ring that opens around a package when it is handed over
    m.addLayer({
      id: 'delivery-ring', type: 'circle', source: 'delivery-src',
      paint: {
        'circle-radius': ['get', 'r'],
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 2.5,
        'circle-stroke-opacity': ['get', 'o'],
      },
    }, 'place-labels')
    // light on the road under each vehicle; the vehicles themselves are markers (vehicles.js)
    m.addLayer({
      id: 'courier-glow', type: 'circle', source: 'courier-src',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 22, 16, 32, 19, 44],
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.3,
        'circle-blur': 0.8,
        'circle-pitch-alignment': 'map',
      },
    }, 'place-labels')

    // incidents: dashed stretch of road, a translucent holographic column and a pulsing ring
    m.addLayer({
      id: 'incident-line', type: 'line', source: 'incident-line-src',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 15, 6, 18, 12],
        'line-opacity': 0.95,
        'line-dasharray': [1.2, 1.2],
      },
    }, 'place-labels')
    m.addLayer({
      id: 'incident-prism', type: 'fill-extrusion', source: 'incident-area-src',
      paint: {
        'fill-extrusion-color': ['get', 'color'],
        'fill-extrusion-height': ['get', 'h'],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.6,
        'fill-extrusion-vertical-gradient': true,
      },
    }, 'place-labels')
    m.addLayer({
      id: 'incident-pulse', type: 'circle', source: 'incident-src',
      paint: {
        'circle-radius': 20,
        'circle-color': ['get', 'color'],
        'circle-opacity': 0.4,
        'circle-blur': 0.6,
        'circle-pitch-alignment': 'map',
        'circle-pitch-scale': 'map',
      },
    }, 'place-labels')
    m.addLayer({
      id: 'incident-label', type: 'symbol', source: 'incident-src',
      layout: {
        'text-field': ['get', `l_${langRef.current}`],
        'text-font': ['Noto Sans Regular'],
        'text-size': 12,
        'text-anchor': 'bottom',
        'text-offset': [0, -2.4],
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': ['get', 'color'],
        'text-halo-width': 1.5,
      },
    })
  }

  const showIncidents = (m, sim) => {
    const inc = incidentData(sim)
    m.getSource('incident-src')?.setData(inc.points)
    m.getSource('incident-area-src')?.setData(inc.areas)
    m.getSource('incident-line-src')?.setData(inc.lines)
  }

  const flashMsg = (text) => {
    setMsg(text)
    setTimeout(() => setMsg(''), 3500)
  }

  // write the whole simulation to the browser: hub, packages left, incidents, courier positions and routes
  const saveNow = () => {
    const sim = simRef.current
    const session = sessionRef.current
    const res = resultRef.current
    if (!sim || !session || !res) return
    const meta = {
      ...session,
      updatedAt: Date.now(),
      delivered: sim.drops.filter((d) => d.done).length,
      packages: sim.drops.length,
      meters: Math.round(sim.couriers.reduce((a, c) => a + c.travelled, 0)),
      simTime: Math.round(sim.time),
      incidents: sim.incidents.length,
      finished: sim.finished,
    }
    saveSession(meta, {
      sim: serializeSimulation(sim),
      stats: res.stats,
      plan: res.plan.map((p) => ({ id: p.id, packages: p.packages, meters: p.meters })),
      events: eventsRef.current.map(({ coords, ...rest }) => rest),
    })
  }

  // react to what happened in the simulation: deliveries, new incidents, reroutes, cleared roads
  const handleEvents = (list) => {
    const sim = simRef.current
    const m = map.current
    const gr = graphRef.current
    if (!sim || !m || !gr || !list.length) return

    let stops = false
    let incidents = false
    const reroutes = []
    const feed = []
    for (const ev of list) {
      if (ev.type === 'delivered') {
        stops = true
        const d = sim.drops.find((x) => x.courier === ev.courier && x.k === ev.index)
        ringsRef.current.push({ at: [gr.lon[d.node], gr.lat[d.node]], color: COLORS[ev.courier % COLORS.length], t0: performance.now() })
      }
      else {
        feed.push({ ...ev, id: evId.current++ })
        if (ev.type === 'reroute') reroutes.push(ev)
        else incidents = true
      }
    }
    if (stops) m.getSource('plan-stops-src')?.setData(stopFeatures(sim, gr))
    if (incidents) showIncidents(m, sim)
    if (reroutes.length) {
      m.getSource('plan-lines-src')?.setData(routeFeatures(sim))
      m.getSource('reroute-src')?.setData(fc(reroutes.map((ev) => ({
        type: 'Feature',
        properties: { color: sim.couriers.find((c) => c.id === ev.courier).color },
        geometry: { type: 'LineString', coordinates: ev.coords },
      }))))
      flashRef.current = performance.now()
      m.setPaintProperty('reroute-flash', 'line-opacity', 1)
    }
    if (feed.length) {
      eventsRef.current = [...feed.slice().reverse(), ...eventsRef.current].slice(0, 40)
      setEvents(eventsRef.current)
      const toastable = feed.filter((f) => f.type !== 'cleared')
      if (toastable.length) {
        setToasts((prev) => [...prev, ...toastable].slice(-3))
        const ids = toastable.map((f) => f.id)
        setTimeout(() => setToasts((prev) => prev.filter((x) => !ids.includes(x.id))), 7500)
      }
    }
    setUi(snapshot(sim))
  }

  // frame all routes in the view, leaving room for the sidebar
  const fitRoutes = (m, gr, nodeLists) => {
    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
    for (const list of nodeLists) for (const v of list) {
      w = Math.min(w, gr.lon[v]); e = Math.max(e, gr.lon[v])
      s = Math.min(s, gr.lat[v]); n = Math.max(n, gr.lat[v])
    }
    if (!(w < e)) return
    const cam = m.cameraForBounds([[w, s], [e, n]], {
      padding: { top: 110, bottom: 100, left: 70, right: 400 }, bearing: m.getBearing(), pitch: PITCH, maxZoom: 16,
    })
    if (!cam) return
    // the fit is loose on a tilted map, so move a little closer
    m.easeTo({ ...cam, zoom: Math.min(16, cam.zoom + 0.45), pitch: PITCH, duration: 1400 })
  }

  // new random packages, new plan, couriers start driving
  const dispatch = () => {
    const gr = graphRef.current
    const m = map.current
    if (!gr || !m) return
    const c = cityRef.current.center
    const hub = nearestNode(gr, c[1], c[0])
    const pkgs = pickPackages(gr, hub, PACKAGE_COUNT, {
      minFromHub: cityRef.current.radius * 0.22, maxFromHub: cityRef.current.radius * 0.85, minBetween: 300,
    })
    if (pkgs.length === 0) { // the road network is too small to place a single package
      clearPlan()
      setG({ status: 'noroads' })
      return
    }
    const res = planFleet(gr, hub, pkgs, COURIER_COUNT)
    const sim = createSimulation(gr, res.plan, COLORS, hub)
    sim.auto = autoRef.current
    simRef.current = sim
    drawPlan(m, gr, sim)
    setResult(res)
    resultRef.current = res
    setUi(snapshot(sim))
    eventsRef.current = []
    setEvents([])
    setToasts([])
    if (!reducedMotion()) {
      introRef.current = performance.now()
      m.getSource('plan-lines-src').setData(partialRoutes(sim, 0))
      m.getSource('plan-stops-src').setData(stopFeatures(sim, gr, 0))
    }

    // every dispatch is a new session in the history
    const city = cityRef.current
    const now = Date.now()
    sessionRef.current = {
      id: `s${now}`, startedAt: now, name: city.name, label: city.label ?? null,
      center: city.center, zoom: city.zoom, radius: city.radius, couriers: res.plan.length,
    }
    setCurrentId(sessionRef.current.id)
    runningRef.current = true
    setRunning(true)
    saveNow()

    fitRoutes(m, gr, res.plan.map((p) => p.path))
  }

  // the test buttons: put an incident on a courier's road ahead; routes through it are replanned at once
  const spawnIncident = (type) => {
    const sim = simRef.current
    const gr = graphRef.current
    if (!sim || !gr || sim.finished) return
    const evs = addIncident(gr, sim, type)
    if (!evs.length) {
      flashMsg(t('incNoRoom'))
      return
    }
    handleEvents(evs)
  }

  const toggleAuto = () => {
    const next = !autoRef.current
    autoRef.current = next
    setAutoInc(next)
    if (simRef.current) simRef.current.auto = next
  }

  /* ---------------- loading a city ---------------- */
  // preset cities load from their saved file; custom places come from the browser cache or the network
  const loadGraphFor = async ({ center, name, radius }) => {
    const key = graphKey(center, radius)
    if (!name) {
      const t0 = performance.now()
      const cached = await getCachedGraph(key)
      if (cached && cached.n >= 50) return { graph: cached, ms: Math.round(performance.now() - t0), source: 'cache' }
    }
    const res = await loadRoadGraph(center[1], center[0], { radius, name })
    if (!name && res.source === 'network') cacheGraph(key, serializeGraph(res.graph))
    return res
  }

  const loadCity = async (token) => {
    const m = map.current
    setG({ status: 'loading' })
    try {
      const res = await loadGraphFor(cityRef.current)
      if (token !== tokenRef.current) return // the user already moved on
      graphRef.current = res.graph
      drawGraph(m, graphToGeoJSON(res.graph))
      setGraphVisible(m, false)
      setG({ status: 'ready', nodes: res.graph.n, edges: res.graph.edges, ms: res.ms, source: res.source, name: cityRef.current.name })
      dispatch()
    } catch (e) {
      console.error('GRAPH ERROR:', e)
      if (token === tokenRef.current) setG({ status: /no roads/i.test(String(e.message)) ? 'noroads' : 'error' })
    }
  }

  const resetCity = () => {
    const m = map.current
    clearPlan()
    GRAPH_LAYERS.forEach((id) => m.getLayer(id) && m.removeLayer(id))
    ;['graph-lines-src', 'graph-nodes-src'].forEach((id) => m.getSource(id) && m.removeSource(id))
    graphRef.current = null
    setGraphOn(false)
  }

  // fly to a place; once the camera arrives the city loads and the fleet is dispatched automatically
  const goTo = (center, zoom, name, radius, label = null) => {
    const m = map.current
    tokenRef.current += 1
    const token = tokenRef.current
    resetCity()
    setG({ status: 'loading' })
    cityRef.current = { center, zoom, name, radius, label }
    m.flyTo({ center, zoom, pitch: PITCH, bearing: -25 + Math.random() * 10, duration: 3200, essential: true })
    m.once('moveend', () => { if (token === tokenRef.current) loadCity(token) })
  }

  // continue a saved simulation exactly where it stopped
  const resumeSession = async (id) => {
    const m = map.current
    const meta = readHistory().find((h) => h.id === id)
    const saved = readState(id)
    if (!m || !meta || !saved) { flashMsg(t('histMissing')); return }
    setHistoryOpen(false)
    tokenRef.current += 1
    const token = tokenRef.current
    resetCity()
    setActive(isPreset(meta) ? meta.name : null)
    setG({ status: 'loading' })
    cityRef.current = { center: meta.center, zoom: meta.zoom, name: meta.name, radius: meta.radius, label: meta.label }
    m.jumpTo({ center: meta.center, zoom: meta.zoom, pitch: PITCH })
    try {
      const res = await loadGraphFor(cityRef.current)
      if (token !== tokenRef.current) return
      const sim = restoreSimulation(res.graph, saved.sim)
      if (!sim) throw new Error('the saved simulation does not match this road graph')
      graphRef.current = res.graph
      drawGraph(m, graphToGeoJSON(res.graph))
      setGraphVisible(m, false)
      setG({ status: 'ready', nodes: res.graph.n, edges: res.graph.edges, ms: res.ms, source: res.source, name: meta.name })

      simRef.current = sim
      sessionRef.current = { ...meta }
      setCurrentId(meta.id)
      resultRef.current = { plan: saved.plan, stats: saved.stats }
      setResult(resultRef.current)
      eventsRef.current = saved.events ?? []
      setEvents(eventsRef.current)
      evId.current = eventsRef.current.reduce((a, e) => Math.max(a, e.id), 0) + 1
      autoRef.current = sim.auto
      setAutoInc(sim.auto)
      drawPlan(m, res.graph, sim)
      setUi(snapshot(sim))
      setToasts([])
      setTab('fleet')
      flashMsg(t('histResumed'))

      // start driving again once the camera has framed the routes
      runningRef.current = false
      setRunning(false)
      let started = false
      const start = () => {
        if (started || token !== tokenRef.current || !simRef.current) return
        started = true
        runningRef.current = !simRef.current.finished
        setRunning(runningRef.current)
      }
      fitRoutes(m, res.graph, sim.couriers.map((c) => c.nodes))
      m.once('moveend', start)
      setTimeout(start, 2500)
    } catch (e) {
      console.error('RESUME ERROR:', e)
      if (token === tokenRef.current) { setG({ status: 'error' }); flashMsg(t('histMissing')) }
    }
  }

  const openHistory = () => {
    saveNow()
    setHistQuery('')
    setConfirmClear(false)
    setHistoryOpen(true)
  }

  const choosePreset = (p) => { setActive(p.id); setMsg(''); goTo(p.center, p.zoom, p.id, p.radius) }

  const doSearch = async (e) => {
    e.preventDefault()
    e.target.querySelector?.('input')?.blur() // so the keyboard shortcuts work again right away
    if (!query.trim()) return
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`)
      const [hit] = await r.json()
      if (!hit) return setMsg(t('notFound'))
      // a country or a region has no usable road network: ask for a city instead of flying into the wilderness
      const [south, north, west, east] = (hit.boundingbox || []).map(Number)
      // a city can own far-away islands (Kaohsiung), so its bounding box says nothing about its size
      const isCity = ['city', 'town', 'municipality', 'village', 'suburb'].includes(hit.addresstype)
      if (!isCity && Math.max(north - south, east - west) > 1.5) {
        flashMsg(t('searchTooBig'))
        return undefined
      }
      setActive(null); setMsg('')
      goTo([+hit.lon, +hit.lat], 14.4, null, DEFAULT_RADIUS, hit.name || hit.display_name?.split(',')[0] || null)
    } catch { setMsg(t('notFound')) }
    return undefined
  }

  const locate = () => {
    navigator.geolocation.getCurrentPosition(
      (pos) => { setActive(null); setMsg(''); goTo([pos.coords.longitude, pos.coords.latitude], 14.6, null, DEFAULT_RADIUS) },
      () => setMsg(t('geoDenied')),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  /* ---------------- controls ---------------- */
  const toggleGraph = () => {
    const m = map.current
    if (graphRef.current) setGraphVisible(m, !graphOn)
    else if (g.status !== 'loading') loadCity(tokenRef.current) // retry after an error
  }

  const togglePlay = () => {
    if (!simRef.current || simRef.current.finished) return
    runningRef.current = !runningRef.current
    setRunning(runningRef.current)
    saveNow()
  }

  const changeSpeed = (s) => { speedRef.current = s; setSpeed(s) }

  // keyboard shortcuts: Space play/pause, 1 2 5 speed, N new dispatch, G road graph, H history
  const keysRef = useRef({})
  keysRef.current = {
    play: togglePlay,
    speed: changeSpeed,
    dispatch: () => { if (g.status === 'ready') dispatch() },
    graph: toggleGraph,
    history: () => (historyOpen ? setHistoryOpen(false) : openHistory()),
  }
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const k = keysRef.current
      const key = e.key.toLowerCase()
      if (e.code === 'Space') {
        // a focused button would also react to Space; let go of it first
        if (tag === 'BUTTON') e.target.blur()
        e.preventDefault()
        k.play()
      } else if (key === '1' || key === '2' || key === '5') k.speed(Number(key))
      else if (key === 'n') k.dispatch()
      else if (key === 'g') k.graph()
      else if (key === 'h') k.history()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ---------------- map setup ---------------- */
  useEffect(() => {
    const start = PRESETS[0]
    const m = new maplibregl.Map({
      container: mapEl.current,
      style: buildStyle('en'),
      center: start.center,
      zoom: start.zoom,
      pitch: PITCH,
      bearing: -25,
      maxPitch: 80,
      attributionControl: { compact: true },
    })
    map.current = m
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left')
    m.on('error', (e) => console.error('MAP ERROR:', e.error?.message || e))
    // the default city loads as soon as the map is ready
    m.on('load', () => {
      if (graphRef.current) drawGraph(m, graphToGeoJSON(graphRef.current))
      else loadCity(tokenRef.current)
    })
    return () => m.remove()
  }, [])

  // animation loop: advance the simulation, update the live layers, play the visual effects
  useEffect(() => {
    let raf
    let last = performance.now()
    let lastTrail = 0
    let lastUi = 0
    let lastFx = 0
    let lastSave = 0
    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const dtReal = Math.min((now - last) / 1000, 0.1)
      last = now
      const sim = simRef.current
      const m = map.current
      const gr = graphRef.current
      if (!sim || !m || !gr) return

      // opening: draw the planned routes from the hub outwards, then let the fleet leave
      if (introRef.current) {
        const x = Math.min(1, Math.max(0, (now - introRef.current) / INTRO_MS))
        const drawn = x < 1 ? 1 - (1 - x) ** 2 : 1
        m.getSource('plan-lines-src')?.setData(drawn < 1 ? partialRoutes(sim, drawn) : routeFeatures(sim))
        m.getSource('plan-stops-src')?.setData(stopFeatures(sim, gr, drawn))
        if (x >= 1) introRef.current = 0
      }

      if (runningRef.current && !introRef.current) {
        const evs = stepSimulation(sim, dtReal * TIME_SCALE * speedRef.current)
        m.getSource('courier-src')?.setData(courierFeatures(sim))
        if (evs.length) handleEvents(evs)
        if (now - lastTrail > 100 || sim.finished) {
          m.getSource('trail-src')?.setData(trailFeatures(sim))
          lastTrail = now
        }
        if (now - lastUi > 200 || sim.finished) {
          setUi(snapshot(sim))
          lastUi = now
        }
        if (now - lastSave > 2000 || sim.finished) {
          saveNow()
          lastSave = now
        }
        if (sim.finished) {
          runningRef.current = false
          setRunning(false)
        }
      }

      updateVehicleMarkers(vehRef.current, sim, courierPosition, pointAhead)

      // effects keep playing while the simulation is paused
      if (now - lastFx > 33) {
        lastFx = now
        if (sim.incidents.length && m.getLayer('incident-pulse')) {
          const phase = (now % 1600) / 1600
          const k = 14 + phase * 34
          m.setPaintProperty('incident-pulse', 'circle-radius',
            ['interpolate', ['linear'], ['zoom'], 12, k * 0.3, 16, k * 0.9, 19, k * 2.2])
          m.setPaintProperty('incident-pulse', 'circle-opacity', 0.55 * (1 - phase))
        }
        if (ringsRef.current.length) {
          ringsRef.current = ringsRef.current.filter((r) => now - r.t0 < RING_MS)
          m.getSource('delivery-src')?.setData(fc(ringsRef.current.map((r) => {
            const x = Math.max(0, (now - r.t0) / RING_MS)
            return {
              type: 'Feature',
              properties: { color: r.color, r: 10 + 26 * (1 - (1 - x) ** 3), o: 1 - x },
              geometry: { type: 'Point', coordinates: r.at },
            }
          })))
        }
        if (flashRef.current && m.getLayer('reroute-flash')) {
          const age = Math.max(0, now - flashRef.current)
          if (age < 2800) m.setPaintProperty('reroute-flash', 'line-opacity', Math.min(1, Math.max(0, 1 - age / 2800)))
          else {
            m.setPaintProperty('reroute-flash', 'line-opacity', 0)
            m.getSource('reroute-src')?.setData(fc([]))
            flashRef.current = 0
          }
        }
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // switch map label language with the UI language
  useEffect(() => {
    langRef.current = lang
    const m = map.current
    if (!m) return
    const apply = () => {
      m.getLayer('place-labels') && m.setLayoutProperty('place-labels', 'text-field', labelExpr(tileLang))
      m.getLayer('incident-label') && m.setLayoutProperty('incident-label', 'text-field', ['get', `l_${lang}`])
    }
    m.isStyleLoaded() ? apply() : m.once('load', apply)
  }, [tileLang, lang])

  useEffect(() => { document.documentElement.lang = lang }, [lang])

  // never lose progress: save when the tab is hidden or closed
  useEffect(() => {
    const flush = () => saveNow()
    const onHide = () => { if (document.hidden) flush() }
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  // the history list stays up to date while it is open; Escape closes it
  useEffect(() => {
    if (!historyOpen) return undefined
    const refresh = () => setHistoryList(readHistory())
    refresh()
    const timer = setInterval(refresh, 2000)
    const onKey = (e) => { if (e.key === 'Escape') setHistoryOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => { clearInterval(timer); window.removeEventListener('keydown', onKey) }
  }, [historyOpen])

  /* ---------------- sidebar data ---------------- */
  const st = result?.stats
  const rows = st && [
    { name: t('aKmeans'),  big: 'O(n·k·i)',         ms: st.kmeans.ms,   work: `${t('wIterations')} ${st.kmeans.iterations}` },
    { name: t('aMatrix'),  big: 'O((V + E) log V)', ms: st.matrix.ms,   work: `${t('wNodes')} ${st.matrix.explored.toLocaleString()}` },
    { name: t('aNn'),      big: 'O(n²)',            ms: st.nn.ms,       work: `${t('wTour')} ${(st.nn.seconds / 60).toFixed(1)} ${t('unitMin')}` },
    { name: t('aTwoOpt'),  big: 'O(n²)',            ms: st.twoOpt.ms,   work: `${t('wMoves')} ${st.twoOpt.evals.toLocaleString()}` },
    { name: t('aAstar'),   big: 'O((V + E) log V)', ms: st.astar.ms,    work: `${t('wNodes')} ${st.astar.explored.toLocaleString()}` },
    { name: t('aDijkstra'), big: 'O((V + E) log V)', ms: st.dijkstra.ms, work: `${t('wNodes')} ${st.dijkstra.explored.toLocaleString()}` },
  ]
  if (rows && ui?.reroute.count > 0) {
    rows.push({
      name: `${t('aReroute')} (${ui.reroute.count})`,
      big: 'O((V + E) log V)',
      ms: ui.reroute.ms,
      work: `${t('wNodes')} ${ui.reroute.explored.toLocaleString()}`,
    })
  }
  const statusText = {
    delivering: t('statusDelivering'),
    returning: t('statusReturning'),
    rerouting: t('statusRerouting'),
    done: t('statusDone'),
  }
  const statusColor = {
    delivering: 'text-accent',
    returning: 'text-amber-300',
    rerouting: 'text-fuchsia-300',
    done: 'text-slate-500',
  }
  const activeCount = ui ? ui.couriers.filter((c) => c.status !== 'done').length : 0
  const q = histQuery.trim().toLowerCase()
  const shown = historyOpen ? historyList.filter((h) => !q || searchText(h).includes(q)) : []

  // readable text for one event of the feed or a notification
  const describe = (ev) => {
    const name = t(INCIDENT_NAME[ev.incidentType])
    const color = INCIDENT_TYPES[ev.incidentType].color
    if (ev.type === 'incident') return { title: fmt(t('incReported'), { type: name }), detail: '', color }
    if (ev.type === 'cleared') return { title: fmt(t('incCleared'), { type: name }), detail: '', color: '#7f98a6' }
    const delta = Math.abs(ev.deltaMeters) < 5 ? 0 : ev.deltaMeters
    return {
      title: fmt(t('toastReroute'), { type: name }),
      detail: fmt(t('toastDetail'), {
        courier: `${t('courier')} ${ev.courier + 1}`,
        delta: `${delta >= 0 ? '+' : ''}${(delta / 1000).toFixed(2)}`,
        nodes: ev.explored.toLocaleString(),
        ms: fmtMs(ev.ms),
      }),
      color,
    }
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <div ref={mapEl} style={{ width: '100%', height: '100%' }} />
      </div>

      {/* top bar */}
      <header className={`${panel} absolute left-3 right-3 top-3 z-10 flex items-center gap-2 whitespace-nowrap px-3 py-2 text-[13px] xl:gap-3`}>
        <div className="flex items-center gap-2 border-r border-line pr-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
          <span className="hidden font-semibold tracking-wide xl:inline">{t('title')}</span>
        </div>

        <nav className="flex items-center gap-1">
          {PRESETS.map((p) => (
            <button key={p.id} onClick={() => choosePreset(p)}
              className={`px-2.5 py-1 rounded border transition-colors ${
                active === p.id ? 'border-accent/60 bg-accent/10 text-accent'
                                : 'border-transparent text-slate-400 hover:text-slate-100'}`}>
              {t(p.id)}
            </button>
          ))}
        </nav>

        <form onSubmit={doSearch} className="relative ml-1 w-40 min-w-0 shrink xl:w-48 2xl:w-64">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')}
            className="w-full rounded border border-line bg-black/30 py-1.5 pl-8 pr-2 text-[13px] outline-none placeholder:text-slate-500 focus:border-accent/60" />
        </form>

        <button onClick={locate} title={t('myLocation')} aria-label={t('myLocation')}
          className="flex items-center gap-1.5 rounded border border-line px-2.5 py-1.5 text-slate-300 hover:border-accent/60 hover:text-accent">
          <Crosshair size={14} /> <span className="hidden 2xl:inline">{t('myLocation')}</span>
        </button>

        <button onClick={toggleGraph} disabled={g.status === 'loading'} title={`${t('graph')} (G)`} aria-label={t('graph')}
          className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 transition-colors disabled:opacity-50 ${
            graphOn ? 'border-amber-400/60 bg-amber-400/10 text-amber-300'
                    : 'border-line text-slate-300 hover:border-accent/60 hover:text-accent'}`}>
          <Route size={14} /> <span className="hidden 2xl:inline">{t('graph')}</span>
        </button>

        <button onClick={dispatch} disabled={g.status !== 'ready'} title={`${t('planHint')} (N)`} aria-label={t('plan')}
          className="flex items-center gap-1.5 rounded border border-accent/50 bg-accent/10 px-2.5 py-1.5 text-accent transition-colors hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-35">
          <Truck size={14} /> <span className="hidden 2xl:inline">{t('plan')}</span>
        </button>

        <button onClick={() => (historyOpen ? setHistoryOpen(false) : openHistory())} aria-pressed={historyOpen}
          title={`${t('history')} (H)`} aria-label={t('history')}
          className={`flex items-center gap-1.5 rounded border px-2.5 py-1.5 transition-colors ${
            historyOpen ? 'border-accent/60 bg-accent/10 text-accent'
                        : 'border-line text-slate-300 hover:border-accent/60 hover:text-accent'}`}>
          <History size={14} /> <span className="hidden 2xl:inline">{t('history')}</span>
        </button>

        {msg && <span className="min-w-0 truncate text-amber-300/90">{msg}</span>}

        <div className="ml-auto flex items-center gap-2">
          <Languages size={14} className="text-slate-500" />
          <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('language')}
            className="rounded border border-line bg-black/30 px-2 py-1.5 text-[13px] outline-none focus:border-accent/60">
            {LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </div>
      </header>

      {/* history drawer */}
      {historyOpen && (
        <aside role="dialog" aria-label={t('histTitle')}
          className={`${panel} absolute bottom-3 left-3 top-[72px] z-30 flex w-[430px] flex-col text-[12px]`}>
          <div className="flex items-center gap-2 border-b border-line px-3 py-2">
            <span className="text-[13px] font-semibold">{t('histTitle')}</span>
            <span className="num text-slate-500">{shown.length}</span>
            <button onClick={() => setHistoryOpen(false)} aria-label={t('histClose')} title={t('histClose')}
              className="ml-auto rounded p-1 text-slate-400 hover:bg-white/5 hover:text-slate-100">
              <X size={16} />
            </button>
          </div>

          <div className="border-b border-line p-3">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={histQuery} onChange={(e) => setHistQuery(e.target.value)} placeholder={t('histSearch')}
                className="w-full rounded border border-line bg-black/30 py-1.5 pl-8 pr-2 text-[13px] outline-none placeholder:text-slate-500 focus:border-accent/60" />
            </div>
          </div>

          <ul className="min-h-0 flex-1 divide-y divide-line/60 overflow-y-auto">
            {shown.length === 0 && (
              <li className="px-3 py-4 text-slate-500">{historyList.length === 0 ? t('histEmpty') : t('histNoMatch')}</li>
            )}
            {shown.map((h) => {
              const isCurrent = h.id === currentId
              return (
                <li key={h.id} className="px-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="num text-[12px] text-slate-200">{fmtStamp(h.startedAt, lang)}</div>
                      <div className="mt-0.5 truncate text-slate-300">{cityTitle(h, t)}</div>
                      <div className="num mt-1 text-[11px] text-slate-400">
                        {h.couriers} {t('histCouriers')}, {h.delivered} / {h.packages} {t('histDelivered')}, {(h.meters / 1000).toFixed(2)} {t('unitKm')}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className={`text-[11px] ${h.finished ? 'text-slate-500' : isCurrent ? 'text-accent' : 'text-amber-300'}`}>
                        {h.finished ? t('statusDone') : isCurrent ? t('histCurrent') : t('histInProgress')}
                      </span>
                      <div className="flex items-center gap-1">
                        {!h.finished && !isCurrent && (
                          <button onClick={() => resumeSession(h.id)}
                            className="flex items-center gap-1.5 rounded border border-accent/50 bg-accent/10 px-2 py-1 text-accent transition-colors hover:bg-accent/20">
                            <RotateCcw size={12} /> {t('histResume')}
                          </button>
                        )}
                        {!isCurrent && (
                          <button onClick={() => { deleteSession(h.id); setHistoryList(readHistory()) }}
                            aria-label={t('histDelete')} title={t('histDelete')}
                            className="rounded p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-red-300">
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="border-t border-line px-3 py-2">
            <button onClick={() => {
              if (!confirmClear) { setConfirmClear(true); return }
              clearHistory(currentId)
              setHistoryList(readHistory())
              setConfirmClear(false)
            }}
              disabled={historyList.length === 0}
              className={`rounded border px-2.5 py-1 transition-colors disabled:opacity-35 ${
                confirmClear ? 'border-red-400/60 bg-red-400/10 text-red-300'
                             : 'border-line text-slate-400 hover:text-slate-200'}`}>
              {confirmClear ? t('histClearConfirm') : t('histClear')}
            </button>
          </div>
        </aside>
      )}

      {/* notifications */}
      {toasts.length > 0 && (
        <div aria-live="polite" className="absolute left-3 top-[72px] z-20 flex w-[360px] flex-col gap-2">
          {toasts.map((ev) => {
            const d = describe(ev)
            return (
              <div key={ev.id} className={`${panel} note-in border-l-[3px] px-3 py-2 text-[12px]`} style={{ borderLeftColor: d.color }}>
                <div className="text-[13px] text-slate-100">{d.title}</div>
                {d.detail && <div className="mt-0.5 text-slate-400">{d.detail}</div>}
              </div>
            )
          })}
        </div>
      )}

      {/* telemetry sidebar */}
      {ui && (
        <aside className={`${panel} absolute right-3 top-[72px] z-10 w-[348px] max-h-[calc(100%-96px)] overflow-y-auto text-[12px]`}>
          <div className="sticky top-0 z-10 flex border-b border-line bg-[#0a1118]/95">
            {[['fleet', 'tabFleet'], ['algo', 'tabAlgo'], ['events', 'tabEvents']].map(([id, key]) => (
              <button key={id} onClick={() => setTab(id)}
                className={`-mb-px border-b-2 px-4 py-2 text-[13px] transition-colors ${
                  tab === id ? 'border-accent text-accent' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
                {t(key)}
              </button>
            ))}
          </div>

          {tab === 'fleet' && (
            <div>
              <div className="border-b border-line px-3 py-3">
                <div className="text-slate-400">{t('sumDistance')}</div>
                <div className="num mt-0.5 text-[26px] leading-none text-accent">
                  {(ui.meters / 1000).toFixed(3)} <span className="text-[13px] text-slate-400">{t('unitKm')}</span>
                </div>
                <dl className="num mt-3 grid grid-cols-3 gap-x-2 gap-y-2.5 text-slate-300">
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('delivered')}</dt>
                    <dd>{ui.delivered} / {ui.total}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('active')}</dt>
                    <dd>{activeCount} / {ui.couriers.length}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('clock')}</dt>
                    <dd>{fmtClock(ui.time)}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('incidents')}</dt>
                    <dd>{ui.incidents}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('reroutes')}</dt>
                    <dd>{ui.reroute.count}</dd>
                  </div>
                  <div>
                    <dt className="font-sans text-[11px] text-slate-500">{t('detour')}</dt>
                    <dd>{ui.reroute.extra >= 0 ? '+' : ''}{(ui.reroute.extra / 1000).toFixed(2)} {t('unitKm')}</dd>
                  </div>
                </dl>
                {ui.finished && <div className="mt-3 text-accent">{t('allDelivered')}</div>}
              </div>

              <ul className="divide-y divide-line/60">
                {ui.couriers.map((c) => (
                  <li key={c.id} className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="h-[17px] w-6 shrink-0" style={{ color: c.color }}
                        dangerouslySetInnerHTML={{ __html: vehicleSvg(c.vehicle) }} />
                      <span className="text-slate-200">{t('courier')} {c.id + 1}</span>
                      <span className="text-[11px] text-slate-500">{t(c.vehicle)}</span>
                      <span className={`ml-auto text-[11px] ${statusColor[c.status]}`}>{statusText[c.status]}</span>
                    </div>
                    <div className="num mt-1.5 grid grid-cols-3 gap-2 text-[11px] text-slate-400">
                      <span>{c.delivered} / {c.assigned} {t(c.assigned === 1 ? 'packageOne' : 'packagesShort')}</span>
                      <span className="text-center">{c.speedKmh.toFixed(0)} {t('unitKmh')}</span>
                      <span className="text-right">{(c.travelled / 1000).toFixed(2)} {t('unitKm')}</span>
                    </div>
                    <div className="mt-1.5 h-[3px] rounded-full bg-white/10">
                      <div className="h-full rounded-full" style={{ width: `${c.progress * 100}%`, background: c.color }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === 'algo' && result && (
            <div>
              <ul className="divide-y divide-line/60">
                {rows.map((r) => (
                  <li key={r.name} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div>
                      <div className="text-slate-200">{r.name}</div>
                      <div className="num text-[11px] text-slate-500">{r.big}</div>
                    </div>
                    <div className="num text-right">
                      <div className="text-accent">{fmtMs(r.ms)} {t('unitMs')}</div>
                      <div className="text-[11px] text-slate-400">{r.work}</div>
                    </div>
                  </li>
                ))}
              </ul>

              <dl className="num grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-line px-3 py-2 text-slate-300">
                <dt className="font-sans text-slate-400">{t('sumCouriers')}</dt>
                <dd>{result.plan.length}</dd>
                <dt className="font-sans text-slate-400">{t('sumPackages')}</dt>
                <dd>{result.plan.reduce((a, c) => a + c.packages, 0)}</dd>
                <dt className="font-sans text-slate-400">{t('sumDistance')}</dt>
                <dd>{(st.totalMeters / 1000).toFixed(2)} {t('unitKm')}</dd>
                <dt className="font-sans text-slate-400">{t('sumTime')}</dt>
                <dd>{(st.totalSeconds / 60).toFixed(1)} {t('unitMin')}</dd>
                <dt className="font-sans text-slate-400">{t('sumSaved')}</dt>
                <dd>{st.improvementPct.toFixed(1)} %</dd>
                <dt className="font-sans text-slate-400">{t('sumCheck')}</dt>
                <dd>{t(st.sameCost ? 'sumSame' : 'sumDiff')}</dd>
              </dl>

              <ul className="border-t border-line px-3 py-2">
                {result.plan.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-0.5">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[c.id % COLORS.length] }} />
                    <span className="text-slate-200">{t('courier')} {c.id + 1}</span>
                    <span className="num ml-auto text-slate-400">
                      {c.packages} {t(c.packages === 1 ? 'packageOne' : 'packagesShort')}, {(c.meters / 1000).toFixed(2)} {t('unitKm')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === 'events' && (
            <div>
              {events.length === 0 && <div className="px-3 py-4 text-slate-500">{t('eventsEmpty')}</div>}
              <ul className="divide-y divide-line/60">
                {events.map((ev) => {
                  const d = describe(ev)
                  return (
                    <li key={ev.id} className="flex gap-2.5 px-3 py-2">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: d.color }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-slate-200">{d.title}</div>
                        {d.detail && <div className="mt-0.5 text-[11px] text-slate-400">{d.detail}</div>}
                      </div>
                      <span className="num shrink-0 text-[11px] text-slate-500">{fmtClock(ev.time)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </aside>
      )}

      {/* playback and incident controls */}
      {ui && (
        <div className={`${panel} absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 px-2 py-1.5 text-[13px]`}>
          <button onClick={togglePlay} disabled={ui.finished}
            aria-label={running ? t('pause') : t('play')} title={`${running ? t('pause') : t('play')} (Space)`}
            className="flex h-8 w-8 items-center justify-center rounded text-accent transition-colors hover:bg-accent/10 disabled:opacity-35">
            {running ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <div className="mx-1 h-5 w-px bg-line" />
          <div role="group" aria-label={t('speedLabel')} className="flex gap-1">
            {SPEEDS.map((s) => (
              <button key={s} onClick={() => changeSpeed(s)} aria-pressed={speed === s} title={`${s}x (${s})`}
                className={`num h-8 min-w-9 rounded border px-2 transition-colors ${
                  speed === s ? 'border-accent/60 bg-accent/10 text-accent'
                              : 'border-transparent text-slate-400 hover:text-slate-100'}`}>
                {s}x
              </button>
            ))}
          </div>
          <div className="mx-1 h-5 w-px bg-line" />
          <div role="group" aria-label={t('addIncident')} className="flex gap-1">
            {INCIDENT_ORDER.map((type) => {
              const Icon = INCIDENT_ICON[type]
              const label = `${t('addIncident')}: ${t(INCIDENT_NAME[type])}`
              return (
                <button key={type} onClick={() => spawnIncident(type)} disabled={ui.finished}
                  aria-label={label} title={label}
                  className="flex h-8 w-8 items-center justify-center rounded transition-colors hover:bg-white/5 disabled:opacity-35"
                  style={{ color: INCIDENT_TYPES[type].color }}>
                  <Icon size={16} />
                </button>
              )
            })}
          </div>
          <div className="mx-1 h-5 w-px bg-line" />
          <button onClick={toggleAuto} aria-pressed={autoInc}
            className={`h-8 rounded border px-2.5 transition-colors ${
              autoInc ? 'border-accent/60 bg-accent/10 text-accent'
                      : 'border-transparent text-slate-400 hover:text-slate-100'}`}>
            {t('autoIncidents')}
          </button>
        </div>
      )}

      {/* graph status */}
      {(
        <div className={`${panel} absolute bottom-3 left-3 z-10 px-3 py-2 text-[12px] ${g.status === 'ready' ? 'hidden xl:block' : ''}`}>
          {g.status === 'loading' && <span className="text-slate-300">{t('graphLoading')}</span>}
          {g.status === 'error' && <span className="text-amber-300/90">{t('graphError')}</span>}
          {g.status === 'noroads' && <span className="text-amber-300/90">{t('graphNoRoads')}</span>}
          {g.status === 'ready' && (
            <div className="num flex items-center gap-4 text-slate-300">
              <span>{t('graphNodes')} <b className="text-accent">{g.nodes.toLocaleString()}</b></span>
              <span>{t('graphEdges')} <b className="text-accent">{g.edges.toLocaleString()}</b></span>
              <span>{t('graphTime')} <b className="text-accent">{g.ms} ms</b></span>
              <span className="text-slate-500">{t(g.source === 'file' ? 'graphFile' : g.source === 'cache' ? 'graphCache' : 'graphNet')}</span>
              {g.source === 'network' && g.name && (
                <button onClick={() => downloadGraphFile(graphRef.current, g.name)}
                  className="flex items-center gap-1.5 rounded border border-amber-400/50 px-2 py-1 font-sans text-amber-300 hover:bg-amber-400/10">
                  <Download size={12} /> {t('graphSave')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}