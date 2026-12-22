// The player's profile and everything that changes it. The game only talks to this file, never to storage, the server or a store directly.
// CONTRACT (keep these names and shapes):
//   const acct = await openAccount({ onChange })      onChange(profile) runs after every change
//   acct.profile                                      current profile (economy.js shape), treat as read-only
//   acct.online                                       true when a server owns the profile, false when it lives on this phone
//   await acct.finishMatch(result)                    -> applyMatch() result: { ok, profile, xp, lp, levels, got, missions }
//   await acct.buy(kind, id)                          -> { ok } | { ok:false, code } with code unknown|owned|level|poor|locked|max|offline
//   await acct.equip(slot, id, weapon)                -> same
//   acct.store.available                              true only when real purchases can really be made here
//   acct.store.reason                                 when not available: 'web' | 'setup' | 'offline'
//   await acct.store.products()                       -> [{ id, price }] price is the store's own localised text, only products the store returned
//   await acct.store.purchase(productId)              -> { ok, got } | { ok:false, code: 'cancelled'|'pending'|'failed'|'unavailable' }
//   await acct.store.restore()                        -> { ok, count }
// Also there, not needed by the game: acct.debt (LP that was refunded after it had been spent; earned LP pays it back first).
// store.available can turn true or false later, when the server or the shop answers: onChange runs then too.
//
// With a server: `base` is the profile the server last sent. Matches and equips that have not reached it yet wait in a queue that survives
// a restart, and the profile shown is base plus that queue. The server decides what everything was really worth.
import * as E from './economy.js';
import { SERVER } from './config.js';

const KEY = 'ararena.profile', ACC = 'ararena.account', PLUGIN = 'NativePurchases', own = Object.hasOwn;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); }), once = f => { let run = null; return () => run ||= f().finally(() => run = null); };
const whole = v => Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0, uuid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const clean = r => ({ mode: String(r?.mode), won: r?.won === true, ...Object.fromEntries(['seconds', 'score', 'wave', 'kills', 'heads', 'bosses', 'gadgets'].map(k => [k, whole(r?.[k])])) });
const heal = x => { try { return E.sanitize(x); } catch { return E.newProfile(); } };                               // whatever is on the disk, the game must start
const limit = ms => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };   // iPhone before iOS 16
const usable = u => /^https:\/\/[^/]/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);          // a real server must be encrypted

