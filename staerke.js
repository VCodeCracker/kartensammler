// Wie stark ist ein Deck? Bracket nach den Regeln von Wizards (Stand 14.12.2026) plus Vergleich mit allen fertigen Decks. Reine Rechnung ohne Netz.
const Staerke = (() => {
  const L = typeof Logic === 'undefined' ? require('../../app/logic.js') : Logic;
  const NAME = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' };
  let R = new Map(), C = [], Q = null;
  const land = c => /\bLand\b/.test(c.type.split(' // ')[0]);
  function init(rollen, combos, quant) { PM = FROM = null; R = new Map(rollen.split('\n').map(l => l.split('\t'))); C = combos.split('\n').filter(Boolean).map(l => l.split('\t')); Q = quant; }
  function patch(gc) { if (!gc?.length) return; for (const [n, f] of R) R.set(n, f.replace('g', '')); for (const n of gc) R.set(n, 'g' + (R.get(n) ?? '')); }
  const pop = c => Math.max(0, Math.min(1, (4.6 - Math.log10((c.edh ?? 30000) + 40)) / 2.7));
  // list: [[Karte, Anzahl]…], cmd: Commander-Karten
  function count(list, cmd) {
    const n = { g: [], f: [], m: [], x: [], t: [], r: 0, r2: 0, d: 0, w: 0, s: 0, land: 0, tap: 0, sum: 0, cmc: 0, sp: 0, pop: 0, all: 0 }, names = new Set();
    for (const [c, q] of list) { const F = R.get(c.name) ?? ''; names.add(c.name); n.all += q; for (const k of 'gfmxt') if (F.includes(k)) n[k].push(c.name);
      if (land(c)) { n.land += q; continue; } n.sp += q; n.cmc += c.cmc * q; n.pop += pop(c) * q; if (F.includes('r')) { n.r += q; if (c.cmc <= 2) n.r2 += q; } if (F.includes('d')) n.d += q; if (F.includes('w')) n.w += q; if (F.includes('s')) n.s += q; }
    n.k = []; for (const x of names) for (const k of from().get(x) ?? []) if (names.has(k[1])) n.k.push(k); if (n.k.length > 1) n.k.sort((a, b) => a.at - b.at); n.avg = n.sp ? n.cmc / n.sp : 0; n.lead = cmd.length ? cmd.reduce((s, c) => s + pop(c), 0) / cmd.length : 0; return n;
  }
  let FROM = null; const from = () => { if (!FROM) { FROM = new Map(); C.forEach((k, i) => { k.at = i; FROM.has(k[0]) ? FROM.get(k[0]).push(k) : FROM.set(k[0], [k]); }); } return FROM; }; // Combos nach erster Karte
  const cap = (v, m) => Math.min(1, Math.max(0, v / m));
  function score(n, cdh) { // 0 bis 100
    const z = cdh ? 100 : 60, p = v => v * z / Math.max(40, n.all), s = n.sp || 1;
    if (!cdh) return 45 * n.pop / s + 25 * cap(4.2 - n.avg, 2.4) + 20 * cap(p(n.w), 14) + 10 * cap(p(n.d), 10);
    return 34 * n.pop / s + 16 * cap(4.4 - n.avg, 2.4) + 10 * cap(p(n.r2), 14) + 4 * cap(p(n.r), 18) + 9 * cap(p(n.d), 28) + 9 * cap(p(n.w), 24) + 6 * cap(n.t.length, 8) + 8 * cap(n.g.length, 8) + 4 * cap(n.k.length, 2);
  }
  // Regeln: Wizards of the Coast, Commander Brackets Beta Update, 14.12.2026
  function rules(n, combos = true) {
    if (n.m.length || n.g.length > 6 || n.f.length > 3) return 5;
    if (n.f.length || n.g.length > 3 || n.x.length > 1 || combos && n.k.length) return 4;
    return n.g.length ? 3 : 2;
  }
  const rank = (s, q) => { let i = 0; while (i < q.length && q[i] < s) i++; return Math.round(i / q.length * 100); };
  const PART = [['r', 'Manabeschleunigung'], ['d', 'Karten nachlegen'], ['w', 'Gegner stören und entfernen']];
  function analyse(list, cmd, cdh) {
    const n = count(list, cmd), s = score(n, cdh), q = Q[cdh ? 'c' : 'x'], pct = Math.min(99, Math.max(1, rank(s, q.s))), z = (cdh ? 100 : 60) / Math.max(1, n.all), out = { n, pct, of: q.n, parts: [], why: [], tips: [] };
    for (const [k, t] of PART) { const v = Math.round(n[k] * z), [lo, mid, hi] = q[k]; out.parts.push({ k, t, v, mid, max: hi * 1.6, say: v < lo ? 'dünn' : v > hi ? 'stark' : 'normal' }); }
    out.cost = { v: n.avg, mid: q.a[1], say: n.avg < q.a[0] ? 'schnell' : n.avg > q.a[2] ? 'langsam' : 'normal' };
    out.land = { v: Math.round(n.land * z), mid: q.l[1], say: n.land * z < q.l[0] - 2 ? 'wenig' : n.land * z > q.l[2] + 2 ? 'viel' : 'normal' };
    if (cdh) {
      const free = rules(n, false), strong = s > q.top; out.bracket = Math.max(rules(n), strong ? 3 : 2); out.without = n.k.length && Math.max(free, strong ? 3 : 2) < out.bracket ? Math.max(free, strong ? 3 : 2) : 0; out.name = NAME[out.bracket]; out.turns = { 2: 8, 3: 7, 4: 5 }[out.bracket];
      if (n.g.length) out.why.push([`${n.g.length} Game Changer`, n.g.join(', ') + (n.f.length ? `. Davon schnelles Mana: ${n.f.join(', ')}` : '')]);
      for (const k of n.k.slice(0, 4)) out.why.push(['Zwei-Karten-Combo', `${k[0]} und ${k[1]}: ${k[2]}`]);
      if (n.k.length > 4) out.why.push([`${n.k.length - 4} weitere Combos`, '']);
      if (n.x.length > 1) out.why.push([`${n.x.length} Karten für Extrazüge`, n.x.join(', ')]);
      if (n.m.length) out.why.push(['Zerstört oder sperrt viele Länder', n.m.join(', ')]);
      if (!out.why.length) out.why.push(strong ? ['Stärker gebaut als fast jedes fertige Deck', 'Aber keine Game Changer und keine Zwei-Karten-Combos'] : ['Keine Game Changer, keine Zwei-Karten-Combos', '']);
    }
    for (const p of out.parts) if (p.say === 'dünn') out.tips.push(`${p.mid - p.v} Karten mehr für „${p.t}“`);
    if (out.cost.say === 'langsam') out.tips.push('günstigere Karten, das Deck kommt langsam in Gang'); if (out.land.say === 'wenig') out.tips.push(`${out.land.mid - out.land.v} Länder mehr`);
    return out;
  }
  const flags = n => R.get(n) ?? '';
  let PM = null; const partner = n => { if (!PM) { PM = new Map(); for (const [a, b] of C) { PM.has(a) || PM.set(a, []); PM.has(b) || PM.set(b, []); PM.get(a).push(b); PM.get(b).push(a); } } return PM.get(n) ?? []; };
  return { NAME, flags, partner, get combos() { return C; }, init, patch, analyse, rules, count, score, land, get Q() { return Q; } };
})();
if (typeof module !== 'undefined') module.exports = Staerke;
