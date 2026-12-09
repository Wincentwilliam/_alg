const SRC = 'omt'

const cls = (...values) => ['in', ['get', 'class'], ['literal', values]]
const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel']

const major = cls('motorway', 'trunk', 'primary')
const mid = cls('secondary', 'tertiary')
const minor = cls('minor', 'service')

export const labelExpr = (tileLang) => [
  'coalesce',
  ['get', `name:${tileLang}`],
  ['get', 'name'],
]

export function buildStyle(tileLang = 'en') {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { [SRC]: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#050b12' } },

      { id: 'landcover', type: 'fill', source: SRC, 'source-layer': 'landcover',
        paint: { 'fill-color': '#0b2229', 'fill-opacity': 0.85 } },

      { id: 'water', type: 'fill', source: SRC, 'source-layer': 'water',
        paint: { 'fill-color': '#030a11' } },
      { id: 'water-edge', type: 'line', source: SRC, 'source-layer': 'water',
        paint: { 'line-color': '#2a8fa8', 'line-width': 1, 'line-opacity': 0.85 } },

      // road glow (wide and soft) + core (thin and bright)
      { id: 'road-glow', type: 'line', source: SRC, 'source-layer': 'transportation',
        filter: ['all', notTunnel, ['any', major, mid, minor]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#22c0de',
          'line-opacity': 0.22,
          'line-blur': 4,
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 10, 1.5, 14, 7, 18, 24],
        } },
      { id: 'road-minor', type: 'line', source: SRC, 'source-layer': 'transportation',
        filter: ['all', notTunnel, minor],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#43b4cf',
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 12, 0.5, 16, 1.6, 19, 4],
        } },
      { id: 'road-mid', type: 'line', source: SRC, 'source-layer': 'transportation',
        filter: ['all', notTunnel, mid],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#7adbee',
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 10, 0.8, 14, 2, 18, 7],
        } },
      { id: 'road-major', type: 'line', source: SRC, 'source-layer': 'transportation',
        filter: ['all', notTunnel, major],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#c2f5fc',
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 8, 0.8, 14, 3, 18, 10],
        } },

      // buildings: footprint outline + translucent 3D extrusion
      { id: 'building-outline', type: 'line', source: SRC, 'source-layer': 'building', minzoom: 14,
        paint: { 'line-color': '#4fd8ee', 'line-opacity': 0.5, 'line-width': 0.7 } },
      { id: 'building-3d', type: 'fill-extrusion', source: SRC, 'source-layer': 'building', minzoom: 13.5,
        paint: {
          'fill-extrusion-color': '#124a66',
          'fill-extrusion-opacity': 0.8,
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-vertical-gradient': true,
        } },

      { id: 'place-labels', type: 'symbol', source: SRC, 'source-layer': 'place',
        filter: cls('city', 'town', 'village', 'suburb', 'island'),
        layout: {
          'text-field': labelExpr(tileLang),
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 11, 14, 14, 17, 16],
          'text-letter-spacing': 0.08,
          'text-max-width': 8,
        },
        paint: {
          'text-color': '#cdf3fa',
          'text-halo-color': '#050b12',
          'text-halo-width': 1.8,
        } },
    ],
  }
}