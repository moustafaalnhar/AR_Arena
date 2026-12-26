// Accounts, matches, buying and purchases. The rules and prices come from the same economy.js the game ships with.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import * as E from '../www/js/economy.js';
import { MODES } from '../www/js/rules.js'; import { APP, OLDEST } from '../www/js/config.js';
import { Refused } from './jws.mjs';
import { googleKey } from './google.mjs'; import { nameKey } from './names.mjs';
import en from '../www/js/lang/en.js';
import { trusted } from '../www/js/import.js';
import { createSocial } from './social.mjs';
import { createKeep } from './keep.mjs';

const HOUR = 36e5, OFFLINE = 12 * HOUR, TICKET_LIFE = 7 * 24 * HOUR;
const LISTS = ['weapons', 'skins', 'medals'], sha = s => createHash('sha256').update(s).digest(), own = Object.hasOwn;
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

// ---- strict shapes: every field is known, typed and bounded, anything else is refused
const bad = why => { throw new Refused('bad_request', why); };
export function shape(o, spec) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) bad('object expected');
  for (const k of Object.keys(o)) if (!own(spec, k)) bad('unknown field');
  const out = {}; for (const k of Object.keys(spec)) { const v = own(o, k) ? o[k] : undefined; if (!spec[k](v)) bad('field ' + k); out[k] = v; } return out;
}
const opt = f => v => v === undefined || f(v), num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0, name = v => typeof v === 'string' && /^[a-z][a-z0-9_]{0,31}(\.[a-z]{1,16})?$/.test(v), oneOf = (...l) => v => l.includes(v), text = max => v => typeof v === 'string' && v.length > 0 && v.length <= max;
const RESULT = { mode: oneOf('solo', 'team', 'last', ...Object.keys(MODES)), seconds: num, won: opt(v => typeof v === 'boolean'), ...Object.fromEntries(['score', 'wave', 'kills', 'heads', 'bosses', 'gadgets'].map(k => [k, opt(num)])) };
export const SHAPES = {
  create: o => shape(o, { profile: opt(v => v === null || (typeof v === 'object' && !Array.isArray(v))) }),
  start: o => shape(o, {}),
  finish: o => { const r = shape(o, { ticket: text(300), result: v => !!v }); r.result = shape(r.result, RESULT); return r; },
  buy: o => shape(o, { kind: oneOf('weapon', 'skin', 'medal', 'upgrade', 'mate', 'paint', 'trial'), id: name, op: opt(v => typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v)) }),
  equip: o => shape(o, { slot: oneOf('weapon', 'skin', 'medal', 'role', 'paint'), id: v => v === null || name(v), weapon: opt(name) }),
  oops: o => shape(o, { app: v => Number.isInteger(v) && v >= 0 && v < 1e6, place: v => typeof v === 'string' && /^[a-z]{1,12}$/.test(v), text: text(300), stack: v => typeof v === 'string' && v.length <= 1500, phone: v => typeof v === 'string' && v.length <= 200 }),
  none: o => shape(o, {}), proof: o => shape(o, { room: v => typeof v === 'string' && /^[A-Z2-9]{4,8}$/.test(v) }), vouch: o => shape(o, { room: v => typeof v === 'string' && /^[A-Z2-9]{4,8}$/.test(v), proof: text(64) }),
  register: o => shape(o, { user: text(80), pass: text(400) }), login: o => shape(o, { user: text(80), pass: text(400), keep: opt(oneOf('here', 'there')) }), password: o => shape(o, { old: opt(text(400)), code: opt(text(60)), pass: text(400) }),
  code: o => shape(o, { code: text(60), keep: opt(oneOf('here', 'there')) }),
  begin: o => shape(o, { method: oneOf('google', 'apple'), ret: text(300) }),
  finishLink: o => shape(o, { flow: text(64), verifier: text(64), code: text(64), keep: opt(oneOf('here', 'there')) }),
  name: o => shape(o, { name: text(200) }), id: o => shape(o, { id: text(40) }), answer: o => shape(o, { id: text(40), yes: v => typeof v === 'boolean' }), clan: o => shape(o, { name: text(200), tag: text(60) }),
  board: o => shape(o, { kind: oneOf('season', 'kills', 'wave'), scope: oneOf('world', 'friends', 'clan'), page: v => Number.isInteger(v) && v >= 0 && v < 20 }),
  order: o => shape(o, { product: name }), check: o => shape(o, { ref: opt(v => typeof v === 'string' && /^AR-[0-9a-f-]{36}$/.test(v)) }),
  purchase: o => o?.store === 'apple' ? shape(o, { store: oneOf('apple'), jws: text(20000) }) : shape(o, { store: oneOf('google'), product: name, token: text(1500) }),
};

