// Eigenständige Fassung: ersetzt alles, was in Claude der Dienst übernimmt. Sammlung liegt auf dem Gerät (IndexedDB),
// Preise, neue Karten und Bilder kommen direkt von Scryfall, die Fotoerkennung läuft im Worker (worker.js).
window.Solo = (() => {
  const API = 'https://api.scryfall.com', L = Logic, wait = ms => new Promise(r => setTimeout(r, ms));
  // ---------- Speicher ----------
  // „kartensammler“ gehört der Sammlung ohne Konto und den gemeinsamen Kartendaten (intern). Jedes Konto hat einen eigenen Speicher.
  // Ist die Sammlung ohne Konto in ein Konto umgezogen, bleibt sie als Sicherung liegen und „ohne Konto“ beginnt leer in „kartensammler-gast“.
  const openDB = name => new Promise((ok, no) => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of ['sets', 'decks', 'bilder', 'intern']) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const grund = openDB('kartensammler'), txIn = async (db, s, mode, f) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction(s, mode), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error?.name === 'QuotaExceededError' ? { code: 'quota_exceeded' } : t.error); }); };
  const inBase = k => txIn(grund, 'intern', 'readonly', o => o.get(k)), who = inBase('konto').catch(() => null), nameOf = async k => k ? 'kartensammler-' + k.uid : await inBase('umgezogen').catch(() => null) ? 'kartensammler-gast' : 'kartensammler';
  const open = who.then(nameOf).then(n => n === 'kartensammler' ? grund : openDB(n));
  const tx = (s, mode, f) => txIn(s === 'intern' ? grund : open, s, mode, f);
  const get = (s, k) => tx(s, 'readonly', o => o.get(k)), rawPut = (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)), rawDel = (s, k) => tx(s, 'readwrite', o => o.delete(k));
  const all = async s => { const [k, v] = await Promise.all([tx(s, 'readonly', o => o.getAllKeys()), tx(s, 'readonly', o => o.getAll())]); return k.map((id, i) => [id, v[i]]); };
  const change = (s, k, f) => tx(s, 'readwrite', o => { const r = o.get(k); r.onsuccess = () => { const n = f(r.result); if (n === null) o.delete(k); else if (n !== undefined) o.put(n, k); }; });
  // Jede Änderung an Sammlung und Decks merkt sich das Konto für den Abgleich
  let konto = null; const note = (s, k, gone) => (s === 'sets' || s === 'decks') && konto?.me ? konto.touch(s, k, gone).catch(e => console.warn('Abgleich', e)) : null;
  const put = async (s, k, v) => { const r = await rawPut(s, k, v); await note(s, k); return r; }, del = async (s, k) => { const r = await rawDel(s, k); await note(s, k, true); return r; };
  const subs = { sets: [], decks: [] }, plain = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = plain(b[k]) ? merge(o[k] ?? {}, b[k]) : b[k]; return o; };
  const fire = async c => { const docs = (await all(c)).map(([id, d]) => ({ id, data: () => d })); subs[c].forEach(f => f({ docs, metadata: { fromCache: false } })); };
  // u = Zeitpunkt der letzten Änderung je Karte, damit sich PC und iPhone beim Zusammenführen nicht überschreiben
  const stamp = (c, d) => { if (c === 'sets') for (const e of Object.values(d.cards ?? {})) e.u = Date.now(); else d.u = Date.now(); return d; };
  const db = {
    // Mehrere Decks auf einmal speichern, damit die Anzeige nur einmal neu aufgebaut wird
    setAll: async (c, l) => { for (const [i, d] of l) await put(c, i, stamp(c, structuredClone(d))); await fire(c); },
    doc: p => { const [c, i] = p.split('/'); return {
      get: async () => { const d = await get(c, i); return { exists: !!d, data: () => d }; },
      set: async d => { await put(c, i, stamp(c, structuredClone(d))); await fire(c); },
      update: async d => { const n = stamp(c, structuredClone(d)); await tx(c, 'readwrite', o => { const r = o.get(i); r.onsuccess = () => o.put(merge(r.result ?? {}, n), i); }); await note(c, i); await fire(c); },
      delete: async () => { await del(c, i); await fire(c); } }; },
    collection: c => ({ onSnapshot: (f, bad) => { subs[c].push(f); fire(c).catch(bad); } })
  };
  // Bilder liegen als reine Bytes im Speicher, weil Safari Blobs dort nicht immer annimmt; ältere Einträge sind noch Blobs
  const asBlob = b => b instanceof Blob ? b : new Blob([b], { type: 'image/jpeg' });
  const urls = new Map();
  const assets = { upload: async blob => { const id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); await put('bilder', id, await blob.arrayBuffer()); urls.set(id, URL.createObjectURL(blob)); return { id }; } };
  const photo = id => urls.get(id) ?? '';
  const photos = (async () => { for (const [id, b] of await all('bilder')) urls.set(id, URL.createObjectURL(asBlob(b))); })().catch(() => {});
  async function save(name, data, type = 'text/plain') {
    const f = new File([data], name, { type });
    if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { throw { code: e.name === 'AbortError' ? 'declined' : 'fail' }; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  window.claude = { use: async n => ({ db, assets, downloads: { save: o => save(o.filename, o.data) } })[n] ?? null };
  navigator.storage?.persist?.().catch(() => {});

  // ---------- Sicherung ----------
  async function backup() { const o = { app: 'kartensammler', v: 1, am: new Date().toISOString(), sets: Object.fromEntries(await all('sets')), decks: Object.fromEntries(await all('decks')) }; await save(`kartensammler-${o.am.slice(0, 10)}.json`, JSON.stringify(o), 'application/json'); }
  const okCard = e => plain(e) && typeof e.c === 'string' && typeof e.n === 'string' && Number.isFinite(e.q);
  // Nimmt eine Sicherung dieser App oder die Tabelle aus dem Export der Claude-Fassung. Je Karte gewinnt der neuere Stand.
  async function restore(file, data) {
    const t = (await file.text()).replace(/^\ufeff/, ''); let n = 0;
    if (t.trimStart().startsWith('{')) {
      const o = JSON.parse(t); if (o.app !== 'kartensammler' || !plain(o.sets)) throw Error('fremd');
      for (const [s, d] of Object.entries(o.sets)) { if (!/^[a-z0-9_]{2,8}$/.test(s)) continue; const cur = await get('sets', s) ?? { cards: {} }; let ch = false;
        for (const [k, e] of Object.entries(d?.cards ?? {})) { if (!/^[\w★†-]+_[nf]_[a-z]{2,3}$/.test(k) || !okCard(e)) continue; const { a, ...x } = e; if (!cur.cards[k] || (x.u ?? 0) > (cur.cards[k].u ?? 0)) { cur.cards[k] = { ...x, ...(cur.cards[k]?.a ? { a: cur.cards[k].a } : {}) }; ch = true; n++; } }
        if (ch) await put('sets', s, cur); }
      for (const [i, d] of Object.entries(plain(o.decks) ? o.decks : {})) if (/^d\w+$/.test(i) && Array.isArray(d?.cards) && !await get('decks', i)) await put('decks', i, d);
    } else {
      const sep = t.split('\n')[0].includes(';') ? ';' : ',', rows = t.split(/\r?\n/).filter(Boolean).map(l => [...l.matchAll(new RegExp(`(?:^|${sep})(?:"((?:[^"]|"")*)"|([^${sep}]*))`, 'g'))].map(m => (m[1]?.replace(/""/g, '"') ?? m[2] ?? '').trim()));
      const h = rows.shift(), at = (...ns) => h.findIndex(x => ns.includes(x)), [iq, is, ic, il, iF, ik] = [at('Anzahl', 'Count'), at('Set', 'Edition'), at('Nummer', 'Collector Number'), at('Sprache', 'Language'), at('Foil'), at('Zustand', 'Condition')];
      if (iq < 0 || is < 0 || ic < 0) throw Error('fremd');
      const inv = (o, v, d) => o[v] ? v : Object.keys(o).find(k => o[k] === v) ?? d, set = {};
      for (const r of rows) { const p = data.byPrint.get(r[is].toLowerCase() + '/' + L.normCn(r[ic])), q = Math.round(+r[iq]); if (!p || !(q > 0)) continue; const f = /^(ja|foil|etched)$/i.test(r[iF] ?? '') ? 1 : 0, l = inv(L.LANG, r[il], 'en'), k = `${p.cn.replace(/[^\w★†-]/g, '')}_${f ? 'f' : 'n'}_${l}`;
        const e = ((set[p.set] ??= {})[k] ??= { c: p.cn, n: data.cards[p.card].name, f, l, k: inv(L.COND, r[ik], 'NM'), q: 0, t: Date.now(), u: Date.now() }); e.q += q; n++; }
      for (const [s, c] of Object.entries(set)) { const cur = await get('sets', s) ?? { cards: {} }; for (const [k, e] of Object.entries(c)) cur.cards[k] = { ...cur.cards[k], ...e }; await put('sets', s, cur); }
    }
    await fire('sets'); await fire('decks'); return n;
  }

  // ---------- Kartendaten: mitgelieferte Tabellen plus alles, was seitdem dazukam ----------
  // neu.p: {"set/nr": [Name, Seltenheit, eur, eurf, Ausführungen, Bildkennung]}, neu.c: {Name: Zeile ohne Text}, neu.t: {Name: Text}, neu.s: {Kürzel: Zeile}
  let neu = { p: {}, c: {}, t: {}, s: {}, stand: '' }, ids = null, base = 0, extra = [], grp = null, names = null;
  async function tables(c, p, s) {
    neu = await get('intern', 'neu').catch(() => null) ?? neu; [ids, grp] = await Promise.all([fetch('data/ids.bin').then(r => r.arrayBuffer()).then(b => new Uint8Array(b)), fetch('data/gruppen.bin').then(r => r.arrayBuffer()).then(b => new Uint16Array(b))]);
    const C = c.trimEnd().split('\n'), P = p.trimEnd().split('\n'), S = s.trimEnd().split('\n'); base = P.length - 1; extra = []; names = new Map(C.slice(1).map((l, i) => [l.slice(0, l.indexOf('\t')), i]));
    for (const [n, r] of Object.entries(neu.c)) if (names.has(n)) C[names.get(n) + 1] = r; else { names.set(n, C.length - 1); C.push(r); }
    const at = new Map(), luft = () => new Promise(r => setTimeout(r)); await luft(); for (let i = 1; i < P.length; i++) { const l = P[i], a = l.indexOf('\t') + 1, b = l.indexOf('\t', a), e = l.indexOf('\t', b + 1); at.set(l.slice(a, b) + '/' + l.slice(b + 1, e), i - 1); if (i % 15000 === 0) await luft(); }
    for (const l of (await fetch('data/ersatz.csv').then(r => r.ok ? r.text() : '').catch(() => '')).split('\n')) { const i = l.indexOf('\t'), j = at.get(l.slice(0, i)); if (j != null) P[j + 1] += l.slice(i); }
    for (const [k, v] of Object.entries(neu.p)) { const i = names.get(v[0]), j = k.indexOf('/'); if (i == null) continue; const l = [i, k.slice(0, j), k.slice(j + 1), v[1], v[2], v[3], v[4], v[6] ?? '', v[7] ?? ''].join('\t'); if (at.has(k)) P[at.get(k) + 1] = l; else { extra.push(v[5]); P.push(l); } }
    const si = new Map(S.map((l, i) => [l.slice(0, l.indexOf('\t')), i])); for (const [k, r] of Object.entries(neu.s)) si.has(k) ? S[si.get(k)] = r : S.push(r);
    return [C, P, S];
  }
  const texts = t => { const T = t.trimEnd().split('\n'); for (const [n, x] of Object.entries(neu.t)) T[names.get(n) + 1] = x; for (let i = 0; i < T.length; i++) T[i] ??= '-'; return T.join('\n'); };
  const hex = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
  const idOf = i => { if (i >= base) return extra[i - base] ?? null; const b = ids?.subarray(i * 16, i * 16 + 16); if (!b || !b.some(x => x)) return null; const h = Array.from(b, x => hex[x]).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
  const hasId = i => { if (i >= base) return !!extra[i - base]; if (!ids) return false; for (let k = i * 16; k < i * 16 + 16; k++) if (ids[k]) return true; return false; };
  const img = (id, size) => `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`;

  // ---------- Aktualisieren ----------
  let last = 0; const api = async (u, o) => { for (let i = 0; ; i++) { await wait(Math.max(0, last + 120 - Date.now())); last = Date.now(); const r = await fetch(u.startsWith('http') ? u : API + u, o); if (r.ok) return r.json(); if (r.status === 404) return null; if (i > 2) throw Error('Scryfall ' + r.status); await wait(r.status === 429 ? 30000 : 1500 * (i + 1)); } };
  const cl = s => String(s ?? '').replace(/[\t\r\n]+/g, ' ¶ ').trim(), ord = a => [...'WUBRG'].filter(x => a.includes(x)).join('');
  const SKIP = new Set(['token', 'double_faced_token', 'emblem', 'art_series', 'planar', 'scheme', 'vanguard']), FM = { commander: 'c', standard: 's', pioneer: 'p', modern: 'm', legacy: 'l', vintage: 'v', pauper: 'u' };
  const est = (eur, usd) => eur || !usd ? '' : Math.max(.02, usd * .8).toFixed(2); // wie ersatz.py
  function eat(c, data) { // eine Scryfall-Karte, gleiche Regeln wie build_data.py
    if (SKIP.has(c.layout) || c.digital || ['token', 'memorabilia', 'minigame'].includes(c.set_type) || (c.lang !== 'en' && !data.byPrint.has(c.set + '/' + L.normCn(c.collector_number)))) return null;
    const fs = c.card_faces ?? [], j = k => c[k] ?? fs.map(f => f[k] ?? '').join(' // '), name = cl(c.layout === 'reversible_card' ? c.name.split(' // ')[0] : c.name), k = c.set + '/' + c.collector_number, isNew = !data.byPrint.has(c.set + '/' + L.normCn(c.collector_number));
    if (!names.has(name) || neu.c[name]) { const col = c.colors ?? [...new Set(fs.flatMap(f => f.colors ?? []))]; neu.c[name] = [name, neu.c[name]?.split('\t')[1] ?? '', cl(j('mana_cost').replace(/^( \/\/ )+|( \/\/ )+$/g, '')), c.cmc ?? fs[0]?.cmc ?? 0, cl(j('type_line')), ord(col), ord(c.color_identity ?? []), Object.entries(FM).filter(([f]) => ['legal', 'restricted'].includes(c.legalities?.[f])).map(x => x[1]).join(''), c.edhrec_rank ?? ''].join('\t'); neu.t[name] = cl(j('oracle_text')) || '-'; }
    neu.p[k] = [name, c.rarity[0], c.prices?.eur ?? '', c.prices?.eur_foil ?? '', (c.finishes ?? []).map(f => f[0]).join(''), c.id, est(c.prices?.eur, c.prices?.usd), est(c.prices?.eur_foil, c.prices?.usd_foil ?? c.prices?.usd_etched)];
    if (!data.sets.get(c.set)) neu.s[c.set] = [c.set, cl(c.set_name), neu.s[c.set] && neu.s[c.set].split('\t')[2] < c.released_at ? neu.s[c.set].split('\t')[2] : c.released_at, c.set_type, 0].join('\t');
    return isNew && c.image_status !== 'missing' && c.image_status !== 'placeholder' ? [k, c.id] : null;
  }
  const FRISCH = 20 * 36e5;
  const due = stand => navigator.onLine !== false && Date.now() - Math.max(+new Date(neu.stand || 0), +new Date(stand || 0)) > FRISCH;
  async function update(data, stand, owned, note = () => {}) {
    const since = new Date(Math.min(Date.now(), +new Date(neu.stand || stand)) - 45 * 864e5).toISOString().slice(0, 10), fresh = [];
    let u = `/cards/search?q=${encodeURIComponent(`date>=${since} game:paper`)}&unique=prints&order=released&include_extras=true&include_variations=true`, n = 0;
    while (u) { const r = await api(u); if (!r) break; for (const c of r.data) { const x = eat(c, data); if (x) fresh.push(x); } n += r.data.length; note(Math.min(.8, n / r.total_cards * .8)); u = r.has_more ? r.next_page : null; }
    const own = [...new Map(owned.map(e => [e.set + '/' + e.c, { set: e.set, collector_number: e.c }])).values()];
    for (let i = 0; i < own.length; i += 75) { const r = await api('/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identifiers: own.slice(i, i + 75) }) }); for (const c of r?.data ?? []) eat(c, data); note(.8 + .15 * (i + 75) / own.length); }
    const gc = await api('/cards/search?q=is%3Agamechanger&unique=cards').catch(() => null); if (gc?.data?.length > 30 && !gc.has_more) { neu.gc = gc.data.map(c => c.name); kraft = null; }
    neu.stand = new Date().toISOString(); await put('intern', 'neu', neu); learn(fresh).catch(e => console.warn('Lernen', e)); return fresh.length;
  }

  // ---------- Fotoerkennung ----------
  let w = null, seq = 0; const jobs = new Map(), gone = e => { for (const j of jobs.values()) j.no(e); jobs.clear(); w?.terminate(); w = null; };
  const ask = (m, tr = [], note) => new Promise((ok, no) => { w ??= Object.assign(new Worker('worker.js'), { onmessage: e => { const j = jobs.get(e.data.id); if (e.data.note) return j?.note?.(e.data.note); jobs.delete(e.data.id); e.data.err ? j?.no(Error(e.data.err)) : j?.ok(e.data.res); }, onerror: e => gone(Error(e.message || 'Worker')) }); const id = ++seq; jobs.set(id, { ok, no, note }); w.postMessage({ ...m, id }, tr); });
  let mem = null, scanning = false; const memory = async () => mem ??= await get('intern', 'merkmale') ?? {};
  async function learn(list) { const m = await memory(), todo = list.filter(([k]) => !m[k]).slice(0, 3000); for (let i = 0; i < todo.length; i += 40) { while (scanning) await wait(1500); const part = todo.slice(i, i + 40), r = await ask({ op: 'lernen', urls: part.map(x => img(x[1], 'small')) }); part.forEach(([k], n) => { if (r[n]) m[k] = r[n]; }); await put('intern', 'merkmale', m); } }
  let byGrp = null, forDb = null;
  const SILENT = 9e4, COMPARE = 12e3; // Abbruch, wenn die Erkennung 90 s nichts meldet; höchstens 12 s für den Ausgabenvergleich aller Karten
  const PLAIN = new Set(['expansion', 'core', 'commander', 'masters', 'draft_innovation']);
  async function scan(bmp, data, signal, note) {
    if (forDb !== data) { byGrp = new Map(); grp.forEach((g, i) => { if (g !== 65535 && data.prints[i]) (byGrp.get(g) ?? byGrp.set(g, []).get(g)).push(data.prints[i]); }); forDb = data; }
    const m = await memory(), keys = Object.keys(m), k = Math.min(1, 2800 / Math.max(bmp.width, bmp.height)), W = Math.round(bmp.width * k), H = Math.round(bmp.height * k), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, W, H); const d = g.getImageData(0, 0, W, H);
    const stop = () => gone({ code: 'cancelled' }); signal?.addEventListener('abort', stop); if (signal?.aborted) throw { code: 'cancelled' };
    let dog; const alive = () => { clearTimeout(dog); dog = setTimeout(() => gone(Error('Erkennung antwortet nicht')), SILENT); }; scanning = true; alive();
    try {
      const hits = await ask({ op: 'finden', w: W, h: H, buf: d.data.buffer, extra: keys.map(x => m[x]) }, [d.data.buffer], x => { alive(); note?.(x); }), out = [], until = Date.now() + COMPARE; let ready = 0; clearTimeout(dog);
      const pr = t => t >= hits.basis ? [data.byPrint.get(keys[t - hits.basis].replace(/\/(.*)$/, (_, n) => '/' + L.normCn(n)))].filter(Boolean) : byGrp.get(t) ?? [];
      await Promise.all(hits.list.map(async (h, i) => {
        const s = h.top[0][0], first = pr(h.top[0][1])[0]; if (!first) return; const card = data.cards[first.card];
        const today = new Date().toLocaleDateString('sv'); let twin = false; const rank = p => { const x = data.sets.get(p.set); return (x && x.date <= today ? 4 : 0) + (PLAIN.has(x?.type) ? 2 : 0); };
        const cand = [...new Set(h.top.filter(t => t[0] > s - .05).flatMap(t => pr(t[1])).filter(p => p.card === first.card))].sort((a, b) => rank(b) - rank(a) || (data.sets.get(b.set)?.date ?? '').localeCompare(data.sets.get(a.set)?.date ?? ''));
        // Promo-Fassungen mit gleichem Bild sind selten: gibt es genau eine normale Ausgabe, wird sie genommen
        const reg = cand.filter(p => data.sets.get(p.set)?.type !== 'promo'); let p = reg[0] ?? cand[0], sure = cand.length === 1 || reg.length === 1; if (s - (h.top.find(t => pr(t[1]).some(q => q.card !== first.card))?.[0] ?? 0) < .04) twin = true;
        if (!sure) { const l = cand.slice(0, 14).map(x => [x, idOf(x.i)]).filter(x => x[1]); const ms = Math.max(1, until - Date.now()), r = await Promise.race([ask({ op: 'vergleich', i, ms, urls: l.map(x => img(x[1], 'normal')) }), wait(ms + 4000).then(() => null)]).catch(e => { if (e?.code) throw e; return null; }); if (r) { const o = r.map((v, j) => [v, l[j][0]]).sort((a, b) => b[0] - a[0]); if (o[0][0] > .45) { if (o[0][0] - (o[1]?.[0] ?? 0) > .03) p = o[0][1]; sure = o[0][0] - (o[1]?.[0] ?? 0) > .1 && cand.length <= 14; } } }
        const blob = await new Promise(ok => { const c = document.createElement('canvas'); c.width = 378; c.height = 528; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(h.card), 378, 528), 0, 0); c.toBlob(ok, 'image/jpeg', .88); });
        out.push({ print: p, card, blob, why: s < .78 || twin ? 'Karte nicht sicher erkannt' : sure ? '' : 'Ausgabe bitte prüfen', y: h.q.reduce((a, x) => a + x[1], 0) / 4 / H, x: h.q[0][0] / W }); note?.(.95 + .05 * ++ready / hits.list.length);
      }));
      let row = 0; out.sort((a, b) => a.y - b.y).forEach((o, i) => { if (i && o.y - out[i - 1].y > .07) row++; o.r = row; }); return out.sort((a, b) => a.r - b.r || a.x - b.x); // Reihenfolge wie auf dem Foto
    } finally { clearTimeout(dog); scanning = false; signal?.removeEventListener('abort', stop); }
  }
  const warm = () => { if (!w) ask({ op: 'bereit' }).catch(() => {}); };
  // Erkannte Karten, die noch nicht in der Sammlung sind
  const zk = who.then(k => k ? 'ziehung-' + k.uid : 'ziehung'), keep = async l => l.length ? put('intern', await zk, await Promise.all(l.map(async ({ blob, ...r }) => ({ ...r, bild: await blob?.arrayBuffer() })))) : del('intern', await zk), kept = async () => (await get('intern', await zk))?.map(({ bild, ...r }) => ({ ...r, blob: bild && asBlob(bild) }));

  // ---------- Deckstärke: Tabellen aus rollen.py, kombos.py und eich.js ----------
  let kraft = null;
  const power = () => kraft ??= Promise.all(['rollen.csv', 'kombos.csv', 'staerke.json'].map(n => fetch('data/' + n).then(r => { if (!r.ok) throw Error(n); return r.text(); }))).then(([a, b, q]) => { Staerke.init(a, b, JSON.parse(q)); Staerke.patch(neu.gc); return Staerke; }).catch(e => { kraft = null; throw e; });

  // Deutscher Kartentext, wenn es einen Druck auf Deutsch gibt
  const german = async c => { const r = await api(`/cards/search?q=${encodeURIComponent(`!"${c.name.split(' // ')[0]}" lang:de`)}&unique=cards`), x = r?.data?.[0]; return x ? (x.printed_text ?? x.card_faces?.map(f => f.printed_text ?? '').filter(Boolean).join('\n')) || null : null; };

  // ---------- Konto ----------
  const kfg = window.KONTO?.apiKey ? window.KONTO : null; let gast = 0;
  if (kfg) { konto = Konto(kfg, { raw: { get, put: rawPut, del: rawDel, all, change }, fire }); who.then(k => konto.start(k)); }
  const kopie = async (von, nach) => { // ganze Sammlung in einen anderen Speicher legen, Vorhandenes wird zusammengeführt
    const a = await openDB(von), b = await openDB(nach), lies = s => Promise.all([txIn(a, s, 'readonly', o => o.getAllKeys()), txIn(a, s, 'readonly', o => o.getAll())]);
    for (const s of ['bilder', 'decks', 'sets']) { const [k, v] = await lies(s); await txIn(b, s, 'readwrite', o => { k.forEach((id, i) => { if (s === 'bilder') return o.put(v[i], id); if (s === 'sets') for (const e of Object.values(v[i].cards ?? {})) e.u ??= e.t ?? 1; else v[i].u ??= v[i].t ?? 1; const r = o.get(id); r.onsuccess = () => { const [n, neu] = konto.join(s[0], r.result, v[i]); if (neu) o.put(n, id); }; }); }); }
  };
  const loseKarten = async () => { if (await who) return 0; return (await all('sets')).reduce((n, [, d]) => n + Object.values(d.cards ?? {}).reduce((s, e) => s + (e.q > 0 ? e.q : 0), 0), 0); };
  const account = kfg && {
    get me() { return konto.me; }, get state() { return konto.state; }, get ok() { return konto.ok; }, get open() { return konto.open; }, say: konto.say, onState: konto.onState, sync: konto.sync, reset: konto.reset, loose: loseKarten,
    // mit = Karten dieses Geräts ins Konto übernehmen. Das Original bleibt als Sicherung unangetastet liegen.
    login: async (mail, pw, create, mit) => {
      const alt = await nameOf(null), k = await konto.login(mail, pw, create), leer = alt === 'kartensammler-gast';
      if (mit) { await kopie(alt, 'kartensammler-' + k.uid); await rawPut('intern', 'umziehen', { uid: k.uid }); const z = await get('intern', 'ziehung'); if (z) { await rawPut('intern', 'ziehung-' + k.uid, z); await rawDel('intern', 'ziehung'); }
        if (leer) await rawPut('intern', 'gast-sicherung', { uid: k.uid, am: Date.now(), sets: Object.fromEntries(await all('sets')), decks: Object.fromEntries(await all('decks')) }); }
      await konto.save();
      if (mit && !leer) await rawPut('intern', 'umgezogen', { uid: k.uid, am: Date.now() }); if (mit && leer) { const d = await openDB(alt); for (const s of ['sets', 'decks', 'bilder']) await txIn(d, s, 'readwrite', o => o.clear()); }
    },
    logout: konto.logout, remove: async pw => { const uid = await konto.remove(pw); await kopie('kartensammler-' + uid, await nameOf(null)); }
  };
  if (kfg) who.then(async k => { const u = k && await get('intern', 'umziehen'); if (u?.uid === k?.uid && k) { await konto.markAll(); await rawDel('intern', 'umziehen'); konto.sync().catch(() => {}); } }).catch(e => console.warn('Umzug', e));

  // ---------- Fertige Decks: mitgeliefert (decks_bauen.js), neuere kommen von MTGJSON ----------
  const MJ = 'https://mtgjson.com/api/v5/'; let own = null;
  async function decks() {
    const r = await fetch('data/fertig.csv'); if (!r.ok) throw Error('fertig');
    own = (await r.text()).split('\n').map(l => { const [typ, file, name, set, date, cmd, list] = l.split('\t'); return { typ, file, name, set, date, cmd, list }; }); return shelfOf(await get('intern', 'decks'));
  }
  const shelfOf = n => { const have = new Set(own.map(d => d.file)); return [...own, ...(n?.l ?? []).filter(d => !have.has(d.file))].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name)); };
  async function newDecks() { // höchstens einmal am Tag
    const old = await get('intern', 'decks'); if (navigator.onLine === false || Date.now() - (old?.am ?? 0) < FRISCH) return null;
    const r = await fetch(MJ + 'DeckList.json', { signal: AbortSignal.timeout?.(20000) }); if (!r.ok) throw Error('DeckList'); const typ = new Set(own.map(d => d.typ)), have = new Set(own.map(d => d.file)), was = new Map((old?.l ?? []).map(d => [d.file, d]));
    const l = (await r.json()).data.filter(d => typ.has(d.type) && !have.has(d.fileName) && /^\w+$/.test(d.fileName)).map(d => was.get(d.fileName) ?? { typ: d.type, file: d.fileName, name: cl(d.name), set: String(d.code).toLowerCase(), date: d.releaseDate, cmd: '' });
    await put('intern', 'decks', { am: Date.now(), l }); return l.length ? shelfOf({ l }) : null;
  }
  async function deckCards(d) {
    if (!d.list) { const r = await fetch(`${MJ}decks/${d.file}.json`, { signal: AbortSignal.timeout?.(30000) }); if (!r.ok) throw Error('Deck'); const x = (await r.json()).data, S = {};
      d.cmd = (x.commander ?? []).map(c => c.name).join(' + '); for (const c of [...x.commander ?? [], ...x.mainBoard ?? [], ...x.sideBoard ?? []]) (S[c.setCode.toLowerCase()] ??= []).push(`${c.number}${c.count > 1 ? '*' + c.count : ''}${c.isFoil || c.isEtched ? '!' : ''}`);
      d.list = Object.entries(S).map(([s, l]) => s + ' ' + l.join(',')).join(';'); const n = await get('intern', 'decks'); if (n) { const i = n.l.findIndex(y => y.file === d.file); if (i >= 0) { const { hay, ...y } = d; n.l[i] = y; await put('intern', 'decks', n); } } }
    return d.list.split(';').flatMap(g => { const i = g.indexOf(' '), set = g.slice(0, i); return g.slice(i + 1).split(',').map(x => { const m = x.match(/^(.*?)(?:\*(\d+))?(!)?$/); return { set, cn: m[1], q: +(m[2] ?? 1), f: !!m[3] }; }); });
  }
  // ---------- iPhone: offline bereithalten und zum Home-Bildschirm führen ----------
  // Eine neue Fassung wird im Hintergrund geladen. Neu gestartet wird erst, wenn man es antippt.
  const FASSUNG = '24.12.2026, 19:05', web = location.protocol.startsWith('http') && !!navigator.serviceWorker; let reg = null, neuDa = false; const hear = [];
  if (web) {
    let had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { neuDa = true; hear.forEach(f => f()); } had = true; });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }).catch(e => console.warn('Offline', e));
    let last = Date.now(); const look = () => { if (document.visibilityState === 'visible' && Date.now() - last > 6e4) { last = Date.now(); reg?.update().catch(() => {}); } }; document.addEventListener('visibilitychange', look); setInterval(look, 18e5);
  }
  // Ergebnis: 'neu' = bereit zum Neustart, 'aktuell' = nichts Neues
  async function checkApp() {
    if (neuDa) return 'neu'; reg ??= await navigator.serviceWorker.getRegistration(); if (!reg) throw Error('kein Dienst'); await reg.update(); const w = reg.installing ?? reg.waiting; if (!w) return neuDa ? 'neu' : 'aktuell';
    await new Promise((ok, no) => { const f = () => w.state === 'activated' ? ok() : w.state === 'redundant' && no(Error('Update')); w.addEventListener('statechange', f); f(); }); neuDa = true; hear.forEach(f => f()); return 'neu';
  }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches && location.hostname !== 'localhost' || /[?&]anleitung/.test(location.search)) {
    const d = document.createElement('dialog'); d.className = 'home'; d.innerHTML = `<div class="hd"><h2>Als App ablegen</h2></div><div class="d"><img src="icon-180.png" alt="" width="84" height="84"><p>Leg den Kartensammler auf deinen Home-Bildschirm. Dann startet er im Vollbild und ohne Browser.</p><ol><li>Tippe in Safari auf <b>Teilen</b>. Fehlt das Zeichen, tippe zuerst auf die drei Punkte.</li><li>Wähle <b>Zum Home-Bildschirm</b>.</li><li>Lass <b>Als Web-App öffnen</b> an und tippe auf <b>Hinzufügen</b>.</li></ol><p class="soft">Trag deine Karten erst dort ein. Safari und die App auf dem Home-Bildschirm speichern getrennt.</p><button class="btn">Nur ansehen</button></div>`;
    d.querySelector('button').onclick = () => d.remove(); document.body.append(d); d.showModal(); d.querySelector('button').blur();
  }
  return { tables, texts, idOf, hasId, photos, img, photo, backup, restore, update, due, scan, warm, keep, kept, decks, newDecks, deckCards, power, german, account, fassung: FASSUNG, web, checkApp, onUpdate: f => { hear.push(f); if (neuDa) f(); }, updated: () => neuDa, stand: s => [neu.stand, s].sort().pop() };
})();
