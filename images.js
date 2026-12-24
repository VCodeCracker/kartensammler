// Eigenständige Fassung: Kartenbilder kommen einzeln von Scryfall, klein für Listen, groß für alles andere. Gleiche Schnittstelle wie images.js.
const Img = (() => {
  // Karten sind normale <img>: der Browser verwaltet ihren Speicher selbst. Früher war jede Karte eine eigene Leinwand,
  // davon verträgt das iPhone nur begrenzt viele, dann ruckelt es oder Karten bleiben leer.
  const wait = ms => new Promise(r => setTimeout(r, ms)), seen = new Set(), arts = new Map();
  const kind = el => el.dataset.art || el.clientWidth * devicePixelRatio > 170 ? 'normal' : 'small';
  const load = (im, u) => { im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.src = u; return im.decode(); };
  async function fetchIm(u) { const im = new Image(); try { await load(im, u); } catch { await wait(1200); await load(im, u); } return im; }
  async function card(el, u) {
    const im = seen.has(u) ? new Image() : await fetchIm(u); if (seen.has(u)) { im.onerror = () => { seen.delete(u); el.dataset.s = 'no'; }; im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.src = u; } else im.className = 'neu';
    seen.add(u); im.alt = ''; im.draggable = false; return im;
  }
  // Ausschnitt mit dem Bild der Karte: klein für Set-Kacheln, winzig und schon weichgezeichnet für die Farbfläche hinter dem Text
  async function art(u, soft, w) {
    const k = u + (soft ? 's' : w), hit = arts.get(k); if (hit) return hit;
    const im = await fetchIm(u), W = im.naturalWidth, H = im.naturalHeight, r = [W * .08, H * .115, W * .84, H * .43], c = document.createElement('canvas');
    c.width = soft ? 72 : Math.min(410, w); c.height = Math.round(c.width * r[3] / r[2]); const g = c.getContext('2d', { willReadFrequently: soft }); g.imageSmoothingQuality = 'high'; g.drawImage(im, ...r, 0, 0, c.width, c.height);
    const t = soft ? hue(c) : null; if (soft) blur(g, c.width, c.height); const o = { c, t }; arts.set(k, o); if (arts.size > 60) arts.delete(arts.keys().next().value); return o;
  }
  function blur(g, w, h) { // drei Mittelungen ergeben eine weiche Glocke; dazu etwas kräftiger und dunkler
    const d = g.getImageData(0, 0, w, h), R = 4; let a = Float32Array.from(d.data), b = new Float32Array(a.length);
    for (let n = 0; n < 6; n++) { const [m, l, s, z] = n % 2 ? [w, h, w * 4, 4] : [h, w, 4, w * 4]; for (let i = 0; i < m; i++) for (let j = 0; j < l; j++) for (let k = 0; k < 3; k++) { let v = 0; for (let q = -R; q <= R; q++) v += a[i * z + Math.min(l - 1, Math.max(0, j + q)) * s + k]; b[i * z + j * s + k] = v / (2 * R + 1); } [a, b] = [b, a]; }
    for (let i = 0; i < a.length; i += 4) { const y = .3 * a[i] + .59 * a[i + 1] + .11 * a[i + 2]; for (let k = 0; k < 3; k++) d.data[i + k] = (y + (a[i + k] - y) * 1.25) * .62; } g.putImageData(d, 0, 0);
  }
  // Leitfarbe aus dem Kartenbild: der kräftigste Farbton gewinnt, Helligkeit bleibt fest, damit Text lesbar ist.
  function hue(c) {
    try {
      const t = document.createElement('canvas'); t.width = t.height = 20; const g = t.getContext('2d', { willReadFrequently: true });
      g.drawImage(c, 0, 0, 20, 20); const d = g.getImageData(0, 0, 20, 20).data, bin = Array.from({ length: 24 }, () => [0, 0, 0]);
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r, q, b] = [d[i], d[i + 1], d[i + 2]].map(v => (v / 255) ** 2.2);
        const l = Math.cbrt(.4122 * r + .5363 * q + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * q + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * q + .63 * b);
        const A = 1.978 * l - 2.4286 * m + .4506 * s, B = .026 * l + .7828 * m - .8087 * s, C = Math.hypot(A, B), k = bin[Math.floor((Math.atan2(B, A) / Math.PI / 2 + 1) % 1 * 24)];
        k[0] += C * C; k[1] += A * C; k[2] += B * C; sum += C;
      }
      const w = bin.reduce((x, y) => y[0] > x[0] ? y : x), h = (Math.atan2(w[2], w[1]) * 180 / Math.PI + 360) % 360, ch = Math.min(1, sum / 400 / .07);
      return [h.toFixed(0), ch.toFixed(2)];
    } catch (e) { console.warn('Farbe', e); return null; }
  }
  function tint(el, t) { const to = el.dataset.tint === 'root' ? document.documentElement : el.closest(el.dataset.tint); if (!t || !to || to.style.getPropertyValue('--h') === t[0] && to.style.getPropertyValue('--c') === t[1]) return; to.style.setProperty('--h', t[0]); to.style.setProperty('--c', t[1]); }
  async function start(el) {
    const n = el.dataset.im, id = Solo.idOf(+n), u = id && Solo.img(id, kind(el)); el.dataset.s = 'ld';
    try {
      if (!u) throw Error('kein Bild'); let x;
      if (el.dataset.art) { const soft = !!el.closest('.field'), o = await art(u, soft, Math.round(el.clientWidth * Math.min(2, devicePixelRatio)) || 300); if (el.dataset.im !== n) return; x = o.c; if (x.parentNode) { x = document.createElement('canvas'); x.width = o.c.width; x.height = o.c.height; x.getContext('2d').drawImage(o.c, 0, 0); } if (soft) x.className = 'lo'; if (el.dataset.tint) tint(el, o.t); }
      else x = await card(el, u);
      if (el.dataset.im !== n) return; el.querySelectorAll('canvas,img').forEach(y => y.remove()); el.append(x); el.dataset.s = 'ok';
    } catch { el.dataset.s = 'no'; }
  }
  const watch = root => { const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { o.unobserve(e.target); start(e.target); } }, { root, rootMargin: '600px 250px' }); return o; };
  const io = watch(null); let inDlg = null; // im Bogen zählt dessen eigener Rollbereich, sonst lädt dort nichts voraus
  const eye = el => { const d = el.closest('dialog'); return d ? inDlg ??= watch(d) : io; };
  const take = el => { if (!el.dataset.s) { el.dataset.s = 'w'; eye(el).observe(el); } else if (el.dataset.tint && el.dataset.s === 'ok') { const id = Solo.idOf(+el.dataset.im); if (id) tint(el, arts.get(Solo.img(id, 'normal') + 's')?.t); } };
  const scan = root => { if (root.nodeType !== 1) return; if (root.matches('[data-im]')) take(root); root.querySelectorAll('[data-im]').forEach(take); };
  new MutationObserver(ms => { for (const m of ms) { m.addedNodes.forEach(scan); m.removedNodes.forEach(n => n.nodeType === 1 && n.querySelectorAll('[data-s=w]').forEach(e => { if (e.isConnected) return; io.unobserve(e); inDlg?.unobserve(e); delete e.dataset.s; })); } }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('online', () => document.querySelectorAll('[data-s=no]').forEach(e => { delete e.dataset.s; take(e); }));
  // Bild genau dieser Ausgabe, sonst das der neuesten anderen Ausgabe mit Bild.
  function of(card, p) {
    if (p?.i != null && Solo.hasId(p.i)) return { n: p.i, exact: true };
    if (!card) return null; const q = card.prints.find(x => Solo.hasId(x.i)); return q ? { n: q.i, exact: false } : null;
  }
  return { index() {}, of, scan, has: p => Solo.hasId(p.i), size: () => 1 };
})();
