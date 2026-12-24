// Konto und Abgleich über Firebase (Anmeldung mit E-Mail, Firestore), direkt über die REST-Schnittstellen.
// Je Konto gibt es einen eigenen Speicher auf dem Gerät. Je Set und je Deck liegt ein Dokument in nutzer/{uid}/daten/.
// Zusammengeführt wird je Karte, der neuere Stand (u) gewinnt. Gelöscht heißt q: 0 bzw. weg: 1, damit es andere Geräte erfahren.
const Konto = (cfg, S) => {
  const AUTH = cfg.auth ?? 'https://identitytoolkit.googleapis.com/v1', TOKEN = cfg.token ?? 'https://securetoken.googleapis.com/v1', FS = cfg.store ?? 'https://firestore.googleapis.com/v1', ROOT = `projects/${cfg.projectId}/databases/(default)/documents`;
  let me = null, id = null, bis = 0, st = null, run = null, again = false, timer = 0, state = '', hear = () => {};
  const fail = c => Object.assign(Error(c), { code: c }), http = async (u, o = {}) => { let r; try { r = await fetch(u, { ...o, signal: AbortSignal.timeout?.(20000) }); } catch { throw fail('netz'); } const d = await r.json().catch(() => null); if (r.ok) return d; const e = Array.isArray(d) ? d[0]?.error : d?.error; throw Object.assign(fail(String(typeof e === 'string' ? e : e?.status === 'INVALID_ARGUMENT' || !e?.status ? e?.message ?? r.status : e.status).split(' ')[0]), { http: r.status, msg: e?.message }); };
  const post = (u, b, h = {}) => http(u, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) });
  const auth = (was, b) => post(`${AUTH}/accounts:${was}?key=${cfg.apiKey}`, b);
  const SAY = { EMAIL_EXISTS: 'Für diese E-Mail-Adresse gibt es schon ein Konto. Melde dich damit an.', INVALID_LOGIN_CREDENTIALS: 'E-Mail-Adresse oder Passwort stimmt nicht.', EMAIL_NOT_FOUND: 'E-Mail-Adresse oder Passwort stimmt nicht.', INVALID_PASSWORD: 'E-Mail-Adresse oder Passwort stimmt nicht.', INVALID_EMAIL: 'Diese E-Mail-Adresse ist nicht gültig.', MISSING_PASSWORD: 'Gib ein Passwort ein.', WEAK_PASSWORD: 'Das Passwort braucht mindestens 6 Zeichen.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Das Passwort ist zu einfach. Nimm ein längeres mit Buchstaben und Zahlen.', TOO_MANY_ATTEMPTS_TRY_LATER: 'Zu viele Versuche. Warte ein paar Minuten und probier es dann noch einmal.', USER_DISABLED: 'Dieses Konto ist gesperrt.', netz: 'Keine Verbindung. Prüf dein Internet und versuch es noch einmal.' };
  const say = e => SAY[e?.code] ?? 'Das hat gerade nicht geklappt. Versuch es noch einmal.';
  const enter = async r => { me = { uid: r.localId, mail: r.email, neu: r.refreshToken }; id = r.idToken; bis = Date.now() + (r.expiresIn - 120) * 1000; return me; }, save = () => S.raw.put('intern', 'konto', me);
  // Der Ausweis gilt eine Stunde und wird danach still erneuert
  async function ticket() {
    if (id && Date.now() < bis) return id; if (!me) throw fail('abgemeldet');
    const r = await http(`${TOKEN}/token?key=${cfg.apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(me.neu)}` }).catch(e => { throw e.http === 400 ? fail('abgelaufen') : e; });
    id = r.id_token; bis = Date.now() + (r.expires_in - 120) * 1000; if (r.refresh_token && r.refresh_token !== me.neu) { me.neu = r.refresh_token; await S.raw.put('intern', 'konto', me); } return id;
  }
  const fs = async (p, b) => post(`${FS}/${ROOT}${p}`, b, { Authorization: 'Bearer ' + await ticket() });

  // ---------- Zusammenführen ----------
  const newer = (a, b) => (b.u ?? 0) > (a.u ?? 0) || (b.u ?? 0) === (a.u ?? 0) && JSON.stringify(b) > JSON.stringify(a);
  const bare = ({ a, ...x }) => x; // a = Foto, bleibt auf dem Gerät
  function join(art, mine, cloud) { // → [neuer Stand hier, hier etwas geändert, Wolke braucht Neues]
    if (art === 'd') { if (!mine) return [cloud, true, false]; if (!cloud) return [mine, false, true]; return newer(bare(mine), cloud) ? [cloud, true, false] : [mine, false, newer(cloud, bare(mine))]; }
    const o = { ...mine?.cards }; let here = false, up = false;
    for (const [k, c] of Object.entries(cloud?.cards ?? {})) if (!o[k] || newer(bare(o[k]), c)) { o[k] = o[k]?.a ? { ...c, a: o[k].a } : c; here = true; }
    for (const [k, m] of Object.entries(o)) if (!cloud?.cards?.[k] || newer(cloud.cards[k], bare(m))) up = true;
    return [{ ...mine, cards: o }, here, up];
  }
  const strip = (art, d) => art === 'd' ? d : { cards: Object.fromEntries(Object.entries(d.cards ?? {}).map(([k, e]) => [k, bare(e)])) };
  const art = n => n[0], key = n => n.slice(2), shop = n => art(n) === 's' ? 'sets' : 'decks';
  const okName = n => /^s_[a-z0-9_]{2,8}$|^d_d\w+$/.test(n), okDoc = (n, d) => d && typeof d === 'object' && (art(n) === 'd' ? d.weg || Array.isArray(d.cards) : d.cards && typeof d.cards === 'object' && Object.values(d.cards).every(e => e && typeof e.c === 'string' && typeof e.n === 'string' && Number.isFinite(e.q)));

  // st: seit = Stand der Wolke, v = bekannte Fassung je Dokument, neu = was hier geändert wurde, weg = gelöschte Decks
  let ld = null; const load = () => ld ??= S.raw.get('intern', 'abgleich-' + me.uid).then(x => st = x ?? { seit: '', v: {}, neu: {}, weg: {} });
  let saveQ = Promise.resolve(); const keep = () => saveQ = saveQ.catch(() => {}).then(() => S.raw.put('intern', 'abgleich-' + me.uid, st));
  async function touch(c, i, gone) { if (!me) return; await load(); const n = (c === 'sets' ? 's_' : 'd_') + i; st.neu[n] = (st.neu[n] ?? 0) + 1; if (c === 'decks') { if (gone) st.weg[i] = Date.now(); else delete st.weg[i]; } await keep(); soon(); }
  const soon = (ms = 2500) => { clearTimeout(timer); timer = setTimeout(() => sync().catch(() => {}), ms); };

  async function take(n, cloud) { // Wolke → Gerät, in einem Zug, damit eine gleichzeitige Änderung nicht verloren geht
    if (!okName(n) || !okDoc(n, cloud)) return; const i = key(n), a = art(n); let res;
    if (a === 'd') { const cu = cloud.u ?? 0; if (st.weg[i]) { if (cu <= st.weg[i]) { if (!cloud.weg) st.neu[n] ??= 1; return; } delete st.weg[i]; } }
    await S.raw.change(shop(n), i, mine => { if (a === 'd' && cloud.weg) { res = [null, !!mine && (mine.u ?? 0) <= cloud.u, !!mine && (mine.u ?? 0) > cloud.u]; return res[1] ? null : undefined; } res = join(a, mine, cloud); return res[1] ? res[0] : undefined; });
    if (res[1]) changed.add(shop(n)); if (res[2]) st.neu[n] ??= 1;
  }
  const changed = new Set(), body = f => { try { return JSON.parse(f?.d?.stringValue ?? ''); } catch { return null; } };
  async function pull() {
    for (;;) {
      const from = st.seit ? new Date(Date.parse(st.seit) - 60000).toISOString() : '1970-01-01T00:00:00Z', where = { fieldFilter: { field: { fieldPath: 'am' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: cur ?? from } } };
      const l = (await fs(`/nutzer/${me.uid}:runQuery`, { structuredQuery: { from: [{ collectionId: 'daten' }], where, orderBy: [{ field: { fieldPath: 'am' } }], limit: 200 } })).filter(x => x.document).map(x => x.document); let fresh = 0;
      for (const d of l) { const n = d.name.split('/').pop(), am = d.fields.am?.timestampValue ?? ''; if (st.v[n] !== d.updateTime) { fresh++; await take(n, body(d.fields)); st.v[n] = d.updateTime; } if (Date.parse(am) >= Date.parse(st.seit || 0)) st.seit = am; cur = am; }
      if (l.length < 200 || !fresh && l.length < 200) break; if (!fresh && l[0].fields.am.timestampValue === cur) break;
    }
    cur = null;
  }
  let cur = null;
  async function push() {
    for (let round = 0; round < 5; round++) {
      const todo = Object.entries(st.neu); if (!todo.length) return;
      for (const [n, z] of todo) {
        const i = key(n), mine = await S.raw.get(shop(n), i), d = mine ? strip(art(n), mine) : st.weg[i] ? { weg: 1, u: st.weg[i] } : null;
        if (d) { try {
          const r = await fs(':commit', { writes: [{ update: { name: `${ROOT}/nutzer/${me.uid}/daten/${n}`, fields: { d: { stringValue: JSON.stringify(d) } } }, updateTransforms: [{ fieldPath: 'am', setToServerValue: 'REQUEST_TIME' }], currentDocument: st.v[n] ? { updateTime: st.v[n] } : { exists: false } }] }); st.v[n] = r.writeResults[0].updateTime ?? r.commitTime;
        } catch (e) { if (!['FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED', 'NOT_FOUND'].includes(e.code)) throw e; // ein anderes Gerät war schneller: holen, zusammenführen, noch einmal
          const got = await http(`${FS}/${ROOT}/nutzer/${me.uid}/daten/${n}`, { headers: { Authorization: 'Bearer ' + await ticket() } }).catch(e => { if (e.http === 404) return null; throw e; }); if (got) { await take(n, body(got.fields)); st.v[n] = got.updateTime; } else delete st.v[n]; continue; } }
        if (st.neu[n] === z) delete st.neu[n]; await keep();
      }
    }
  }
  // Erst holen, dann senden. Läuft nie doppelt.
  function sync() {
    if (!me) return Promise.resolve(); if (run) { again = true; return run; }
    run = (async () => { state = 'läuft'; hear(); try { await load(); await pull(); await push(); st.ok = Date.now(); await keep(); state = Object.keys(st.neu).length ? 'offen' : ''; } catch (e) { cur = null; state = e.code === 'abgelaufen' ? 'abgelaufen' : e.code === 'netz' ? 'netz' : 'fehler'; console.warn('Abgleich', e.code, e.msg ?? ''); await keep().catch(() => {}); throw e; } finally { for (const c of changed) await S.fire(c); changed.clear(); run = null; hear(); if (again) { again = false; soon(500); } } })();
    return run;
  }
  const look = () => { if (me && document.visibilityState === 'visible' && navigator.onLine !== false) sync().catch(() => {}); };
  async function start(k) { me = k; if (!me) return; await load(); look(); setInterval(look, 60000); document.addEventListener('visibilitychange', look); addEventListener('online', look); }

  // ---------- Anmelden, abmelden, löschen ----------
  const login = async (mail, pw, create) => enter(await auth(create ? 'signUp' : 'signInWithPassword', { email: mail.trim(), password: pw, returnSecureToken: true }));
  const reset = mail => auth('sendOobCode', { requestType: 'PASSWORD_RESET', email: mail.trim() });
  async function markAll() { await load(); for (const c of ['sets', 'decks']) for (const [i] of await S.raw.all(c)) st.neu[(c === 'sets' ? 's_' : 'd_') + i] ??= 1; await keep(); }
  async function logout() { if (Object.keys((await load()).neu).length) await sync(); if (Object.keys(st.neu).length) throw fail('offen'); clearTimeout(timer); me = null; await S.raw.del('intern', 'konto'); }
  async function remove(pw) { // löscht alles in der Wolke, die Karten bleiben auf diesem Gerät
    const old = me.uid; const r = await auth('signInWithPassword', { email: me.mail, password: pw, returnSecureToken: true }); id = r.idToken; bis = Date.now() + 3e6; clearTimeout(timer); if (run) await run.catch(() => {});
    for (;;) { const l = (await fs(`/nutzer/${old}:runQuery`, { structuredQuery: { from: [{ collectionId: 'daten' }], select: { fields: [{ fieldPath: '__name__' }] }, limit: 300 } })).filter(x => x.document); if (!l.length) break; await fs(':commit', { writes: l.map(x => ({ delete: x.document.name })) }); }
    await auth('delete', { idToken: id }); me = null; await S.raw.del('intern', 'konto'); await S.raw.del('intern', 'abgleich-' + old); return old;
  }
  return { start, save, login, reset, logout, remove, sync, touch, markAll, say, join, onState: f => { hear = f; }, get me() { return me; }, get state() { return state; }, get ok() { return st?.ok ?? 0; }, get open() { return Object.keys(st?.neu ?? {}).length; } };
};
if (typeof module !== 'undefined') module.exports = Konto;
