{
const solo = window.Solo ?? null; // eigenständige Fassung ohne Claude, siehe solo.js
const L = Logic, $ = s => document.querySelector(s), main = $('#main'), dlg = $('#dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }), NF = new Intl.NumberFormat('de-DE'), nf = n => NF.format(n);
const eur = v => v == null ? (db ? 'kein Preis' : '…') : EUR.format(v), eurS = v => v == null ? '–' : EUR.format(v);
// Preis einer Ausgabe; „ca.“ heißt geschätzt, weil Cardmarket keinen hat
const preis = (p, f, z = eur) => (L.guess(p, f) ? 'ca. ' : '') + z(L.price(p, f)), preisX = (p, z) => { const f = p.eur == null && (p.eurf != null || p.est == null); return preis(p, f, z); };
const GUESS = '<br><span class="soft">Cardmarket hat dafür gerade keinen Preis. Der Wert ist aus dem US-Preis geschätzt.</span>';
const COLN = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün', M: 'Mehrfarbig', C: 'Farblos' };
const LANGN = { en: 'Englisch', de: 'Deutsch', fr: 'Französisch', it: 'Italienisch', es: 'Spanisch', pt: 'Portugiesisch', ja: 'Japanisch', ko: 'Koreanisch', ru: 'Russisch', zhs: 'Chinesisch (vereinf.)', zht: 'Chinesisch (trad.)' };
const SORT = [['neu', 'Neueste'], ['wert', 'Wert'], ['name', 'Name'], ['set', 'Set'], ['mana', 'Mana']];
const VIEWS = ['sammlung', 'sets', 'scannen', 'decks', 'export'];
const F0 = { q: '', cols: [], type: '', rar: '', set: '', fmt: '', foil: false, dup: false, min: '', sort: 'neu' };
let S = { view: 'sammlung', f: { ...F0 }, list: false, sq: '', review: [], dq: { fmt: 'c', wish: '', miss: true, br: [], money: '15' } };
let db = null, loadPct = 0, loadErr = '', stand = '', texts = null, textsP = null;
let store = null, storeMsg = '', loaded = false, docs = {}, decks = [], entries = [];
let sample = null, imgLimit = 0, assets = null, downloads = null, desktop = null, inst = '';
let busy = null, scanErr = '', deckBusy = null, deckErr = '', shown = 90, res = [], deal = false;
const wide = matchMedia('(min-width:900px)'), touch = matchMedia('(pointer:coarse)').matches;
const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem('ks-' + k); localStorage.setItem('ks-' + k, v); } catch { return null; } };

const save = () => window.claude?.hot?.snapshot?.(() => ({ ...S, review: S.review.map(({ url, blob, geo, ...r }) => r) }));
const IC = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', filt: '<path d="M4 7h16M7 12h10M10 17h4"/>', grid: '<path d="M4 4h6v7H4zM14 4h6v7h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  cam: '<path d="M3 9a2 2 0 0 1 2-2h3l1.5-2.5h5L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.8"/>', img: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01"/>', find: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>' };
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
const tone = c => !c ? 'C' : !c.col ? (/Land/.test(c.type) ? 'L' : 'C') : c.col.length > 1 ? 'M' : c.col;
// Mana-Symbole aus der Mana-Schrift; Unbekanntes bleibt lesbarer Text.
const sym = x => { const k = x.toLowerCase().replace(/\//g, ''); const m = { t: 'tap', q: 'untap', '½': '1-2', '∞': 'infinity' }[k] ?? k; return /^[a-z0-9-]+$/.test(m) ? `<i class="ms ms-${m} ms-cost" role="img" aria-label="${esc(x)}"></i>` : esc(`{${x}}`); };
const mana = s => String(s ?? '').split(/(\{[^}]+\})/).filter(Boolean).map(t => t[0] === '{' ? sym(t.slice(1, -1)) : esc(t)).join('');
const mc = c => c ? `<span class="mc">${mana(c.split(' // ')[0])}</span>` : '';
const pip = c => `<i class="ms ms-${{ M: 'multicolor', C: 'c' }[c] ?? c.toLowerCase()} ms-cost"${c === 'M' ? ' style="background:#d4b254"' : ''} aria-hidden="true"></i>`;
const setSym = (code, rar) => db?.sets.get(code)?.sym ? `<i class="ss ss-${esc(code)} r${rar ?? 'c'}" aria-hidden="true"></i>` : '';
// Kartenbild: echtes Bild, darunter eine beschriftete Ersatzkarte, falls es keins gibt oder das Laden scheitert.
const face = (card, p, o = {}) => { const im = Img.of(card, p);
  return `<span class="card ${tone(card)} ${o.foil ? 'foil' : ''}" ${im ? `data-im="${im.n}"` : ''}${o.n != null ? ` style="--n:${o.n}"` : ''}><span class="fb"><b>${esc((o.de && card?.de || card?.name) ?? o.name ?? '')}</b><small>${esc(card?.type ?? '')}</small></span>${!im && o.src ? `<img alt="" loading="lazy" src="${esc(o.src)}">` : ''}</span>`; };
const setName = c => db?.sets.get(c)?.name ?? c.toUpperCase();
const opts = (o, sel, first) => (first != null ? `<option value="">${first}</option>` : '') + o.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const srcOf = e => !e.a ? '' : solo ? solo.photo(e.a) : '/_blob/' + e.a, nameOf = e => e.l === 'de' && e.card?.de || e.card?.name || e.n;
const cardsN = n => `${nf(n)} ${n === 1 ? 'Karte' : 'Karten'}`;
const dayDE = d => new Date(d.length > 10 ? d : d + 'T12:00').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
function age() { if (!stand) return ''; const d = new Date(stand), n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return `${n <= 0 ? 'heute' : n === 1 ? 'gestern' : dayDE(stand)}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`; }
const stale = () => stand && Date.now() - new Date(stand) > 3 * 864e5;

// ---------- Daten laden ----------
async function loadData() {
  loadErr = ''; loadPct = 0;
  const sizes = { cards: 2.82e6, prints: 2.66e6, sets: 2.5e4, img: 1.2e6 }, got = {}, all = Object.values(sizes).reduce((a, b) => a + b);
  const get = async n => {
    const r = await fetch(`data/${n}.csv`); if (!r.ok) throw Error(n);
    const rd = r.body.getReader(), dec = new TextDecoder(); let t = '', b = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; b += value.length; t += dec.decode(value, { stream: true }); got[n] = b;
      loadPct = Math.min(99, Object.values(got).reduce((a, c) => a + c, 0) / all * 100); const i = $('#lp'); if (i) i.style.width = loadPct + '%'; }
    return t + dec.decode();
  };
  try {
    let [c, p, s, m, im, pk] = await Promise.all([get('cards'), get('prints'), get('sets'), fetch('data/meta.json').then(r => r.json()), solo ? '' : get('img').catch(() => ''), solo ? '' : get('pak').catch(() => '')]);
    if (solo) [c, p, s] = await solo.tables(c, p, s);
    Img.index(im, pk); const neu = await L.buildSoft(c, p, s); db = neu; dbNr++; starsC = null; stand = m[0]?.stand ?? ''; if (solo) { stand = solo.stand(stand); setTimeout(() => solo.due(stand) && refresh(), 1500); }
  } catch (e) { console.error(e); loadErr = 'Die Kartendatenbank konnte nicht geladen werden. Prüfe deine Internetverbindung.'; }
  rebuild(); if (db) loadReview();
}
const getTexts = () => textsP ??= fetch('data/texts.csv').then(r => r.text()).then(t => solo ? solo.texts(t) : t).then(t => texts = t.split('\n').slice(1)).catch(() => { textsP = null; return null; });

function rebuild() {
  entries = [];
  for (const [set, d] of Object.entries(docs)) for (const [key, e] of Object.entries(d.cards ?? {})) {
    if (!(e?.q > 0)) continue;
    const print = db?.byPrint.get(set + '/' + L.normCn(e.c)) ?? null;
    entries.push({ ...e, set, key, print, card: print ? db.cards[print.card] : db ? L.findCard(db, e.n) : null });
  }
  calc = {}; if (db && entries.length) mem('wert', EUR.format(L.totals(entries).eur));
  soonRender();
}
// Einmal je Änderung der Sammlung berechnen und merken
let calc = {}, dbNr = 0; const once = (k, f) => calc[k] ??= f();
let rq = 0; const soonRender = () => { if (document.hidden) return render(); rq ||= requestAnimationFrame(() => { rq = 0; render(); }); };

// Eigenständige Fassung: Preise und neue Karten selbst holen
let fresh = null, freshErr = '', freshTry = false;
const upd = () => { const u = $('#upd'); if (u) u.outerHTML = updBox(); };
const updBox = () => `<div id="upd">${fresh != null ? `<p class="soft">Preise und neue Karten werden geholt</p><div class="prog"><i style="width:${Math.max(3, fresh * 100).toFixed(0)}%"></i></div>` : `${freshErr ? `<div class="note bad"><p>${esc(freshErr)}</p></div>` : '<p class="soft">Beim Öffnen holt die App einmal am Tag neue Karten und die Preise deiner Sammlung.</p>'}<button class="btn" id="b-upd" data-act="update">Jetzt aktualisieren</button>`}</div>`;
async function refresh(force) {
  if (fresh != null || !db || (freshTry && !force)) return; freshTry = true; fresh = 0; freshErr = ''; upd();
  try { for (let i = 0; !loaded && i < 40; i++) await new Promise(r => setTimeout(r, 100));
    const n = await solo.update(db, stand, entries, x => { fresh = x; upd(); }); textsP = texts = null; fresh = null; await loadData(); rebuild(); if (force || n) toast(n ? `${cardsN(n)} neu dabei, Preise aktualisiert` : 'Preise aktualisiert'); }
  catch (e) { console.warn('Aktualisieren', e); fresh = null; freshErr = 'Die Preise konnten gerade nicht geholt werden. Prüf deine Internetverbindung und versuch es noch einmal.'; upd(); }
}

// ---------- Speichern: ein Dokument je Set, Änderungen nur an der betroffenen Karte ----------
const chain = {};
function write(set, cards) {
  const run = async () => {
    if (!store) { docs[set] = { cards: { ...docs[set]?.cards, ...cards } }; rebuild(); return; }
    const ref = store.doc('sets/' + set);
    if (docs[set]) await ref.update({ cards }); else {
      const s = await ref.get();
      if (s.exists) await ref.update({ cards }); else await ref.set({ cards });
    }
  };
  return chain[set] = (chain[set] ?? Promise.resolve()).catch(() => {}).then(run);
}
const failed = e => { console.error(e); toast(e?.code === 'quota_exceeded' ? 'Der Speicher ist voll.' : 'Speichern hat nicht geklappt. Bitte noch einmal versuchen.'); };
const keyOf = (cn, f, l) => `${String(cn).replace(/[^\w★†-]/g, '')}_${f ? 'f' : 'n'}_${l}`;
async function add(items) { // {print,f,l,q,blob}
  const bySet = {}, undo = {};
  for (const x of items) {
    const p = x.print, k = keyOf(p.cn, x.f, x.l), old = docs[p.set]?.cards?.[k];
    const m = bySet[p.set] ??= {}, e = m[k] ??= { ...(old ?? {}), c: p.cn, n: db.cards[p.card].name, f: x.f ? 1 : 0, l: x.l, k: old?.k ?? 'NM', q: old?.q ?? 0, t: Date.now() };
    (undo[p.set] ??= {})[k] = { q: old?.q ?? 0 };
    e.q += x.q;
  }
  await Promise.all(Object.entries(bySet).map(([s, c]) => write(s, c)));
  if (assets) (async () => {
    const done = new Set();
    for (const x of items) {
      const k = keyOf(x.print.cn, x.f, x.l), id = x.print.set + k;
      if (!x.blob || done.has(id) || bySet[x.print.set][k].a) continue;
      done.add(id);
      try { const a = await assets.upload(x.blob); await write(x.print.set, { [k]: { a: a.id } }); } catch (e) { console.warn('Bild', e); break; }
    }
  })();
  return async () => { for (const [s, c] of Object.entries(undo)) await write(s, c); };
}
let tt;
function toast(msg, undo, label = 'Rückgängig') {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  if (undo) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.hidden = true; Promise.resolve(undo()).catch(failed); }; t.append(b); }
  clearTimeout(tt); tt = setTimeout(() => t.hidden = true, label === 'Starten' ? 30000 : undo ? 8000 : 4500);
}