const bring = (profile, t, early) => { try { return trusted(profile, t, early); } catch { bad('profile'); } };

export function createGame({ db, secret, apple = null, google = null, wayl = null, signIn = null, early = false, origins = [], now = Date.now, log = () => { } }) {
  if (typeof secret !== 'string' || secret.length < 32) throw Error('the ticket secret must have at least 32 characters');
  const proofs = new Map(), stores = { apple: !!apple, google: !!google }, social = createSocial({ db, now, log });
  const load = id => { const a = db.get('SELECT id, profile, version, debt, clock FROM accounts WHERE id = ?', id); if (!a) throw new Refused('auth'); return { ...a, profile: E.settle(E.sanitize(JSON.parse(a.profile)), now()) }; };
  // While Wayl is on trial its payments cost nothing, so only the players the owner named may use it.
  const mayPay = id => !!wayl && (wayl.env === 'live' || (u => !!u && wayl.testers.some(x => nameKey(x) === u.key))(db.get('SELECT key FROM logins WHERE account = ?', id)));
  const view = a => ({ profile: a.profile, version: a.version, debt: a.debt, stores: { ...stores, wayl: mayPay(a.id) } });
  const entry = (a, delta, balance, debt, kind, ref) => db.run('INSERT INTO ledger (account, at, delta, balance, debt, kind, ref, version) VALUES (?,?,?,?,?,?,?,?)', a.id, now(), delta, balance, debt, kind, ref, a.version + 1);
  // The only way a profile changes. Runs inside a transaction, writes the ledger, and fails if someone else changed the row first.
  // With `earned`, LP won by playing first pays back LP that was refunded after it had been spent. Bought LP is never withheld.
  function save(a, profile, kind, ref = '', { debt = a.debt, earned = false, clock = a.clock } = {}) {
    let delta = profile.lp - a.profile.lp, bal = a.profile.lp;
    if (delta || (debt !== a.debt)) { bal += delta; entry(a, delta, bal, debt, kind, ref); }
    if (earned && delta > 0 && debt > 0) { const back = Math.min(debt, delta); debt -= back; bal -= back; entry(a, -back, bal, debt, 'debt', ref); }
    const p = { ...profile, lp: bal };
    const r = db.run('UPDATE accounts SET profile = ?, version = version + 1, debt = ?, clock = ?, seen = ? WHERE id = ? AND version = ?', JSON.stringify(p), debt, clock, now(), a.id, a.version);
    if (r.changes !== 1) throw new Refused('retry', 'version', true); social.update(a.id, p);
    return { ...a, profile: p, version: a.version + 1, debt, clock };
  }

  const sign = (id, account, start) => createHmac('sha256', secret).update(`match|${id}|${account}|${start}`).digest('base64url');
  function ticket(a, start) { const id = randomUUID(); db.run('INSERT INTO tickets (id, account, start, issued) VALUES (?,?,?,?)', id, a.id, start, now()); return `${id}.${start}.${sign(id, a.id, start)}`; }

  // ---- purchases
  const units = (product, q) => E.PRODUCTS[product].type === 'consumable' ? q : 1;
  const consumable = product => own(E.PRODUCTS, product) && E.PRODUCTS[product].type === 'consumable';
  function settle(accountId, t) {
    return db.tx(() => {
      const row = db.get('SELECT * FROM purchases WHERE key = ?', t.key) || (t.order && db.get('SELECT * FROM purchases WHERE order_id = ?', t.order)), a = load(accountId);
      if (row) { if (row.portion >= 1) throw new Refused('revoked'); if (row.account !== a.id) throw new Refused('claimed'); return { ...view(a), got: { lp: 0, weapons: [], skins: [], medals: [] }, repeat: true, key: row.key }; }
      if (t.revoked) throw new Refused('revoked'); if (t.shared) throw new Refused('invalid', 'family sharing');
      if (t.owner && t.owner !== a.id) throw new Refused('claimed', 'bought by another account');
      if (t.consumed) throw new Refused('claimed', 'already used');                             // used up, yet unknown to us: never paid out twice
      if (!own(E.PRODUCTS, t.product)) throw new Refused('invalid', 'product');
      let p = a.profile; const got = { lp: 0, weapons: [], skins: [], medals: [] };
      for (let i = 0, n = units(t.product, t.quantity); i < n; i++) { const r = E.grantProduct(p, t.product, `${t.key}#${i}`, now()); if (!r.ok || r.repeat) throw new Refused('invalid', 'grant'); p = r.profile; got.lp += r.got.lp; if (r.got.pass) got.pass = r.got.pass; for (const k of LISTS) got[k].push(...r.got[k]); }
      db.run('INSERT INTO purchases (key, store, order_id, account, product, quantity, env, token, got, finished, created, updated) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', t.key, t.store, t.order, a.id, t.product, t.quantity, t.env, t.token ?? null, JSON.stringify(got), t.store === 'google' ? 0 : 1, now(), now());
      return { ...view(save(a, p, 'purchase', t.key)), got, key: t.key };
    });
  }
  // Tells Google the goods were delivered. Safe to repeat; the sweep repeats it until it works.
  async function finish(key) {
    const r = db.get(`SELECT product, token FROM purchases WHERE key = ? AND store = 'google' AND finished = 0 AND portion < 1`, key); if (!r || !google) return;
    try { await google.finish(r.product, r.token, consumable(r.product)); db.run('UPDATE purchases SET finished = 1, updated = ? WHERE key = ?', now(), key); }
    catch (e) { if (!e.retry) { const t = await google.purchase(r.product, r.token).catch(() => null); if (t && (t.consumed || (t.acknowledged && !consumable(r.product)))) return void db.run('UPDATE purchases SET finished = 1, updated = ? WHERE key = ?', now(), key); } log('finish_failed', { key, why: e.message }); }
  }
  function strip(p, k, x) { p[k] = p[k].filter(i => i !== x); if (k === 'weapons') { if (p.eq.weapon === x) p.eq.weapon = E.START_WEAPON; delete p.eq.skins[x]; } if (k === 'skins') for (const w of Object.keys(p.eq.skins)) if (p.eq.skins[w] === x) delete p.eq.skins[w]; if (k === 'medals' && p.eq.medal === x) p.eq.medal = null; }
  /** The store gave money back: `portion` is the refunded share, 0 to 1. Repeats and late or out of order news change nothing. */
  function revoke(store, key, portion, at, env = 'Production') {
    return db.tx(() => {
      const row = db.get('SELECT * FROM purchases WHERE key = ?', key), t = now();
      if (!row) { if (portion >= 1) db.run(`INSERT INTO purchases (key, store, env, got, portion, finished, event_at, created, updated) VALUES (?,?,?,'{}',1,1,?,?,?)`, key, store, env, at, t, t); return 'unknown'; }   // refunded before we ever saw it: remembered, so it can never be claimed
      if (at < row.event_at || portion <= row.portion) return 'old';
      if (!row.account) return 'old';
      const a = load(row.account), p = structuredClone(a.profile), got = JSON.parse(row.got), live = got.pass && p.season.n === got.pass && p.season.pass; if (live && portion >= 1) { got.lp = 0; for (let i = 0; i <= E.tierOf(p.season.xp); i++) { const g = E.passReward(got.pass, i); got.lp += g.lp; for (const x of g.skins || []) if (!got.skins.includes(x)) got.skins.push(x); } delete p.season.pass; }      // what the pass has paid since
      const want = Math.round(got.lp * portion) - row.taken, take = Math.min(p.lp, want);
      p.lp -= take;
      if (portion >= 1) {
        p.bought = p.bought.filter(b => !b.txn.startsWith(key + '#'));
        const level = E.levelOf(p.xp), others = db.all('SELECT key, product, got FROM purchases WHERE account = ? AND key <> ? AND portion < 1', a.id, key);
        for (const k of LISTS) for (const x of got[k]) {
          let kept = false; for (let n = 2; n <= level && !kept; n++) kept = !!E.levelReward(n)[k]?.includes(x);      // the player had also earned it
          const o = kept ? null : others.find(q => own(E.PRODUCTS, q.product) && E.PRODUCTS[q.product].give[k]?.includes(x));
          if (o) { const g = JSON.parse(o.got); if (!g[k].includes(x)) g[k].push(x); o.got = JSON.stringify(g); db.run('UPDATE purchases SET got = ? WHERE key = ?', o.got, o.key); } else if (!kept) strip(p, k, x);   // also paid for elsewhere: that purchase carries it now
        }
      }
      db.run('UPDATE purchases SET portion = ?, taken = taken + ?, event_at = ?, updated = ? WHERE key = ?', portion, want, at, t, key);
      save(a, p, 'refund', key, { debt: a.debt + want - take }); log('refund', { key, portion, debt: want - take }); return 'revoked';
    });
  }
  /** Apple took a refund back, for example after a dispute: the player gets the goods again. */
  function unrevoke(key, at) {
    return db.tx(() => {
      const row = db.get('SELECT * FROM purchases WHERE key = ?', key); if (!row || at < row.event_at || !row.portion) return 'old';
      if (!row.account) { db.run('DELETE FROM purchases WHERE key = ?', key); return 'open'; }
      const a = load(row.account), p = structuredClone(a.profile), got = JSON.parse(row.got), pay = Math.min(a.debt, row.taken);
      p.lp += row.taken - pay; if (got.pass && got.pass === p.season.n) p.season.pass = true; for (const k of LISTS) for (const x of got[k]) if (!p[k].includes(x)) p[k].push(x);
      if (row.portion >= 1) for (let i = 0; i < units(row.product, row.quantity); i++) p.bought.push({ id: row.product, txn: `${key}#${i}` });
      db.run('UPDATE purchases SET portion = 0, taken = 0, event_at = ?, updated = ? WHERE key = ?', at, now(), key); save(a, p, 'refund_reversed', key, { debt: a.debt - pay }); return 'granted';
    });
  }
  // The store says someone paid, and names our account: deliver even if the phone never came back with the receipt.
  function deliver(t) { if (!t.owner || !db.get('SELECT 1 FROM accounts WHERE id = ?', t.owner)) return 'no account'; try { settle(t.owner, t); return 'granted'; } catch (e) { if (!(e instanceof Refused) || e.retry) throw e; return e.code; } }
  const keep = createKeep({ db, now, load, view, save, ticket, social, signIn, origins, finish, log });
  const seen = id => !!db.get('SELECT 1 FROM notices WHERE id = ?', id), mark = id => db.run('INSERT OR IGNORE INTO notices (id, at) VALUES (?,?)', id, now());
  async function partial(token) { const row = db.get('SELECT product, quantity FROM purchases WHERE key = ? AND account IS NOT NULL', googleKey(token)); if (!row) return null; const left = await google.remaining(row.product, token); return left === null ? null : Math.max(0, Math.min(1, 1 - left / row.quantity)); }
  async function voidGoogle(token, isPartial, at) { const share = isPartial ? await partial(token) : 1; if (share) return revoke('google', googleKey(token), share, at); return 'old'; }

  // ---- Wayl: the phone asks for an order, the player pays on Wayl's page, and Wayl tells us. Goods are only ever given after Wayl itself confirmed the payment to this server.
  const LABEL = id => { const p = E.PRODUCTS[id]; return 'AR Arenas: ' + (p.give.pass ? 'Season pass' : p.type === 'consumable' ? `${p.give.lp.toLocaleString('en')} LP` : { bundle_rifle: 'Thunder pack', bundle_smg: 'Lightning pack', bundle_heavy: 'Heavy pack', bundle_sniper: 'Sniper pack', skins_epic: 'Epic skins' }[id] || ((k, x) => k === 'gun' ? en[x] : k === 'skin' ? `${en['s_' + x]} skin` : k === 'set' ? `${en[x]} + ${en['s_' + E.PAIRS[x][0]]} skin` : id)(...id.split('_'))); };
  const payKey = ref => 'wayl:' + ref, close = (ref, state) => db.run('UPDATE orders SET state = ?, updated = ? WHERE ref = ?', state, now(), ref);
  /** Brings one order up to date with what Wayl said about it */
  function book(o, w) {
    if (w.state === 'paid' && o.state !== 'paid') {
      if (w.ref !== o.ref || w.currency !== 'IQD' || !(w.total >= o.iqd)) { log('pay_wrong', { ref: o.ref, total: w.total }); return null; }
      if (o.env !== wayl.env) { close(o.ref, 'dead'); return null; }                                          // a trial payment that finished after the trial
      if (!o.account) { log('pay_nobody', { ref: o.ref, iqd: o.iqd }); close(o.ref, 'paid'); return null; }     // the account was deleted meanwhile: give this money back by hand
      return db.tx(() => { const r = settle(o.account, { key: payKey(o.ref), store: 'wayl', order: o.ref, owner: o.account, product: o.product, quantity: 1, env: o.env === 'live' ? 'Production' : 'Test' }); close(o.ref, 'paid'); log('paid', { ref: o.ref, product: o.product, iqd: o.iqd, env: o.env }); return r; });
    }
    if (w.state === 'returned') { if (o.state === 'paid') revoke('wayl', payKey(o.ref), 1, now()); else close(o.ref, 'dead'); } else if (w.state === 'dead' && o.state === 'open') close(o.ref, 'dead');
    return null;
  }
  const order = ref => db.get('SELECT * FROM orders WHERE ref = ?', ref), chunks = l => Array.from({ length: Math.ceil(l.length / 100) }, (_, i) => l.slice(i * 100, i * 100 + 100));
  async function compare(rows) { let n = 0; for (const part of chunks(rows)) for (const w of await wayl.many(part.map(r => r.ref))) { const o = order(w.ref); if (o && book(o, w)) n++; } return n; }
  const pay = {
    async order(id, { product }) {
      if (!mayPay(id)) throw new Refused('unavailable'); if (!own(E.PRODUCTS, product)) throw new Refused('invalid', 'product'); const a = load(id), t = now(), g = E.PRODUCTS[product], iqd = E.iqd(product);
      if (g.give.pass ? a.profile.season.pass : g.type === 'once' && (a.profile.bought.some(b => b.id === product) || (!g.give.lp && LISTS.every(k => (g.give[k] || []).every(x => a.profile[k].includes(x)))))) return { ok: false, code: 'owned', ...view(a) };
      const same = db.get(`SELECT ref, url FROM orders WHERE account = ? AND product = ? AND iqd = ? AND env = ? AND state = 'open' AND url IS NOT NULL AND created > ? ORDER BY created DESC`, id, product, iqd, wayl.env, t - 45 * 6e4); if (same) return { ok: true, ...same, iqd };   // the page he left a moment ago, so that nothing is paid twice
      if (db.get('SELECT count(*) n FROM orders WHERE account = ? AND created > ?', id, t - HOUR).n >= 15) throw new Refused('slow_down');
      const ref = 'AR-' + randomUUID(); db.run('INSERT INTO orders (ref, account, product, iqd, env, created, updated) VALUES (?,?,?,?,?,?,?)', ref, id, product, iqd, wayl.env, t, t);
      const url = await wayl.create({ ref, iqd, label: LABEL(product) }).catch(e => { close(ref, 'dead'); throw e; }); db.run('UPDATE orders SET url = ? WHERE ref = ?', url, ref); return { ok: true, ref, url, iqd };
    },
    /** One order, or without a number all open ones of this player. */
    async check(id, { ref }) {
      if (!wayl) throw new Refused('unavailable'); const t = now(), mine = ref ? [order(ref)].filter(o => o?.account === id) : db.all(`SELECT * FROM orders WHERE account = ? AND state = 'open' AND created > ? ORDER BY created DESC LIMIT 20`, id, t - 72 * HOUR); if (ref && !mine.length) throw new Refused('not_found');
      let n = 0, state = 'open'; for (const o of mine) { if (o.state !== 'open' || t - o.asked < 2000) continue; db.run('UPDATE orders SET asked = ? WHERE ref = ?', t, o.ref); const w = await wayl.get(o.ref); if (w.state === 'busy') state = 'busy'; if (book(order(o.ref), w)) n++; }
      const o = ref && order(ref); if (o && o.state !== 'open') state = o.state; const row = state === 'paid' && db.get('SELECT got FROM purchases WHERE key = ?', payKey(ref)); return { ok: true, state, count: n, ...(row && { got: JSON.parse(row.got) }), ...view(load(id)) };
    },
    async notice(raw, sign) { if (!wayl) throw new Refused('unavailable', '', true); const ref = wayl.message(raw, sign); if (ref === null) throw new Refused('invalid', 'signature'); const o = ref && order(ref); if (!o) return 'unknown'; try { book(o, await wayl.get(ref)); return order(ref).state; } catch (e) { log('pay_later', { ref, why: e.message }); return 'later'; } },   // the next round asks again
    /** Every few minutes: orders whose message never arrived. */
    async round() { if (!wayl) return; const t = now(); await compare(db.all(`SELECT ref FROM orders WHERE state = 'open' AND url IS NOT NULL AND created BETWEEN ? AND ? LIMIT 1000`, t - 3 * HOUR, t - 6e4)); },
    /** A few times a day: late payments, refunds, and the end of a trial. */
    async sweep() {
      if (!wayl) return; const t = now(); await compare(db.all(`SELECT ref FROM orders WHERE (state = 'open' AND url IS NOT NULL AND created > ?) OR (state = 'paid' AND account IS NOT NULL AND created > ?) LIMIT 5000`, t - 72 * HOUR, t - 60 * 24 * HOUR));
      for (const [ref, iqd] of await wayl.refunds()) { const o = order(ref); if (o?.state === 'paid' && o.account) revoke('wayl', payKey(ref), Math.min(1, iqd / o.iqd), t); }
      db.run(`UPDATE orders SET state = 'dead', updated = ? WHERE state = 'open' AND created < ?`, t, t - 72 * HOUR); db.run(`DELETE FROM orders WHERE state = 'dead' AND created < ?`, t - 60 * 24 * HOUR);
      if (wayl.env === 'live') for (const r of db.all(`SELECT key FROM purchases WHERE store = 'wayl' AND env = 'Test' AND portion < 1 AND account IS NOT NULL`)) revoke('wayl', r.key, 1, t, 'Test');                 // what was bought with play money goes back
    },
  };

  return {
    pay, stores: { ...stores, wayl: wayl ? wayl.env : false }, SHAPES, social, keep,
    app: () => ({ ok: true, latest: APP, oldest: OLDEST }),
    /* An error in the game on somebody's phone. The same one is counted, not stored again. No account, no address. Read them with server/errors.mjs */
    oops({ app, place, text, stack, phone }) { const key = sha([app, text, stack.split('\n').slice(0, 3).join()].join('|')).toString('base64url').slice(0, 16), t = now(); if (!db.run('UPDATE oops SET n = n + 1, last = ?, phone = ? WHERE key = ?', t, phone, key).changes && db.get('SELECT count(*) n FROM oops').n < 2000) db.run('INSERT INTO oops (key, app, place, text, stack, phone, first, last) VALUES (?,?,?,?,?,?,?,?)', key, app, place, text, stack, phone, t, t); return { ok: true }; },
    /** Bearer "<id>.<secret>". Only a hash of the secret is stored; it is 32 random bytes, so a plain SHA-256 cannot be guessed back. */
    auth(header) {
      const m = /^Bearer ([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(header || ''), row = m && db.get('SELECT secret_hash FROM accounts WHERE id = ?', m[1]);
      const good = same(sha(m ? m[2] : ''), row ? Buffer.from(row.secret_hash) : Buffer.alloc(32)); if (!row || !good) throw new Refused('auth'); return m[1];
    },
    create({ profile }) {
      const id = randomUUID(), key = randomBytes(32).toString('base64url'), t = now(), p = profile ? bring(profile, t, early) : E.newProfile();
      return db.tx(() => { db.run('INSERT INTO accounts (id, secret_hash, profile, clock, created, seen) VALUES (?,?,?,?,?,?)', id, sha(key), JSON.stringify(p), t, t, t); if (p.lp) entry({ id, version: 0 }, p.lp, p.lp, 0, 'import', ''); const a = load(id); social.update(id, a.profile); return { id, secret: key, ...view(a), ticket: ticket(a, t), link: keep.state(id), me: social.me(id) }; });
    },
    profile: id => { db.run('UPDATE accounts SET seen = ? WHERE id = ?', now(), id); return { ...view(load(id)), link: keep.state(id), me: social.me(id) }; },
    /* What a player owns, for the phone that hosts a room. A changed app can claim any weapon; this one asks the server. The proof is a random word that works
       for one room and ten minutes, and says nothing about the account to the players who see it. Kept in memory only. */
    proof(id, room) { const t = now(); load(id); for (const [k, v] of proofs) { if (v.until > t && proofs.size < 50000) break; proofs.delete(k); } const w = randomBytes(24).toString('base64url'); proofs.set(w, { id, room, until: t + 600000 }); return { ok: true, proof: w }; },
    vouch(room, word) { const v = proofs.get(word); if (!v || v.room !== room || v.until <= now()) return { ok: true, valid: false }; let p; try { p = load(v.id).profile; } catch { return { ok: true, valid: false }; } return { ok: true, valid: true, weapons: [...p.weapons, E.trying(p, now())].filter(Boolean), medals: p.medals }; },
    start: id => db.tx(() => ({ ticket: ticket(load(id), now()) })),
    finish(id, { ticket: tk, result }) {
      const [tid, start, sig, rest] = tk.split('.');
      if (rest !== undefined || !sig || !/^\d{1,15}$/.test(start) || !same(sha(sig), sha(sign(tid, id, start)))) throw new Refused('ticket');
      return db.tx(() => {
        const row = db.get('SELECT * FROM tickets WHERE id = ? AND account = ?', tid, id), t = now(), a = load(id);
        if (row?.used) return { ...JSON.parse(row.outcome), ...view(a), repeat: true, ticket: ticket(a, Math.max(a.clock, t - OFFLINE)) };   // the first answer got lost on the way
        if (!row || row.issued < t - TICKET_LIFE) throw new Refused('expired');
        // Only our own clock counts. a.clock makes sure the same minute is never paid twice, however many tickets someone collects.
        const from = Math.max(row.start, a.clock, t - OFFLINE), seconds = Math.min(result.seconds, Math.max(0, Math.floor((t - from) / 1000)));
        const r = E.applyMatch(a.profile, { ...result, seconds }, t), b = save(a, r.profile, 'match', tid, { earned: true, clock: Math.max(a.clock, from + Math.floor(seconds) * 1000) });
        const outcome = { ok: true, xp: r.xp, lp: r.lp, levels: r.levels, tiers: r.tiers, got: r.got, missions: r.missions };
        db.run('UPDATE tickets SET used = ?, outcome = ? WHERE id = ?', t, JSON.stringify(outcome), tid);
        return { ...outcome, ...view(b), ticket: ticket(b, Math.max(b.clock, t - OFFLINE)) };
      });
    },
    buy(id, { kind, id: item, op }) {
      return db.tx(() => {
        const a = load(id), tag = `${op}|${kind}:${item}`; if (op && db.get('SELECT 1 FROM ops WHERE account = ? AND op = ?', id, tag)) return { ok: true, ...view(a), repeat: true };
        const r = E.buy(a.profile, kind, item, now()); if (!r.ok) return { ok: false, code: r.code, ...view(a) };
        if (op) db.run('INSERT INTO ops (account, op, at) VALUES (?,?,?)', id, tag, now());
        return { ok: true, ...view(save(a, r.profile, 'buy', `${kind}:${item}`)) };
      });
    },
    equip: (id, { slot, id: item, weapon }) => db.tx(() => { const a = load(id), r = E.equip(a.profile, slot, item, weapon, now()); return r.ok ? { ok: true, ...view(save(a, r.profile, 'equip')) } : { ok: false, code: r.code, ...view(a) }; }),
    async purchase(id, body) {
      const side = body.store === 'apple' ? apple : google; if (!side) throw new Refused('unavailable');
      let t; if (body.store === 'apple') t = apple.transaction(body.jws);
      else { if (!own(E.PRODUCTS, body.product)) throw new Refused('invalid', 'product'); const k = googleKey(body.token), row = db.get('SELECT portion, account FROM purchases WHERE key = ?', k); if (row?.portion >= 1) throw new Refused('revoked'); if (row && row.account !== id) throw new Refused('claimed'); t = row ? { key: k } : await google.purchase(body.product, body.token); }
      if (t.store === 'apple' && t.type !== undefined && own(E.PRODUCTS, t.product) && t.type !== (consumable(t.product) ? 'Consumable' : 'Non-Consumable')) log('product_type', { product: t.product, type: t.type });
      const { key, ...r } = settle(id, t); if (body.store === 'google') await finish(key); return { ok: true, ...r };
    },
    async appleNotice(jws) {
      if (!apple) throw new Refused('unavailable', '', true); const n = apple.notification(jws); if (seen(n.id)) return 'repeat';
      return db.tx(() => {
        let r = 'ignored'; const x = n.tx;
        if (x && n.type === 'REFUND') r = revoke('apple', x.key, x.portion, n.at, x.env); else if (x && n.type === 'REVOKE') r = revoke('apple', x.key, 1, n.at, x.env); else if (x && n.type === 'REFUND_REVERSED') r = unrevoke(x.key, n.at); else if (x && n.type === 'ONE_TIME_CHARGE') r = deliver(x);
        mark(n.id); log('apple_notice', { type: n.type, result: r }); return r;
      });
    },
    async googleNotice(authorization, body) {
      if (!google) throw new Refused('unavailable', '', true); const n = await google.push(authorization, body); if (seen('g:' + n.id)) return 'repeat';
      let r = 'ignored'; const v = n.voidedPurchaseNotification, o = n.oneTimeProductNotification;
      if (v && v.productType === 2 && typeof v.purchaseToken === 'string') r = await voidGoogle(v.purchaseToken, v.refundType === 2, +n.eventTimeMillis || now());
      else if (o?.notificationType === 1 && own(E.PRODUCTS, o.sku)) { try { const t = await google.purchase(o.sku, o.purchaseToken); r = deliver(t); if (r === 'granted') await finish(t.key); } catch (e) { if (!(e instanceof Refused) || e.retry) throw e; r = e.code; } }
      mark('g:' + n.id); log('google_notice', { result: r }); return r;
    },
    /** Every few hours: finish what Google still thinks is open, catch refunds whose message never arrived, and drop old rows. */
    async sweep() {
      const t = now(); db.run('DELETE FROM tickets WHERE issued < ?', t - TICKET_LIFE - 24 * HOUR); db.run('DELETE FROM ops WHERE at < ?', t - 30 * 24 * HOUR); db.run('DELETE FROM oops WHERE last < ?', t - 60 * 24 * HOUR); db.run('DELETE FROM notices WHERE at < ?', t - 60 * 24 * HOUR);
      keep.tidy(); await pay.sweep().catch(e => log('pay_sweep_failed', { why: e.message })); if (!google) return;
      for (const r of db.all(`SELECT key FROM purchases WHERE store = 'google' AND finished = 0 AND portion < 1 LIMIT 500`)) await finish(r.key);
      for (const v of await google.voided()) await voidGoogle(v.token, v.partial, v.at || t);
    },
  };
}
