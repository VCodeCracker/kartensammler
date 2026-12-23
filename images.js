// Eigenständige Fassung: Kartenbilder kommen einzeln von Scryfall, klein für Listen, groß für alles andere. Gleiche Schnittstelle wie images.js.
const Img = (() => {
  const KEEP = matchMedia('(pointer:coarse)').matches ? 90 : 200, cache = new Map(), wait = ms => new Promise(r => setTimeout(r, ms));
  const kind = el => el.dataset.art || el.clientWidth * devicePixelRatio > 170 ? 'normal' : 'small', idx = el => el.dataset.im + kind(el);
  function pic(el) {
    const k = idx(el); let s = cache.get(k); if (s) { cache.delete(k); cache.set(k, s); return s; }
    s = { ok: false, im: null }; const id = Solo.idOf(+el.dataset.im), u = id && Solo.img(id, kind(el));
    const load = async () => { if (!u) throw Error('kein Bild'); const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; await im.decode(); s.im = im; s.ok = true; return s; };
    s.p = load().catch(() => wait(1200).then(load)); s.p.catch(() => cache.delete(k)); cache.set(k, s);
    if (cache.size > KEEP) for (const [q, v] of cache) { if (cache.size <= KEEP) break; if (v.ok) cache.delete(q); }
    return s;
  }
  function draw(el, s) {
    const c = el.querySelector('canvas') ?? el.appendChild(document.createElement('canvas')), w = s.im.naturalWidth, h = s.im.naturalHeight, r = el.dataset.art ? [w * .08, h * .115, w * .84, h * .43] : [0, 0, w, h];
    c.width = Math.round(r[2]); c.height = Math.round(r[3]); c.getContext('2d').drawImage(s.im, ...r, 0, 0, c.width, c.height);
    el.dataset.s = 'ok'; if (el.dataset.tint) tint(el, c);
  }
  // Leitfarbe aus dem Kartenbild: der kräftigste Farbton gewinnt, Helligkeit bleibt fest, damit Text lesbar ist.
  function tint(el, c) {
    try {
      const t = document.createElement('canvas'); t.width = t.height = 20; const g = t.getContext('2d', { willReadFrequently: true });
      const a = el.dataset.art ? [0, 0, c.width, c.height] : [c.width * .08, c.height * .115, c.width * .84, c.height * .43];
      g.drawImage(c, ...a, 0, 0, 20, 20); const d = g.getImageData(0, 0, 20, 20).data, bin = Array.from({ length: 24 }, () => [0, 0, 0]);
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        const [r, q, b] = [d[i], d[i + 1], d[i + 2]].map(v => (v / 255) ** 2.2);
        const l = Math.cbrt(.4122 * r + .5363 * q + .0515 * b), m = Math.cbrt(.2119 * r + .6807 * q + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * q + .63 * b);
        const A = 1.978 * l - 2.4286 * m + .4506 * s, B = .026 * l + .7828 * m - .8087 * s, C = Math.hypot(A, B), k = bin[Math.floor((Math.atan2(B, A) / Math.PI / 2 + 1) % 1 * 24)];
        k[0] += C * C; k[1] += A * C; k[2] += B * C; sum += C;
      }
      const w = bin.reduce((x, y) => y[0] > x[0] ? y : x), h = (Math.atan2(w[2], w[1]) * 180 / Math.PI + 360) % 360, ch = Math.min(1, sum / 400 / .07);
      const to = el.dataset.tint === 'root' ? document.documentElement : el.closest(el.dataset.tint); to?.style.setProperty('--h', h.toFixed(0)); to?.style.setProperty('--c', ch.toFixed(2));
    } catch (e) { console.warn('Farbe', e); }
  }
  async function start(el) {
    const n = +el.dataset.im; el.dataset.s = 'ld';
    try { const s = pic(el); await s.p; if (el.isConnected && +el.dataset.im === n) draw(el, s); } catch { el.dataset.s = 'no'; }
  }
  const watch = root => { const o = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { o.unobserve(e.target); start(e.target); } }, { root, rootMargin: '700px 300px' }); return o; };
  const io = watch(null); let inDlg = null; // im Bogen zählt dessen eigener Rollbereich, sonst lädt dort nichts voraus
  const eye = el => { const d = el.closest('dialog'); return d ? inDlg ??= watch(d) : io; };
  const take = el => { if (el.dataset.s) return; const s = cache.get(idx(el)); if (s?.ok) draw(el, s); else { el.dataset.s = 'w'; eye(el).observe(el); } };
  const scan = root => { if (root.nodeType !== 1) return; if (root.matches('[data-im]')) take(root); root.querySelectorAll('[data-im]').forEach(take); };
  new MutationObserver(ms => { for (const m of ms) { m.addedNodes.forEach(scan); m.removedNodes.forEach(n => n.nodeType === 1 && n.querySelectorAll('[data-s=w]').forEach(e => { io.unobserve(e); inDlg?.unobserve(e); })); } }).observe(document.documentElement, { childList: true, subtree: true });
  addEventListener('online', () => document.querySelectorAll('[data-s=no]').forEach(e => { delete e.dataset.s; take(e); }));
  // Bild genau dieser Ausgabe, sonst das der neuesten anderen Ausgabe mit Bild.
  function of(card, p) {
    if (p?.i != null && Solo.idOf(p.i)) return { n: p.i, exact: true };
    if (!card) return null; const q = card.prints.find(x => Solo.idOf(x.i)); return q ? { n: q.i, exact: false } : null;
  }
  return { index() {}, of, scan, has: p => !!Solo.idOf(p.i), size: () => 1 };
})();