// ---------- Ansichten ----------
let seen = '';
function badge() { // Scan-Knopf: Fortschritt, danach Zahl der Karten, die noch übernommen werden müssen
  const b = $('#nav-scannen'), n = S.review.length; b.querySelector('span').textContent = busy ? busy.pct ? `Scan ${busy.pct} %` : 'Läuft' : 'Scannen'; b.classList.toggle('run', !!busy);
  let i = b.querySelector('em'); if (n && !busy) { i ??= b.appendChild(document.createElement('em')); i.textContent = n; i.setAttribute('aria-label', `${cardsN(n)} noch nicht übernommen`); } else i?.remove();
}
function render() {
  badge(); keepReview();
  document.querySelectorAll('nav [data-v]').forEach(b => b.dataset.v === S.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const act = document.activeElement, id = main.contains(act) ? act.id : '', pos = id && act.selectionStart;
  // Beim Wechsel bleibt die alte Ansicht samt geladener Bilder liegen und ist beim Zurückkommen sofort wieder da
  if (seen !== S.view) { if (seen) pages[seen] = [...main.childNodes]; main.className = 'v-' + S.view + (pages[S.view] ? '' : ' fresh'); main.replaceChildren(...pages[S.view] ?? []); seen = S.view; }
  paint(main, { sammlung: vColl, sets: vSets, scannen: vScan, decks: vDecks, export: vExport }[S.view]());
  more(); stuck();
  if (id && document.activeElement?.id !== id) { const e = document.getElementById(id); e?.focus({ preventScroll: true }); try { if (pos != null) e.setSelectionRange(pos, pos); } catch {} }
  save();
}
const pages = {}, stuck = () => { const b = $('#bar'); if (b) b.classList.toggle('stuck', b.getBoundingClientRect().top <= 1); };
// Setzt neues HTML ein, fasst aber nur an, was sich wirklich geändert hat. Bilder, Rollposition, offene Auswahllisten und Eingaben bleiben so erhalten.
function paint(el, html) { const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); }
const keyN = n => n.nodeType !== 1 ? '' : n.id || (n.dataset.act ? [n.dataset.act, n.dataset.set, n.dataset.key ?? n.dataset.v ?? n.dataset.d ?? n.dataset.i].join('|') : '');
function kids(a, b) {
  const old = new Map(), want = new Set(); for (const n of b.children) { const k = keyN(n); if (k) want.add(k); }
  for (const n of [...a.children]) { const k = keyN(n); if (k) want.has(k) && !old.has(k) ? old.set(k, n) : n.remove(); }
  let cur = a.firstChild;
  for (let n = b.firstChild, nx; n; n = nx) {
    nx = n.nextSibling; const k = keyN(n); let m = k ? old.get(k) : cur && !keyN(cur) ? cur : null; if (k) old.delete(k);
    if (m && (m.nodeName !== n.nodeName || m.dataset?.im !== n.dataset?.im)) { if (m === cur) cur = cur.nextSibling; m.remove(); m = null; }
    if (!m) { a.insertBefore(n, cur); continue; }
    if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur);
    node(m, n);
  }
  while (cur) { const n = cur.nextSibling; cur.remove(); cur = n; }
}
function node(a, b) {
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  if (b.dataset.alt) return; // unverändert, siehe vDecks
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'style' && name !== 'data-s') a.removeAttribute(name);
  if (a.dataset.im) return;
  if (a.nodeName === 'INPUT') { if (a.type === 'checkbox') a.checked = b.checked; else if (a.type !== 'file' && a !== document.activeElement && a.value !== b.value) a.value = b.value; return; }
  if (a.nodeName === 'TEXTAREA') return;
  kids(a, b); if (a.nodeName === 'SELECT' && a.value !== b.value) a.value = b.value;
}
const status = () => (loadErr ? `<div class="note bad"><p>${loadErr}</p><button class="btn" data-act="reload">Noch einmal laden</button></div>` : !db ? `<div class="note"><p>Karten und Preise werden geladen</p><div class="prog"><i id="lp" style="width:${loadPct}%"></i></div></div>` : '') + (storeMsg ? `<div class="note bad"><p>${esc(storeMsg)}</p></div>` : '');
const nFilter = () => { const f = S.f; return [f.type, f.rar, f.set, f.fmt, f.min, f.foil, f.dup, ...f.cols].filter(Boolean).length; };
// Karten für leere Ansichten: die gefragtesten aus dem neuesten erschienenen Set.
let starsC = null;
const stars = n => { if (!db) return []; starsC ??= (() => { const day = new Date().toLocaleDateString('sv');
  for (const s of [...db.sets.values()].filter(s => (s.type === 'expansion' || s.type === 'core') && s.date <= day).sort((a, b) => b.date.localeCompare(a.date))) {
    const used = new Set(), l = s.prints.filter(p => Img.has(p) || !Img.size()).sort((a, b) => (b.eur ?? 0) - (a.eur ?? 0)).filter(p => !used.has(p.card) && used.add(p.card)); if (l.length >= 6) return l.slice(0, 6); }
  return []; })(); return starsC.slice(0, n); };
const wait = n => Array.from({ length: n }, (_, i) => `<span class="card blank" style="--n:${i}"></span>`).join('');
const fan = (l, n) => `<div class="fan n${l.length || n}">${l.length ? l.join('') : wait(n)}</div>`;
const field = (im, extra = '') => `<div class="field" aria-hidden="true">${im ? `<span data-im="${im.n}" data-art="1" ${extra}></span>` : ''}</div>`;
const imE = e => Img.of(e.card, e.print);

function vColl() {
  const t = L.totals(entries), f = S.f;
  if (!loaded && !storeMsg && !entries.length) return `<header class="stage"><div class="field"></div><div class="in"><div class="say"><h1 class="val">${esc(mem('wert') ?? 'Deine Sammlung')}</h1><p>wird geöffnet</p></div>${fan([], 3)}</div></header>`;
  if (!entries.length) { const s = stars(5);
    return `<header class="stage big">${field(s[0] && Img.of(null, s[0]), 'data-tint="root"')}<div class="in"><div class="say"><h1>Pack auf, Foto machen, fertig.</h1><p>Leg deine Karten nebeneinander und fotografiere sie. Die App trägt Set, Nummer und Preis für jede Karte ein.</p><div class="acts"><button class="btn go" id="e-scan" data-act="go" data-v="scannen">Karten scannen</button><button class="btn" id="e-add" data-act="manual">Von Hand suchen</button></div></div>${fan(s.map((p, n) => face(db.cards[p.card], p, { n })), 5)}</div></header><div class="wrap">${status()}${s.length ? `<section class="band"><h2>Neueste Sets</h2><div class="sets">${newSets().slice(0, wide.matches ? 8 : 6).map(x => setRow(x, new Map())).join('')}</div></section>` : ''}</div>`; }
  const top = once('top', () => { const was = new Set(); return db ? L.filter(db, entries, { ...F0, sort: 'wert' }).filter(e => was.size < 5 && !was.has(e.n) && was.add(e.n)) : []; }).slice(0, wide.matches ? 5 : 3), b = top[0];
  return `<header class="stage">${field(b && imE(b), 'data-tint="root"')}<div class="in"><div class="say"><h1 class="val" id="val">${db ? eur(t.eur) : esc(mem('wert') ?? '…')}</h1><p>${cardsN(t.n)}, ${nf(new Set(entries.map(e => e.card?.i ?? e.n)).size)} verschiedene. Preise von Cardmarket</p></div>
   ${fan(top.map((e, n) => tile(e, n, 'lead')), 3)}</div></header>
  <div class="wrap">${status()}<div class="bar" id="bar"><div class="row nw"><input type="search" id="q" enterkeyhint="search" placeholder="Karte, Typ oder Set suchen" aria-label="Sammlung durchsuchen" value="${esc(f.q)}"><button class="btn sq" id="b-more" data-act="filters" aria-label="Filter und Sortierung">${ic('filt')}<span class="txt-w">Filter</span><span id="nf">${nFilter() || ''}</span></button><button class="btn sq" id="v-l" data-act="mode" data-v="${S.list ? '' : 1}" aria-label="${S.list ? 'Als Bilder zeigen' : 'Als Liste zeigen'}">${ic(S.list ? 'grid' : 'list')}</button></div>
  <div class="quick"><div class="cols" role="group" aria-label="Farben">${Object.keys(COLN).map(c => `<button id="k-c${c}" data-act="col" data-v="${c}" aria-pressed="${f.cols.includes(c)}" aria-label="${COLN[c]}" title="${COLN[c]}">${pip(c)}</button>`).join('')}</div><label class="sort"><span class="vh">Sortieren</span><select id="k-sort" data-f="sort">${opts(SORT, f.sort)}</select></label></div></div>
  <div id="res">${results()}</div></div>`;
}
function filters(p) { const f = S.f; return `
  <label class="f">Sortieren<select id="${p}-sort" data-f="sort">${opts(SORT, f.sort)}</select></label>
  <div class="cols" role="group" aria-label="Farben">${Object.keys(COLN).map(c => `<button id="${p}-c${c}" data-act="col" data-v="${c}" aria-pressed="${f.cols.includes(c)}" aria-label="${COLN[c]}">${pip(c)}</button>`).join('')}</div>
  <div class="pair"><label class="f">Typ<select id="${p}-type" data-f="type">${opts(L.TYPES, f.type, 'Alle')}</select></label><label class="f">Seltenheit<select id="${p}-rar" data-f="rar">${opts(Object.entries(L.RAR), f.rar, 'Alle')}</select></label></div>
  <label class="f">Set<select id="${p}-set" data-f="set">${opts([...new Set([...entries.map(e => e.set), ...(f.set ? [f.set] : [])])].map(s => [s, setName(s)]).sort((a, b) => a[1].localeCompare(b[1])), f.set, 'Alle')}</select></label>
  <div class="pair"><label class="f">Spielbar in<select id="${p}-fmt" data-f="fmt">${opts(Object.entries(L.FORMATS), f.fmt, 'Egal')}</select></label><label class="f">Ab Preis (€)<input type="number" min="0" step="0.5" inputmode="decimal" id="${p}-min" data-f="min" value="${esc(f.min)}"></label></div>
  <div class="pair"><button class="btn" id="${p}-foil" data-act="tog" data-v="foil" aria-pressed="${f.foil}">Nur Foils</button><button class="btn" id="${p}-dup" data-act="tog" data-v="dup" aria-pressed="${f.dup}">Doppelte</button></div>
  ${nFilter() ? `<button class="btn" id="${p}-clr" data-act="clear">Alle Filter löschen</button>` : ''}`; }
const tile = (e, n, cls = '') => { const pr = L.price(e.print, e.f); return `<button class="pocket ${cls}" ${cls ? `style="--n:${n}"` : ''} data-act="open" data-set="${esc(e.set)}" data-key="${esc(e.key)}" aria-label="${esc(nameOf(e))}, ${eur(pr)}${e.q > 1 ? `, ${e.q} Stück` : ''}">${face(e.card, e.print ?? { set: e.set, cn: e.c }, { foil: e.f, src: srcOf(e), name: e.n, de: e.l === 'de' })}<span class="cap"><b>${eurS(pr)}</b>${e.q > 1 ? `<span class="q">${e.q}×</span>` : ''}</span></button>`; };
function results() {
  res = L.filter(db, entries, S.f); const t = L.totals(res), part = res.length !== entries.length, l = res.slice(0, shown); let last = '';
  const cut = e => S.f.sort === 'set' && e.set !== last ? (last = e.set, `<h2 class="cut">${setSym(e.set)} ${esc(setName(e.set))}</h2>`) : '';
  return `${part ? `<div class="hits"><span>${cardsN(t.n)} für ${eur(db ? t.eur : null)}</span><button class="txt-b" id="t-clr" data-act="clear">Alle zeigen</button></div>` : ''}
  ${!res.length ? '<p class="none">Keine Karte passt zu deiner Suche.</p>' : S.list
    ? `<div class="lst">${l.map(e => `<button class="li" data-act="open" data-set="${esc(e.set)}" data-key="${esc(e.key)}">${face(e.card, e.print, { foil: e.f, src: srcOf(e), name: e.n })}<span><span class="t">${esc(nameOf(e))}</span><small>${setSym(e.set, e.print?.rar)} ${esc(setName(e.set))} ${esc(e.c)}${e.f ? ', Foil' : ''}</small></span><b>${preis(e.print, e.f, eurS)}${e.q > 1 ? `<br><span class="q">${e.q}×</span>` : ''}</b></button>`).join('')}</div>`
    : `<div class="wall">${l.map((e, i) => cut(e) + tile(e, i)).join('')}</div>`}${res.length > shown ? `<button class="btn wide" id="b-page" data-act="page">Weitere Karten zeigen</button>` : ''}`;
}
// Beim Scrollen kommen weitere Karten von selbst dazu.
const pageIO = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { shown += 90; showRes(); } }, { rootMargin: '900px' });
const more = () => { pageIO.disconnect(); const b = $('#b-page'); if (b) pageIO.observe(b); };
const showRes = () => { const r = $('#res'); if (!r) return; paint(r, results()); const n = $('#nf'); if (n) n.textContent = nFilter() || ''; more(); save(); };

const ownedBySet = () => once('sets', ownedSets);
function ownedSets() { const m = new Map(); for (const e of entries) { if (!m.has(e.set)) m.set(e.set, new Set()); m.get(e.set).add(L.normCn(e.c)); } return m; }
const newSets = () => { const day = new Date().toLocaleDateString('sv'); return [...db.sets.values()].filter(s => L.MAIN.has(s.type) && s.date <= day).sort((a, b) => b.date.localeCompare(a.date)); };
const leadOf = s => s.lead ??= s.prints.reduce((m, p) => Img.has(p) && (!m || (p.eur ?? p.eurf ?? 0) > (m.eur ?? m.eurf ?? 0)) ? p : m, null) ?? s.prints[0];
function vSets() {
  const head = '<div class="wrap"><h1 class="ttl">Sets</h1>' + status();
  if (!db) return head + '</div>';
  return `${head}<input type="search" id="sq" placeholder="Set oder Kürzel suchen" aria-label="Sets durchsuchen" value="${esc(S.sq)}"><div id="sres">${setList()}</div></div>`;
}
const setRow = (s, own) => { const h = own.get(s.code)?.size ?? 0, n = s.prints.length, today = new Date().toLocaleDateString('sv'), p = leadOf(s), im = p && Img.of(db.cards[p.card], p);
    return `<button class="set" data-act="set" data-v="${esc(s.code)}"><span class="pic">${im ? `<span data-im="${im.n}" data-art="1"></span>` : setSym(s.code)}</span><span class="nm">${setSym(s.code) || `<small class="code">${esc(s.code.toUpperCase())}</small>`}<span><b>${esc(s.name)}</b><small>${s.date > today ? `ab ${dayDE(s.date)}, ${cardsN(n)} bekannt` : h ? `${nf(h)} von ${nf(n)} Karten` : `${s.date.slice(0, 4)}, ${cardsN(n)}`}</small></span></span>${h ? `<span class="prog"><i style="width:${Math.max(2, h / n * 100)}%"></i></span>` : ''}</button>`; };
function setList() {
  const own = ownedBySet(), q = L.norm(S.sq), today = new Date().toLocaleDateString('sv'), all = [...db.sets.values()].sort((a, b) => b.date.localeCompare(a.date));
  const row = s => setRow(s, own);
  const sec = (t, l) => l.length ? `<section class="band"><h2>${t}</h2><div class="sets">${l.map(row).join('')}</div></section>` : '';
  if (q) { const l = all.filter(s => L.norm(s.name).includes(q) || s.code.includes(q)).slice(0, 60); return sec('Gefunden', l) || '<p class="none">Kein Set gefunden.</p>'; }
  const main = all.filter(s => L.MAIN.has(s.type));
  return sec('In deiner Sammlung', all.filter(s => own.has(s.code))) + sec('Neueste Sets', main.filter(s => s.date <= today && !own.has(s.code)).slice(0, 24)) + sec('Kommt bald', main.filter(s => s.date > today).reverse());
}

