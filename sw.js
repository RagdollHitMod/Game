/* Ragdoll Hit offline support (service worker). Works on https:// or http://localhost (browsers do not allow it on file://).
   - the game files in assets/ have hashed names, so they are kept forever (cache first)
   - index.html, editor.html and the rest: network first, the saved copy is used when you are offline
   - the Python runtime the map importer needs (Pyodide from jsDelivr) is kept the first time it is used
   Firebase / account traffic is never touched. Bump VERSION to throw the old copies away. */
const VERSION = 'rh-offline-v1', CORE = VERSION + '-core', PY = VERSION + '-py';
const PRECACHE = ['./', 'index.html', 'editor.html'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CORE).then(c => Promise.all(PRECACHE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf(VERSION) !== 0).map(k => caches.delete(k)))).then(() => self.clients.claim())); });


self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (/\/assets\//.test(u.pathname)) { e.respondWith(cacheFirst(r, CORE)); return; }
    e.respondWith(networkFirst(r, CORE)); return;
  }
  if (u.hostname === 'cdn.jsdelivr.net' && /\/pyodide\//.test(u.pathname)) { e.respondWith(cacheFirst(r, PY)); return; }
});
async function cacheFirst(r, name) {
  const c = await caches.open(name), hit = await c.match(r); if (hit) return hit;
  const res = await fetch(r); if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()).catch(() => {}); return res;
}
async function networkFirst(r, name) {
  const c = await caches.open(name);
  try { const res = await fetch(r); if (res && res.ok) c.put(r, res.clone()).catch(() => {}); return res; }
  catch (err) { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; throw err; }
}
