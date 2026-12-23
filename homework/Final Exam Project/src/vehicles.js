/* ------------------------------------------------------------------ *
 *  Courier vehicles
 *  One drawing per type, used on the map markers and in the sidebar.
 *  All drawings are side views facing right, on a 28 x 20 grid.
 *  `currentColor` is the courier color; `.cut` parts show the background.
 * ------------------------------------------------------------------ */
const wheel = (x, r) => `<circle class="cut" cx="${x}" cy="15.6" r="${r + 1}"/><circle cx="${x}" cy="15.6" r="${r}"/><circle class="cut" cx="${x}" cy="15.6" r="${r * 0.38}"/>`

const DRAWINGS = {
  motorbike:
    '<rect x="2.6" y="3.6" width="8" height="6.2" rx="0.9"/>' +
    '<path d="M4 11h9.4l1.7 2.6h2.2L19 8.4l1.9.6-1.7 6.8H9.4A3.9 3.9 0 0 0 3 13.2z"/>' +
    '<path d="M17.3 4.3h3.3l2 8.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
    wheel(6.6, 2.9) + wheel(22.8, 2.9),
  car:
    '<path d="M1.8 15.4v-3.7c0-.8.5-1.4 1.3-1.6l3.2-.7 3.2-4.1c.4-.5 1-.8 1.6-.8h6.2c.6 0 1.2.3 1.6.7l3.9 4.1 2.5.7c.6.2 1 .7 1 1.4v4z"/>' +
    '<path class="cut" d="M8.5 9.3l2.3-3h2.6v3zM14.9 9.3v-3h2.2l2.9 3z"/>' +
    wheel(7.4, 2.4) + wheel(20.6, 2.4),
  truck:
    '<rect x="1.2" y="3.2" width="15.6" height="11.6" rx="0.8"/>' +
    '<path d="M18 6.6h4.2c.5 0 .9.2 1.2.6l3 4.2c.2.3.3.6.3.9v2.5H18z"/>' +
    '<path class="cut" d="M19.6 8.2h2.3l2.2 3.1h-4.5z"/>' +
    wheel(6.4, 2.5) + wheel(21.6, 2.5),
}

export const vehicleSvg = (type) =>
  `<svg class="veh" viewBox="0 0 28 20" fill="currentColor" aria-hidden="true">${DRAWINGS[type] ?? DRAWINGS.car}</svg>`

/* ---- map markers ---- */

// where a vehicle waits next to the hub, in pixels: a short row below the hub circle
const parkingSpot = (index, count) => [(index - (count - 1) / 2) * 40, 40]

export function createVehicleMarkers(maplibregl, map, sim) {
  const list = sim.couriers.map((c, i) => {
    const el = document.createElement('div')
    el.className = 'veh-marker'
    el.style.color = c.color
    el.innerHTML =
      `<div class="veh-move"><div class="veh-dir"><i></i></div>` +
      `<div class="veh-badge">${vehicleSvg(c.vehicle)}</div></div>`
    const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([0, 0]).addTo(map)
    return {
      marker, el, index: i, angle: null, left: false, parked: null,
      move: el.querySelector('.veh-move'), dir: el.querySelector('.veh-dir'),
    }
  })
  return { map, list }
}

export function removeVehicleMarkers(markers) {
  markers?.list.forEach((v) => v.marker.remove())
}

// position every vehicle; `at` and `ahead` are points on the route, so the pointer follows the road
export function updateVehicleMarkers(markers, sim, position, ahead) {
  if (!markers) return
  const { map, list } = markers
  for (const v of list) {
    const c = sim.couriers[v.index]
    const at = position(c)
    v.marker.setLngLat(at)

    const parked = c.status === 'done' || c.dist === 0
    if (parked !== v.parked) {
      v.parked = parked
      const [x, y] = parked ? parkingSpot(v.index, list.length) : [0, 0]
      v.move.style.transform = `translate(${x}px, ${y}px)`
      v.el.classList.toggle('is-parked', parked)
    }
    v.el.classList.toggle('is-stopped', !parked && c.dwell > 0)
    if (parked) continue

    // direction as it appears on the tilted screen
    const a = map.project(at)
    const b = map.project(ahead(c))
    const dx = b.x - a.x, dy = b.y - a.y
    if (Math.hypot(dx, dy) < 0.5) continue
    const target = (Math.atan2(dy, dx) * 180) / Math.PI
    if (v.angle === null) v.angle = target
    const turn = ((((target - v.angle) % 360) + 540) % 360) - 180 // shortest way round
    v.angle += turn * 0.18
    v.dir.style.transform = `rotate(${v.angle}deg)`
    // mirror the drawing only when the vehicle clearly drives the other way
    const cos = Math.cos((v.angle * Math.PI) / 180)
    const left = v.left ? cos < 0.25 : cos < -0.25
    if (left !== v.left) { v.left = left; v.el.classList.toggle('is-left', left) }
  }
}