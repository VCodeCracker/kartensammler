// Reine Logik ohne Oberfläche: Kartendaten, Zuordnung, Filter, Export, Deck-Prüfung.
const Logic = (() => {
  const PLAIN = /^[a-z0-9]+( [a-z0-9]+)*$/; // schon in Suchform, das sind die meisten Namen
  const norm = s => (s = String(s ?? '').toLowerCase(), PLAIN.test(s)) ? s : (/^[\x00-\x7f]*$/.test(s) ? s : s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/æ/g, 'ae').replace(/ß/g, 'ss')).replace(/[^\p{L}\p{N}/]+/gu, ' ').replace(/\s*\/\/?\s*/g, ' / ').trim();
  const normCn = c => String(c ?? '').trim().toLowerCase().replace(/\s*\/.*$/, '').replace(/^0+(?=\d)/, '');
  const lines = t => (Array.isArray(t) ? t : t.split('\n')).filter(Boolean).slice(1), rows = t => lines(t).map(l => l.split('\t')), CO = new Intl.Collator();
  const num = x => x === '' || x == null ? null : +x;

  // cards: name,de,mana,cmc,type,col,ci,legal,edh · prints: card,set,cn,rar,eur,eurf,fin · sets: code,name,date,type,sym
  // Als Generator, damit die App den Aufbau in kleine Stücke teilen kann und bedienbar bleibt (buildSoft).
  function* steps(cardsT, printsT, setsT) {
    const cl = lines(cardsT), pl = lines(printsT), cards = Array(cl.length), prints = Array(pl.length), PART = 2500;
    for (let i = 0; i < cl.length; i++) { const r = cl[i].split('\t'); cards[i] = { i, name: r[0], de: r[1], mana: r[2], cmc: +r[3], type: r[4], col: r[5], ci: r[6], legal: r[7], edh: num(r[8]), prints: [] }; if (i % PART === 0) yield; }
    const sets = new Map(rows(setsT).map(r => [r[0], { code: r[0], name: r[1], date: r[2], type: r[3], sym: r[4] === '1', prints: [] }]));
    const byPrint = new Map(), byName = new Map();
    for (let i = 0; i < pl.length; i++) {
      const r = pl[i].split('\t'), p = prints[i] = { i, card: +r[0], set: r[1], cn: r[2], rar: r[3], eur: num(r[4]), eurf: num(r[5]), fin: r[6], est: num(r[7] ?? ''), estf: num(r[8] ?? '') };
      cards[p.card].prints.push(p); sets.get(p.set)?.prints.push(p);
      byPrint.set(p.set + '/' + normCn(p.cn), p); if (i % PART === 0) yield;
    }
    const put = (n, c) => { if (n && !byName.has(n)) byName.set(n, c); }, half = [];
    for (const c of cards) { c.n1 = norm(c.name); c.n2 = c.de ? norm(c.de) : ''; c.key = c.n1 + ' | ' + c.n2; put(c.n1, c); if (c.name.includes(' // ')) half.push(c); if (c.i % PART === 0) yield; }
    for (const c of half) put(norm(c.name.split(' // ')[0]), c);
    yield;
    for (const c of cards) if (c.de) { put(c.n2, c); if (c.de.includes(' // ')) put(norm(c.de.split(' // ')[0]), c); if (c.i % PART === 0) yield; }
    const today = new Date().toISOString().slice(0, 10), when = p => { const d = sets.get(p.set)?.date ?? ''; return d > today ? '0' : d; }; // Unveröffentlichtes ans Ende
    for (const c of cards) { if (c.prints.length > 1) c.prints.sort((a, b) => { const x = when(a), y = when(b); return x < y ? 1 : x > y ? -1 : 0; }); if (c.i % PART === 0) yield; }
    return { cards, prints, sets, byPrint, byName, miss: new Map() };
  }
  function build(...t) { const g = steps(...t); for (;;) { const x = g.next(); if (x.done) return x.value; } }
  // Arbeitet höchstens ein paar Millisekunden am Stück und lässt dazwischen Tippen und Scrollen durch
  const breathe = (() => { const c = typeof window === 'undefined' ? null : new MessageChannel(), q = []; if (!c) return () => new Promise(r => setTimeout(r)); c.port1.onmessage = () => q.shift()?.(); return () => new Promise(r => { q.push(r); c.port2.postMessage(0); }); })();
  async function soft(g, ms = 10) { let t = performance.now(); for (;;) { const x = g.next(); if (x.done) return x.value; if (performance.now() - t > ms) { await breathe(); t = performance.now(); } } }
  const buildSoft = (...t) => soft(steps(...t));

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < low) low = cur[j];
      }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  function findCard(db, name) {
    const n = norm(name);
    if (!n) return null;
    const hit = db.byName.get(n) ?? db.byName.get(n.split(' / ')[0]);
    if (hit) return hit;
    if (db.miss?.has(n)) return db.miss.get(n); // die unscharfe Suche ist teuer und trifft immer dieselben Namen
    const max = n.length < 6 ? 1 : n.length < 14 ? 2 : 3;
    let best = null, bd = max + 1, tie = false;
    for (const [k, c] of db.byName) {
      const d = lev(n, k, Math.min(max, bd));
      if (d < bd) { bd = d; best = c; tie = false; } else if (d === bd && best && c !== best) tie = true;
    }
    const got = tie ? null : best; db.miss?.set(n, got); return got;
  }

  const MAIN = new Set(['expansion', 'core', 'commander', 'masters', 'draft_innovation', 'eternal']);
  // Zweiter, genauerer Blick auf die Unterkante: nur echte Ausgaben dieser Karte zählen.
  function refine(db, card, r) {
    const s = String(r?.s ?? '').trim().toLowerCase(), inSet = card.prints.filter(p => p.set === s), hit = inSet.find(p => normCn(p.cn) === normCn(r?.c));
    return hit ?? (inSet.length === 1 ? inSet[0] : null);
  }
  function recentSets(db, now = new Date()) {
    const day = n => new Date(+now + n * 864e5).toISOString().slice(0, 10), a = day(-450), b = day(30);
    return [...db.sets.values()].filter(s => s.date >= a && s.date <= b && (MAIN.has(s.type) || s.type === 'masterpiece' || s.type === 'box')).sort((x, y) => y.date.localeCompare(x.date));
  }
  // Erkennung → konkreter Druck. sure=false heißt: bitte ansehen.
  function match(db, r) {
    const card = findCard(db, r.n) ?? findCard(db, r.p);
    const set = String(r.s ?? '').trim().toLowerCase();
    const at = set && r.c ? db.byPrint.get(set + '/' + normCn(r.c)) : null;
    if (at && card && at.card === card.i) return { print: at, sure: true, why: '' };
    if (card) {
      const inSet = card.prints.filter(p => p.set === set);
      if (inSet.length) {
        const p = [...inSet].sort((a, b) => (parseInt(a.cn) || 1e6) - (parseInt(b.cn) || 1e6))[0];
        return { print: p, sure: inSet.length === 1, why: inSet.length === 1 ? '' : 'Mehrere Versionen in diesem Set' };
      }
      const p = card.prints.find(p => MAIN.has(db.sets.get(p.set)?.type)) ?? card.prints[0];
      return { print: p, sure: card.prints.length === 1, why: card.prints.length === 1 ? '' : 'Set nicht sicher lesbar' };
    }
    if (at) return { print: at, sure: false, why: 'Name nicht sicher lesbar' };
    return { print: null, sure: false, why: 'Nicht gefunden' };
  }

  // Cardmarket hat immer Vorrang; nur wo dort kein Preis steht, zählt der geschätzte Ersatzpreis
  const price = (p, foil) => p ? (foil ? p.eurf ?? p.estf : p.eur ?? p.est) ?? null : null;
  const guess = (p, foil) => !!p && (foil ? p.eurf : p.eur) == null && price(p, foil) != null;
  const isBasic = c => /^Basic /.test(c.type);
  const cheapest = c => c.low !== undefined ? c.low : c.low = c.prints.reduce((m, p) => { for (const v of [p.eur, p.eurf]) if (v != null && (m == null || v < m)) m = v; return m; }, null) ?? c.prints.reduce((m, p) => { for (const v of [p.est, p.estf]) if (v != null && (m == null || v < m)) m = v; return m; }, null);

  function searchCards(db, q, limit = 30) {
    const n = norm(q); if (n.length < 2) return [];
    const out = [];
    for (const c of db.cards) {
      const at = c.key.indexOf(n);
      if (at < 0) continue;
      const exact = c.n1 === n || c.n2 === n;
      out.push([exact ? 0 : at === 0 || c.key.includes('| ' + n) ? 1 : c.key.includes(' ' + n) ? 2 : 3, c.edh ?? 1e9, c]);
    }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(x => x[2]);
  }

  const TYPES = [['Creature', 'Kreatur'], ['Planeswalker', 'Planeswalker'], ['Instant', 'Spontanzauber'], ['Sorcery', 'Hexerei'], ['Enchantment', 'Verzauberung'], ['Artifact', 'Artefakt'], ['Land', 'Land'], ['Battle', 'Schlacht']];
  const RAR = { c: 'Common', u: 'Uncommon', r: 'Rare', m: 'Mythic', s: 'Special', b: 'Bonus' };
  const FORMATS = { c: 'Commander', s: 'Standard', p: 'Pioneer', m: 'Modern', l: 'Legacy', v: 'Vintage', u: 'Pauper' };

  // entries: {set,key,c,n,f,l,q,t,a,k, print, card}
  function filter(db, entries, f) {
    const words = norm(f.q).split(' ').filter(Boolean);
    const out = entries.filter(e => {
      const c = e.card, p = e.print;
      if (words.length) {
        const s = db?.sets.get(e.set), hay = (c ? c.key + ' ' + (c.nt ??= norm(c.type)) : norm(e.n)) + ' ' + e.set + ' ' + (s ? s.nn ??= norm(s.name) : '') + ' ' + normCn(e.c);
        if (!words.every(w => hay.includes(w))) return false;
      }
      if (f.cols?.length) {
        const col = c?.col ?? '';
        if (!f.cols.every(x => x === 'M' ? col.length > 1 : x === 'C' ? !col : col.includes(x))) return false;
      }
      if (f.type && !c?.type.includes(f.type)) return false;
      if (f.rar && p?.rar !== f.rar) return false;
      if (f.set && e.set !== f.set) return false;
      if (f.fmt && !c?.legal.includes(f.fmt)) return false;
      if (f.foil && !e.f) return false;
      if (f.dup && e.q < 2) return false;
      if (f.min && !((price(p, e.f) ?? 0) >= +f.min)) return false;
      return true;
    });
    const name = e => e.card?.name ?? e.n;
    const by = {
      wert: (a, b) => (price(b.print, b.f) ?? -1) - (price(a.print, a.f) ?? -1),
      neu: (a, b) => (b.t ?? 0) - (a.t ?? 0),
      name: () => 0,
      set: (a, b) => CO.compare(a.set, b.set) || (parseInt(a.c) || 0) - (parseInt(b.c) || 0),
      mana: (a, b) => (a.card?.cmc ?? 0) - (b.card?.cmc ?? 0),
    }[f.sort] ?? (() => 0);
    return out.sort((a, b) => by(a, b) || CO.compare(name(a), name(b)));
  }

  const totals = es => es.reduce((t, e) => {
    const v = price(e.print, e.f); t.n += e.q; if (guess(e.print, e.f)) t.est += e.q; if (v == null) t.none += e.q; else t.eur += v * e.q; return t;
  }, { n: 0, eur: 0, none: 0, est: 0 });

  const cell = (v, sep) => { v = String(v ?? ''); return v.includes(sep) || /["\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const table = (rs, sep) => rs.map(r => r.map(v => cell(v, sep)).join(sep)).join('\r\n');
  const LANG = { en: 'English', de: 'German', fr: 'French', it: 'Italian', es: 'Spanish', pt: 'Portuguese', ja: 'Japanese', ko: 'Korean', ru: 'Russian', zhs: 'Simplified Chinese', zht: 'Traditional Chinese' };
  const COND = { NM: 'Near Mint', LP: 'Lightly Played', MP: 'Moderately Played', HP: 'Heavily Played', DMG: 'Damaged' };

  function exportAs(db, es, kind) {
    const nm = e => e.card?.name ?? e.n;
    if (kind === 'text') return es.map(e => `${e.q} ${nm(e)} (${e.set.toUpperCase()}) ${e.c}${e.f ? ' *F*' : ''}`).join('\n');
    if (kind === 'import') return table([['Count', 'Name', 'Edition', 'Condition', 'Language', 'Foil', 'Collector Number'],
      ...es.map(e => [e.q, nm(e), e.set, COND[e.k] ?? 'Near Mint', LANG[e.l] ?? 'English', e.f ? 'foil' : '', e.c])], ',');
    const de = v => v == null ? '' : v.toFixed(2).replace('.', ',');
    return '\ufeff' + table([['Anzahl', 'Name', 'Deutscher Name', 'Set', 'Setname', 'Nummer', 'Seltenheit', 'Farben', 'Manakosten', 'Typ', 'Foil', 'Sprache', 'Zustand', 'Preis EUR', 'Gesamt EUR'],
      ...es.map(e => { const v = price(e.print, e.f); return [e.q, nm(e), e.card?.de, e.set.toUpperCase(), db.sets.get(e.set)?.name, e.c, RAR[e.print?.rar], e.card?.col, e.card?.mana, e.card?.type, e.f ? 'ja' : 'nein', e.l, e.k ?? 'NM', de(v), de(v == null ? null : v * e.q)]; })], ';');
  }

  function ownedByCard(es) { const m = new Map(); for (const e of es) if (e.card) m.set(e.card.i, (m.get(e.card.i) ?? 0) + e.q); return m; }

  // Rechnet jeden Vorschlag gegen die echte Sammlung nach.
  function checkDeck(db, deck, owned) {
    const agg = new Map(), unknown = [];
    for (const x of Array.isArray(deck.cards) ? deck.cards : []) {
      const [q, n] = Array.isArray(x) ? x : [x?.q, x?.n], qty = Math.max(0, Math.round(+q) || 0);
      if (!qty) continue;
      const c = findCard(db, n);
      if (c) agg.set(c, (agg.get(c) ?? 0) + qty); else unknown.push(String(n));
    }
    const cmd = deck.commander ? findCard(db, deck.commander) : null;
    if (cmd && !agg.has(cmd)) agg.set(cmd, 1);
    const f = deck.format, issues = [], list = [];
    let size = 0, have = 0, cost = 0, noPrice = 0;
    for (const [c, qty] of agg) {
      const basic = isBasic(c), own = basic ? qty : Math.min(qty, owned.get(c.i) ?? 0), miss = qty - own, each = cheapest(c);
      size += qty; have += own;
      if (miss) { if (each == null) noPrice += miss; else cost += each * miss; }
      if (f in FORMATS && !basic && !c.legal.includes(f)) issues.push(`${c.name} ist in ${FORMATS[f]} nicht erlaubt`);
      if (!basic && qty > (f === 'c' ? 1 : 4) && !/Relentless|Rat Colony|Shadowborn|Persistent Petitioners|Dragon's Approach|Seven Dwarves|Slime Against|Nazgûl|Hare Apparent|Templar Knight|Cid,/.test(c.name)) issues.push(`${c.name}: ${qty} Kopien sind zu viele`);
      if (f === 'c' && cmd && [...c.ci].some(x => !cmd.ci.includes(x))) issues.push(`${c.name} passt nicht zur Farbidentität`);
      list.push({ card: c, qty, own, miss, each, basic, cmd: c === cmd });
    }
    if (f === 'c' && !cmd) issues.push('Kein gültiger Commander erkannt');
    if (f === 'c' ? size !== 100 : size < 60) issues.push(`${size} Karten statt ${f === 'c' ? 100 : 'mindestens 60'}`);
    if (unknown.length) issues.push('Nicht in der Kartendatenbank: ' + unknown.join(', '));
    const ord = c => c.type.includes('Land') ? 9 : TYPES.findIndex(t => c.type.includes(t[0]));
    list.sort((a, b) => b.cmd - a.cmd || ord(a.card) - ord(b.card) || a.card.cmc - b.card.cmc || CO.compare(a.card.name, b.card.name));
    return { list, size, have, cost, noPrice, issues };
  }

  const canLead = c => /Legendary/.test(c.type.split(' // ')[0]) && /Creature/.test(c.type.split(' // ')[0]) && c.legal.includes('c');
  function commanders(es) {
    const cs = [...new Set(es.filter(e => e.card).map(e => e.card))];
    const n = new Map(); for (const x of cs) if (!isBasic(x) && x.legal.includes('c')) n.set(x.ci, (n.get(x.ci) ?? 0) + 1);
    const fits = new Map(), fit = ci => { if (!fits.has(ci)) { let s = 0; for (const [k, v] of n) if ([...k].every(x => ci.includes(x))) s += v; fits.set(ci, s); } return fits.get(ci); };
    return cs.filter(canLead).map(c => ({ card: c, fit: fit(c.ci) - 1 }))
      .sort((a, b) => b.fit - a.fit || (a.card.edh ?? 1e9) - (b.card.edh ?? 1e9));
  }
  return { MAIN, refine, recentSets, norm, normCn, build, buildSoft, soft, findCard, match, price, guess, cheapest, isBasic, searchCards, filter, totals, exportAs, ownedByCard, checkDeck, commanders, canLead, TYPES, RAR, FORMATS, LANG, COND };
})();
if (typeof module !== 'undefined') module.exports = Logic;
