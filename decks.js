// Deck-Vorschläge ohne Netz: Rollen (Mana, Kartenziehen, Entfernen), Themen, Farben und Manakurve aus Kartentext und Beliebtheit.
const Decks = (() => {
  const L = Logic;
  const TRIBE = { Dragon: 'drach', Elf: 'elf|elb', Vampire: 'vampir', Zombie: 'zombie', Angel: 'engel', Goblin: 'goblin', Cat: 'katze', Dog: 'hund', Knight: 'ritter', Wizard: 'zauberer', Spirit: 'geist', Merfolk: 'meervolk', Dinosaur: 'dino|saurier', Demon: 'dämon', Warrior: 'krieger', Soldier: 'soldat', Human: 'mensch', Pirate: 'pirat', Sliver: 'sliver|remasuri', Elemental: 'elementar', Beast: 'bestie', Werewolf: 'werwolf', Rat: 'ratte', Bird: 'vogel|vögel', Squirrel: 'eichhörn', Dwarf: 'zwerg', Giant: 'riese', Faerie: 'fee', Hydra: 'hydra', Eldrazi: 'eldrazi', Rabbit: 'hase|kaninchen', Frog: 'frosch|frösche', Mouse: 'maus|mäuse' };
  const DE = { Dragon: 'Drachen', Elf: 'Elfen', Vampire: 'Vampire', Zombie: 'Zombies', Angel: 'Engel', Goblin: 'Goblins', Cat: 'Katzen', Dog: 'Hunde', Knight: 'Ritter', Wizard: 'Zauberer', Spirit: 'Geister', Merfolk: 'Meervolk', Dinosaur: 'Dinosaurier', Demon: 'Dämonen', Warrior: 'Krieger', Soldier: 'Soldaten', Human: 'Menschen', Pirate: 'Piraten', Sliver: 'Remasuri', Elemental: 'Elementare', Beast: 'Bestien', Werewolf: 'Werwölfe', Rat: 'Ratten', Bird: 'Vögel', Squirrel: 'Eichhörnchen', Dwarf: 'Zwerge', Giant: 'Riesen', Faerie: 'Feen', Hydra: 'Hydras', Eldrazi: 'Eldrazi', Rabbit: 'Hasen', Frog: 'Frösche', Mouse: 'Mäuse' };
  const THEME = { 'Spielsteine': /create[^.]*token|for each creature you control/i, 'Marken': /\+1\/\+1 counter|proliferate/i, 'Friedhof': /graveyard|mill /i, 'Lebenspunkte': /gain[^.]*life|lifelink/i, 'Opfern': /sacrifice (a|another|two)|whenever [^.]*dies/i, 'Artefakte': /artifact/i, 'Verzauberungen': /enchantment|constellation/i, 'Zaubersprüche': /instant (and|or) sorcery|noncreature spell|prowess|magecraft/i, 'Ausrüstung': /equip|equipment/i, 'Länder': /landfall|land (card|enters)|additional land/i };
  const COLW = { W: /weiß|weiss/, U: /blau/, B: /schwarz/, R: /(^|\W)rot/, G: /grün|gruen/ }, COLN = { W: 'Weiß', U: 'Blau', B: 'Schwarz', R: 'Rot', G: 'Grün' }, BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
  const front = c => c.type.split(' // ')[0], isLand = c => /\bLand\b/.test(front(c));
  const role = (c, t) => isLand(c) ? 'land' : /destroy all|exile all|each creature gets -|damage to each creature/i.test(t) ? 'wipe' : /add (\{|one mana|two mana|mana)|search your library for [^.]*land/i.test(t) ? 'ramp' : /destroy target|exile target|deals? \d+ damage to (any|target)|counter target|target creature gets -/i.test(t) ? 'weg' : /draws? (a|two|three|four|x|\d) cards?|draw cards/i.test(t) ? 'zieh' : '';
  const ROLE = { ramp: 'Manabeschleunigung', weg: 'Entfernen', zieh: 'Kartenziehen' };
  function build(db, entries, texts, { fmt, wish = '', only, cmd }) {
    const own = L.ownedByCard(entries), txt = c => texts?.[c.i] ?? '', w = wish.toLowerCase(), pop = c => 6 - Math.log10((c.edh ?? 30000) + 30), money = +(/(\d+)\s*(€|euro)/.exec(w)?.[1] ?? (only ? 0 : 15));
    const tribe = Object.entries(TRIBE).filter(([, r]) => new RegExp(r).test(w)).map(x => x[0]), wishCol = Object.keys(COLW).filter(k => COLW[k].test(w)), legal = c => fmt === 'x' || c.legal.includes(fmt), fits = (c, cs) => [...c.ci].every(x => cs.includes(x));
    const pool = [...own].map(([i, q]) => ({ c: db.cards[i], q })).filter(x => !L.isBasic(x.c) && legal(x.c));
    const themesOf = c => Object.keys(THEME).filter(k => THEME[k].test(txt(c) + ' ' + front(c)));
    const synergy = (c, tr, th) => tr.reduce((s, t) => s + (new RegExp(`\\b${t}s?\\b`).test(front(c)) ? 1.6 : new RegExp(`\\b${t}s?\\b`, 'i').test(txt(c)) ? 1.2 : 0), 0) + themesOf(c).filter(x => th.includes(x)).length * .7;
    const pips = l => { const n = {}; for (const [q, c] of l) for (const m of c.mana.matchAll(/[WUBRG]/g)) n[m[0]] = (n[m[0]] ?? 0) + q; return n; };
    const basics = (n, cols, l) => { if (!cols.length) return [[n, 'Wastes']]; const p = pips(l), sum = cols.reduce((s, c) => s + (p[c] || 1), 0); let left = n; const r = cols.map(c => { const q = Math.min(left, Math.max(1, Math.round(n * (p[c] || 1) / sum))); left -= q; return [q, BASIC[c]]; }); r[0][0] += left; return r.filter(x => x[0] > 0); };
    // Fehlende Rollen mit günstigen, beliebten Karten ergänzen, solange das Budget reicht
    const buy = (have, cols, n, wants, rate) => { const out = []; let m = money; if (!(m > 0) || n <= 0) return out; const l = db.cards.filter(c => c.edh && c.edh < 4000 && legal(c) && !isLand(c) && fits(c, cols) && !own.has(c.i) && !have.has(c)).map(c => ({ c, r: role(c, txt(c)), p: L.cheapest(c), s: rate(c) })).filter(x => x.p != null && x.p <= Math.max(1, money / 6)).sort((a, b) => b.s - a.s);
      for (const [r, k] of wants) { let z = k; for (const x of l) { if (z <= 0 || out.length >= n) break; if ((r ? x.r === r : true) && x.p <= m && !out.includes(x.c)) { out.push(x.c); m -= x.p; z--; } } } return out; };
    const talk = (l, extra) => { const n = {}; for (const [q, c] of l) { const r = role(c, txt(c)); n[r] = (n[r] ?? 0) + q; } const weak = Object.keys(ROLE).filter(k => (n[k] ?? 0) < (fmt === 'c' ? 7 : 3)).map(k => ROLE[k]); return (extra ? extra + ' ' : '') + (weak.length ? `Noch dünn besetzt: ${weak.join(', ')}.` : 'Mana, Kartenziehen und Entfernen sind gut besetzt.'); };

    if (fmt === 'c') {
      const lead = cmd ? [cmd] : L.commanders(entries).filter(x => legal(x.c ?? x.card)).map(x => ({ c: x.card, s: x.fit / 25 + pop(x.card) + (tribe.length ? synergy(x.card, tribe, []) * 3 : 0) + (wishCol.length && wishCol.every(k => x.card.ci.includes(k)) ? 4 : 0) })).sort((a, b) => b.s - a.s).slice(0, 3).map(x => x.c);
      return lead.map(k => {
        const tr = [...new Set([...tribe, ...Object.keys(TRIBE).filter(t => new RegExp(`\\b${t}s?\\b`).test(txt(k)))])], th = themesOf(k), rate = c => pop(c) + synergy(c, tr, th);
        const mine = pool.filter(x => x.c !== k && fits(x.c, k.ci)), lands = mine.filter(x => isLand(x.c)).sort((a, b) => pop(b.c) - pop(a.c)).slice(0, k.ci.length > 2 ? 18 : 12).map(x => x.c);
        const sp = mine.filter(x => !isLand(x.c)).map(x => ({ c: x.c, r: role(x.c, txt(x.c)), s: rate(x.c) - Math.max(0, x.c.cmc - 4) * .35 })).sort((a, b) => b.s - a.s), pick = new Set(), take = (r, n) => { for (const x of sp) { if (n <= 0) break; if (x.r === r && !pick.has(x.c)) { pick.add(x.c); n--; } } };
        take('ramp', 10); take('zieh', 9); take('weg', 9); take('wipe', 3); for (const x of sp) if (pick.size < 62) pick.add(x.c);
        const cnt = r => [...pick].filter(c => role(c, txt(c)) === r).length, extra = buy(pick, k.ci, 62 - pick.size, [['ramp', 10 - cnt('ramp')], ['zieh', 9 - cnt('zieh')], ['weg', 9 - cnt('weg')], ['', 62]], rate); extra.forEach(c => pick.add(c));
        const l = [...pick, ...lands].map(c => [1, c]), rest = 99 - l.length, over = rest - (37 - lands.length);
        const names = [...tr.map(t => DE[t]), ...th].slice(0, 2);
        return { name: k.name.split(/,| \/\/ /)[0], commander: k.name, plan: talk(l, `${names.length ? `${k.name.split(',')[0]} führt das Deck an. Schwerpunkte: ${names.join(', ')}.` : `Nutzt die stärksten Karten, die zu ${k.name.split(',')[0]} passen.`}${over > 4 ? ` Dir fehlen noch etwa ${over} passende Karten, dafür stehen jetzt Standardländer drin.` : ''}`), cards: [[1, k.name], ...l.map(([q, c]) => [q, c.name]), ...basics(rest, [...k.ci], l)] };
      });
    }
    const cols = [...'WUBRG'], pairs = cols.flatMap((a, i) => [[a], ...cols.slice(i + 1).map(b => [a, b])]).filter(p => !wishCol.length || wishCol.slice(0, 2).every(x => p.includes(x)));
    const decks = pairs.map(cs => {
      const mine = pool.filter(x => !isLand(x.c) && fits(x.c, cs.join('')) && x.c.cmc <= 7), count = {}; for (const x of mine) for (const t of themesOf(x.c)) count[t] = (count[t] ?? 0) + Math.min(4, x.q);
      const th = Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 1).filter(x => x[1] >= 8).map(x => x[0]), rate = c => pop(c) * .7 + synergy(c, tribe, th) - Math.abs(c.cmc - 2.5) * .35 + (role(c, txt(c)) === 'weg' ? .8 : 0) + (/Creature/.test(front(c)) ? .4 : 0);
      const l = []; let n = 0, sum = 0, high = 0; for (const x of mine.map(x => ({ ...x, s: rate(x.c) })).sort((a, b) => b.s - a.s)) { if (n >= 36) break; if (x.c.cmc >= 5 && high >= 6) continue; const q = Math.min(4, x.q, 36 - n); l.push([q, x.c]); n += q; sum += q * x.s; if (x.c.cmc >= 5) high += q; }
      return { cs, l, n, th, rate, s: sum + n * 1.5 - (cs.length > 1 && Object.values(pips(l)).some(v => v < 6) ? 8 : 0) };
    }).sort((a, b) => b.s - a.s), out = [];
    for (const d of decks) { if (out.length === 3) break; if (!d.n || out.some(o => o.cs.join() === d.cs.join() || (o.cs.some(c => d.cs.includes(c)) && decks.length > 6 && out.filter(p => p.cs.some(c => d.cs.includes(c))).length > 1))) continue; out.push(d); }
    return out.map(d => { const gap = 36 - d.n, have = new Set(d.l.map(x => x[1])), more = []; let left = gap; for (const c of buy(have, d.cs.join(''), 9, [['weg', 3], ['', 9]], d.rate)) { if (left <= 0) break; const q = Math.min(4, left, Math.max(1, Math.floor(money / 6 / Math.max(.05, L.cheapest(c))))); more.push([q, c]); left -= q; }
      const l = [...d.l, ...more], lands = pool.filter(x => isLand(x.c) && x.c.ci.length > 1 && fits(x.c, d.cs.join(''))).slice(0, 3).map(x => [Math.min(4, x.q), x.c]), nl = 24 + left - lands.reduce((s, x) => s + x[0], 0), nm = d.cs.map(c => COLN[c]).join(' und ');
      return { name: [tribe[0] && DE[tribe[0]], nm, !tribe.length && d.th[0]].filter(Boolean).join(', '), commander: '', plan: talk(l, `${d.th[0] ? `Schwerpunkt: ${tribe[0] ? DE[tribe[0]] + ', ' : ''}${d.th[0]}.` : 'Setzt auf deine stärksten Karten in diesen Farben.'}${left > 3 ? ` Dir fehlen noch ${left} passende Karten, dafür stehen jetzt Standardländer drin.` : ''}`), cards: [...l, ...lands].map(([q, c]) => [q, c.name]).concat(basics(nl, d.cs, l)) }; });
  }
  return { build };
})();
if (typeof module !== 'undefined') module.exports = Decks;
