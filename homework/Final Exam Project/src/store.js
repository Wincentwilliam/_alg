/* ------------------------------------------------------------------ *
 *  Persistence
 *  - simulation history: localStorage (a small index + one state per session)
 *  - road graphs of custom locations: IndexedDB (too big for localStorage)
 * ------------------------------------------------------------------ */
const INDEX_KEY = 'csim.history'
const stateKey = (id) => `csim.state.${id}`
export const MAX_SESSIONS = 30

/* ---------------- history ---------------- */
export function readHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function readState(id) {
  try {
    const raw = localStorage.getItem(stateKey(id))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// create or update one session; keeps the newest MAX_SESSIONS and survives a full storage
export function saveSession(meta, state) {
  const payload = JSON.stringify(state)
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const list = readHistory().filter((h) => h.id !== meta.id)
      list.push(meta)
      list.sort((a, b) => b.startedAt - a.startedAt)
      while (list.length > MAX_SESSIONS) {
        const old = list.pop()
        localStorage.removeItem(stateKey(old.id))
      }
      localStorage.setItem(stateKey(meta.id), payload)
      localStorage.setItem(INDEX_KEY, JSON.stringify(list))
      return true
    } catch {
      // storage is full: drop the oldest other session and try again
      const list = readHistory().filter((h) => h.id !== meta.id)
      const old = list.pop()
      if (!old) return false
      localStorage.removeItem(stateKey(old.id))
      try { localStorage.setItem(INDEX_KEY, JSON.stringify(list)) } catch { /* ignore */ }
    }
  }
  return false
}

export function deleteSession(id) {
  try {
    localStorage.removeItem(stateKey(id))
    localStorage.setItem(INDEX_KEY, JSON.stringify(readHistory().filter((h) => h.id !== id)))
  } catch { /* ignore */ }
}

export function clearHistory(keepId = null) {
  try {
    for (const h of readHistory()) if (h.id !== keepId) localStorage.removeItem(stateKey(h.id))
    localStorage.setItem(INDEX_KEY, JSON.stringify(readHistory().filter((h) => h.id === keepId)))
  } catch { /* ignore */ }
}

/* ---------------- graph cache (custom locations) ---------------- */
export const graphKey = (center, radius) => `${center[1].toFixed(3)},${center[0].toFixed(3)},${radius}`

function openDb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const req = indexedDB.open('courier-sim', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('graphs')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
  })
}

function deserializeGraph(d) {
  const g = { n: d.n, lat: d.lat, lon: d.lon, adj: Array.from({ length: d.n }, () => []), edges: 0 }
  for (let i = 0; i < d.e.length; i += 4) {
    g.adj[d.e[i]].push({ to: d.e[i + 1], len: d.e[i + 2], speed: d.e[i + 3] })
    g.edges++
  }
  return g
}

export async function cacheGraph(key, serialized) {
  const db = await openDb()
  if (!db) return
  await new Promise((resolve) => {
    const tx = db.transaction('graphs', 'readwrite')
    tx.objectStore('graphs').put(serialized, key)
    tx.oncomplete = resolve
    tx.onerror = resolve
    tx.onabort = resolve
  })
  db.close()
}

export async function getCachedGraph(key) {
  const db = await openDb()
  if (!db) return null
  const data = await new Promise((resolve) => {
    const req = db.transaction('graphs', 'readonly').objectStore('graphs').get(key)
    req.onsuccess = () => resolve(req.result ?? null)
    req.onerror = () => resolve(null)
  })
  db.close()
  return data ? deserializeGraph(data) : null
}