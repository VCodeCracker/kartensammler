// Hält das Programm offline bereit. Die App-Dateien kommen aus dem Speicher und werden bei neuer Version im Ganzen ausgetauscht,
// Kartenbilder werden beim ersten Ansehen behalten (die letzten 3000).
const V = 'd5567e196d82', APP = 'app-' + V, BILD = 'bilder', FILES = {"app.js": "ee48010cde465d0ac5e1", "data/ablauf.txt": "d9f02268d5f21dbceb52", "data/cards.csv": "e22a1dd57b0c1db576a3", "data/ersatz.csv": "0104833e0a3ee9ff080b", "data/feat.bin": "69330d4bd3c715a008ae", "data/fertig.csv": "6c85f6ea9c650e93c021", "data/gruppen.bin": "e846a09d624ff5baa700", "data/ids.bin": "5e46e959fb3fcc4b13df", "data/kombos.csv": "5472c14df7ba57efa6dc", "data/meta.json": "4cda125c8ff886517fd7", "data/prints.csv": "c99586417998c59c23c1", "data/proj.bin": "4619b39c327e199c09e1", "data/rollen.csv": "f8772b191a4128d80733", "data/sets.csv": "f939e60654b7ed2d02ff", "data/staerke.json": "0d7dccd280db45254465", "data/texts.csv": "90a14fc864d239694c6d", "decks.js": "827fce4a20e32ec03913", "fonts/grenze-latin-ext.woff2": "988af48a87aeec01bb55", "fonts/grenze-latin.woff2": "389cf92f25e05980e29b", "fonts/instrument-sans-latin-ext.woff2": "c4fcfea41f2c1cfeea92", "fonts/instrument-sans-latin.woff2": "2ee17598a98d8a59e4df", "fonts/keyrune.css": "cb99bd3a9d4116ccc808", "fonts/keyrune.woff2": "87b805e687c078e41045", "fonts/mana.css": "801721f19c60907831e8", "fonts/mana.woff2": "40b95cc8d3ffd0c27c86", "icon-180.png": "9e91e0062cf48957dd51", "icon-192.png": "178a6ffcaedf0274cd7f", "icon-512.png": "0b702c1e671b20768955", "images.js": "12e2282ac6ef955aa2e5", "./": "8677f1ccdfaea4336019", "konto.js": "832ec83225dcacfe5c04", "konto_config.js": "ecb754dc00cefd9c6649", "lib/opencv.js": "bd0c3e6448043de04f6a", "logic.js": "d7837db9390c42834431", "manifest.webmanifest": "53304fe4ae54c1d639b2", "recog.js": "769bfbd0a96613d80065", "solo.js": "bcc7140515d58ca92dd7", "spiel.js": "2f6e34b4a2c17a44cfd5", "staerke.js": "176e8abb3b064c70af76", "style.css": "bb7fa752dd385b09b546", "worker.js": "1161aae776f72c2a190d"};
// Beim Aktualisieren wird nur geladen, was sich geändert hat: unveränderte Dateien (gleiche Prüfsumme) kommen aus der bisherigen Fassung.
// Schon Geladenes bleibt liegen, damit ein unterbrochenes Update beim nächsten Mal dort weitermacht.
const hash = async r => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
async function holen(c, alt, f, soll) {
  for (const o of [c, ...alt]) { const r = await o.match(f); if (r && await hash(r.clone()) === soll) { if (o !== c) await c.put(f, r); return; } }
  for (let n = 0; ; n++) { const r = await fetch(new Request(f, { cache: n ? 'reload' : 'no-cache' })); if (r.ok && await hash(r.clone()) === soll) return c.put(f, r); if (n > 1) throw Error('Update unvollständig: ' + f); await new Promise(r => setTimeout(r, 3000)); }
}
addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(APP), alt = await Promise.all((await caches.keys()).filter(k => k.startsWith('app-') && k !== APP).map(k => caches.open(k)));
  for (const [f, h] of Object.entries(FILES)) await holen(c, alt, f, h);
  await skipWaiting();
})()));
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
