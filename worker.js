importScripts('lib/opencv.js', 'recog.js');
let ready = null, N0 = 0, base = null, cards = [];
const init = () => ready ??= (async () => {
  let c = self.cv; if (c instanceof Promise) c = await c; else if (!c.Mat) await new Promise(r => c.onRuntimeInitialized = r);
  const [p, f] = await Promise.all(['proj', 'feat'].map(n => fetch(`data/${n}.bin`).then(r => { if (!r.ok) throw Error(n); return r.arrayBuffer(); })));
  self.C = c; self.proj = new Float32Array(p); base = new Int8Array(f); N0 = base.length / 128; Recog.init(c, proj, base);
})();
// Kein Bild darf die Erkennung aufhalten: nach `ms` zählt es als nicht geladen
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => t = setTimeout(() => no(Error('Zeit')), ms))]).finally(() => clearTimeout(t)); };
const load = async (url, stop) => { const r = await fetch(url, { signal: stop.signal }); if (!r.ok) throw Error('Bild'); return createImageBitmap(await r.blob()); };
const pixels = async (url, w, h, ms = 15000) => { const stop = new AbortController(), b = await limit(load(url, stop), ms).catch(e => { stop.abort(); throw e; }); const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); if (b.width > b.height) { g.translate(w, 0); g.rotate(Math.PI / 2); g.drawImage(b, 0, 0, h, w); } else g.drawImage(b, 0, 0, w, h); b.close(); return g.getImageData(0, 0, w, h); };
const gray = d => { const a = C.matFromImageData(d), g = new C.Mat(); C.cvtColor(a, g, C.COLOR_RGBA2GRAY); a.delete(); return g; };
const op = {
  async bereit() { return true; },
  async finden(m) {
    const n = m.extra.length; let F = base; if (n) { F = new Int8Array(base.length + n * 128); F.set(base); m.extra.forEach((e, i) => F.set(e, base.length + i * 128)); } Recog.init(C, proj, F);
    const img = new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h), found = Recog.find(img, x => postMessage({ id: m.id, note: x })), src = C.matFromImageData(img); cards = [];
    const list = found.map(h => { const a = Recog.warp(src, h.q, 378, 528), card = a.data.slice().buffer; a.delete(); const b = Recog.warp(src, h.q, 488, 680), g = new C.Mat(); C.cvtColor(b, g, C.COLOR_RGBA2GRAY); b.delete(); cards.push(g.data.slice()); g.delete(); return { ...h, card }; }); src.delete();
    return { list, basis: N0 };
  },
  // Gleiches Motiv in mehreren Ausgaben: Set-Symbol und Unterkante mit den echten Scans vergleichen
  async vergleich(m) {
    const a = new C.Mat(680, 488, C.CV_8UC1); a.data.set(cards[m.i]); const zone = [[388, 376, 78, 56], [18, 626, 200, 44], [290, 626, 180, 44]], pad = 9;
    const res = await Promise.all(m.urls.map(async u => { try { const b = gray(await pixels(u, 488, 680, m.ms)); const v = zone.map(([x, y, w, h]) => { const t = b.roi(new C.Rect(x, y, w, h)), s = a.roi(new C.Rect(x - pad, y - pad, Math.min(w + 2 * pad, 488 - x + pad), Math.min(h + 2 * pad, 680 - y + pad))), tb = new C.Mat(), o = new C.Mat(); C.GaussianBlur(t, tb, new C.Size(3, 3), 0); C.matchTemplate(s, tb, o, C.TM_CCOEFF_NORMED); const r = C.minMaxLoc(o).maxVal; [t, s, tb, o].forEach(z => z.delete()); return Number.isFinite(r) ? r : 0; }); b.delete(); return v[0] * .5 + v[1] * .35 + v[2] * .15; } catch { return 0; } }));
    a.delete(); return res;
  },
  async lernen(m) { return Promise.all(m.urls.map(async u => { try { const f = Recog.describe((await pixels(u, 128, 176)).data), k = 127 / Math.max(...f.map(Math.abs)); return Int8Array.from(f, x => Math.round(x * k)); } catch { return null; } })); }
};
onmessage = async e => { const m = e.data; try { await init(); postMessage({ id: m.id, res: await op[m.op](m) }); } catch (x) { postMessage({ id: m.id, err: String(x?.message ?? x) }); } };