export async function openAccount({ onChange = () => { }, server = SERVER, fetch = (...a) => globalThis.fetch(...a), waitMs = 6000 } = {}) {
  const url = String(server || '').replace(/\/+$/, ''), cap = globalThis.Capacitor, native = !!cap?.isNativePlatform?.(), side = native && (cap.getPlatform?.() === 'ios' ? 'apple' : 'google');
  let p = heal(read(KEY)); const noStore = reason => ({ available: false, reason, products: async () => [], purchase: async () => ({ ok: false, code: 'unavailable' }), restore: async () => ({ ok: false, count: 0 }) });
  const local = r => { if (r.ok && r.profile) { p = r.profile; write(KEY, p); changes++; onChange(p); } return r; }; let changes = 0;
  const phone = { finishMatch: async r => local(E.applyMatch(p, r, Date.now())), buy: async (k, i) => local(E.buy(p, k, i)), equip: async (s, i, w) => local(E.equip(p, s, i, w)) };
  if (url && !usable(url)) console.warn('The server address must start with https://');
  if (!usable(url)) return { get profile() { return p; }, online: false, debt: 0, ...phone, store: noStore(native ? 'setup' : 'web') };

  // ---- the server's side of the story, and what it has not heard yet
  let st = read(ACC); if (!(st && typeof st.id === 'string' && typeof st.secret === 'string' && st.base)) st = null; else { st.base = heal(st.base); st.queue = Array.isArray(st.queue) ? st.queue : []; st.eq ||= {}; }
  let up = false, fresh = false, locked = false; const answers = new WeakMap(), ops = {};
  const keep = () => write(ACC, st), show = () => {
    if (st) { let q = st.base; for (const e of st.queue) q = E.applyMatch(q, e.result, e.at).profile; for (const e of Object.values(st.eq)) { const r = E.equip(q, e.slot, e.id, e.weapon); if (r.ok) q = r.profile; } p = q; } onChange(p);
  };
  // Answers can overtake each other, so an older version is ignored unless we are sure.
  const take = (b, sure) => { if (!b?.profile || (b.version < st.version && !sure)) return; st.base = E.sanitize(b.profile); st.version = b.version; st.debt = b.debt || 0; if (b.stores) st.stores = b.stores; };
  /** Returns the server's JSON, or null when it did not answer properly: no signal, a Wi-Fi login page, an overloaded server. */
  async function call(path, body, method = 'POST') {
    try {
      const r = await fetch(url + path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(st && { authorization: `Bearer ${st.id}.${st.secret}` }) }, ...(body && { body: JSON.stringify(body) }), signal: limit(12000), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      const b = await r.json(); if (typeof b?.ok !== 'boolean') throw 0; if (!b.ok && (r.status >= 500 || r.status === 429)) { up = r.status === 429; return null; }
      up = true; if (b.code === 'auth') { locked = true; up = false; return null; } return b;                     // locked: this server does not know us. Keep the key and keep playing; asking again will not help before a restart
    } catch { up = false; return null; }
  }
  async function join() {
    for (let i = 0; i < 3 && !st; i++) {
      const mark = changes, b = await call('/v1/accounts', { profile: p }); if (!b?.ok) return false;
      if (mark !== changes) continue;                                                                       // a match ended meanwhile: this account does not know about it, so ask for another
      st = { id: b.id, secret: b.secret, base: E.sanitize(b.profile), version: b.version, debt: b.debt || 0, stores: b.stores || {}, ticket: b.ticket, queue: [], eq: {} }; fresh = true; keep(); show();
    }
    return !!st;
  }
  async function sendQueue() {
    while (st.queue.length) {
      const e = st.queue[0]; if (!(e.ticket ||= st.ticket)) { const b = await call('/v1/match/start', {}); if (!b?.ok) return false; e.ticket = b.ticket; }
      st.ticket = null; keep();                                                                             // tied to this match on disk first, so a lost answer can be asked for again without being paid twice
      const b = await call('/v1/match/finish', { ticket: e.ticket, result: e.result }); if (!b) return false;
      st.queue.shift(); if (b.ok) { take(b); st.ticket = b.ticket; answers.set(e, b); } else console.warn('match refused', b.code); keep(); show();
    }
    if (!st.ticket) { const b = await call('/v1/match/start', {}); if (!b?.ok) return false; st.ticket = b.ticket; keep(); }
    return true;
  }
  async function sendEquips() { for (const [k, e] of Object.entries(st.eq)) { const b = await call('/v1/equip', { slot: e.slot, id: e.id, ...(e.weapon && { weapon: e.weapon }) }); if (!b) return false; take(b); if (st.eq[k] === e) delete st.eq[k]; keep(); show(); } return true; }
  // Try again after 5 seconds, then 10, 20 ... up to 5 minutes.
  const retry = f => { let t = 0, wait = 5000; return { later() { clearTimeout(t); t = setTimeout(f, wait); t.unref?.(); wait = Math.min(wait * 2, 3e5); }, reset() { clearTimeout(t); wait = 5000; } }; };
  const sync = once(async () => {
    if (locked) return; const was = up;
    let ok = st ? true : await join(); if (ok && !fresh) { const v = st.version, b = await call('/v1/profile', null, 'GET'); if (b?.ok) { take(b, v === st.version);   // the server is right even with an older version, for example after a backup was put back
      fresh = true; keep(); show(); } else ok = false; }
    ok = ok && await sendQueue() && await sendEquips();
    if (ok) { net.reset(); openShop(); } else net.later();                                                   // the shop runs on its own: a slow one must never hold up a match
    if (was !== up) onChange(p);
  }), net = retry(() => sync());
  // A call that arrives while a sync is running needs one more round, because that sync may already have passed its part.
  const push = async () => { await sync(); if (st && up && (st.queue.length || Object.keys(st.eq).length)) await sync(); };

  // ---- the shop: Google Play or the App Store through the native plugin. Nothing is ever granted here, only the server does that.
  const np = (m, o = {}) => cap.nativePromise(PLUGIN, m, o);
  const shop = (() => {
    let list = null, busy = false, listening = false, owed = false; const running = new Map(), done = new Map();
    const reason = () => !native ? 'web' : !st || !up || globalThis.navigator?.onLine === false ? 'offline' : !st.stores?.[side] || !list?.length ? 'setup' : null;
    const consumable = id => E.PRODUCTS[id].type === 'consumable';
    // The server has paid out: tell the shop the goods arrived. On Android the server already did; this only refreshes the phone's own list.
    const finish = tx => (side === 'apple' ? np('finishTransaction', { transactionId: tx.transactionId }) : consumable(tx.productIdentifier) ? np('consumePurchase', { purchaseToken: tx.purchaseToken }) : np('acknowledgePurchase', { purchaseToken: tx.purchaseToken })).catch(() => { });
    /** One paid transaction to the server. Answers { ok, got } or { ok: false, code }; 'pending' means it will be tried again. */
    function deliver(tx) {
      const id = tx?.transactionId; if (!id || !own(E.PRODUCTS, tx.productIdentifier) || !st) return Promise.resolve({ ok: false, code: 'failed' });
      if (side === 'google' && String(tx.purchaseState ?? '1') !== '1') return Promise.resolve({ ok: false, code: 'pending' }); if (done.has(id)) return Promise.resolve(done.get(id)); if (running.has(id)) return running.get(id);
      const run = (async () => {
        const b = await call('/v1/purchases', side === 'apple' ? { store: 'apple', jws: tx.jwsRepresentation } : { store: 'google', product: tx.productIdentifier, token: tx.purchaseToken });
        if (!b || b.code === 'pending') { if (!b) { owed = true; till.later(); } return { ok: false, code: 'pending' }; }
        if (!b.ok) { if (b.code === 'revoked' && side === 'apple') await finish(tx); return { ok: false, code: 'failed', why: b.code }; }   // not finished on purpose: Google gives the money back by itself after three days
        take(b); keep(); const r = { ok: true, got: b.got }; done.set(id, r); show(); await finish(tx); return r;
      })().finally(() => running.delete(id)); running.set(id, run); return run;
    }
    async function recover() { const { transactions = [] } = await np('getUnfinishedTransactions'); owed = false; for (const tx of transactions) await deliver(tx); return !owed; }
    async function open() {
      if (!native || !st?.stores?.[side]) return true;
      try {
        await np('configure', { autoFinishTransactions: false });
        if (!listening) { listening = true; cap.nativeCallback(PLUGIN, 'addListener', { eventName: 'transactionUpdated' }, tx => { if (tx) deliver(tx); }); }
        if (!list?.length) { const { products = [] } = await np('getProducts', { productIdentifiers: Object.keys(E.PRODUCTS), productType: 'inapp' }), price = new Map(products.map(x => [x.identifier, x.priceString])); list = Object.keys(E.PRODUCTS).filter(k => price.get(k)).map(id => ({ id, price: price.get(id) })); if (list.length) onChange(p); }
        return await recover();
      } catch (e) { console.warn('shop', e?.message); return false; }
    }
    return { open, face: {
      get available() { return reason() === null; }, get reason() { return reason() ?? undefined; },
      products: async () => { if (native && !list?.length) { await sync(); await openShop(); } return list ? list.map(x => ({ ...x })) : []; },
      async purchase(id) {
        if (reason() || busy || !list.some(x => x.id === id)) return { ok: false, code: 'unavailable' }; busy = true;
        try {
          let tx; try { tx = await np('purchaseProduct', { productIdentifier: id, productType: 'inapp', quantity: 1, appAccountToken: st.id, isConsumable: consumable(id), autoAcknowledgePurchases: false }); }
          catch (e) {
            const why = `${e?.code || ''} ${e?.message || ''}`; if (/USER_CANCELED|User cancelled/i.test(why)) return { ok: false, code: 'cancelled' }; if (/pending/i.test(why)) return { ok: false, code: 'pending' };
            if (!/ITEM_ALREADY_OWNED/.test(why)) return { ok: false, code: 'failed' };
            const { purchases = [] } = await np('getPurchases', { productType: 'inapp' }).catch(() => ({})); tx = purchases.find(x => x.productIdentifier === id); if (!tx) return { ok: false, code: 'failed' };   // paid earlier, never delivered
          }
          const r = await deliver(tx); return r.ok ? r : { ok: false, code: r.code };
        } finally { busy = false; }
      },
      async restore() {
        if (reason()) return { ok: false, count: 0 };
        try { if (side === 'apple') await np('restorePurchases'); const { purchases = [] } = await np('getPurchases', side === 'apple' ? { onlyCurrentEntitlements: true } : { productType: 'inapp' }); let count = 0, ok = true; for (const tx of purchases) { const r = await deliver(tx); if (r.ok) count++; else if (r.code === 'pending') ok = false; } return { ok, count }; } catch { return { ok: false, count: 0 }; }
      },
    } };
  })();

  const openShop = once(async () => { if (await shop.open()) till.reset(); else till.later(); }), till = retry(() => openShop());

  globalThis.addEventListener?.('online', () => { net.reset(); sync(); }); globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) { fresh = false; sync(); } });
  if (st) show(); sync();
  return {
    get profile() { return p; }, get online() { return !!st; }, get debt() { return st?.debt || 0; }, store: shop.face,
    async finishMatch(raw) {
      const result = clean(raw); if (!st) { const r = await phone.finishMatch(result); sync(); return r; }
      const guess = E.applyMatch(p, result, Date.now()), e = { result, at: Date.now() }; st.queue.push(e); if (st.queue.length > 100) st.queue.shift(); keep(); show();
      await Promise.race([push(), sleep(waitMs)]); const b = answers.get(e); return b ? { ok: true, profile: p, xp: b.xp, lp: b.lp, levels: b.levels, got: b.got, missions: b.missions } : { ...guess, profile: p };
    },
    async buy(kind, id) {
      if (!st) return phone.buy(kind, id); if (st.queue.length) await push();
      const k = kind + ':' + id, b = await call('/v1/buy', { kind, id, op: ops[k] ||= uuid() }); if (!b) { net.later(); return { ok: false, code: 'offline' }; }      // the same op next time: if this one did arrive, it is not charged again
      delete ops[k]; take(b); keep(); show(); return b.ok ? { ok: true, profile: p } : { ok: false, code: b.code === 'bad_request' ? 'unknown' : b.code };
    },
    async equip(slot, id, weapon) {
      if (!st) return phone.equip(slot, id, weapon); const r = E.equip(p, slot, id, weapon); if (!r.ok) return r;
      const k = slot === 'skin' ? 'skin:' + weapon : slot; delete st.eq[k]; st.eq[k] = { slot, id, ...(slot === 'skin' && { weapon }) }; keep(); show(); push(); return { ok: true, profile: p };
    },
  };
}
