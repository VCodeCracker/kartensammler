// Hält das Programm offline bereit. Die App-Dateien kommen aus dem Speicher und werden bei neuer Version im Ganzen ausgetauscht,
// Kartenbilder werden beim ersten Ansehen behalten (die letzten 3000).
const V = 'daa8757148c6', APP = 'app-' + V, BILD = 'bilder', FILES = ["./", "app.js", "data/cards.csv", "data/ersatz.csv", "data/feat.bin", "data/fertig.csv", "data/gruppen.bin", "data/ids.bin", "data/meta.json", "data/prints.csv", "data/proj.bin", "data/sets.csv", "data/texts.csv", "decks.js", "fonts/grenze-latin-ext.woff2", "fonts/grenze-latin.woff2", "fonts/instrument-sans-latin-ext.woff2", "fonts/instrument-sans-latin.woff2", "fonts/keyrune.css", "fonts/keyrune.woff2", "fonts/mana.css", "fonts/mana.woff2", "icon-180.png", "icon-192.png", "icon-512.png", "images.js", "lib/opencv.js", "logic.js", "manifest.webmanifest", "recog.js", "solo.js", "style.css", "worker.js"];
addEventListener('install', e => e.waitUntil((async () => { const c = await caches.open(APP); await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))); await skipWaiting(); })()));
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('app-') && k !== APP) await caches.delete(k); await clients.claim(); })()));
let n = 0;
async function bild(req, e) {
  const c = await caches.open(BILD), hit = await c.match(req.url); if (hit) return hit;
  const r = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) e.waitUntil(c.put(req.url, r.clone()).then(async () => { if (++n % 50 === 0) { const k = await c.keys(); for (const x of k.slice(0, Math.max(0, k.length - 3000))) await c.delete(x); } }).catch(() => {}));
  return r;
}
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.hostname === 'cards.scryfall.io') return e.respondWith(bild(e.request, e));
  if (u.origin === location.origin) e.respondWith(caches.open(APP).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r ?? fetch(e.request)));
});
