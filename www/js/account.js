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
import * as E from './economy.js';
const KEY = 'ararena.profile';
export async function openAccount({ onChange = () => { } } = {}) {
  let p; try { p = E.sanitize(JSON.parse(localStorage.getItem(KEY))); } catch { p = E.newProfile(); }
  const set = r => { if (r.ok && r.profile) { p = r.profile; try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { } onChange(p); } return r; };
  return { get profile() { return p; }, online: false, finishMatch: async r => set(E.applyMatch(p, r, Date.now())), buy: async (k, i) => set(E.buy(p, k, i)), equip: async (s, i, w) => set(E.equip(p, s, i, w)),
    store: { available: false, reason: 'setup', products: async () => [], purchase: async () => ({ ok: false, code: 'unavailable' }), restore: async () => ({ ok: false, count: 0 }) } };
}
