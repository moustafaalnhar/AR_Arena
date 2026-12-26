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
//   acct.store.way                                    'wayl' (a payment page, prices in dinars as { id, iqd }) or 'store'
//   await acct.store.restore()                        -> { ok, count }
//   acct.link = { available, methods, linked, hasCode, createCode(), useCode(code, keep), signIn(method, keep), signOut() }
//       createCode -> { ok, code }. useCode and signIn -> { ok } | { ok:false, code:'conflict', there:{level,lp}, here:{level,lp} }: ask the player, then call
//       again with keep 'there' or 'here'. Other codes: wrong | limit | offline | cancelled | fail
//   acct.social = { available, me:{id,name,code}, setName(name), friends(), addFriend(code), answer(id, yes), removeFriend(id), block(id), report(id),
//                   clan(), createClan(name, tag), joinClan(code), leaveClan(), kick(id), board(kind, scope, page) }
//       -> { ok, ... } | { ok:false, code } with also rude | short | taken | full | self
//   await acct.proof(room)                            -> a word the host of this room can check, or null. await acct.vouch(word, room) -> null when nobody can say,
//                                                        otherwise { valid, weapons, medals }: what the player with this word really owns
//   await acct.deleteAccount() (also acct.remove())   deletes everything, here and on the server -> { ok } | { ok:false, code:'offline' }
//   acct.backup() -> text, await acct.restore(text) -> { ok }    only without a server
//   acct.moved                                        true when this account now lives on another phone, or was deleted
// Also there, not needed by the game: acct.debt (LP that was refunded after it had been spent; earned LP pays it back first).
// store.available can turn true or false later, when the server or the shop answers: onChange runs then too.
//
// With a server: `base` is the profile the server last sent. Matches and equips that have not reached it yet wait in a queue that survives
// a restart, and the profile shown is base plus that queue. The server decides what everything was really worth.
import * as E from './economy.js';
import { SERVER, CHANNEL } from './config.js';
import { trusted, toText, fromText } from './import.js';

const KEY = 'ararena.profile', ACC = 'ararena.account', PLUGIN = 'NativePurchases', own = Object.hasOwn;
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } };
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); }), once = f => { let run = null; return () => run ||= f().finally(() => run = null); };
const whole = v => Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0, uuid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const clean = r => ({ mode: String(r?.mode), won: r?.won === true, ...Object.fromEntries(['seconds', 'score', 'wave', 'kills', 'heads', 'bosses', 'gadgets'].map(k => [k, whole(r?.[k])])) });
const heal = x => { try { return E.sanitize(x); } catch { return E.newProfile(); } };                               // whatever is on the disk, the game must start
const limit = ms => { if (AbortSignal.timeout) return AbortSignal.timeout(ms); const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };   // iPhone before iOS 16
const usable = u => /^https:\/\/[^/]/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u);          // a real server must be encrypted