function vScan() {
  const R = S.review.map((r, i) => ({ r, i })), on = S.review.filter(r => r.on && r.pi != null), sum = db ? on.reduce((a, r) => a + (L.price(db.prints[r.pi], r.f) ?? 0) * r.q, 0) : 0;
  const bad = R.filter(x => x.r.on && x.r.why || x.r.pi == null), good = R.filter(x => !bad.includes(x)), ok = db && imgLimit, best = db && on.length > 1 ? on.reduce((a, r) => (L.price(db.prints[r.pi], r.f) ?? 0) > (L.price(db.prints[a.pi], a.f) ?? 0) ? r : a) : null;
  const btns = `${touch ? `<button class="btn ${R.length ? '' : 'go'}" id="b-cam" data-act="cam" ${ok ? '' : 'disabled'}>Foto aufnehmen</button>` : ''}<button class="btn ${R.length || touch ? '' : 'go'}" id="b-shoot" data-act="shoot" ${ok ? '' : 'disabled'}>${touch ? 'Aus Fotos wählen' : 'Foto wählen'}</button><button class="btn" id="b-man" data-act="manual" ${db ? '' : 'disabled'}>Von Hand suchen</button>${solo ? `<button class="btn" id="b-kauf" data-act="bought" ${db ? '' : 'disabled'}>Gekauftes Deck eintragen</button>` : ''}`;
  const live = busy && solo ? `<div class="wrap scanning ${R.length ? 'small' : ''}"><h1 class="ttl">${esc(busy.msg)}</h1><div class="shot ${busy.url ? '' : 'blank'}">${busy.url ? `<img alt="Dein Foto" src="${esc(busy.url)}">` : ''}<i></i></div><p id="b-note">${esc(busy.note || 'Foto wird vorbereitet')}</p><p class="soft">Du kannst solange überall in der App weitermachen. Lass sie nur geöffnet.${busy.todo ? ` ${busy.todo === 1 ? 'Ein weiteres Foto wartet' : `${busy.todo} weitere Fotos warten`}.` : ''}</p><div class="acts"><button class="btn" id="b-more" data-act="shoot">Weitere Fotos dazu</button><button class="btn" id="b-stop" data-act="stop">Abbrechen</button></div></div>` : '';
  if (live && !R.length) return live;
  if (busy && !solo) return `<div class="wrap scanning"><h1 class="ttl">${esc(busy.msg)}</h1><div class="shot ${busy.url ? '' : 'blank'}">${busy.url ? `<img alt="Dein Foto" src="${esc(busy.url)}">` : ''}<i></i></div><p id="b-note">Bei vielen Karten dauert es ein bis zwei Minuten.</p><button class="btn" id="b-stop" data-act="stop">Abbrechen</button></div>`;
  if (!R.length) { const s = stars(6); return `<div class="wrap scan0"><div class="say"><h1 class="ttl">Karten scannen</h1><p>Leg bis zu 15 Karten nebeneinander, ${solo ? 'mit etwas Abstand und am besten auf einem einfarbigen Untergrund. Vermeide spiegelndes Licht.' : 'ohne dass sie sich überdecken. Name und untere Kante sollen gut lesbar sein.'}</p>${status()}${scanErr ? `<div class="note bad"><p>${esc(scanErr)}</p></div>` : ''}<div class="acts">${btns}</div>${sampleNote()}</div><div class="table" id="drop" aria-hidden="true"><div>${s.length ? s.map(p => face(db.cards[p.card], p)).join('') : wait(6)}</div></div></div>`; }
  let n = 0; const rows = l => `<div class="pull">${l.map(x => rev(x.r, x.i, n++)).join('')}</div>`;
  const html = `${live}<div class="wrap">${live ? '<h2>Schon erkannt</h2>' : '<h1 class="ttl">Deine Ziehung</h1>'}${status()}${scanErr ? `<div class="note bad"><p>${esc(scanErr)}</p></div>` : ''}
  ${db ? `${best ? `<p class="lede">Beste Karte: <b>${esc(db.cards[db.prints[best.pi].card].name)}</b> für ${preis(db.prints[best.pi], best.f)}</p>` : ''}<div class="${deal ? 'deal' : ''}">${bad.length ? `<section class="band"><h2>Bitte prüfen</h2>${rows(bad)}</section>` : ''}${good.length ? `<section class="band">${bad.length ? '<h2>Erkannt</h2>' : ''}${rows(good)}</section>` : ''}</div>${live ? '' : `<section class="band"><h2>Noch mehr Karten?</h2><div class="acts">${btns}</div></section>`}</div>
  <div class="dock"><span><b>${eur(sum)}</b><small>${cardsN(on.reduce((a, r) => a + r.q, 0))}</small></span><button class="btn bad" id="b-disc" data-act="discard">Verwerfen</button><button class="btn go" id="b-take" data-act="take" ${on.length && (loaded || !store) ? '' : 'disabled'}>Übernehmen</button></div>` : '</div>'}`;
  deal = false; return html;
}
let sampleState = 'wait';
const sampleNote = () => sampleState === 'none' ? '<div class="note bad"><p>Die Fotoerkennung ist hier nicht verfügbar. Öffne die App in Claude, wo du angemeldet bist.</p></div>' : sampleState === 'wait' ? '<p class="soft">Fotoerkennung wird vorbereitet</p>' : '';
function rev(r, i, n) {
  const p = r.pi != null ? db.prints[r.pi] : null, c = p && db.cards[p.card];
  return `<button class="got ${r.on || r.pi == null ? '' : 'off'}" style="--n:${n}" id="rv${i}" data-act="redit" data-i="${i}"><span class="flip">${face(c, p, { foil: r.f, src: r.url, name: r.n || r.p || 'Unbekannt' })}</span><span class="t">${esc(c?.name ?? (r.n || r.p || 'Unbekannte Karte'))}</span><small>${p ? `${setSym(p.set, p.rar)} ${esc(p.set.toUpperCase())} ${esc(p.cn)}${r.f ? ', Foil' : ''}` : ''}</small>${r.on && r.why || !p ? `<small class="no">${esc(r.why || 'Nicht gefunden')}</small>` : r.on ? '' : '<small>wird weggelassen</small>'}<b>${p ? preis(p, r.f, eurS) : ''}${r.q > 1 ? ` <span class="q">${r.q}×</span>` : ''}</b></button>`;
}

