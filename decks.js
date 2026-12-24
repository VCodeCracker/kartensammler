// Deck-Vorschläge ohne Netz: Rollen (Mana, Kartenziehen, Entfernen), Themen, Farben und Manakurve aus Kartentext und Beliebtheit.
const Decks = (() => {
  const L = Logic;
  const TRIBE = { Dragon: 'drach', Elf: 'elf|elb', Vampire: 'vampir', Zombie: 'zombie', Angel: 'engel', Goblin: 'goblin', Cat: 'katze', Dog: 'hund', Knight: 'ritter', Wizard: 'zauberer', Spirit: 'geist', Merfolk: 'meervolk', Dinosaur: 'dino|saurier', Demon: 'dämon', Warrior: 'krieger', Soldier: 'soldat', Human: 'mensch', Pirate: 'pirat', Sliver: 'sliver|remasuri', Elemental: 'elementar', Beast: 'bestie', Werewolf: 'werwolf', Rat: 'ratte', Bird: 'vogel|vögel', Squirrel: 'eichhörn', Dwarf: 'zwerg', Giant: 'riese', Faerie: 'fee', Hydra: 'hydra', Eldrazi: 'eldrazi', Rabbit: 'hase|kaninchen', Frog: 'frosch|frösche', Mouse: 'maus|mäuse' };
  const DE = { Dragon: 'Drachen', Elf: 'Elfen', Vampire: 'Vampire', Zombie: 'Zombies', Angel: 'Engel', Goblin: 'Goblins', Cat: 'Katzen', Dog: 'Hunde', Knight: 'Ritter', Wizard: 'Zauberer', Spirit: 'Geister', Merfolk: 'Meervolk', Dinosaur: 'Dinosaurier', Demon: 'Dämonen', Warrior: 'Krieger', Soldier: 'Soldaten', Human: 'Menschen', Pirate: 'Piraten', Sliver: 'Remasuri', Elemental: 'Elementare', Beast: 'Bestien', Werewolf: 'Werwölfe', Rat: 'Ratten', Bird: 'Vögel', Squirrel: 'Eichhörnchen', Dwarf: 'Zwerge', Giant: 'Riesen', Faerie: 'Feen', Hydra: 'Hydras', Eldrazi: 'Eldrazi', Rabbit: 'Hasen', Frog: 'Frösche', Mouse: 'Mäuse' };
  const THEME = { 'Spielsteine': /create[^.]*token|for each creature you control/i, 'Marken': /\+1\/\+1 counter|proliferate/i, 'Friedhof': /graveyard|mill /i, 'Lebenspunkte': /gain[^.]*life|lifelink/i, 'Opfern': /sacrifice (a|another|two)|whenever [^.]*dies/i, 'Artefakte': /artifact/i, 'Verzauberungen': /enchantment|constellation/i, 'Zaubersprüche': /instant (and|or) sorcery|noncreature spell|prowess|magecraft/i, 'Ausrüstung': /equip|equipment/i, 'Länder': /landfall|land (card|enters)|additional land/i };
  const COLW = { W: /weiß|weiss/, U: /blau/, B: /schwarz/, R: /(^|\W)rot/, G: /grün|gruen/ }, COLN = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' }, BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const front = c => c.type.split(' // ')[0], isLand = c => /\bLand\b/.test(front(c));
  // Aufgabe, Themen und Stämme hängen nur am Kartentext und werden je Karte einmal bestimmt
  let memo = new WeakMap(), memoT = null; const of = c => { let m = memo.get(c); if (!m) memo.set(c, m = { tr: {} }); return m; };
  const RT = {}, tribeS = (t, ty, x) => { const [a, b] = RT[t] ??= [new RegExp(`\\b${t}s?\\b`), new RegExp(`\\b${t}s?\\b`, 'i')]; return a.test(ty) ? 1.6 : b.test(x) ? 1.2 : 0; };
  const role = (c, t) => of(c).r ??= roleOf(c, t);
  const roleOf = (c, t) => isLand(c) ? 'land' : /destroy all|exile all|each creature gets -|damage to each creature/i.test(t) ? 'wipe' : /add (\{|one mana|two mana|mana)|search your library for [^.]*land/i.test(t) ? 'ramp' : /destroy target|exile target|deals? \d+ damage to (any|target)|counter target|target creature gets -/i.test(t) ? 'weg' : /draws? (a|two|three|four|x|\d) cards?|draw cards/i.test(t) ? 'zieh' : '';
  const ROLE = { ramp: 'Manabeschleunigung', weg: 'Entfernen', zieh: 'Kartenziehen' };
  const build = (...a) => L.soft(plan(...a));
  function* plan(db, entries, texts, { fmt, wish = '', only, cmd, money: mon = 15, br = [], P = null }) {
    if (memoT !== texts) { memo = new WeakMap(); memoT = texts; }
    let money; const own = L.ownedByCard(entries), txt = c => texts?.[c.i] ?? '', w = wish.toLowerCase(), pop = c => 6 - Math.log10((c.edh ?? 30000) + 30), budget = +(/(\d+)\s*(€|euro)/.exec(w)?.[1] ?? mon); money = only ? 0 : budget;
    const tribe = Object.entries(TRIBE).filter(([, r]) => new RegExp(r).test(w)).map(x => x[0]), wishCol = Object.keys(COLW).filter(k => COLW[k].test(w)), legal = c => fmt === 'x' || c.legal.includes(fmt), fits = (c, cs) => [...c.ci].every(x => cs.includes(x));
    const pool = [...own].map(([i, q]) => ({ c: db.cards[i], q })).filter(x => !L.isBasic(x.c) && legal(x.c));
    const themesOf = c => of(c).th ??= Object.keys(THEME).filter(k => THEME[k].test(txt(c) + ' ' + front(c)));
    const synergy = (c, tr, th) => tr.reduce((s, t) => s + (of(c).tr[t] ??= tribeS(t, front(c), txt(c))), 0) + themesOf(c).filter(x => th.includes(x)).length * .7;
    const pips = l => { const n = {}; for (const [q, c] of l) for (const m of c.mana.matchAll(/[WUBRG]/g)) n[m[0]] = (n[m[0]] ?? 0) + q; return n; };
    const basics = (n, cols, l) => { if (!cols.length) return [[n, 'Wastes']]; const p = pips(l), sum = cols.reduce((s, c) => s + (p[c] || 1), 0); let left = n; const r = cols.map(c => { const q = Math.min(left, Math.max(1, Math.round(n * (p[c] || 1) / sum))); left -= q; return [q, BASIC[c]]; }); r[0][0] += left; return r.filter(x => x[0] > 0); };
    // Fehlende Rollen mit günstigen, beliebten Karten ergänzen, solange das Budget reicht
    const buy = (have, cols, n, wants, rate, m = money, ok = () => true) => { const out = []; if (!(m > 0) || n <= 0) return out; const l = db.cards.filter(c => c.edh && c.edh < 4000 && legal(c) && !isLand(c) && fits(c, cols) && !own.has(c.i) && !have.has(c) && (!P || !br.length || !/[gm]/.test(P.flags(c.name)))).map(c => ({ c, r: role(c, txt(c)), p: L.cheapest(c), s: rate(c) })).filter(x => x.p != null && x.p <= Math.max(1, money / 6)).sort((a, b) => b.s - a.s);
      for (const [r, k] of wants) { let z = k; for (const x of l) { if (z <= 0 || out.length >= n) break; if ((r ? x.r === r : true) && x.p <= m && !out.includes(x.c) && ok(x.c)) { out.push(x.c); m -= x.p; z--; } } } return out; };
    const talk = (l, extra) => { const n = {}; for (const [q, c] of l) { const r = role(c, txt(c)); n[r] = (n[r] ?? 0) + q; } const weak = Object.keys(ROLE).filter(k => (n[k] ?? 0) < (fmt === 'c' ? 7 : 3)).map(k => ROLE[k]); return (extra ? extra + ' ' : '') + (weak.length ? `Noch dünn besetzt: ${weak.join(', ')}.` : 'Mana, Kartenziehen und Entfernen sind gut besetzt.'); };

    if (fmt === 'c') {
      const price = c => own.has(c.i) ? 0 : L.cheapest(c), EFF = { 'gewinnt das Spiel': 3, 'endlos Schaden': 3, 'endlos viele Züge': 2.6, 'endlos viele Kampfphasen': 2.4, 'endlos Spielsteine': 2, 'endlos Mana': 1.6 };
      const wishS = c => (tribe.length ? synergy(c, tribe, []) * 3 : 0) + (wishCol.length && wishCol.every(k => c.ci.includes(k)) ? 4 : 0);
      let lead = cmd ? [cmd] : L.commanders(entries).map(x => ({ c: x.card, s: x.fit / 25 + pop(x.card) + wishS(x.card) })).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.c);
      // Zu wenig eigene Anführer: beliebte Commander, zu denen möglichst viele eigene Karten passen
      if (!cmd && money && lead.length < 3) { const n = {}; for (const x of pool) n[x.c.ci] = (n[x.c.ci] ?? 0) + 1; const fit = ci => Object.entries(n).reduce((s, [k, v]) => s + ([...k].every(x => ci.includes(x)) ? v : 0), 0);
        lead = [...lead, ...db.cards.filter(c => c.edh && c.edh < 6000 && L.canLead(c) && !own.has(c.i) && L.cheapest(c) <= Math.max(1, money / 4)).map(c => ({ c, s: fit(c.ci) / 25 + pop(c) * 1.5 + wishS(c) })).sort((a, b) => b.s - a.s).filter((x, i, a) => a.findIndex(y => y.c.ci === x.c.ci) === i).slice(0, 3 - lead.length).map(x => x.c)]; }
      if (!lead.length) return [];
      const jobs = br.length > 2 ? br.map((b, i) => [lead[i % lead.length], b]) : br.length ? lead.slice(0, br.length > 1 ? 2 : 3).flatMap(k => br.map(b => [k, b])) : lead.map(k => [k, 0]);
      // Aufgabe aller Karten vorab in kleinen Stücken bestimmen, danach ist jedes Deck schnell gebaut
      for (const c of db.cards) if (c.edh && c.edh < 4000 && legal(c)) { role(c, txt(c)); themesOf(c); if (c.i % 50 === 0) yield; }
      const out = []; for (const [k, B] of jobs) { yield; out.push(yield* one(k, B)); }
      return out.filter((d, i, a) => a.findIndex(x => JSON.stringify(x.cards) === JSON.stringify(d.cards)) === i);
      function* one(k, B) {
        const tr = [...new Set([...tribe, ...Object.keys(TRIBE).filter(t => new RegExp(`\\b${t}s?\\b`).test(txt(k)))])], th = themesOf(k), rate = c => pop(c) + synergy(c, tr, th) * (B > 3 ? .6 : 1);
        // Grenzen des gewünschten Brackets: Game Changer, schnelles Mana, Extrazüge, Combos, Länderzerstörung
        const pick = new Set(), lands = [], n = { g: 0, f: 0, x: 0 }, names = new Set(), MAX = { 2: [0, 0, 1], 3: [3, 0, 1], 4: [6, 3, 9] }[B]; let left = money;
        const fl = c => P ? P.flags(c.name) : '', ok = c => { if (!B || !P) return true; const f = fl(c); if (!MAX) return true; if (f.includes('m') || f.includes('g') && n.g >= MAX[0] || f.includes('f') && n.f >= MAX[1] || f.includes('x') && n.x >= MAX[2]) return false; return B > 3 || !P.partner(c.name).some(x => names.has(x)); };
        const put = c => { if (names.has(c.name)) return; const f = fl(c); for (const z of 'gfx') if (f.includes(z)) n[z]++; names.add(c.name); (isLand(c) ? lands : pick)[isLand(c) ? 'push' : 'add'](c); }, drop = c => { pick.delete(c); names.delete(c.name); const f = fl(c); for (const z of 'gfx') if (f.includes(z)) n[z]--; };
        left -= price(k) ?? 0; put(k); pick.delete(k);
        const can = c => c !== k && legal(c) && fits(c, k.ci) && !L.isBasic(c), core = new Set(), keep = Math.min(left * .5, Math.max(0, 62 - pool.filter(x => fits(x.c, k.ci) && !isLand(x.c)).length) * .35); // Rücklage, damit das Deck voll wird
        yield;
        if (B > 3 && P) { const cs = P.combos.map(([a, b, e]) => ({ l: [L.findCard(db, a), L.findCard(db, b)], e })).filter(x => EFF[x.e] && x.l.every(c => c && (c === k || can(c) && price(c) != null))).map(x => { const p = x.l.reduce((s, c) => s + (c === k ? 0 : price(c)), 0); return { ...x, p, s: EFF[x.e] + x.l.reduce((s, c) => s + (c === k ? 4 : pop(c)), 0) / 2 - 2.5 * p / Math.max(1, money) }; }).sort((a, b) => b.s - a.s); let m = B > 4 ? 3 : 1; left -= keep;
          for (const x of cs) { if (!m) break; if (x.p > left * (B > 4 ? .3 : .45) || !x.l.every(c => c === k || names.has(c.name) || ok(c))) continue; left -= x.l.reduce((s, c) => s + (names.has(c.name) ? 0 : price(c)), 0); x.l.forEach(c => { if (c !== k) { put(c); core.add(c); } }); m--; } }
        else left -= keep;
        yield;
        if (B > 2 && P) { let bud = left * (B > 4 ? .85 : .6); const want = { 3: 2, 4: 4, 5: 8 }[B]; for (const x of db.cards.filter(c => can(c) && fl(c).includes('g') && price(c) != null && (B > 3 || !fl(c).includes('f'))).map(c => ({ c, p: price(c), s: pop(c) - 6 * price(c) / Math.max(1, money) })).sort((a, b) => b.s - a.s)) { if (n.g >= want) break; if (x.p > bud || names.has(x.c.name) || !ok(x.c)) continue; put(x.c); core.add(x.c); bud -= x.p; left -= x.p; } }
        left += keep;
        yield;
        const mine = pool.filter(x => x.c !== k && fits(x.c, k.ci)), LZ = k.ci.length > 2 ? 18 : 12; for (const x of mine.filter(x => isLand(x.c)).sort((a, b) => pop(b.c) - pop(a.c))) if (lands.length < LZ && ok(x.c)) put(x.c);
        // Gute Mehrfarbenländer dazu, wenn Karten fehlen dürfen
        if (left > 0 && B > 2 && k.ci.length > 1) { let bud = left * .2; const multi = c => { const t = txt(c); return /any color/.test(t) || [...k.ci].filter(x => t.includes(`{${x}}`)).length > 1; }; for (const c of db.cards.filter(c => c.edh && c.edh < 3000 && can(c) && isLand(c) && !own.has(c.i) && multi(c) && !fl(c).includes('g') && L.cheapest(c) != null).sort((a, b) => pop(b) - pop(a))) { if (lands.length >= LZ) break; const p = L.cheapest(c); if (p <= bud && p <= Math.max(1, money / 12) && ok(c) && !names.has(c.name)) { put(c); bud -= p; left -= p; } } }
        yield;
        const sp = mine.filter(x => !isLand(x.c)).map(x => ({ c: x.c, r: role(x.c, txt(x.c)), s: rate(x.c) - Math.max(0, x.c.cmc - 4) * .35 })).sort((a, b) => b.s - a.s), cnt = r => [...pick].filter(c => role(c, txt(c)) === r).length, take = (r, n) => { n -= cnt(r); for (const x of sp) { if (n <= 0 || pick.size >= 62) break; if (x.r === r && !pick.has(x.c) && ok(x.c)) { put(x.c); n--; } } };
        take('ramp', 10); take('zieh', 9); take('weg', 9); take('wipe', 3); for (const x of sp) if (pick.size < 62 && !pick.has(x.c) && ok(x.c)) put(x.c);
        yield;
        const okAdd = c => L.cheapest(c) <= Math.max(.12, left / Math.max(1, 62 - pick.size) * 2.5) && ok(c) && (put(c), left -= L.cheapest(c), true);
        buy(pick, k.ci, 62 - pick.size, [['ramp', 10 - cnt('ramp')], ['zieh', 9 - cnt('zieh')], ['weg', 9 - cnt('weg')], ['', 62]], rate, Math.max(0, left), okAdd);
        // Höhere Brackets: schwache eigene Karten gegen deutlich bessere tauschen, solange das Budget reicht
        yield;
        if (B > 2 && left > 0) { const val = c => rate(c) * 1.2 - Math.max(0, c.cmc - 3) * .3, weak = [...pick].filter(c => !core.has(c) && own.has(c.i)).sort((a, b) => val(a) - val(b)), top = db.cards.filter(c => c.edh && c.edh < 2500 && can(c) && !isLand(c) && !own.has(c.i) && !pick.has(c) && !/[gm]/.test(fl(c)) && L.cheapest(c) != null && L.cheapest(c) <= Math.max(1, money / 10)).map(c => ({ c, v: val(c) - 4 * L.cheapest(c) / Math.max(1, money) })).sort((a, b) => b.v - a.v); let z = B > 3 ? 30 : 18;
          for (const w of weak) { if (!z) break; const r = role(w, txt(w)), i = top.findIndex(x => L.cheapest(x.c) <= left && x.v > val(w) + .7 && (!r || role(x.c, txt(x.c)) === r) && ok(x.c)); if (i < 0) continue; const [x] = top.splice(i, 1); drop(w); put(x.c); left -= L.cheapest(x.c); z--; } }
        yield;
        const l = [...pick, ...lands].map(c => [1, c]), rest = 99 - l.length, over = rest - (37 - lands.length), names2 = [...tr.map(t => DE[t]), ...th].slice(0, 2), base = basics(rest, [...k.ci], l), nm = k.name.split(/,| \/\/ /)[0];
        const real = B && P ? P.analyse([[k, 1], ...l.map(([q, c]) => [c, q]), ...base.map(([q, n]) => [L.findCard(db, n), q])], [k], true).bracket : 0;
        return { name: nm + (B ? `, Bracket ${real}` : ''), commander: k.name, plan: (B && real < B ? `Für Bracket ${B} reicht es ${money ? `mit ${Math.round(money)} € für fehlende Karten` : 'mit deinen Karten allein'} nicht, so ist es Bracket ${real}. ` : B && real > B ? `Das Deck ist stärker als gewünscht und landet in Bracket ${real}. ` : '') + talk(l, `${names2.length ? `${nm} führt das Deck an. Schwerpunkte: ${names2.join(', ')}.` : `Nutzt die stärksten Karten, die zu ${nm} passen.`}${over > 4 ? ` Dir fehlen noch etwa ${over} passende Karten, dafür stehen jetzt Standardländer drin.` : ''}`), cards: [[1, k.name], ...l.map(([q, c]) => [q, c.name]), ...base] };
      }
    }
    const cols = [...'WUBRG'], pairs = cols.flatMap((a, i) => [[a], ...cols.slice(i + 1).map(b => [a, b])]).filter(p => !wishCol.length || wishCol.slice(0, 2).every(x => p.includes(x)));
    const all = []; for (const cs of pairs) { yield; all.push(two(cs)); }
    const decks = all.sort((a, b) => b.s - a.s), out = [];
    function two(cs) {
      const mine = pool.filter(x => !isLand(x.c) && fits(x.c, cs.join('')) && x.c.cmc <= 7), count = {}; for (const x of mine) for (const t of themesOf(x.c)) count[t] = (count[t] ?? 0) + Math.min(4, x.q);
      const th = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 1).filter(x => x[1] >= 8).map(x => x[0]), rate = c => pop(c) * .7 + synergy(c, tribe, th) - Math.abs(c.cmc - 2.5) * .35 + (role(c, txt(c)) === 'weg' ? .8 : 0) + (/Creature/.test(front(c)) ? .4 : 0);
      const l = []; let n = 0, sum = 0, high = 0; for (const x of mine.map(x => ({ ...x, s: rate(x.c) })).sort((a, b) => b.s - a.s)) { if (n >= 36) break; if (x.c.cmc >= 5 && high >= 6) continue; const q = Math.min(4, x.q, 36 - n); l.push([q, x.c]); n += q; sum += q * x.s; if (x.c.cmc >= 5) high += q; }
      return { cs, l, n, th, rate, s: sum + n * 1.5 - (cs.length > 1 && Object.values(pips(l)).some(v => v < 6) ? 8 : 0) };
    }
    for (const d of decks) { if (out.length === 3) break; if (!d.n || out.some(o => o.cs.join() === d.cs.join() || (o.cs.some(c => d.cs.includes(c)) && decks.length > 6 && out.filter(p => p.cs.some(c => d.cs.includes(c))).length > 1))) continue; out.push(d); }
    return out.map(d => { const gap = 36 - d.n, have = new Set(d.l.map(x => x[1])), more = []; let left = gap; for (const c of buy(have, d.cs.join(''), 9, [['weg', 3], ['', 9]], d.rate)) { if (left <= 0) break; const q = Math.min(4, left, Math.max(1, Math.floor(money / 6 / Math.max(.05, L.cheapest(c))))); more.push([q, c]); left -= q; }
      const l = [...d.l, ...more], lands = pool.filter(x => isLand(x.c) && x.c.ci.length > 1 && fits(x.c, d.cs.join(''))).slice(0, 3).map(x => [Math.min(4, x.q), x.c]), nl = 24 + left - lands.reduce((s, x) => s + x[0], 0), nm = d.cs.map(c => COLN[c]).join(' und ');
      return { name: [tribe[0] && DE[tribe[0]], nm, !tribe.length && d.th[0]].filter(Boolean).join(', '), commander: '', plan: talk(l, `${d.th[0] ? `Schwerpunkt: ${tribe[0] ? DE[tribe[0]] + ', ' : ''}${d.th[0]}.` : 'Setzt auf deine stärksten Karten in diesen Farben.'}${left > 3 ? ` Dir fehlen noch ${left} passende Karten, dafür stehen jetzt Standardländer drin.` : ''}`), cards: [...l, ...lands].map(([q, c]) => [q, c.name]).concat(basics(nl, d.cs, l)) }; });
  }
  return { build, role, isLand, front };
})();
if (typeof module !== 'undefined') module.exports = Decks;
