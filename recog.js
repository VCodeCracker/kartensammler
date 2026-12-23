// Fotoerkennung auf dem Gerät. 1. Rechtecke mit Kartenmaß im Foto finden, 2. jedes geradeziehen und in 128 Merkmale umrechnen,
// 3. mit allen bekannten Kartenmotiven vergleichen. Läuft im Worker (App) und in Node (Test).
const Recog = (() => {
  const W = 128, H = 176, D = 128, RAW = 640, RATIO = 63 / 88; let cv, mu, P, F, N;
  function init(c, proj, feat) { cv = c; if (feat !== F) nrm = null; mu = proj.subarray(0, RAW); P = proj.subarray(RAW); F = feat; N = F.length / D; }
  // Gleiche Rechnung wie desc() in tools/erkennung/train.py
  function describe(rgba) {
    const d = new Float32Array(RAW), a = 288;
    for (let y = 20; y < 92; y++) for (let x = 10; x < 118; x++) { const i = (y * W + x) * 4, o = ((((y - 20) / 9) | 0) * 12 + (((x - 10) / 9) | 0)) * 3; d[o] += rgba[i]; d[o + 1] += rgba[i + 1]; d[o + 2] += rgba[i + 2]; }
    for (let i = 0; i < a; i++) d[i] /= 81;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; d[a + (y >> 3) * 16 + (x >> 3)] += (rgba[i] * .299 + rgba[i + 1] * .587 + rgba[i + 2] * .114) / 64; }
    const m = [0, 0, 0]; for (let i = 0; i < a; i++) m[i % 3] += d[i] / 96; let s = 0; for (let i = 0; i < a; i++) { d[i] -= m[i % 3]; s += d[i] * d[i]; } s = Math.sqrt(s / a) + 4; for (let i = 0; i < a; i++) d[i] /= s;
    let g = 0; for (let i = a; i < RAW; i++) g += d[i] / 352; s = 0; for (let i = a; i < RAW; i++) { d[i] -= g; s += d[i] * d[i]; } s = Math.sqrt(s / 352) + 4; for (let i = a; i < RAW; i++) d[i] /= s;
    const f = new Float32Array(D); let n = 0; for (let k = 0; k < D; k++) { let v = 0; const o = k * RAW; for (let i = 0; i < RAW; i++) v += (d[i] - mu[i]) * P[o + i]; f[k] = v; n += v * v; }
    n = Math.sqrt(n) || 1; for (let k = 0; k < D; k++) f[k] /= n; return f;
  }
  let nrm;
  function search(f, top = 1) { // größte Ähnlichkeit (Kosinus)
    if (!nrm) { nrm = new Float32Array(N); for (let j = 0, o = 0; j < N; j++) { let s = 0; for (let k = 0; k < D; k++, o++) s += F[o] * F[o]; nrm[j] = 1 / Math.sqrt(s || 1); } }
    const best = []; let lim = -1;
    for (let j = 0, o = 0; j < N; j++, o += D) {
      let s = 0; for (let k = 0; k < D; k += 4) s += f[k] * F[o + k] + f[k + 1] * F[o + k + 1] + f[k + 2] * F[o + k + 2] + f[k + 3] * F[o + k + 3];
      s *= nrm[j]; if (s > lim) { best.push([s, j]); best.sort((a, b) => b[0] - a[0]); if (best.length > top) best.pop(); if (best.length === top) lim = best[top - 1][0]; }
    }
    return best;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const area = q => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
  const mid = q => [(q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4];
  const grow = (q, kx, ky = kx) => { const c = mid(q), u = [(q[1][0] + q[2][0] - q[0][0] - q[3][0]) / 4, (q[1][1] + q[2][1] - q[0][1] - q[3][1]) / 4], v = [(q[3][0] + q[2][0] - q[0][0] - q[1][0]) / 4, (q[3][1] + q[2][1] - q[0][1] - q[1][1]) / 4];
    return q.map((p, i) => { const sx = i === 1 || i === 2 ? 1 : -1, sy = i > 1 ? 1 : -1; return [p[0] + sx * u[0] * (kx - 1) + sy * v[0] * (ky - 1), p[1] + sx * u[1] * (kx - 1) + sy * v[1] * (ky - 1)]; }); };
  function order(p) { const c = mid(p); p = [...p].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); // im Uhrzeigersinn, Hochkant beginnt oben links
    const w = dist(p[0], p[1]) + dist(p[2], p[3]), h = dist(p[1], p[2]) + dist(p[3], p[0]); return w > h ? [p[1], p[2], p[3], p[0]] : p; }
  function quads(gray, min) {
    const out = [], hier = new cv.Mat(), k3 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)), k5 = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5));
    const take = bin => {
      const cs = new cv.MatVector(); cv.findContours(bin, cs, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < cs.size(); i++) { const c = cs.get(i);
        if (c.rows > 3) { const r = cv.minAreaRect(c), ar = r.size.width * r.size.height, q = Math.min(r.size.width, r.size.height) / Math.max(r.size.width, r.size.height);
          if (ar > min && q > .52 && q < .9) { const hull = new cv.Mat(), ap = new cv.Mat(); cv.convexHull(c, hull); const ha = cv.contourArea(hull);
            if (ha > .86 * ar || ha > .8 * ar) { let pts = null; for (const e of [.02, .035, .05, .08]) { cv.approxPolyDP(hull, ap, e * cv.arcLength(hull, true), true); if (ap.rows === 4) { pts = [0, 1, 2, 3].map(j => [ap.data32S[j * 2], ap.data32S[j * 2 + 1]]); break; } }
              if (!pts || area(pts) < .8 * ha) pts = cv.RotatedRect ? cv.RotatedRect.points(r).map(p => [p.x, p.y]) : pts; if (pts) { const o = order(pts), rr = (dist(o[0], o[1]) + dist(o[2], o[3])) / (dist(o[1], o[2]) + dist(o[3], o[0])); if (rr > .58 && rr < .86) out.push(o); } }
            hull.delete(); ap.delete(); } }
        c.delete(); } cs.delete(); };
    const e = new cv.Mat(), b = new cv.Mat();
    for (const g of gray) { cv.GaussianBlur(g, b, new cv.Size(5, 5), 0);
      for (const [lo, hi] of [[15, 45], [35, 100], [70, 180]]) { cv.Canny(b, e, lo, hi); cv.dilate(e, e, k3); take(e); }
      for (const [n, c] of [[31, 4], [101, 6]]) for (const inv of [cv.THRESH_BINARY, cv.THRESH_BINARY_INV]) { cv.adaptiveThreshold(b, e, 255, cv.ADAPTIVE_THRESH_MEAN_C, inv, n, inv === cv.THRESH_BINARY ? -c : c); cv.morphologyEx(e, e, cv.MORPH_CLOSE, k5); take(e); }
      cv.threshold(b, e, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU); take(e); cv.bitwise_not(e, e); take(e); }
    [hier, k3, k5, e, b].forEach(m => m.delete()); return out;
  }
  function warp(src, q, w, h) { const a = cv.matFromArray(4, 1, cv.CV_32FC2, q.flat()), b = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, w, 0, w, h, 0, h]), M = cv.getPerspectiveTransform(a, b), o = new cv.Mat(); cv.warpPerspective(src, o, M, new cv.Size(w, h), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar()); [a, b, M].forEach(m => m.delete()); return o; }
  function look(src, q) { const big = warp(src, q, W * 2, H * 2), s = new cv.Mat(); cv.resize(big, s, new cv.Size(W, H), 0, 0, cv.INTER_AREA); const f = describe(s.data); big.delete(); s.delete(); return f; }
  const turn = (q, n) => q.map((_, i) => q[(i + n) % 4]);
  // rgba: {width,height,data}. Ergebnis: [{q: Ecken im Foto (oben links, im Uhrzeigersinn, Karte aufrecht), top: [[Ähnlichkeit, Motivnummer]…]}]
  function find(img, note = () => {}) {
    const src0 = cv.matFromImageData ? cv.matFromImageData(img) : null, L = Math.max(img.width, img.height), sc = Math.min(1, 1500 / L), sm = new cv.Mat(); cv.resize(src0, sm, new cv.Size(Math.round(img.width * sc), Math.round(img.height * sc)), 0, 0, cv.INTER_AREA);
    const mid2 = new cv.Mat(), s2 = Math.min(1, 2800 / L); cv.resize(src0, mid2, new cv.Size(Math.round(img.width * s2), Math.round(img.height * s2)), 0, 0, cv.INTER_AREA); src0.delete();
    const g = new cv.Mat(), hsv = new cv.Mat(), rgb = new cv.Mat(), ch = new cv.MatVector(); cv.cvtColor(sm, g, cv.COLOR_RGBA2GRAY); cv.cvtColor(sm, rgb, cv.COLOR_RGBA2RGB); cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV); cv.split(hsv, ch); const S = ch.get(1), V = ch.get(2);
    let Q = quads([g, S, V], sm.cols * sm.rows * .006); const up = s2 / sc; [g, hsv, rgb, S, V, sm].forEach(m => m.delete()); ch.delete();
    Q = Q.map(q => q.map(p => [p[0] * up, p[1] * up])); if (!Q.length) { const w = mid2.cols, h = mid2.rows; const cw = Math.min(w * .8, h * .8 * RATIO), c = [w / 2, h / 2]; Q.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + a * cw / 2, c[1] + b * cw / RATIO / 2])); }
    // fast gleiche Rechtecke zusammenfassen
    const uq = []; for (const q of Q.sort((a, b) => area(b) - area(a))) { const t = Math.sqrt(area(q)) * .012; if (!uq.some(u => q.every((p, i) => dist(p, u[i]) < t))) uq.push(q); }
    const hits = [], sure = [], within = (p, q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], z = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); s += z > 0 ? 1 : -1; } return Math.abs(s) === 4; }; let done = 0;
    for (const q of uq) { if (++done % 8 === 0) note(done / uq.length); if (sure.some(k => within(mid(q), k))) continue; let best = null;
      for (const k of [[1, 1], [1.07, 1.05]]) for (const r of [0, 2]) { const qq = turn(grow(q, ...k), r), top = search(look(mid2, qq), 3); if (!best || top[0][0] > best.top[0][0]) best = { q: qq, top }; }
      if (best.top[0][0] > .45) hits.push(best); if (best.top[0][0] > .86) sure.push(best.q); }
    hits.sort((a, b) => b.top[0][0] - a.top[0][0]); const keep = [];
    
    for (const h of hits) if (!keep.some(k => within(mid(h.q), k.q) || within(mid(k.q), h.q))) keep.push(h);
    const big = keep.filter(k => k.top[0][0] > .78).map(k => area(k.q)).sort((a, b) => a - b), ref = big[big.length >> 1];
    // Ecken der Treffer nachziehen, bis die Ähnlichkeit nicht mehr steigt
    for (const h of keep) for (const st of [.02, .008]) for (let i = 0; i < 4; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const w = dist(h.q[0], h.q[1]) * st, q = h.q.map((p, j) => j === i ? [p[0] + dx * w, p[1] + dy * w] : p), t = search(look(mid2, q), 3); if (t[0][0] > h.top[0][0]) { h.q = q; h.top = t; } }
    const res = keep.filter(h => h.top[0][0] > .78 || (h.top[0][0] > .6 && (!ref || (area(h.q) > ref * .7 && area(h.q) < ref * 1.45)))).map(h => ({ q: h.q.map(p => [p[0] / s2, p[1] / s2]), top: h.top })); mid2.delete(); return res;
  }
  return { init, find, describe, search, warp };
})();
if (typeof module !== 'undefined') module.exports = Recog;