function vDecks() {
  const head = '<div class="wrap"><h1 class="ttl">Was kann ich bauen?</h1>' + status();
  const buy = solo ? '<button class="btn" id="d-buy" data-act="bought">Gekauftes Deck eintragen</button>' : '';
  if (!db) return head + '</div>';
  if (!entries.length && !solo) return `${head}<p class="lede">Sobald Karten in deiner Sammlung sind, findest du hier Decks, die du damit bauen kannst.</p><div class="acts"><button class="btn go" data-act="go" data-v="scannen">Karten scannen</button>${buy}</div></div>`;
  const cmd = once('cmd', () => L.commanders(entries).slice(0, 8)), owned = once('own', () => L.ownedByCard(entries));
  return `${head}<div class="ask"><label class="f">Format<select id="d-fmt" data-d="fmt">${opts([...Object.entries(L.FORMATS), ['x', 'Freies Spiel, 60 Karten']], S.dq.fmt)}</select></label><label class="f grow">Wunsch (freiwillig)<input type="text" id="d-wish" data-d="wish" placeholder="Viele Drachen, höchstens 20 € dazu" value="${esc(S.dq.wish)}"></label>
  ${solo && S.dq.fmt === 'c' ? `<fieldset class="brs"><legend>Welches Bracket?</legend>${[[2, 'Battlecruiser'], [3, 'Clash'], [4, 'High-Power'], [5, 'Unlimited']].map(([n, t]) => `<button class="brb" data-act="br" data-v="${n}" aria-pressed="${S.dq.br.includes(n)}"><b>${n}</b><span>${t}</span></button>`).join('')}<p class="soft">${S.dq.br.length ? 'Du kannst mehrere antippen.' : 'Nichts angetippt heißt: egal.'}</p></fieldset>` : ''}
  <label class="tick"><input type="checkbox" id="d-miss" data-d="miss" ${S.dq.miss ? 'checked' : ''}><span>Auch Decks, für die mir noch Karten fehlen</span></label>
  ${solo && S.dq.miss ? `<label class="f">Für fehlende Karten höchstens<select id="d-money" data-d="money">${opts([['15', '15 €'], ['50', '50 €'], ['100', '100 €'], ['250', '250 €'], ['100000', 'Egal, Hauptsache stark']], S.dq.money)}</select></label>` : ''}
  ${deckBusy ? `<div class="note"><p>${esc(deckBusy.msg)}</p><div class="prog run"><i></i></div><button class="btn" id="d-stop" data-act="dstop">Abbrechen</button></div>` : `<button class="btn go" id="d-go" data-act="suggest" ${sample || solo ? '' : 'disabled'}>Decks vorschlagen</button>${buy}${sampleState === 'none' ? sampleNote() : ''}`}${deckErr ? `<div class="note bad"><p>${esc(deckErr)}</p></div>` : ''}</div>
  ${deckList(owned)}
  ${cmd.length ? `<section class="band"><h2>Deine möglichen Commander</h2><div class="cmds">${cmd.map(x => { const e = entries.find(e => e.card === x.card); return `<div class="cmd">${tile(e, 0)}<div><b>${esc(x.card.name)}</b><small>${x.fit} deiner Karten passen dazu</small><button class="btn" data-act="build" data-v="${esc(x.card.name)}" ${deckBusy || !(sample || solo) ? 'disabled' : ''}>Deck bauen</button></div></div>`; }).join('')}</div></section>` : ''}</div>`;
}
// Ein Deck wird nur neu gebaut, wenn sich daran, an seinen Preisen oder an den eigenen Karten darin etwas geändert hat, und nie alle auf einmal
const built = new Map(), inside = new Map(); let deckT = 0;
function deckList(owned) {
  const t0 = performance.now(); let n = 0, rest = false;
  const h = decks.map(d => {
    const v = [d.id, d.t, d.u, dbNr].join(); let x = inside.get(d.id); if (x?.v !== v) inside.set(d.id, x = { v, l: [...new Set(d.cards.map(c => L.findCard(db, Array.isArray(c) ? c[1] : c.n)?.i))] });
    const sig = v + '|' + !!kraft + x.l.map(i => owned.get(i) ?? 0), e = document.getElementById('dk-' + d.id), old = e && !e.classList.contains('soon');
    if (old && built.get(d.id) === sig) return `<article id="dk-${esc(d.id)}" data-alt="1"></article>`;
    if (n && performance.now() - t0 > 14) { rest = true; return old ? `<article id="dk-${esc(d.id)}" data-alt="1"></article>` : `<article class="deck soon" id="dk-${esc(d.id)}"><div class="field"></div><div class="dh"><h2>${esc(d.name)}</h2><p>wird geladen</p></div></article>`; }
    n++; built.set(d.id, sig); return vDeck(d, owned);
  }).join('');
  clearTimeout(deckT); if (rest) deckT = setTimeout(() => S.view === 'decks' && render(), 30); return h;
}
const open = new Set();
// Bracket und Stärke; die Tabellen dafür werden erst beim ersten Deck geladen
let kraft = null, kraftP = null; const planOf = new Map();
const planBtn = id => solo ? `<div class="acts"><button class="btn go" data-act="plan" data-v="${esc(id)}">Kombos und Spielanleitung</button></div>` : '';
function vPower(cards, cmd, cdh, id) {
  if (!solo) return ''; planOf.set(id, { cards, cmd, cdh }); const box = h => `<section class="power" id="pw-${esc(id)}">${h}</section>`;
  if (!kraft) { kraftP ??= solo.power().then(k => kraft = k).finally(() => kraftP = null); kraftP.then(() => { const e = document.getElementById('pw-' + id); if (e) e.outerHTML = vPower(cards, cmd, cdh, id); }).catch(() => { const e = document.getElementById('pw-' + id); if (e) e.innerHTML = '<p class="soft">Die Stärke konnte gerade nicht berechnet werden.</p>'; }); return box('<p class="soft">Stärke wird berechnet</p>'); }
  const a = kraft.analyse(cards, cmd, cdh), dec = v => v.toFixed(1).replace('.', ',');
  return box(`${cdh ? `<div class="bk"><b class="bn">${a.bracket}</b><div><h3>Bracket ${a.bracket}: ${a.name}</h3><p>${a.bracket === 5 ? 'Alles ist erlaubt, hier spielen die stärksten Decks.' : `In dieser Stufe rechnet man mit etwa ${a.turns} Zügen, bis jemand verliert.`}</p></div></div><ol class="lad" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<li class="${i <= a.bracket ? 'on' : ''}"></li>`).join('')}</ol>
  <ul class="why">${a.why.map(([t, s]) => `<li><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}</li>`).join('')}</ul>${a.without ? `<p>Ohne ${a.n.k.length > 1 ? 'diese Combos' : 'diese Combo'} wäre es Bracket ${a.without}.</p>` : ''}` : '<h3>Wie stark ist das Deck?</h3>'}
  <p class="pct"><b>Stärker als etwa ${a.pct} %</b> der ${a.of} fertigen ${cdh ? 'Commander-Decks' : '60-Karten-Decks'}</p>
  <details data-deck="pw-${esc(id)}" ${open.has('pw-' + id) ? 'open' : ''}><summary>Genauer ansehen</summary><dl>${a.parts.map(p => `<div><dt>${p.t}</dt><dd>${p.v} Karten, ${p.say}</dd><i class="prog"><i style="width:${Math.min(100, p.v / p.max * 100).toFixed(0)}%"></i></i><small>Üblich sind ${p.mid}</small></div>`).join('')}<div><dt>Durchschnittliche Kosten</dt><dd>${dec(a.cost.v)} Mana, ${a.cost.say}</dd><small>Üblich sind ${dec(a.cost.mid)}</small></div><div><dt>Länder</dt><dd>${a.land.v}, ${a.land.say}</dd><small>Üblich sind ${a.land.mid}</small></div></dl>
  ${a.tips.length ? `<p><b>Das hilft am meisten:</b> ${esc(a.tips.slice(0, 3).join('; '))}.</p>` : ''}<p class="soft fine">${cdh ? 'Das Bracket folgt den offiziellen Regeln vom 14. Dezember 2026, geprüft anhand der Karten. Bracket 1 ist für reine Spaß- und Themendecks, das entscheidet ihr am Tisch. ' : ''}Der Vergleich ist eine Schätzung aus Kartenaufgaben, Kosten und Beliebtheit. Wie gut die Karten zusammenspielen, erkennt er nicht.${cdh ? ' Combos: Commander Spellbook.' : ''}</p></details>`);
}
// Spielanleitung: Inhalt kommt aus spiel.js, deutsche Kartentexte lädt sie nach, wenn Netz da ist
let planBack = null;
async function planSheet(id, top = 0) {
  const src = planOf.get(id); if (!src) return; const d = decks.find(x => x.id === id), name = d?.name ?? (id.startsWith('kauf') ? bought?.d.name : '') ?? 'Deck';
  if (id.startsWith('kauf')) planBack = () => boughtDeck(+id.slice(4)); else planBack = null;
  const o = { back: planBack, top }; if (sheet !== 'plan' + id || !dlg.open) show(esc(name), '<p class="soft">Anleitung wird zusammengestellt</p><div class="prog run"><i></i></div>', 'plan' + id, o);
  try {
    const [k] = await Promise.all([kraft ?? solo.power(), getTexts()]), g = await Spiel.guide({ ...src, texts, kraft: k, db }); if (sheet !== 'plan' + id) return;
    const pk = (c, sub = '') => `<button class="pocket" data-act="peek" data-v="${c.prints[0].i}" aria-label="${esc(c.name)}">${face(c, null)}<span class="cap">${sub}</span></button>`, strip = l => `<div class="strip" tabindex="0">${l.map(c => pk(c)).join('')}</div>`;
    const byName = n => L.findCard(db, n), say = (s, cs) => mana(s).replace(/@(\d)/g, (_, i) => `<b>${esc(cs[i - 1]?.split(' // ')[0] ?? '')}</b>`), step = (s, cs) => s[0] === '~' ? `<span lang="en">${say(s.slice(1), cs)}</span>` : say(s, cs);
    const combo = x => `<article class="combo"><h4>${esc(x.gain.join(', '))}</h4>${strip(x.cards.map(byName).filter(Boolean))}<p class="names">${x.cards.map((n, i) => `<b>${esc(n)}</b> ${esc(x.zone[i])}${x.miss === n ? ' <em>fehlt noch</em>' : ''}`).join('<br>')}</p>${x.pre.length ? `<p>${x.pre.map(s => step(s, x.cards)).join('<br>')}</p>` : ''}<ol>${x.steps.map(s => `<li>${step(s, x.cards)}</li>`).join('')}</ol></article>`;
    show(esc(name), `<div class="plan"><section><h3>So gewinnst du</h3>${g.win.map(s => `<p>${esc(s)}</p>`).join('')}${g.finish.length ? strip(g.finish) : ''}</section>
    ${g.lead.length ? `<section><h3>${g.lead.length > 1 ? 'Deine Commander' : 'Dein Commander'}</h3>${g.lead.map(x => `<p><b>${esc(x.card.name)}</b> ${mana(x.card.mana)}</p><div class="rules" data-de="${x.card.i}">${mana(rules(x.card.i))}</div><p>${esc(x.tip)}</p>`).join('')}</section>` : ''}
    <section><h3>Alle Kombos</h3>${g.combos.length ? `<p>${g.combos.length === 1 ? 'Eine Kombo steckt' : `${g.combos.length} Kombos stecken`} in diesem Deck. Kombo heißt: Diese Karten zusammen gewinnen das Spiel oder lassen sich endlos wiederholen.</p>${g.combos.slice(0, 12).map(combo).join('')}${g.combos.length > 12 ? `<details><summary>${g.combos.length - 12} weitere Kombos</summary>${g.combos.slice(12, 60).map(combo).join('')}</details>` : ''}` : '<p>In diesem Deck steckt keine bekannte Endlos-Kombo aus zwei oder drei Karten. Es gewinnt über das Zusammenspiel unten.</p>'}
    ${g.near.length ? `<details><summary>Mit einer Karte mehr möglich (${g.near.length})</summary>${g.near.map(combo).join('')}</details>` : ''}${[...g.combos, ...g.near].some(x => x.steps.some(s => s[0] === '~')) ? '<p class="soft fine">Einzelne Schritte gibt es bisher nur auf Englisch.</p>' : ''}</section>
    ${g.syn.length ? `<section><h3>Was gut zusammen wirkt</h3>${g.syn.map(s => `<h4>${esc(s.t)}</h4><p>${esc(s.a)}</p>${strip(s.make)}<p>${esc(s.b)}</p>${strip(s.use)}`).join('')}</section>` : ''}
    <section><h3>Deine Starthand</h3>${g.hand.map(s => `<p>${esc(s)}</p>`).join('')}</section>
    <section><h3>So läuft das Spiel</h3>${g.turns.map(t => `<h4>${esc(t.t)}</h4><p>${esc(t.s)}</p>${t.cards.length ? strip(t.cards) : ''}`).join('')}</section>
    ${g.watch.length ? `<section><h3>Worauf du achten musst</h3><ul>${g.watch.map(s => `<li>${esc(s)}</li>`).join('')}</ul></section>` : ''}
    <p class="soft fine">Die Anleitung entsteht automatisch aus den Kartentexten. Kombos: Commander Spellbook.</p></div>`, 'plan' + id, o);
    for (const x of g.lead) solo.german(x.card).then(t => { const e = t && dlg.querySelector(`[data-de="${x.card.i}"]`); if (e) e.innerHTML = mana(t); }).catch(() => {});
  } catch (e) { console.error(e); if (sheet === 'plan' + id) show(esc(name), '<div class="note bad"><p>Die Anleitung konnte nicht geladen werden. Prüf deine Internetverbindung und öffne sie noch einmal.</p></div>', 'plan' + id, o); }
}
function vDeck(d, owned) {
  const k = L.checkDeck(db, d, owned), pct = k.size ? Math.round(k.have / k.size * 100) : 0, miss = k.size - k.have, main = k.list.filter(x => !x.basic);
  const top = main.find(x => x.cmd) ?? [...main].sort((a, b) => (b.each ?? 0) - (a.each ?? 0))[0], im = top && Img.of(top.card, null);
  return `<article class="deck" id="dk-${esc(d.id)}">${field(im, 'data-tint=".deck"')}<div class="dh"><h2>${esc(d.name)}</h2><p>${esc(L.FORMATS[d.format] ?? 'Freies Spiel')}, ${k.size} Karten</p></div>
  <div class="strip" tabindex="0" aria-label="Karten im Deck">${[...main].sort((a, b) => !!b.cmd - !!a.cmd || a.card.cmc - b.card.cmc).map(x => `<button class="pocket ${x.own ? '' : 'miss'}" data-act="peek" data-v="${x.card.prints[0].i}" aria-label="${x.qty} ${esc(x.card.name)}${x.miss ? `, ${x.miss} fehlen` : ''}">${face(x.card, null)}<span class="cap"><b>${x.qty}×</b>${x.miss ? `<span>${eurS(x.each)}</span>` : ''}</span></button>`).join('')}</div>
  <div class="db"><div class="prog"><i style="width:${pct}%"></i></div><p><b>${miss ? `${k.have} von ${k.size} vorhanden. Es ${miss === 1 ? 'fehlt 1' : `fehlen ${miss}`} für etwa ${eur(k.cost)}${k.noPrice ? ` (${k.noPrice} ohne Preis)` : ''}` : 'Du hast alle Karten'}</b></p><p>${esc(d.plan)}</p>
  ${vPower(k.list.map(x => [x.card, x.qty]), k.list.filter(x => x.cmd).map(x => x.card), d.format === 'c', d.id)}
  ${planBtn(d.id)}
  ${k.issues.length ? `<div class="note bad"><p>${esc(k.issues.slice(0, 6).join('. '))}${k.issues.length > 6 ? ` und ${k.issues.length - 6} weitere Punkte` : ''}.</p></div>` : ''}
  <details data-deck="${esc(d.id)}" ${open.has(d.id) ? 'open' : ''}><summary>Kartenliste ansehen</summary><ul>${k.list.map(x => `<li class="${x.miss ? 'miss' : ''}"><b>${x.qty}</b><span>${esc(x.card.name)}${x.cmd ? ' (Commander)' : ''}</span><span>${x.miss ? `${x.miss} ${x.miss > 1 ? 'fehlen' : 'fehlt'}, ${eur(x.each)}` : x.basic ? 'Standardland' : 'vorhanden'}</span></li>`).join('')}</ul></details>
  <div class="acts"><button class="btn" data-act="dcopy" data-v="${esc(d.id)}">Liste kopieren</button><button class="btn" data-act="dbuy" data-v="${esc(d.id)}" ${miss ? '' : 'disabled'}>Fehlende kaufen</button><button class="btn bad" data-act="ddel" data-v="${esc(d.id)}">Löschen</button></div></div></article>`;
}

// Konto: Anmelden, damit die Sammlung auf allen Geräten gleich ist
const kontoSay = () => { const k = solo.account; return k.state === 'läuft' ? 'Wird abgeglichen' : k.state === 'netz' ? `Keine Verbindung.${k.open ? ' Neue Änderungen werden später abgeglichen.' : ''}` : k.state === 'abgelaufen' ? 'Deine Anmeldung ist abgelaufen. Melde dich ab und wieder an.' : k.state === 'fehler' ? 'Der Abgleich hat nicht geklappt. Die App versucht es weiter.' : k.ok ? `Abgeglichen um ${new Date(k.ok).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : 'Wird gleich abgeglichen'; };
const kontoBand = () => { const k = solo?.account; if (!k) return ''; return `<section class="band" id="konto"><h2>Konto</h2>${k.me ? `<p>Angemeldet als <b>${esc(k.me.mail)}</b></p><p class="soft" id="k-st" role="status">${esc(kontoSay())}</p><div class="acts"><button class="btn go" id="b-sync" data-act="ksync">Jetzt abgleichen</button><button class="btn" data-act="kout">Abmelden</button><button class="btn bad" data-act="kdel">Konto löschen</button></div>` : `<p>Mit einem Konto siehst du deine Karten auf allen deinen Geräten, und jeder hat seine eigene Sammlung.</p><div class="acts"><button class="btn go" id="b-konto" data-act="konto" data-v="neu">Konto erstellen</button><button class="btn" id="b-login" data-act="konto">Anmelden</button></div>`}</section>`; };
async function kontoSheet(neu, mail = '') {
  const n = await solo.account.loose().catch(() => 0);
  show(neu ? 'Konto erstellen' : 'Anmelden', `<form id="k-form" class="stack" data-neu="${neu ? 1 : ''}" novalidate><label class="f">E-Mail-Adresse<input type="email" id="k-mail" name="email" autocomplete="username" inputmode="email" autocapitalize="off" value="${esc(mail)}" required></label><label class="f">Passwort<input type="password" id="k-pw" name="password" autocomplete="${neu ? 'new-password' : 'current-password'}" required></label>${neu ? '<p class="soft">Mindestens 6 Zeichen. Nimm eins, das du sonst nirgends benutzt.</p>' : ''}
  ${n ? `<label class="tick"><input type="checkbox" id="k-mit" ${neu ? 'checked' : ''}><span>Die ${cardsN(n)} auf diesem Gerät in ${neu ? 'das Konto' : 'mein Konto'} übernehmen</span></label>` : ''}<div id="k-err" role="alert"></div><button class="btn go" id="k-go" type="submit">${neu ? 'Konto erstellen' : 'Anmelden'}</button>
  <div class="acts"><button class="btn" type="button" data-act="konto" data-v="${neu ? '' : 'neu'}">${neu ? 'Ich habe schon ein Konto' : 'Neues Konto erstellen'}</button>${neu ? '' : '<button class="btn" type="button" data-act="kpw">Passwort vergessen</button>'}</div><p class="soft fine">Gespeichert werden deine E-Mail-Adresse, deine Kartenliste und deine Decks bei Google Firebase. Fotos deiner Karten bleiben auf dem Gerät.</p></form>`, 'konto');
}
const kontoErr = (t, ok) => { const e = $('#k-err'); if (e) e.innerHTML = t ? `<div class="note ${ok ? '' : 'bad'}"><p>${esc(t)}</p></div>` : ''; };
async function kontoGo() {
  const f = $('#k-form'), b = $('#k-go'), neu = !!f.dataset.neu, was = b.textContent; if (b.disabled) return; kontoErr(''); if (!$('#k-mail').value.trim()) return kontoErr('Gib deine E-Mail-Adresse ein.'); if (!$('#k-pw').value) return kontoErr('Gib ein Passwort ein.');
  b.disabled = true; b.textContent = neu ? 'Konto wird erstellt' : 'Wird angemeldet';
  try { if (f.dataset.del) { await solo.account.remove($('#k-pw').value); } else await solo.account.login($('#k-mail').value, $('#k-pw').value, neu, !!$('#k-mit')?.checked); location.hash = f.dataset.del ? 'export' : 'sammlung'; location.reload(); }
  catch (e) { console.warn('Konto', e.code, e.msg ?? ''); kontoErr(solo.account.say(e)); b.disabled = false; b.textContent = was; }
}
function vExport() {
  const r = db ? L.filter(db, entries, S.f) : [], part = r.length !== entries.length;
  return `<div class="wrap slim"><h1 class="ttl">Export</h1>${status()}${!db ? '' : entries.length ? `<p class="lede">${cardsN(L.totals(entries).n)} für ${eur(L.totals(entries).eur)}</p>${part ? `<label class="tick"><input type="checkbox" id="x-part"><span>Nur die ${nf(r.length)} gerade gefilterten Einträge</span></label>` : ''}<div>${[['excel', 'Tabelle für Excel', 'Alle Infos mit Preisen'], ['import', 'Moxfield und Archidekt', 'Datei zum Hochladen'], ['text', 'Einfache Liste', 'Eine Karte pro Zeile']].map(([k, t, s]) => `<div class="out"><div><b>${t}</b><small>${s}</small></div><div class="acts">${downloads ? `<button class="btn go" data-act="xs" data-v="${k}">Speichern</button>` : ''}<button class="btn" data-act="xc" data-v="${k}">Kopieren</button></div></div>`).join('')}</div>` : '<p class="lede">Deine Sammlung ist noch leer. Scanne zuerst ein paar Karten.</p>'}
  ${db ? `<section class="band"><h2>Karten und Preise</h2><p>Stand: <b>${esc(age())}</b>. ${nf(db.prints.length)} Karten aus ${nf(db.sets.size)} Sets, Preise von Cardmarket über Scryfall.${solo ? ' Wo Cardmarket keinen Preis hat, steht ein aus dem US-Preis geschätzter Wert mit „ca.“.' : ''}</p>${solo ? updBox() : stale() ? '<div class="note bad"><p>Die tägliche Aktualisierung hängt. Die Preise können veraltet sein.</p></div>' : '<p class="soft">Preise und neue Sets werden einmal am Tag aktualisiert.</p>'}</section>` : ''}
  ${kontoBand()}
  ${solo ? `<section class="band"><h2>App</h2><p>Fassung vom <b>${esc(solo.fassung)} Uhr</b></p>${solo.web ? `<div class="acts"><button class="btn ${solo.updated() ? 'go' : ''}" id="b-app" data-act="appup">${solo.updated() ? 'Neue Fassung starten' : 'Nach neuer Fassung suchen'}</button></div>` : ''}</section>` : ''}
  ${solo ? `<section class="band"><h2>Sichern und übertragen</h2><p>${solo.account?.me ? 'Deine Sammlung liegt in deinem Konto und auf diesem Gerät. Eine Sicherungsdatei kannst du zusätzlich speichern.' : 'Deine Sammlung liegt nur auf diesem Gerät. Mit der Sicherungsdatei überträgst du sie auf ein anderes.'} Beim Einspielen wird zusammengeführt, bei jeder Karte zählt der neuere Stand. Auch die Excel-Tabelle aus der Claude-Fassung lässt sich einspielen.</p><div class="acts"><button class="btn go" id="b-bak" data-act="backup">Sicherung speichern</button><button class="btn" id="b-res" data-act="restore">Datei einspielen</button></div></section>` : ''}
  ${inst === 'available' ? `<section class="band"><h2>Auf diesem PC</h2><button class="btn go" id="b-inst" data-act="install">Als App installieren</button></section>` : ''}
  <p class="soft fine">Inoffizielle Fan-App, nicht von Wizards of the Coast. Kartenbilder © Wizards of the Coast, bereitgestellt von Scryfall. Symbole: Mana und Keyrune von Andrew Gioia.</p></div>`;
}

