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
  let nrm, fast = null;
  // Schneller Vergleich mit 16 Werten auf einmal (WebAssembly SIMD, Quelltext in tools/dot.js). Ohne Unterstützung rechnet search() in JavaScript.
  const DOT = 'AGFzbQEAAAABCAFgBH9/f38AAggBAWUBbQIAAQMCAQAHBwEDZG90AAAKywMByAMBA3sCQANAIANFDQH9DAAAAAAAAAAAAAAAAAAAAAAhBCAB/QAEACEFIAD9AAQAIQYgBCAFIAb9nAH9fiAFIAb9nQH9fv2uAf2uASEEIAH9AAQQIQUgAP0ABBAhBiAEIAUgBv2cAf1+IAUgBv2dAf1+/a4B/a4BIQQgAf0ABCAhBSAA/QAEICEGIAQgBSAG/ZwB/X4gBSAG/Z0B/X79rgH9rgEhBCAB/QAEMCEFIAD9AAQwIQYgBCAFIAb9nAH9fiAFIAb9nQH9fv2uAf2uASEEIAH9AARAIQUgAP0ABEAhBiAEIAUgBv2cAf1+IAUgBv2dAf1+/a4B/a4BIQQgAf0ABFAhBSAA/QAEUCEGIAQgBSAG/ZwB/X4gBSAG/Z0B/X79rgH9rgEhBCAB/QAEYCEFIAD9AARgIQYgBCAFIAb9nAH9fiAFIAb9nQH9fv2uAf2uASEEIAH9AARwIQUgAP0ABHAhBiAEIAUgBv2cAf1+IAUgBv2dAf1+/a4B/a4BIQQgBCAEIAT9DQgJCgsMDQ4PAAECAwQFBgf9rgEhBCACIAT9GwAgBP0bAWo2AgAgAUGAAWohASACQQRqIQIgA0EBayEDDAALCws=';
  function speed() { try { const m = new WebAssembly.Memory({ initial: Math.ceil((D + F.length + N * 4) / 65536) + 1 }), x = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(DOT), c => c.charCodeAt(0))), { e: { m } }), at = D + F.length; new Int8Array(m.buffer).set(F, D); fast = { dot: x.exports.dot, q: new Int8Array(m.buffer, 0, D), o: new Int32Array(m.buffer, at, N), at }; } catch { fast = null; } }
  function search(f, top = 1) { // größte Ähnlichkeit (Kosinus)
    if (!nrm) { nrm = new Float32Array(N); for (let j = 0, o = 0; j < N; j++) { let s = 0; for (let k = 0; k < D; k++, o++) s += F[o] * F[o]; nrm[j] = 1 / Math.sqrt(s || 1); } speed(); }
    const best = []; let lim = -1;
    if (fast) { let mx = 0; for (const v of f) mx = Math.max(mx, Math.abs(v)); const g = 127 / (mx || 1); for (let k = 0; k < D; k++) fast.q[k] = Math.round(f[k] * g); fast.dot(0, D, fast.at, N);
      for (let j = 0; j < N; j++) { const s = fast.o[j] * nrm[j] / g; if (s > lim) { best.push([s, j]); best.sort((a, b) => b[0] - a[0]); if (best.length > top) best.pop(); if (best.length === top) lim = best[top - 1][0]; } }
      return best; }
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
  // Verkleinerungen des Fotos: jede Karte wird aus der Stufe gelesen, in der sie knapp größer als die Merkmalsvorlage ist
  function steps(m) { const l = []; let a = m; for (let k = 1; ; k /= 2) { l.push({ k, w: a.cols, h: a.rows, d: a.data.slice() }); if (Math.min(a.cols, a.rows) < 300) break; const b = new cv.Mat(); cv.resize(a, b, new cv.Size(a.cols >> 1, a.rows >> 1), 0, 0, cv.INTER_AREA); if (a !== m) a.delete(); a = b; } if (a !== m) a.delete(); return l; }
  const px = new Uint8ClampedArray(W * H * 4);
  function look(st, q) {
    const cw = Math.min(dist(q[0], q[1]), dist(q[3], q[2])); let L = st[0]; for (const l of st) if (cw * l.k >= W * 1.15) L = l;
    const { w, h, d } = L, sx = w / st[0].w, sy = h / st[0].h, [p0, p1, p2, p3] = q.map(p => [p[0] * sx, p[1] * sy]);
    // Projektion vom Einheitsquadrat auf das Viereck
    const ax = p1[0] - p2[0], ay = p1[1] - p2[1], bx = p3[0] - p2[0], by = p3[1] - p2[1], cx = p0[0] - p1[0] + p2[0] - p3[0], cy = p0[1] - p1[1] + p2[1] - p3[1], z = ax * by - bx * ay || 1e-9, g = (cx * by - bx * cy) / z, k = (ax * cy - cx * ay) / z;
    const a = p1[0] - p0[0] + g * p1[0], b = p3[0] - p0[0] + k * p3[0], c = p1[1] - p0[1] + g * p1[1], e = p3[1] - p0[1] + k * p3[1];
    for (let y = 0, o = 0; y < H; y++) { const v = (y + .25) / H; for (let x = 0; x < W; x++, o += 4) { const u = (x + .25) / W, n = 1 / (g * u + k * v + 1);
      let X = (a * u + b * v + p0[0]) * n, Y = (c * u + e * v + p0[1]) * n; X = X < 0 ? 0 : X > w - 1.001 ? w - 1.001 : X; Y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y;
      const xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, i = (yi * w + xi) * 4, j = i + w * 4, A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, E = fx * fy;
      px[o] = d[i] * A + d[i + 4] * B + d[j] * C + d[j + 4] * E; px[o + 1] = d[i + 1] * A + d[i + 5] * B + d[j + 1] * C + d[j + 5] * E; px[o + 2] = d[i + 2] * A + d[i + 6] * B + d[j + 2] * C + d[j + 6] * E; } }
    return describe(px);
  }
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
    const st = steps(mid2), MW = mid2.cols, MH = mid2.rows; mid2.delete(); const hits = [], sure = [], within = (p, q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], z = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); s += z > 0 ? 1 : -1; } return Math.abs(s) === 4; }; let done = 0;
    for (const q of uq) { if (++done % 8 === 0) note(.7 * done / uq.length); if (sure.some(k => within(mid(q), k))) continue; let best = null;
      for (const k of [[1, 1], [1.07, 1.05]]) for (const r of [0, 2]) { const qq = turn(grow(q, ...k), r), top = search(look(st, qq), 3); if (!best || top[0][0] > best.top[0][0]) best = { q: qq, top }; }
      if (best.top[0][0] > .45) hits.push(best); if (best.top[0][0] > .86) sure.push(best.q); }
    hits.sort((a, b) => b.top[0][0] - a.top[0][0]); const keep = [];
    
    for (const h of hits) if (!keep.some(k => within(mid(h.q), k.q) || within(mid(k.q), h.q))) keep.push(h);
    const big = keep.filter(k => k.top[0][0] > .78).map(k => area(k.q)).sort((a, b) => a - b), ref = big[big.length >> 1];
    // Ecken der Treffer nachziehen, bis die Ähnlichkeit nicht mehr steigt. Verglichen wird dabei nur mit den besten Motiven, das spart fast die ganze Zeit
    const cos = (f, j) => { let s = 0; for (let k = 0, o = j * D; k < D; k++) s += f[k] * F[o + k]; return s * nrm[j]; }, near = (f, l) => Math.max(...l.map(t => cos(f, t[1])));
    const tune = (h, sizes) => { for (const step of sizes) { let s = h.top[0][0]; const w = dist(h.q[0], h.q[1]) * step, go = q => { const v = near(look(st, q), h.top); if (v > s) { s = v; h.q = q; } };
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) go(h.q.map(p => [p[0] + dx * w, p[1] + dy * w]));
      for (let i = 0; i < 4; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) go(h.q.map((p, j) => j === i ? [p[0] + dx * w, p[1] + dy * w] : p));
      h.top = search(look(st, h.q), 3); } };
    const need = keep.filter(k => k.top[0][0] > .5); need.forEach((h, n) => { note(.7 + .15 * n / need.length); tune(h, [.02, .008]); });
    // Lücken neben sicheren Karten: dunkle Karten auf dunklem Grund haben keine sichtbare Kante, liegen aber meist im Raster der anderen
    const safe = keep.filter(k => k.top[0][0] > .85), spots = [];
    for (const k of safe) { const c = mid(k.q), u = [(k.q[1][0] + k.q[2][0] - k.q[0][0] - k.q[3][0]) / 2, (k.q[1][1] + k.q[2][1] - k.q[0][1] - k.q[3][1]) / 2], v = [(k.q[3][0] + k.q[2][0] - k.q[0][0] - k.q[1][0]) / 2, (k.q[3][1] + k.q[2][1] - k.q[0][1] - k.q[1][1]) / 2];
      for (const [a, b] of [[1.08, 0], [-1.08, 0], [0, 1.06], [0, -1.06]]) { const d = [u[0] * a + v[0] * b, u[1] * a + v[1] * b], m = [c[0] + d[0], c[1] + d[1]], w = Math.hypot(...u);
        if (m[0] < w * .4 || m[1] < w * .4 || m[0] > MW - w * .4 || m[1] > MH - w * .4) continue;
        if (keep.some(o => o.top[0][0] > .6 && dist(mid(o.q), m) < w * .75) || spots.some(o => dist(o.m, m) < w * .07)) continue; spots.push({ m, q: k.q.map(p => [p[0] + d[0], p[1] + d[1]]), w }); } }
    spots.slice(0, 24).forEach((sp, n) => { note(.85 + .1 * n / Math.min(24, spots.length)); if (keep.some(k => k.top[0][0] > .6 && within(sp.m, k.q))) return;
      let best = null; for (const dy of [0, -.08, .08]) for (const dx of [0, -.08, .08]) { const q = sp.q.map(p => [p[0] + dx * sp.w, p[1] + dy * sp.w]), top = search(look(st, q), 3); if (!best || top[0][0] > best.top[0][0]) best = { q, top }; }
      if (best.top[0][0] < .42) return; tune(best, [.04, .02]); tune(best, [.02, .008]); if (best.top[0][0] < .86) return;
      for (let i = keep.length; i--;) if (within(mid(keep[i].q), best.q) || within(mid(best.q), keep[i].q)) { if (keep[i].top[0][0] >= best.top[0][0]) return; keep.splice(i, 1); } keep.push(best); });
    const res = keep.filter(h => h.top[0][0] > .78 || (h.top[0][0] > .7 && (!ref || (area(h.q) > ref * .7 && area(h.q) < ref * 1.45)))).map(h => ({ q: h.q.map(p => [p[0] / s2, p[1] / s2]), top: h.top })); return res;
  }
  return { init, find, describe, search, warp };
})();
if (typeof module !== 'undefined') module.exports = Recog;