export async function openAccount({ onChange = () => { }, server = SERVER, fetch = (...a) => globalThis.fetch(...a), waitMs = 6000, channel = CHANNEL, beat = 3000 } = {}) {
  const url = String(server || '').replace(/\/+$/, ''), cap = globalThis.Capacitor, native = !!cap?.isNativePlatform?.(), side = native && (cap.getPlatform?.() === 'ios' ? 'apple' : 'google');
  let p = heal(read(KEY)); const noStore = reason => ({ available: false, reason, products: async () => [], purchase: async () => ({ ok: false, code: 'unavailable' }), restore: async () => ({ ok: false, count: 0 }) });
  const local = r => { if (r.ok && r.profile) { p = r.profile; write(KEY, p); changes++; onChange(p); } return r; }; let changes = 0;
  const phone = { finishMatch: async r => local(E.applyMatch(p, r, Date.now())), buy: async (k, i) => local(E.buy(p, k, i)), equip: async (s, i, w) => local(E.equip(p, s, i, w)) };
  if (url && !usable(url)) console.warn('The server address must start with https://');
  const clear = () => { p = E.newProfile(); changes++; try { localStorage.removeItem(ACC); localStorage.removeItem(KEY); } catch { } onChange(p); };
  if (!usable(url)) {
    const remove = async () => { clear(); return { ok: true }; };
    return { get profile() { return p; }, online: false, debt: 0, moved: false, ...phone, store: noStore(native ? 'setup' : 'web'), link: { available: false, methods: [], linked: [], hasCode: false }, social: { available: false, me: {} }, proof: async () => null, vouch: async () => null, remove, deleteAccount: remove,
      backup: () => toText(p), restore: async text => { const x = fromText(text); let q; try { q = x && trusted(x, Date.now()); } catch { } return q ? local({ ok: true, profile: q }) : { ok: false, code: 'wrong' }; } };
  }

  // ---- the server's side of the story, and what it has not heard yet
  let st = read(ACC); if (!(st && typeof st.id === 'string' && typeof st.secret === 'string' && st.base)) st = null; else { st.base = heal(st.base); st.queue = Array.isArray(st.queue) ? st.queue : []; st.eq ||= {}; }
  let up = false, fresh = false, locked = false, crowded = false; const answers = new WeakMap(), ops = {};
  const keep = () => write(ACC, st), show = () => {
    if (st) { let q = st.base; for (const e of st.queue) q = E.applyMatch(q, e.result, e.at).profile; for (const e of Object.values(st.eq)) { const r = E.equip(q, e.slot, e.id, e.weapon); if (r.ok) q = r.profile; } p = q; } p = E.settle(p, Date.now()); onChange(p);
  };
  // Answers can overtake each other, so an older version is ignored unless we are sure.
  const take = (b, sure) => { if (!b?.profile || (b.version < st.version && !sure)) return; st.base = E.sanitize(b.profile); st.version = b.version; st.debt = b.debt || 0; if (b.stores) st.stores = b.stores; know(b); };
  const know = b => { if (b.link) st.link = b.link; if (b.me) st.me = b.me; };
  /** Returns the server's JSON, or null when it did not answer properly: no signal, a Wi-Fi login page, an overloaded server. */
  async function call(path, body, method = 'POST') {
    try {
      const r = await fetch(url + path, { method, headers: { ...(body && { 'content-type': 'application/json' }), ...(st && { authorization: `Bearer ${st.id}.${st.secret}` }) }, ...(body && { body: JSON.stringify(body) }), signal: limit(12000), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      crowded = r.status === 429; const b = await r.json(); if (typeof b?.ok !== 'boolean') throw 0; if (!b.ok && (r.status >= 500 || r.status === 429)) { up = r.status === 429; return null; }
      up = true; if (b.code === 'auth') { locked = true; up = false; return null; } return b;                     // locked: this server does not know us. Keep the key and keep playing; asking again will not help before a restart
    } catch { up = crowded = false; return null; }
  }
  async function join() {
    for (let i = 0; i < 3 && !st; i++) {
      const mark = changes, b = await call('/v1/accounts', { profile: p }); if (!b?.ok) return false;
      if (mark !== changes) continue;                                                                       // a match ended meanwhile: this account does not know about it, so ask for another
      st = { id: b.id, secret: b.secret, base: E.sanitize(b.profile), version: b.version, debt: b.debt || 0, stores: b.stores || {}, ticket: b.ticket, queue: [], eq: {} }; know(b); fresh = true; keep(); show();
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
    if (ok) { net.reset(); openShop(); wayl.late(); } else net.later();                                                   // the shop runs on its own: a slow one must never hold up a match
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

  /* ---- Wayl: a payment page in the browser, for the Android version from our own website and for the browser game. Google Play and the App Store only allow their own shops, so copies from there never offer it.
     Nothing is granted here either: the server asks Wayl whether the money arrived, and this only waits for its answer. */
  const wayl = (() => {
    let busy = false; const on = () => !!st?.stores?.wayl && (native ? side === 'google' && channel === 'apk' : true), up_ = () => up && globalThis.navigator?.onLine !== false, DAYS = 72 * 36e5;
    const look = async ref => { const b = await call('/v1/pay/check', ref ? { ref } : {}); if (b?.ok) { take(b); keep(); show(); } return b; };
    async function purchase(id) {
      if (busy || !on() || !own(E.PRODUCTS, id)) return { ok: false, code: 'unavailable' }; const win = native ? null : globalThis.open('about:blank', 'arpay', 'popup,width=480,height=760'); if (!native && !win) return { ok: false, code: 'failed' }; busy = true;   // the window must open inside the tap
      try {
        const b = await call('/v1/pay/order', { product: id }); if (!b?.ok) { win?.close(); if (b?.profile) { take(b); keep(); show(); } return { ok: false, code: b?.code === 'unavailable' || !b ? 'unavailable' : 'failed' }; }
        let left = false, bad = false, after = 0, last = 'open'; const until = Date.now() + 20 * 6e4; st.pay = Date.now(); keep();
        if (native) { waiting = { flow: null, end: () => left = true }; hear(); plug('Browser', 'open', { url: b.url }).catch(() => bad = true); } else win.location.href = b.url;
        for (;;) {
          await sleep(beat); if (bad) return { ok: false, code: 'failed' }; if (win?.closed && globalThis.document?.hasFocus?.() !== false) left = true;
          const c = await look(b.ref); if (c?.ok) { last = c.state; if (last === 'paid') return { ok: true, got: c.got }; if (last === 'dead') return { ok: false, code: 'failed' }; }
          if (left && ++after >= 3) return { ok: false, code: last === 'busy' ? 'pending' : 'cancelled' }; if (Date.now() > until) return { ok: false, code: 'pending' };
        }
      } finally { busy = false; if (native) { waiting = null; plug('Browser', 'close').catch(() => { }); } else if (!win.closed) win.close(); }
    }
    return { on, purchase, get available() { return on() && up_(); }, get reason() { return up_() ? undefined : 'offline'; }, products: async () => Object.keys(E.PRODUCTS).map(id => ({ id, iqd: E.iqd(id) })),
      restore: async () => { const b = await look(); return b?.ok ? { ok: true, count: b.count } : { ok: false, count: 0 }; },
      late: async () => { if (st?.pay && !busy && on()) { if (Date.now() - st.pay > DAYS) delete st.pay; else await look(); } } };       // paid after the player had already come back
  })();
  const store = { get way() { return wayl.on() ? 'wayl' : 'store'; }, get available() { return (wayl.on() ? wayl : shop.face).available; }, get reason() { return (wayl.on() ? wayl : shop.face).reason; },
    products: () => (wayl.on() ? wayl : shop.face).products(), purchase: id => (wayl.on() ? wayl : shop.face).purchase(id), restore: () => (wayl.on() ? wayl : shop.face).restore() };

  const openShop = once(async () => { if (await shop.open()) till.reset(); else till.later(); }), till = retry(() => openShop());

  /* ---- keeping the account, and other people ---- */
  const refused = () => ({ ok: false, code: crowded ? 'limit' : 'offline' }), CODES = ['weak', 'wrong', 'limit', 'conflict', 'cancelled', 'rude', 'short', 'taken', 'full', 'self'], said = b => !b ? refused() : b.ok || CODES.includes(b.code) ? b : { ok: false, code: ['ticket', 'expired', 'unavailable', 'bad_request'].includes(b.code) ? 'wrong' : 'fail' };
  /** A request that needs an account. Waits for one if it is just being made. */
  async function send(path, body = {}) { if (!st) await sync(); if (!st || locked) return { ok: false, code: 'offline' }; const b = await call(path, body); if (b?.ok) { know(b); keep(); } return said(b); }
  /** The server gave this phone another account: everything waiting here belonged to the old one, so that was sent first. */
  function become(b) { if (!b.ok) return b; if (b.secret) { st = { id: b.id, secret: b.secret, base: heal(b.profile), version: b.version, debt: b.debt || 0, stores: b.stores || {}, ticket: b.ticket, queue: [], eq: {} }; know(b); locked = false; fresh = false; } keep(); show(); sync(); return { ok: true }; }
  /** This phone's account moved away: begin with an empty one, so that another can be brought in. */
  async function anew() { if (!locked) return; st = null; locked = false; p = E.newProfile(); changes++; write(KEY, p); await sync(); }
  let waiting = null; const RET = 'com.ararena.game://link';
  const plug = (name, m, o = {}) => cap.nativePromise(name, m, o);
  /** Opens the provider's own page and waits for the one-time code it leads to. */
  async function visit(method) {
    const win = native ? null : globalThis.open('about:blank', 'arena', 'popup,width=480,height=680'); if (!native && !win) return { ok: false, code: 'fail' };             // must happen inside the tap, before anything is awaited
    await anew(); if (st?.queue.length) await push(); const b = await send('/v1/links/begin', { method, ret: native ? RET : location.origin }); if (!b.ok) { win?.close(); return b; }
    const got = await new Promise(done => {
      let t = 0; const end = x => { clearInterval(t); globalThis.removeEventListener?.('message', page); done(x); }, page = e => { if (e.origin === url && e.data?.arArenaLink?.flow === b.flow) end(e.data.arArenaLink); };
      if (native) { waiting = { flow: b.flow, end }; hear(); plug('Browser', 'open', { url: b.url }).catch(() => end({ error: 'failed' })); } else { globalThis.addEventListener('message', page); win.location.href = b.url; t = setInterval(() => { if (win.closed) { clearInterval(t); setTimeout(() => end({ error: 'cancelled' }), 1500); } }, 500); }
    }); waiting = null; if (native) plug('Browser', 'close').catch(() => { }); if (!got.code) return { ok: false, code: got.error === 'failed' ? 'fail' : 'cancelled' }; return { ok: true, proof: { flow: b.flow, verifier: b.verifier, code: String(got.code) } };
  }
  let hearing = false; function hear() {
    if (hearing) return; hearing = true; cap.nativeCallback('App', 'addListener', { eventName: 'appUrlOpen' }, e => { if (!waiting || !e?.url?.startsWith(RET)) return; const q = new URLSearchParams(e.url.split('?')[1] || ''); if (q.get('flow') === waiting.flow) waiting.end({ code: q.get('code'), error: q.get('error') }); });
    cap.nativeCallback('Browser', 'addListener', { eventName: 'browserFinished' }, () => { const w = waiting; if (w) setTimeout(() => w.end({ error: 'cancelled' }), 1500); });
  }
  let proof = null; const link = {
    get available() { return true; }, get linked() { return st?.link?.linked || []; }, get hasCode() { return !!st?.link?.hasCode; }, get user() { return st?.link?.user || null; }, get server() { return up; },
    /** The guest's account gets a name and a password: everything stays where it is */
    async register(user, pass) { await anew(); if (st?.queue.length) await push(); const b = await send('/v1/links/register', { user, pass }); if (b.ok) { take(b); keep(); show(); } return b; },
    async logIn(user, pass, choice) { await anew(); if (!choice && st?.queue.length) await push(); return become(await send('/v1/links/login', { user, pass, ...(choice && { keep: choice }) })); },
    setPassword: (pass, { old, code } = {}) => send('/v1/links/password', { pass, ...(old && { old }), ...(code && { code }) }),
    /** Leaves the account on the server and begins a new guest here */
    async logOut() { if (st?.queue.length) { await push(); if (st.queue.length) return { ok: false, code: 'offline' }; } const b = await send('/v1/links/logout'); if (!b.ok) return b; st = null; locked = false; fresh = false; clear(); sync(); return { ok: true }; },
    // Apple asks for its own sign-in wherever another one is offered.
    get methods() { const m = st?.link?.methods || []; return side === 'apple' && !m.includes('apple') ? [] : [...m]; },
    async createCode() { const b = await send('/v1/links/code'); if (b.ok) { st.link = { ...st.link, hasCode: true }; keep(); } return b; },
    async useCode(text, choice) { await anew(); if (!choice && st?.queue.length) await push(); return become(await send('/v1/links/use', { code: String(text).slice(0, 60), ...(choice && { keep: choice }) })); },
    async signIn(method, choice) {
      if (!choice || proof?.method !== method) { proof = null; const v = await visit(method); if (!v.ok) return v; proof = { method, ...v.proof }; } const { method: _, ...x } = proof, b = await send('/v1/links/finish', { ...x, ...(choice && { keep: choice }) }); if (b.code !== 'conflict' && b.code !== 'offline') proof = null; return become(b);
    },
    signOut: () => send('/v1/links/drop'),
  };
  const social = { get available() { return !!st && up && !locked; }, get me() { return st?.me || {}; }, async setName(name) { const b = await send('/v1/social/name', { name }); if (b.ok) { st.me = { ...st.me, name: b.name }; keep(); onChange(p); } return b; },
    friends: () => send('/v1/social/friends'), addFriend: c => send('/v1/social/add', { code: String(c).slice(0, 60) }), answer: (id, yes) => send('/v1/social/answer', { id, yes: !!yes }), removeFriend: id => send('/v1/social/unfriend', { id }), block: id => send('/v1/social/block', { id }), report: id => send('/v1/social/report', { id }),
    clan: () => send('/v1/clan'), createClan: (name, tag) => send('/v1/clan/create', { name, tag }), joinClan: c => send('/v1/clan/join', { code: String(c).slice(0, 60) }), leaveClan: () => send('/v1/clan/leave'), kick: id => send('/v1/clan/kick', { id }), board: (kind, scope, page = 0) => send('/v1/social/board', { kind, scope, page }) };
  const remove = async () => { if (st && !locked) { const b = await send('/v1/account/delete'); if (!b.ok) return b; } st = null; locked = false; fresh = false; clear(); return { ok: true }; };

  globalThis.addEventListener?.('online', () => { net.reset(); sync(); }); globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) { fresh = false; sync(); } });
  if (st) show(); sync();
  return {
    get profile() { return p; }, get online() { return !!st; }, get debt() { return st?.debt || 0; }, store, link, social, remove, deleteAccount: remove, get moved() { return locked; },
    async finishMatch(raw) {
      const result = clean(raw); if (!st) { const r = await phone.finishMatch(result); sync(); return r; }
      const guess = E.applyMatch(p, result, Date.now()), e = { result, at: Date.now() }; st.queue.push(e); if (st.queue.length > 100) st.queue.shift(); keep(); show();
      await Promise.race([push(), sleep(waitMs)]); const b = answers.get(e); return b ? { ok: true, profile: p, xp: b.xp, lp: b.lp, levels: b.levels, tiers: b.tiers || [], got: b.got, missions: b.missions } : { ...guess, profile: p };
    },
    async buy(kind, id) {
      if (!st) return phone.buy(kind, id); if (st.queue.length) await push();
      const k = kind + ':' + id, b = await call('/v1/buy', { kind, id, op: ops[k] ||= uuid() }); if (!b) { net.later(); return { ok: false, code: 'offline' }; }      // the same op next time: if this one did arrive, it is not charged again
      delete ops[k]; take(b); keep(); show(); return b.ok ? { ok: true, profile: p } : { ok: false, code: b.code === 'bad_request' ? 'unknown' : b.code };
    },
    async proof(room) { if (!st) return null; if (st.queue.length || Object.keys(st.eq).length) await push(); const b = await call('/v1/proof', { room }); return b?.ok ? b.proof : null; },
    // Only an answer counts. A missing word is as bad as a wrong one, or a changed app would simply not send it.
    async vouch(word, room) { if (!st) return null; const b = await call('/v1/vouch', { room, proof: word || 'none' }); return b?.ok ? { valid: b.valid === true, weapons: b.weapons || [], medals: b.medals || [] } : b?.code === 'bad_request' ? { valid: false } : null; },
    async equip(slot, id, weapon) {
      if (!st) return phone.equip(slot, id, weapon); const r = E.equip(p, slot, id, weapon); if (!r.ok) return r;
      const k = slot === 'skin' ? 'skin:' + weapon : slot; delete st.eq[k]; st.eq[k] = { slot, id, ...(slot === 'skin' && { weapon }) }; keep(); show(); push(); return { ok: true, profile: p };
    },
  };
}