// ---------- Dialoge ----------
let cur = null, pickCb = null, sheet = '', back = null;
function show(title, html, kind = '', o = {}) {
  const keep = dlg.open && sheet === kind && kind ? dlg.scrollTop : o.top ?? 0, was = sheet; sheet = kind; back = o.back ?? null;
  dlg.className = o.cls ?? ''; if (!o.tint) { dlg.style.removeProperty('--h'); dlg.style.removeProperty('--c'); }
  const same = dlg.open && was === kind && kind, html1 = `<div class="hd">${back ? `<button data-act="back" aria-label="Zurück">${ic('prev')}</button>` : ''}<h2>${title}</h2><button data-act="close" aria-label="Schließen">${ic('x')}</button></div><div class="d">${html}</div>`; if (same) paint(dlg, html1); else dlg.innerHTML = html1;
  if (!dlg.open) { dlg.showModal(); dlg.querySelector('.hd button').blur(); document.documentElement.classList.add('lock'); } dlg.scrollTop = keep;
}
const calm = matchMedia('(prefers-reduced-motion:reduce)');
// Die angetippte Karte wächst aus der Wand in die Detailansicht.
function grow(btn, fn) {
  const c = btn?.querySelector?.('.card'); if (!c || touch || !document.startViewTransition || calm.matches || dlg.open) return fn(); // am Handy öffnet sich der Bogen direkt, das ist flüssiger
  c.style.viewTransitionName = 'karte';
  const v = document.startViewTransition(() => { c.style.viewTransitionName = ''; fn(); const h = dlg.querySelector('.hero .card'); if (h) h.style.viewTransitionName = 'karte'; });
  v.finished.finally(() => { const h = dlg.querySelector('.hero .card'); if (h) h.style.viewTransitionName = ''; });
}
const filterSheet = () => { show('Filter', `<div class="stack">${filters('s')}<button class="btn go" data-act="close">${cardsN(L.totals(L.filter(db, entries, S.f)).n)} zeigen</button></div>`, 'filter', { cls: 'low' }); };
const find = (s, k) => entries.find(e => e.set === s && e.key === k);
const hero = (c, p, o) => { const im = Img.of(c, p); return `<div class="hw">${field(im, 'data-tint="dialog"')}<div class="hero">${face(c, p, { ...o })}</div>${im && !im.exact ? '<p class="soft alt">Bild einer anderen Ausgabe</p>' : ''}</div>`; };
const rules = i => String(texts?.[i] ?? '').replace(/ ¶ /g, '\n').replace(/^-$/, '');
const facts = (c, tx) => `<div><b class="ty">${esc(c?.type ?? '')}</b> ${mana(c?.mana)}</div>${tx ? `<div class="rules">${mana(tx)}</div>` : ''}<p class="soft">Erlaubt in: ${esc(Object.entries(L.FORMATS).filter(([k]) => c?.legal.includes(k)).map(x => x[1]).join(', ') || 'keinem der großen Formate')}</p>`;
const others = c => c && c.prints.length > 1 ? `<section class="band"><h3>Alle Ausgaben (${c.prints.length})</h3><div class="lst">${c.prints.slice(0, 40).map(x => prRow(x, 'peek')).join('')}</div></section>` : '';
const linkS = (s, n) => `<a class="btn" target="_blank" rel="noopener" href="https://scryfall.com/card/${encodeURIComponent(s)}/${encodeURIComponent(n)}">Bei Scryfall ansehen</a>`;
const needText = (c, again) => { if (c && !texts) getTexts().then(t => { if (t && dlg.open) again(); }); };
function detail(set, key, b = back) {
  const e = find(set, key); if (!e || !db) return dlg.close();
  cur = { set, key }; const c = e.card, p = e.print, tx = c ? rules(c.i) : '', k = 'detail' + set + key;
  needText(c, () => sheet === k && cur?.key === key && detail(set, key));
  show(esc(nameOf(e)), `<div class="info">${hero(c, p, { foil: e.f, src: srcOf(e), name: e.n, de: e.l === 'de' })}<div class="stack">
  <div class="row sp"><span class="price">${preis(p, e.f)}</span><span class="step"><button data-act="eq" data-d="-1" aria-label="weniger">−</button><b>${e.q}</b><button data-act="eq" data-d="1" aria-label="mehr">+</button></span></div>
  <div>${setSym(set, p?.rar)} <b>${esc(setName(set))}</b>, Nr. ${esc(e.c)}, ${L.RAR[p?.rar] ?? ''}<br><span class="soft">Cardmarket: Normal ${eur(p?.eur)}, Foil ${eur(p?.eurf)}</span>${L.guess(p, e.f) ? GUESS : ''}</div>
  ${e.l === 'de' && c?.de && c.de !== c.name ? `<div class="soft">Englisch: ${esc(c.name)}</div>` : ''}${facts(c, tx)}
  <div class="pair"><label class="f">Sprache<select id="e-l" data-e="l">${opts(Object.entries(LANGN), e.l)}</select></label><label class="f">Zustand<select id="e-k" data-e="k">${opts(Object.entries(L.COND), e.k ?? 'NM')}</select></label></div>
  <div class="acts"><button class="btn" data-act="efoil" aria-pressed="${!!e.f}">Foil</button>${linkS(set, e.c)}<button class="btn bad" data-act="edel">Entfernen</button></div></div></div>${others(c)}`, k, { back: b, tint: 1, cls: 'full' });
}
function peek(p, b) { // Karte ansehen, die nicht in der Sammlung sein muss
  const own = entries.find(e => e.print === p); if (own) return detail(own.set, own.key, b);
  const c = db.cards[p.card], tx = rules(c.i), k = 'peek' + p.i; cur = null; needText(c, () => sheet === k && peek(p, back));
  show(esc(c.name), `<div class="info">${hero(c, p, { foil: !p.fin.includes('n') })}<div class="stack"><div class="row sp"><span class="price">${preisX(p)}</span><button class="btn go" data-act="padd" data-v="${p.i}">Hinzufügen</button></div>
  <div>${setSym(p.set, p.rar)} <b>${esc(setName(p.set))}</b>, Nr. ${esc(p.cn)}, ${L.RAR[p.rar] ?? ''}<br><span class="soft">Cardmarket: Normal ${eur(p.eur)}, Foil ${eur(p.eurf)}</span>${p.eur == null && p.eurf == null && preisX(p).startsWith('ca.') ? GUESS : ''}</div>${facts(c, tx)}<div class="acts">${linkS(p.set, p.cn)}</div></div></div>${others(c)}`, k, { back: b, tint: 1, cls: 'full' });
}
const prRow = (p, act) => `<button data-act="${act}" data-v="${p.i}" class="li">${face(db.cards[p.card], p)}<span><span class="t">${esc(setName(p.set))}</span><small>${setSym(p.set, p.rar)} ${esc(p.set.toUpperCase())} ${esc(p.cn)}, ${L.RAR[p.rar] ?? ''}</small></span><b>${preisX(p, eurS)}</b></button>`;
async function move(patch) {
  const e = find(cur.set, cur.key); if (!e) return;
  const f = patch.f ?? e.f, l = patch.l ?? e.l, k = keyOf(e.c, f, l), o = docs[cur.set]?.cards?.[k];
  if (k === cur.key) return;
  const { print, card, set, key, ...raw } = e;
  cur = { set, key: k }; // vor dem Schreiben, weil die Live-Aktualisierung den Dialog neu zeichnet
  await write(set, { [key]: { q: 0 }, [k]: { ...raw, f, l, q: e.q + (o?.q > 0 ? o.q : 0) } });
  if (dlg.open && cur?.key === k) detail(set, k);
}
function revSheet(i) {
  const r = S.review[i], p = r.pi != null ? db.prints[r.pi] : null, c = p && db.cards[p.card], b = `data-i="${i}"`;
  if (!p) return A.rfix({ dataset: { i } });
  show(esc(c.name), `<div class="info">${r.url ? `<div class="hw cmp">${field(Img.of(c, p), 'data-tint="dialog"')}<figure><img alt="Ausschnitt aus deinem Foto" src="${esc(r.url)}"><figcaption>Dein Foto</figcaption></figure><figure>${face(c, p, { foil: r.f })}<figcaption>Erkannt</figcaption></figure></div>` : hero(c, p, { foil: r.f })}<div class="stack">${r.why ? `<div class="note bad"><p>${esc(r.why)}. Vergleiche Kürzel und Nummer unten links auf deiner Karte.</p></div>` : ''}
  <div class="row sp"><span>${setSym(p.set, p.rar)} <b>${esc(setName(p.set))}</b><br>${esc(p.set.toUpperCase())} ${esc(p.cn)}, ${preis(p, r.f)}</span><span class="step"><button ${b} data-act="rq" data-d="-1" aria-label="weniger">−</button><b>${r.q}</b><button ${b} data-act="rq" data-d="1" aria-label="mehr">+</button></span></div>
  <div class="pair"><button class="btn end" ${b} data-act="rfoil" aria-pressed="${!!r.f}">Foil</button><label class="f">Sprache<select ${b} id="r-l" data-r="l">${opts(Object.entries(LANGN), r.l)}</select></label></div>
  <button class="btn go" ${b} data-act="rok">Passt so</button>${c.prints.length > 1 ? `<button class="btn" ${b} data-act="rprint">Andere Ausgabe wählen</button>` : ''}<button class="btn" ${b} data-act="rfix">Das ist eine andere Karte</button><button class="btn bad" ${b} data-act="roff">${r.on ? 'Weglassen' : 'Doch aufnehmen'}</button></div></div>`, 'rev' + i, { tint: 1, cls: 'full' });
}
function prints(c, cb) { pickCb = cb; show(esc(c.name), `<p class="soft">Welche Ausgabe hast du? Kürzel und Nummer stehen unten links auf der Karte.</p><div class="wall">${c.prints.map(p => `<button class="pocket" data-act="pp" data-v="${p.i}" aria-label="${esc(setName(p.set))} ${esc(p.cn)}">${face(c, p)}<span class="cap two"><span>${setSym(p.set, p.rar)} ${esc(p.set.toUpperCase())} ${esc(p.cn)}</span><b>${preisX(p, eurS)}</b></span></button>`).join('')}</div>`, 'prints'); }
function picker(cb, q = '') {
  pickCb = cb;
  show('Karte suchen', `<input type="search" id="pq" placeholder="Deutscher oder englischer Name" aria-label="Kartenname" value="${esc(q)}" autocomplete="off" autocorrect="off"><div id="pr"></div>`, 'pick');
  $('#pq').focus(); pickList();
}
function pickList() { const r = L.searchCards(db, $('#pq').value); $('#pr').innerHTML = r.map(c => `<button class="li" data-act="pc" data-v="${c.i}">${face(c, null)}<span><span class="t">${esc(c.name)} ${mc(c.mana)}</span><small>${esc(c.de || c.type)}</small></span><b>${c.prints.length === 1 ? '' : `${c.prints.length} Ausgaben`}</b></button>`).join('') || ($('#pq').value.length > 1 ? '<p class="none">Keine Karte gefunden.</p>' : ''); }
let setTab = 'alle';
// Fertige Decks direkt beim Set; das Hauptset zeigt auch die Decks seines Commander-Sets
function setDecks(code) {
  if (!solo) return '';
  if (!shelf) { solo.decks().then(l => { shelf ??= l; const e = $('#sdecks'); if (e && sheet === 'set' + code) e.innerHTML = setDecks(code); }).catch(e => console.warn('Decks', e)); return ''; }
  const n = setName(code) + ' Commander', l = shelf.map((d, i) => [d, i]).filter(([d]) => d.set === code || setName(d.set) === n);
  return l.length ? `<section class="own"><h3>${l.length === 1 ? 'Fertiges Deck gekauft?' : 'Fertige Decks'}</h3><p class="soft">Tippe auf dein Deck und übernimm alle Karten auf einmal.</p>${l.map(([d, i]) => deckRow(d, i, 'Eintragen')).join('')}</section>` : '';
}
function setSheet(code, top) {
  const s = db.sets.get(code), own = ownedBySet().get(code) ?? new Set(), n = s.prints.length, ld = leadOf(s), l = s.prints.filter(p => setTab === 'alle' || own.has(L.normCn(p.cn)) === (setTab === 'habe')).sort((a, b) => (parseInt(a.cn) || 9e5) - (parseInt(b.cn) || 9e5) || a.cn.localeCompare(b.cn)); cur = null;
  show(`${setSym(code)} ${esc(s.name)}`, `<div class="hw flat">${field(ld && Img.of(db.cards[ld.card], ld), 'data-tint="dialog"')}<p>${own.size ? `<b>${nf(own.size)}</b> von ${nf(n)} Karten` : `${cardsN(n)}, ${s.date > new Date().toLocaleDateString('sv') ? 'erscheint' : 'erschienen'} am ${dayDE(s.date)}`}</p>${own.size ? `<div class="prog"><i style="width:${own.size / n * 100}%"></i></div>` : ''}</div><div id="sdecks">${setDecks(code)}</div><div class="seg">${[['alle', 'Alle'], ['habe', 'Habe ich'], ['fehlt', 'Fehlen']].map(([v, t]) => `<button data-act="stab" data-set="${esc(code)}" data-v="${v}" aria-pressed="${setTab === v}">${t}</button>`).join('')}</div>
  <div class="wall">${l.map(p => { const c = db.cards[p.card], h = own.has(L.normCn(p.cn)); return `<button class="pocket ${h || !own.size ? '' : 'miss'}" data-act="peek" data-v="${p.i}" aria-label="${esc(c.name)}, Nr. ${esc(p.cn)}, ${h ? 'vorhanden' : 'fehlt'}">${face(c, p)}<span class="cap"><span>${esc(p.cn)}</span><b>${preisX(p, eurS)}</b></span></button>`; }).join('') || '<p class="none">Hier ist nichts.</p>'}</div>`, 'set' + code, { tint: 1, cls: 'full', top });
}
const exData = k => { const all = !$('#x-part')?.checked; return L.exportAs(db, L.filter(db, entries, all ? { ...F0, sort: 'name' } : S.f), k); };
async function copy(t) { try { await navigator.clipboard.writeText(t.replace(/^\ufeff/, '')); toast('Kopiert'); } catch { show('Zum Kopieren markieren', '<textarea id="cp" style="min-height:50vh" readonly></textarea>'); $('#cp').value = t; $('#cp').select(); } }

// ---------- Foto erkennen ----------
const claudeErr = e => ({ not_granted: 'Du hast der App nicht erlaubt, Claude zu benutzen. Öffne sie neu und tippe auf Erlauben.', rate_limited: e?.reason === 'usage_limit' ? 'Dein Claude-Nutzungslimit ist gerade erreicht. Versuch es später noch einmal.' : 'Gerade zu viele Anfragen. Warte kurz und versuch es noch einmal.', session_expired: 'Bitte melde dich neu bei Claude an.', image_rejected: 'Dieses Foto kann nicht gelesen werden. Nimm ein JPG oder PNG.', invalid_json: 'Die Antwort war unvollständig. Versuch es noch einmal, am besten mit weniger Karten.' }[e?.code] ?? 'Das hat nicht geklappt. Versuch es bitte noch einmal.');
async function bitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {}
  const u = URL.createObjectURL(file);
  try { const i = new Image(); i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 5000); }
}
const cut = (b, x, y, w, h, tw, th, rot = 0) => new Promise(ok => {
  const c = document.createElement('canvas'); c.width = tw; c.height = th; const g = c.getContext('2d'), side = rot % 180;
  g.translate(tw / 2, th / 2); g.rotate(rot * Math.PI / 180);
  const dw = side ? th : tw, dh = side ? tw : th; g.drawImage(b, x, y, w, h, -dw / 2, -dh / 2, dw, dh);
  c.toBlob(ok, 'image/jpeg', .88);
});
async function parts(b, max) { // Übersicht plus überlappende Nahaufnahmen, damit Setcode und Nummer lesbar bleiben
  const W = b.width, H = b.height, fit = (w, h, px) => { const k = Math.min(1, Math.sqrt(px / (w * h))); return [Math.round(w * k), Math.round(h * k)]; };
  const out = [await cut(b, 0, 0, W, H, ...fit(W, H, 1.2e6))], n = max - 1;
  let [a, s] = n >= 6 ? [3, 2] : n >= 4 ? [2, 2] : n >= 2 ? [2, 1] : [0, 0];
  if (W * H < 1.5e6) a = 0;
  const [cols, rs] = W >= H ? [a, s] : [s, a];
  for (let r = 0; r < rs; r++) for (let c = 0; c < cols; c++) {
    const w = Math.min(W, W / cols * 1.3), h = Math.min(H, H / rs * 1.3), x = cols > 1 ? (W - w) * c / (cols - 1) : 0, y = rs > 1 ? (H - h) * r / (rs - 1) : 0;
    out.push(await cut(b, x, y, w, h, ...fit(w, h, 1.2e6)));
  }
  return out;
}
const PROMPT = n => `You identify Magic: The Gathering cards in a photo. Image 1 is the whole photo.${n > 1 ? ` Images 2 to ${n} are overlapping close-ups of the same photo (left to right, top to bottom) so you can read small print. The same physical card can appear in several close-ups: list each physical card exactly once, based on image 1.` : ''}
Reply with only a JSON array, one object per physical card, in reading order:
{"n":"official English card name (translate if the card is in another language)","p":"name as printed","s":"set code printed at the bottom left, lowercase, e.g. dsk","c":"collector number without leading zeros, e.g. 123","l":"en|de|fr|it|es|pt|ja|ko|ru|zhs|zht","f":true if clearly a foil else false,"b":[x,y,w,h] bounding box of the card in image 1 as fractions 0 to 1,"r":0|90|180|270 clockwise rotation needed to make the card upright}
Read the set code and collector number from the print; if you cannot read one, use "" and never guess it. Skip tokens, ad cards, art cards and cards lying face down. If no Magic card is visible reply [].
Sets you may not know yet, newest first (code = name): ${L.recentSets(db).map(s => `${s.code} = ${s.name}`).join('; ')}. Card names can be newer than your knowledge: trust what is printed.`;
// Zweiter Blick: Unterkante und Set-Symbol unsicherer Karten groß herauslesen, Auswahl nur aus echten Ausgaben.
async function sharpen(b, rows, signal) {
  const u = rows.filter(r => r.geo && r.pi != null && r.why).slice(0, 8 * imgLimit); if (!u.length) return;
  const images = [];
  for (let k = 0; k < u.length; k += 8) {
    const part = u.slice(k, k + 8), c = document.createElement('canvas'); c.width = 760; c.height = part.length * 236; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    for (const [i, r] of part.entries()) {
      const { x, y, w, h, rot } = r.geo, pad = .03, blob = await cut(b, x - w * pad, y - h * pad, w * (1 + 2 * pad), h * (1 + 2 * pad), 1000, 1396, rot), im = await bitmap(blob), Y = i * 236;
      g.fillStyle = '#000'; g.font = 'bold 40px sans-serif'; g.fillText(k + i + 1, 6, Y + 130);
      g.drawImage(im, 0, 1396 * .81, 640, 1396 * .19, 60, Y + 2, 480, 1396 * .19 * .75); g.drawImage(im, 700, 1396 * .5, 300, 1396 * .16, 548, Y + 2, 208, 155); im.close?.();
    }
    images.push(await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)));
  }
  const cand = r => { const c = db.cards[db.prints[r.pi].card]; return `${c.name}: ${c.prints.slice(0, 70).map(p => `${p.set} ${p.cn}`).join(', ')}`; };
  const res = await sample.json(`Each numbered row shows enlarged parts of one Magic: The Gathering card: on the left its bottom edge with collector number and set code, on the right the area around its set symbol. The card names are already known. Work out which printing each card is, choosing only from its list of "set number" pairs. Reply with only a JSON array [{"i":row number,"s":"set code","c":"collector number"}]. If the number is unreadable but the set is clear, use "" for c. If neither can be read, use "" for both; never guess.\n${u.map((r, i) => `${i + 1}. ${cand(r)}`).join('\n')}`, { images, signal });
  for (const x of Array.isArray(res) ? res : []) { const r = u[+x?.i - 1], p = r && L.refine(db, db.cards[db.prints[r.pi].card], x); if (p) { r.pi = p.i; r.why = ''; if (!p.fin.includes('n')) r.f = true; else if (!/[fe]/.test(p.fin)) r.f = false; } }
}

async function scan(files) {
  files = [...files].filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name)); if (!files.length || !db || !(sample || solo)) return;
  if (busy) { if (solo) { queue.push(...files); busy.todo = (busy.todo ?? 0) + files.length; toast(files.length === 1 ? 'Das Foto kommt gleich dran' : `${files.length} Fotos kommen gleich dran`); if (S.view === 'scannen') render(); } return; }
  queue = files; S.view = 'scannen'; scanErr = ''; const before = S.review.length; let lock = null; if (solo) navigator.wakeLock?.request('screen').then(l => busy ? lock = l : l.release()).catch(() => {}); const ctl = new AbortController(); let none = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const pre = files.length > 1 ? `Foto ${i + 1} von ${files.length}: ` : '';
      if (busy?.url) URL.revokeObjectURL(busy.url); busy = { ctl, url: URL.createObjectURL(files[i]), msg: pre + 'Foto wird vorbereitet', todo: files.length - i - 1 }; if (!solo || i === 0 || S.view === 'scannen') render();
      let b; try { b = await bitmap(files[i]); } catch { throw { code: 'image_rejected' }; }
      if (solo) {
        busy.msg = pre + 'Karten werden erkannt'; if (S.view === 'scannen') render();
        const l = await solo.scan(b, db, ctl.signal, x => { if (!busy) return; const n = Math.min(99, Math.round(x * 100)); if (n === busy.pct) return; busy.pct = n; busy.note = x < .7 ? `${n} %, Karten werden gesucht` : x < .95 ? `${n} %, Treffer werden geprüft` : `${n} %, Ausgaben werden verglichen`; const e = $('#b-note'); if (e) e.textContent = busy.note; badge(); }); b.close?.(); if (!l.length) none++;
        for (const r of l) S.review.push({ n: r.card.name, p: '', pi: r.print.i, why: r.why, f: !r.print.fin.includes('n'), l: LANGN[mem('spr')] ? mem('spr') : 'en', q: 1, on: true, blob: r.blob, url: URL.createObjectURL(r.blob) });
        keepReview(true); if (l.length && i + 1 < files.length && S.view === 'scannen') { deal = false; render(); } continue;
      }
      const im = await parts(b, imgLimit);
      busy.msg = pre + 'Karten werden erkannt'; render();
      const res = await sample.json(PROMPT(im.length), { images: im, signal: ctl.signal });
      const list = Array.isArray(res) ? res.filter(r => r && typeof r === 'object') : [];
      const fresh = []; if (!list.length) none++;
      for (const r of list) {
        const m = L.match(db, r), row = { n: String(r.n ?? ''), p: String(r.p ?? ''), pi: m.print?.i ?? null, why: m.sure ? '' : m.why, f: !!r.f, l: LANGN[r.l] ? r.l : 'en', q: 1, on: !!m.print };
        if (m.print && !m.print.fin.includes('n')) row.f = true; else if (m.print && row.f && !/[fe]/.test(m.print.fin)) row.f = false;
        const x = Array.isArray(r.b) ? r.b.map(Number) : [], rot = [90, 180, 270].includes(+r.r) ? +r.r : 0;
        if (x.length === 4 && x.every(v => v >= 0 && v <= 1) && x[2] > .02 && x[3] > .02) {
          const w = Math.min(x[2], 1 - x[0]) * b.width, h = Math.min(x[3], 1 - x[1]) * b.height, q = rot % 180 ? h / w : w / h;
          if (q > .55 && q < .92) { row.geo = { x: x[0] * b.width, y: x[1] * b.height, w, h, rot }; row.blob = await cut(b, x[0] * b.width, x[1] * b.height, w, h, 378, 528, rot); row.url = URL.createObjectURL(row.blob); }
        }
        fresh.push(row); S.review.push(row);
      }
      if (fresh.some(r => r.geo && r.why)) {
        busy.msg = pre + 'Set und Nummer werden genau gelesen'; render();
        try { await sharpen(b, fresh, ctl.signal); } catch (e) { if (e?.code === 'cancelled') throw e; console.warn('Zweiter Blick', e); }
      }
      b.close?.();
    }
    if (none) scanErr = none === files.length ? 'Auf dem Foto wurden keine Magic-Karten erkannt. Geh näher ran und achte auf gutes Licht.' : 'Auf einem Foto wurden keine Karten erkannt.';
  } catch (e) { if (e?.code !== 'cancelled') { console.error(e); scanErr = solo ? e?.code === 'image_rejected' ? 'Dieses Foto kann nicht gelesen werden. Nimm ein JPG oder PNG.' : 'Die Erkennung ist abgebrochen. Versuch es bitte noch einmal, am besten mit weniger Karten.' : claudeErr(e); } }
  lock?.release().catch(() => {}); if (busy?.url) URL.revokeObjectURL(busy.url); busy = null; queue = [];
  if (S.view === 'scannen' || !solo) { deal = true; render(); }
  else { badge(); const n = S.review.length - before; if (n > 0) toast(`${cardsN(n)} erkannt`, () => { deal = true; go('scannen'); }, 'Ansehen'); else if (scanErr) toast(scanErr); }
}
let queue = [];
// Neustart mit der neuen Fassung: Sammlung und erkannte Karten liegen im Gerätespeicher, ein laufender Scan wird nicht unterbrochen
async function restart() { if (busy) return toast('Erst läuft noch der Scan zu Ende. Tippe danach unter Export auf Neue Fassung starten.'); if (keptJob) await keptJob; location.reload(); }
let keptJob = null;
solo?.onUpdate(() => { if (S.view === 'export') render(); toast('Neue Fassung ist bereit', restart, 'Starten'); });
// Erkannte, noch nicht übernommene Karten überstehen auch Schließen und Aktualisieren der App
let kept = '', keepReady = false;
function keepReview(now) {
  if (!solo || !keepReady) return; const sig = JSON.stringify(S.review.map(r => [r.pi, r.on, r.f, r.l, r.q, r.why, r.url])); if (sig === kept) return; kept = sig;
  keptJob = solo.keep(S.review.map(({ url, pi, geo, ...r }) => ({ ...r, at: pi != null ? db.prints[pi].set + '/' + L.normCn(db.prints[pi].cn) : null }))).catch(e => console.warn('Ziehung', e));
}
async function loadReview() {
  if (!solo || keepReady) return; const l = await solo.kept().catch(() => null) ?? []; if (keepReady) return;
  if (l.length) S.review = [...l.map(({ at, ...r }) => ({ ...r, pi: at ? db.byPrint.get(at)?.i ?? null : null, url: r.blob ? URL.createObjectURL(r.blob) : undefined })), ...S.review]; keepReady = true; render();
}

// ---------- Gekaufte Decks auf einmal eintragen ----------
let shelf = null; const DTYP = { 'Commander Deck': 'Commander', 'Brawl Deck': 'Brawl', 'Planeswalker Deck': 'Planeswalker-Deck', 'Challenger Deck': 'Challenger', 'Pioneer Challenger Deck': 'Pioneer Challenger', 'Starter Deck': 'Einsteigerdeck', 'Starter Kit': 'Starter Kit', 'Theme Deck': 'Themendeck', 'Intro Pack': 'Intro Pack', 'Event Deck': 'Event Deck', 'Modern Event Deck': 'Event Deck', 'Duel Deck': 'Duel Deck', 'Game Night Deck': 'Game Night', 'Clash Pack': 'Clash Pack', 'Premium Deck': 'Premium Deck', 'Planechase Deck': 'Planechase', 'Archenemy Deck': 'Archenemy', 'Advanced Deck': 'Advanced Deck', 'Duel Of The Planeswalkers Deck': 'Planeswalker-Duell', 'Guild Kit': 'Guild Kit' };
const leadCard = d => d.cmd ? L.findCard(db, d.cmd.split(' + ')[0]) : null;
const deckRow = (d, i, end) => { const c = leadCard(d); return `<button class="li" data-act="bdeck" data-v="${i}">${c ? face(c, null) : `<span class="card C"><span class="fb"><b>${esc(d.name)}</b></span></span>`}<span><span class="t">${esc(d.name)}</span><small>${setSym(d.set)} ${esc(setName(d.set))}</small></span><b>${end}</b></button>`; };
async function boughtSheet(q = '') {
  show('Gekauftes Deck', `<p class="soft">Such dein Deck, dann landen alle Karten daraus auf einmal in deiner Sammlung.</p><input type="search" id="kq" placeholder="Deck, Commander oder Set" aria-label="Deck suchen" value="${esc(q)}" autocomplete="off" autocorrect="off"><div id="kr"><p class="soft">Decks werden geladen</p></div>`, 'kauf');
  try { shelf ??= await solo.decks(); } catch { shelf = null; const r = $('#kr'); if (r) r.innerHTML = '<div class="note bad"><p>Die Deckliste konnte nicht geladen werden. Prüf deine Internetverbindung.</p></div>'; return; }
  boughtList(); solo.newDecks(shelf).then(l => { if (l) { shelf = l; boughtList(); } }).catch(e => console.warn('Neue Decks', e));
}
function boughtList() {
  const r = $('#kr'); if (!r || !shelf) return; const q = L.norm($('#kq').value).split(' ').filter(Boolean), today = new Date().toLocaleDateString('sv');
  const hit = shelf.map((d, i) => [d, i]).filter(([d]) => q.length ? q.every(w => (d.hay ??= L.norm(`${d.name} ${d.cmd} ${leadCard(d)?.de ?? ''} ${setName(d.set)} ${d.set} ${DTYP[d.typ] ?? ''}`)).includes(w)) : d.typ === 'Commander Deck').slice(0, 60);
  r.innerHTML = hit.map(([d, i]) => deckRow(d, i, d.date > today ? 'bald' : d.date.slice(0, 4))).join('') || '<p class="none">Kein Deck gefunden. Probier den englischen Namen von der Schachtel.</p>';
}
let bought = null;
async function boughtDeck(i) {
  const q = $('#kq')?.value ?? '', at = sheet.startsWith('set') ? sheet.slice(3) : '', bk = at ? (t => () => setSheet(at, t))(dlg.scrollTop) : () => boughtSheet(q), d = shelf[i]; let list;
  try { list = await solo.deckCards(d); } catch { return toast('Dieses Deck konnte nicht geladen werden. Prüf deine Internetverbindung.'); }
  const items = [], lost = []; for (const x of list) { const p = db.byPrint.get(x.set + '/' + L.normCn(x.cn)); if (p) items.push({ print: p, f: x.f && /[fe]/.test(p.fin) || !p.fin.includes('n'), q: x.q }); else lost.push(x); }
  const n = items.reduce((a, x) => a + x.q, 0), sum = items.reduce((a, x) => a + (L.price(x.print, x.f) ?? 0) * x.q, 0), c = leadCard(d), lead = items.find(x => c && x.print.card === c.i), again = decks.some(x => x.kauf === d.file); bought = { d, items, c };
  const sorted = [...items].sort((a, b) => (b === lead) - (a === lead) || (L.price(b.print, b.f) ?? 0) - (L.price(a.print, a.f) ?? 0));
  show(esc(d.name), `<div class="info">${c ? hero(c, lead?.print, { foil: lead?.f }) : ''}<div class="stack"><div class="row sp"><span class="price">${eur(sum)}</span><span><b>${cardsN(n)}</b></span></div><div>${setSym(d.set)} <b>${esc(setName(d.set))}</b>, ${DTYP[d.typ] ?? 'Deck'} von ${d.date.slice(0, 4)}</div>
  ${again ? '<div class="note"><p>Dieses Deck hast du schon eingetragen. Übernimm es nur noch einmal, wenn du es doppelt besitzt.</p></div>' : ''}${lost.length ? `<div class="note bad"><p>${cardsN(lost.reduce((a, x) => a + x.q, 0))} aus dem Deck kennt die App noch nicht. Aktualisiere unter Export und trag sie dann nach.</p></div>` : ''}
  <label class="f">Sprache deiner Karten<select id="k-l">${opts(Object.entries(LANGN), LANGN[mem('spr')] ? mem('spr') : 'de')}</select></label><button class="btn go" id="b-take-deck" data-act="btake">Alle ${n} Karten übernehmen</button>${vPower([...items.reduce((m, x) => m.set(x.print.card, (m.get(x.print.card) ?? 0) + x.q), new Map())].map(([i, q]) => [db.cards[i], q]), (d.cmd ? d.cmd.split(' + ') : []).map(x => L.findCard(db, x)).filter(Boolean), d.typ === 'Commander Deck', 'kauf' + i)}${planBtn('kauf' + i)}</div></div>
  <section class="band"><h3>Inhalt</h3><div class="wall">${sorted.map(x => `<button class="pocket" data-act="peek" data-v="${x.print.i}" aria-label="${x.q} ${esc(db.cards[x.print.card].name)}">${face(db.cards[x.print.card], x.print, { foil: x.f })}<span class="cap"><b>${x.q}×</b><span>${preis(x.print, x.f, eurS)}</span></span></button>`).join('')}</div></section>`, 'kaufdeck' + i, { back: bk, tint: 1, cls: 'full' });
}
async function boughtTake(b) {
  const { d, items, c } = bought, l = $('#k-l').value, n = items.reduce((a, x) => a + x.q, 0), t = Date.now(), id = 'd' + t.toString(36) + 'k'; b.disabled = true; mem('spr', l);
  try {
    const un = await add(items.map(x => ({ ...x, l }))), by = new Map(); for (const x of items) by.set(x.print.card, (by.get(x.print.card) ?? 0) + x.q);
    if (store) await store.doc('decks/' + id).set({ name: d.name, commander: c?.name ?? '', plan: `Fertiges Deck aus ${setName(d.set)}, ${d.date.slice(0, 4)}.`, format: d.typ === 'Commander Deck' ? 'c' : 'x', t, kauf: d.file, cards: [...by].map(([i, q]) => ({ q, n: db.cards[i].name })) });
    dlg.close(); S.f = { ...F0 }; go('sammlung'); toast(`${d.name}: ${cardsN(n)} in der Sammlung`, async () => { await un(); if (store) await store.doc('decks/' + id).delete(); });
  } catch (e) { failed(e); b.disabled = false; }
}

// ---------- Fehlende Karten kaufen ----------
// Cardmarket gibt Apps keinen Zugang zu den Angeboten der Verkäufer (Stand 24.12.2026). Den günstigsten Einkauf samt Versand
// rechnet dort der Shopping Wizard aus, die App liefert ihm die Liste. Eine Wants-Liste fasst höchstens 150 Einträge.
let buyL = [];
function buySheet(id) {
  const d = decks.find(x => x.id === id), k = L.checkDeck(db, d, L.ownedByCard(entries)), l = k.list.filter(x => x.miss), n = l.reduce((s, x) => s + x.miss, 0), one = l.length <= 150; if (!n) return;
  buyL = []; for (let i = 0; i < l.length; i += 150) buyL.push(l.slice(i, i + 150).map(x => `${x.miss} ${x.card.name}`).join('\n'));
  const go = t => `<a class="btn go" target="_blank" rel="noopener" data-act="bopen" href="https://www.cardmarket.com/de/Magic/Wants">${t}</a>`;
  show('Fehlende Karten kaufen', `<div class="stack buy"><div class="row sp"><span class="price">${eur(k.cost)}</span><b>${cardsN(n)}</b></div><p class="soft">Etwa so viel kosten die Karten in ihrer günstigsten Ausgabe, ohne Versand.${k.noPrice ? ` ${cardsN(k.noPrice)} ohne Preis ${k.noPrice > 1 ? 'sind' : 'ist'} nicht eingerechnet.` : ''}</p>
  ${one ? go('Liste kopieren und Cardmarket öffnen') : `<div class="acts">${buyL.map((_, i) => `<button class="btn" id="bw${i}" data-act="bcopy" data-v="${i}">Teil ${i + 1} kopieren</button>`).join('')}</div>${go('Cardmarket öffnen')}`}
  <h3>Bei Cardmarket</h3><ol><li>Melde dich an und lege unter „Wants“ eine neue Liste an.</li><li>Füge dort die kopierte Liste als Deckliste ein und tippe auf Hinzufügen.${one ? '' : ' Für jeden Teil brauchst du eine eigene Liste.'}</li><li>Starte den <b>Shopping Wizard</b> und wähle den niedrigsten Preis („Reduce Price“). Er sucht die günstigste Zusammenstellung der Verkäufer.</li><li>Willst du möglichst alles von einem Verkäufer, wähle die wenigsten Sendungen („Reduce Shipments“).</li></ol>
  <p class="soft fine">Prüf den Versand vor dem Bezahlen im Warenkorb. Stelle in der Liste deine Sprache und den Zustand ein, sonst sucht Cardmarket in allen.</p>${one ? '<button class="btn" id="bw0" data-act="bcopy" data-v="0">Nur die Liste kopieren</button>' : ''}
  <details><summary>Liste ansehen</summary><ul>${l.map(x => `<li><b>${x.miss}</b><span>${esc(x.card.name)}</span><span>${eur(x.each)}</span></li>`).join('')}</ul></details></div>`, 'kaufen');
}

// ---------- Decks vorschlagen ----------
async function suggest(cmd) {
  if (deckBusy || !(sample || solo)) return;
  const fmt = cmd ? 'c' : S.dq.fmt, ctl = new AbortController(); deckErr = ''; deckBusy = { ctl, msg: 'Deine Karten werden angeschaut …' }; render();
  try {
    await getTexts();
    const own = L.ownedByCard(entries), lead = cmd && L.findCard(db, cmd);
    let cs = [...own].map(([i, q]) => [db.cards[i], q]).filter(([c]) => !L.isBasic(c) && (fmt === 'x' || c.legal.includes(fmt)) && (!lead || [...c.ci].every(x => lead.ci.includes(x))));
    if (!cs.length && !(solo && S.dq.miss)) { deckErr = 'In deiner Sammlung ist noch keine Karte, die in diesem Format erlaubt ist.'; return; }
    let r;
    if (solo) { await new Promise(r => setTimeout(r, 60)); if (fmt === 'c' && !lead && !S.dq.miss && !L.commanders(entries).length) { deckErr = 'Für ein Commander-Deck brauchst du eine legendäre Kreatur als Anführer, und in deiner Sammlung ist noch keine. Kreuze an, dass auch Karten fehlen dürfen.'; return; } const br = fmt === 'c' ? S.dq.br : [], P = br.length ? await solo.power() : null; r = { decks: await Decks.build(db, entries, texts, { fmt, wish: S.dq.wish, only: !S.dq.miss, cmd: lead, money: +S.dq.money, br, P }) }; }
    else {
    cs.sort((a, b) => (a[0].edh ?? 1e9) - (b[0].edh ?? 1e9)); cs = cs.slice(0, 1800);
    const len = Math.max(0, Math.min(220, Math.floor(200000 / cs.length) - 80));
    const list = cs.map(([c, q]) => `${q}x ${c.name} | ${c.mana} | ${c.type}${len > 40 && texts ? ' | ' + (texts[c.i] ?? '').slice(0, len) : ''}`).join('\n');
    const size = fmt === 'c' ? 'exactly 100 cards including the commander, one copy each except basic lands' : 'exactly 60 cards, at most 4 copies each except basic lands';
    const prompt = `You are an expert Magic: The Gathering deck builder. Build ${cmd ? `one Commander deck led by ${cmd}` : 'the 3 best different decks'} for the format ${fmt === 'x' ? 'casual 60-card' : L.FORMATS[fmt]}, mainly from the player's collection below. Deck size: ${size}. Include a sensible number of lands; basic lands are always available and free. ${!S.dq.miss ? 'Use ONLY cards from the collection plus basic lands; if that is not enough for a full deck, fill up with basic lands and say honestly in the plan that the deck is not finished.' : 'You may add cards the player does not own where the deck needs them; prefer cheap ones and keep them few.'} Never use more copies than exist in the collection without counting them as missing. Count the cards before answering.${S.dq.wish.trim() ? `\nPlayer's wish: ${S.dq.wish.trim().slice(0, 600)}` : ''}
Reply with only JSON: {"decks":[{"name":"short German deck name","commander":"English name or empty","plan":"2 to 3 short sentences in German: how the deck wins and what it still lacks","cards":[[quantity,"exact English card name"]]}]}
Collection (quantity, name, cost, type${len > 40 ? ', text' : ''}):\n${list}`;
    r = await sample.json(prompt, { signal: ctl.signal, modelTier: 'complex', cache: false, onText: ({ text }) => { const n = (text.match(/"name"/g) ?? []).length; const m = `Deck ${Math.max(1, n)} wird zusammengestellt …`; if (deckBusy && deckBusy.msg !== m) { deckBusy.msg = m; if (S.view === 'decks') render(); } } });
    }
    const got = (Array.isArray(r?.decks) ? r.decks : []).filter(d => Array.isArray(d?.cards) && d.cards.length);
    if (!got.length) throw { code: 'invalid_json' };
    const t0 = Date.now(), neu = []; for (const [i, d] of got.entries()) {
      const t = t0 - i, id = 'd' + t.toString(36) + i, doc = { name: String(d.name ?? 'Deck').slice(0, 80), commander: String(d.commander ?? ''), plan: String(d.plan ?? '').slice(0, 900), format: fmt, t, cards: d.cards.slice(0, 150).map(x => ({ q: +(Array.isArray(x) ? x[0] : x?.q) || 0, n: String(Array.isArray(x) ? x[1] : x?.n) })) };
      if (store?.setAll) neu.push([id, doc]); else if (store) await store.doc('decks/' + id).set(doc); else decks.unshift({ ...doc, id });
    }
    if (neu.length) await store.setAll('decks', neu);
  } catch (e) { if (e?.code !== 'cancelled') { console.error(e); deckErr = solo ? 'Mit diesen Karten ist kein Vorschlag gelungen. Probier ein anderes Format.' : claudeErr(e); } }
  finally { deckBusy = null; render(); }
}

// ---------- Bedienung ----------
const go = v => { if (v !== S.view) shown = 90; S.view = v; if (v === 'scannen') solo?.warm(); try { history.replaceState(null, '', '#' + v); } catch {} render(); scrollTo(0, 0); };
const refilter = () => { shown = 90; if (dlg.open && sheet === 'filter') { filterSheet(); showRes(); } else render(); };
const redo = i => { render(); revSheet(i); };
const A = {
  go: b => go(b.dataset.v), reload: () => { loadData(); render(); }, cam: () => $('#cam').click(), shoot: () => $('#photo').click(),
  filters: () => db && filterSheet(), page: () => { shown += 90; showRes(); }, mode: b => { S.list = !!b.dataset.v; mem('list', b.dataset.v); render(); },
  col: b => { const c = S.f.cols, v = b.dataset.v; S.f.cols = c.includes(v) ? c.filter(x => x !== v) : [...c, v]; refilter(); },
  gocol: b => { S.f = { ...F0, cols: [b.dataset.v] }; go('sammlung'); }, set: b => { setTab = 'alle'; setSheet(b.dataset.v); }, stab: b => { setTab = b.dataset.v; setSheet(b.dataset.set); },
  tog: b => { S.f[b.dataset.v] = !S.f[b.dataset.v]; refilter(); }, clear: () => { S.f = { ...F0, sort: S.f.sort }; refilter(); render(); },
  open: b => grow(b, () => detail(b.dataset.set, b.dataset.key, null)), close: () => dlg.close(), back: () => back?.(),
  peek: b => { const p = db.prints[+b.dataset.v], from = dlg.open ? (sheet.startsWith('set') ? (c => (t => () => setSheet(c, t))(dlg.scrollTop))(sheet.slice(3)) : sheet.startsWith('plan') ? (id => (t => () => planSheet(id, t))(dlg.scrollTop))(sheet.slice(4)) : back) : null; grow(b, () => peek(p, from)); },
  padd: async b => { const p = db.prints[+b.dataset.v], bk = back; b.disabled = true; try { const u = await add([{ print: p, f: !p.fin.includes('n'), l: 'de', q: 1 }]); toast(`${db.cards[p.card].name} hinzugefügt`, u); if (dlg.open && sheet === 'peek' + p.i) peek(p, bk); } catch (e) { failed(e); b.disabled = false; } }, xc: b => copy(exData(b.dataset.v)),
  xs: async b => { const k = b.dataset.v; try { await downloads.save({ filename: `magic-sammlung.${k === 'text' ? 'txt' : 'csv'}`, data: exData(k) }); toast('Gespeichert'); } catch (e) { if (e?.code !== 'declined') toast('Speichern geht hier nicht. Nimm stattdessen Kopieren.'); } },
  manual: () => { if (!db) return; picker(async p => { dlg.close(); try { toast(`${db.cards[p.card].name} hinzugefügt`, await add([{ print: p, f: !p.fin.includes('n'), l: 'de', q: 1 }])); } catch (e) { failed(e); } }); },
  pc: b => { const c = db.cards[+b.dataset.v]; c.prints.length === 1 ? pickCb(c.prints[0]) : prints(c, pickCb); }, pp: b => pickCb(db.prints[+b.dataset.v]),
  stop: () => busy?.ctl.abort(), dstop: () => deckBusy?.ctl.abort(), redit: b => revSheet(+b.dataset.i),
  rq: b => { const r = S.review[b.dataset.i]; r.q = Math.max(1, Math.min(99, r.q + +b.dataset.d)); redo(+b.dataset.i); },
  rfoil: b => { const r = S.review[b.dataset.i]; r.f = !r.f; redo(+b.dataset.i); }, rok: b => { S.review[b.dataset.i].why = ''; S.review[b.dataset.i].on = true; dlg.close(); render(); },
  roff: b => { const r = S.review[b.dataset.i]; r.on = !r.on; dlg.close(); render(); },
  rprint: b => { const r = S.review[b.dataset.i]; prints(db.cards[db.prints[r.pi].card], A.rset(b.dataset.i)); }, rset: i => p => { Object.assign(S.review[i], { pi: p.i, why: '', on: true }); if (!p.fin.includes('n')) S.review[i].f = true; dlg.close(); render(); },
  rfix: b => { const r = S.review[b.dataset.i]; picker(A.rset(b.dataset.i), r.pi != null ? '' : r.n || r.p); },
  discard: () => { const old = S.review; S.review = []; render(); toast('Scan verworfen', async () => { S.review = old; go('scannen'); }); },
  take: async b => { const on = S.review.filter(r => r.on && r.pi != null); b.disabled = true; try { const u = await add(on.map(r => ({ print: db.prints[r.pi], f: r.f, l: r.l, q: r.q, blob: r.blob }))); S.review = []; S.f = { ...F0 }; go('sammlung'); toast(`${cardsN(on.reduce((a, r) => a + r.q, 0))} in der Sammlung`, u); } catch (e) { failed(e); render(); } },
  eq: b => { const e = find(cur.set, cur.key), q = e.q + +b.dataset.d; if (q < 1) return A.edel(); write(cur.set, { [cur.key]: { q } }).catch(failed); },
  efoil: () => move({ f: find(cur.set, cur.key).f ? 0 : 1 }).catch(failed),
  edel: () => { const e = find(cur.set, cur.key), { set, key } = cur; dlg.close(); write(set, { [key]: { q: 0 } }).then(() => toast(`${e.n} entfernt`, () => write(set, { [key]: { q: e.q } }))).catch(failed); },
  bought: () => db && boughtSheet(), bdeck: b => boughtDeck(+b.dataset.v), btake: b => boughtTake(b),
  br: b => { const v = +b.dataset.v, l = S.dq.br; S.dq.br = l.includes(v) ? l.filter(x => x !== v) : [...l, v].sort(); save(); render(); },
  plan: b => planSheet(b.dataset.v),
  konto: b => kontoSheet(b.dataset.v === 'neu', $('#k-mail')?.value), ksync: () => solo.account.sync().catch(e => toast(solo.account.say(e))),
  kout: async b => { b.disabled = true; try { await solo.account.logout(); location.reload(); } catch (e) { b.disabled = false; toast(e.code === 'netz' || e.code === 'offen' ? 'Abmelden geht erst, wenn alle Änderungen abgeglichen sind. Prüf deine Internetverbindung.' : solo.account.say(e)); } },
  kpw: async () => { const m = $('#k-mail').value.trim(); if (!m) return kontoErr('Gib zuerst deine E-Mail-Adresse ein.'); try { await solo.account.reset(m); kontoErr('Falls es dieses Konto gibt, ist eine E-Mail zum Zurücksetzen unterwegs. Schau auch im Spam-Ordner nach.', true); } catch (e) { e.code === 'EMAIL_NOT_FOUND' ? kontoErr('Falls es dieses Konto gibt, ist eine E-Mail zum Zurücksetzen unterwegs. Schau auch im Spam-Ordner nach.', true) : kontoErr(solo.account.say(e)); } },
  kdel: () => show('Konto löschen', `<form id="k-form" class="stack" data-del="1" novalidate><p>Dein Konto und alle Karten und Decks darin werden im Internet gelöscht. Das lässt sich nicht rückgängig machen. Auf diesem Gerät bleibt deine Sammlung ohne Konto erhalten, auf anderen Geräten wird sie nicht mehr abgeglichen.</p><input type="email" id="k-mail" autocomplete="username" value="${esc(solo.account.me.mail)}" hidden><label class="f">Passwort zur Bestätigung<input type="password" id="k-pw" autocomplete="current-password"></label><div id="k-err" role="alert"></div><button class="btn bad" id="k-go" type="submit">Konto endgültig löschen</button></form>`, 'konto'),
  suggest: () => suggest(), build: b => suggest(b.dataset.v),
  dcopy: b => { const d = decks.find(x => x.id === b.dataset.v), k = L.checkDeck(db, d, L.ownedByCard(entries)); copy(k.list.map(x => `${x.qty} ${x.card.name}`).join('\n')); },
  dbuy: b => buySheet(b.dataset.v), bcopy: b => { copy(buyL[+b.dataset.v]); const a = $('#bw' + b.dataset.v); if (a) a.textContent = 'Noch einmal kopieren'; }, bopen: () => { if (buyL.length === 1) navigator.clipboard?.writeText(buyL[0]).catch(() => {}); },
  ddel: b => { const d = decks.find(x => x.id === b.dataset.v), { id, ...doc } = d; if (store) store.doc('decks/' + id).delete().then(() => toast('Deck gelöscht', () => store.doc('decks/' + id).set(doc))).catch(failed); else { decks = decks.filter(x => x !== d); render(); } },
  appup: async b => { if (solo.updated()) return restart(); b.disabled = true; b.textContent = 'Wird geprüft';
    try { toast(await solo.checkApp() === 'aktuell' ? 'Du hast schon die neueste Fassung' : 'Neue Fassung ist bereit', solo.updated() ? restart : undefined, 'Starten'); } catch (e) { console.warn(e); toast('Das ging gerade nicht. Prüf deine Internetverbindung.'); } if (S.view === 'export') render(); },
  update: () => refresh(true), backup: () => solo.backup().catch(e => e?.code === 'declined' || toast('Speichern hat nicht geklappt.')),
  restore: () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,.csv,application/json,text/csv' }); i.onchange = () => i.files[0] && solo.restore(i.files[0], db).then(n => toast(n ? `${n === 1 ? 'Ein Eintrag' : nf(n) + ' Einträge'} übernommen` : 'Alles war schon auf diesem Stand')).catch(e => { console.warn(e); toast('Diese Datei passt nicht zum Kartensammler.'); }); i.click(); },
  install: () => desktop.install.request().then(s => { inst = s === 'installed' ? '' : inst; render(); }).catch(() => toast('Installieren geht hier nicht.')),
};
addEventListener('click', e => { if (e.target === dlg) return dlg.close(); const b = e.target.closest('[data-act]'); if (b && !b.disabled) { if (b.tagName === 'A' && b.target !== '_blank') e.preventDefault(); A[b.dataset.act](b); } });
dlg.addEventListener('close', () => { cur = null; sheet = ''; back = null; dlg.style.transform = ''; document.documentElement.classList.remove('lock'); });
addEventListener('toggle', e => { const id = e.target.dataset?.deck; if (id) e.target.open ? open.add(id) : open.delete(id); }, true);
addEventListener('error', e => { if (e.target.matches?.('.card img')) e.target.remove(); }, true);
let qt; const soon = f => { clearTimeout(qt); qt = setTimeout(f, 120); };
addEventListener('input', e => { const t = e.target;
  if (t.id === 'q') { S.f.q = t.value; soon(() => { shown = 90; showRes(); }); }
  else if (t.id === 'sq') { S.sq = t.value; soon(() => { const r = $('#sres'); if (r) paint(r, setList()); save(); }); }
  else if (t.id === 'kq') soon(boughtList);
  else if (t.id === 'pq') soon(() => $('#pq') && pickList());
  else if (t.dataset.d && t.id.startsWith('d-')) { S.dq[t.dataset.d] = t.type === 'checkbox' ? t.checked : t.value; save(); if (t.id === 'd-fmt' || t.id === 'd-miss') render(); } });
addEventListener('change', e => { const t = e.target;
  if (t.type === 'file') { const f = [...t.files]; t.value = ''; scan(f); }
  else if (t.dataset.f) { S.f[t.dataset.f] = t.value; refilter(); }
  else if (t.dataset.r) { if (t.dataset.r === 'l') mem('spr', t.value); S.review[t.dataset.i][t.dataset.r] = t.value; render(); }
  else if (t.dataset.e === 'l') move({ l: t.value }).catch(failed);
  else if (t.dataset.e === 'k') write(cur.set, { [cur.key]: { k: t.value } }).catch(failed); });
addEventListener('dragover', e => { e.preventDefault(); $('#drop')?.classList.add('over'); });
addEventListener('dragleave', () => $('#drop')?.classList.remove('over'));
addEventListener('drop', e => { e.preventDefault(); scan(e.dataTransfer.files); });
addEventListener('paste', e => { if (e.clipboardData?.files.length) scan(e.clipboardData.files); });
addEventListener('submit', e => { if (e.target.id === 'k-form') { e.preventDefault(); kontoGo(); } });
solo?.account?.onState(() => { const e = $('#k-st'); if (e) e.textContent = kontoSay(); });
addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.includes(v) && v !== S.view) { S.view = v; render(); } });
wide.addEventListener('change', () => render());
let sq = 0; addEventListener('scroll', () => { if (S.view === 'sammlung') sq ||= requestAnimationFrame(() => { sq = 0; stuck(); }); }, { passive: true });
// Karte mit dem Finger oder der Maus kippen; Bogen am Griff nach unten wegziehen
dlg.addEventListener('pointermove', e => { const h = e.target.closest('.hero'); if (!h) return; const r = h.getBoundingClientRect(); h.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(2)); h.style.setProperty('--my', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(2)); });
const flat = e => { const h = e.target.closest?.('.hero'); if (h) { h.style.setProperty('--mx', 0); h.style.setProperty('--my', 0); } };
dlg.addEventListener('pointerout', flat); dlg.addEventListener('pointercancel', flat);
let gy = null;
dlg.addEventListener('pointerdown', e => { if (!wide.matches && e.target.closest('.hd') && !e.target.closest('button')) { gy = e.clientY; dlg.setPointerCapture(e.pointerId); } });
dlg.addEventListener('pointermove', e => { if (gy != null) dlg.style.transform = `translateY(${Math.max(0, e.clientY - gy)}px)`; });
for (const n of ['pointerup', 'pointercancel']) dlg.addEventListener(n, e => { if (gy == null) return; const d = e.clientY - gy; gy = null; dlg.style.transform = ''; if (n === 'pointerup' && d > 90) dlg.close(); });

function icon() { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#5b331d'; g.beginPath(); g.roundRect(8, 8, 240, 240, 52); g.fill();
  [['#8cc3e2', -.3], ['#86b88f', .3], ['#efe6bd', 0]].forEach(([k, r]) => { g.save(); g.translate(128, 210); g.rotate(r); g.fillStyle = '#17100f'; g.beginPath(); g.roundRect(-50, -152, 100, 140, 10); g.fill(); g.fillStyle = k; g.beginPath(); g.roundRect(-42, -144, 84, 124, 6); g.fill(); g.restore(); });
  g.fillStyle = '#5b331d'; g.translate(128, 128); g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 11 : 32, a = i * Math.PI / 4; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.fill(); return c.toDataURL('image/png'); }

async function boot(d) {
  if (d?.view) S = { ...S, ...d, f: { ...F0, ...d.f }, dq: { ...S.dq, ...d.dq } };
  if (d?.list == null) S.list = !!mem('list');
  const h = location.hash.slice(1); if (!d?.view && VIEWS.includes(h)) S.view = h;
  render(); loadData();
  const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  if (solo) { imgLimit = 1; sampleState = 'ok'; } else use('sample').then(async s => { sample = s; imgLimit = s ? (await s.limits().catch(() => null))?.images?.maxCount ?? 0 : 0; sampleState = imgLimit ? 'ok' : 'none'; render(); });
  use('assets').then(a => assets = a); use('downloads').then(x => downloads = x);
  use('desktop').then(async x => { desktop = x; x?.app?.dock?.setIcon(icon()).catch(() => {}); inst = await x?.install?.state().catch(() => '') ?? ''; render(); });
  store = await use('db');
  if (!store) { storeMsg = solo ? 'Auf diesem Gerät kann gerade nichts gespeichert werden.' : 'Deine Sammlung kann hier nicht gespeichert werden. Öffne die App in Claude, wo du angemeldet bist.'; return render(); }
  const slow = setTimeout(() => { storeMsg = 'Deine Sammlung ist gerade nicht erreichbar. Die App versucht es weiter.'; render(); }, 10000);
  const bad = () => { clearTimeout(slow); storeMsg = 'Die Verbindung zu deiner Sammlung ist abgebrochen. Bitte öffne die App neu.'; render(); };
  store.collection('sets').onSnapshot(s => {
    if (!s.metadata.fromCache) { clearTimeout(slow); storeMsg = ''; loaded = true; }
    docs = Object.fromEntries(s.docs.map(x => [x.id, x.data()])); rebuild();
    if (dlg.open && cur) detail(cur.set, cur.key);
  }, bad);
  store.collection('decks').onSnapshot(s => { decks = s.docs.map(x => ({ ...x.data(), id: x.id })).sort((a, b) => b.t - a.t); if (S.view === 'decks') soonRender(); }, bad);
  solo?.photos.then(() => entries.some(e => e.a && !imE(e)) && soonRender());
}
const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
