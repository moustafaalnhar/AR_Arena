// Payments through Wayl: nothing is given before Wayl itself says the money arrived, and nothing twice.
import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../www/js/economy.js'; import { openAccount } from '../www/js/account.js'; import { serve } from './helpers/backend.mjs'; import { readConfig } from '../server/config.mjs';
const w = (o, f) => async () => { const s = await serve({ wayl: 'live', stores: false, ...o }); try { await f(s); } finally { await s.close(); } }, tick = ms => new Promise(r => setTimeout(r, ms));
const hook = (s, ref, word) => { const [body, more] = s.W.notice(ref, word); return s.call('/v1/webhooks/wayl', body, null, more); };
test('prices in dinars: round, and never below 3 dollars', () => { for (const id of Object.keys(E.PRODUCTS)) { assert.ok(E.iqd(id) >= 4500, id); assert.equal(E.iqd(id) % 500, 0); } });
test('an order is paid, the message arrives, and the goods come once', w({}, async s => {
  const a = await s.join(); assert.equal(a.stores.wayl, true); const o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); assert.ok(o.ok, JSON.stringify(o)); assert.equal(o.iqd, 4500); assert.match(o.url, /^https:\/\/checkout\.thewayl\.com\//); const l = s.W.links.get(o.ref); assert.equal(l.env, 'live'); assert.equal(l.total, '4500'); assert.equal(l.webhookUrl, 'https://api.test/v1/webhooks/wayl');
  let c = await s.call('/v1/pay/check', { ref: o.ref }, a); assert.equal(c.state, 'open'); assert.equal(c.profile.lp, 0);
  assert.equal((await hook(s, o.ref)).result, 'open');                                                      // a signed message that says paid, while Wayl says no
  s.W.pay(o.ref); assert.equal((await hook(s, o.ref, 'guess')).status, 422); assert.equal((await hook(s, o.ref)).result, 'paid'); assert.equal((await hook(s, o.ref)).result, 'paid');
  c = await s.call('/v1/pay/check', { ref: o.ref }, a); assert.equal(c.state, 'paid'); assert.equal(c.got.lp, 1800); assert.equal(c.profile.lp, 1800); await s.game.pay.round(); await s.game.sweep(); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 1800); assert.equal(s.ledger(a).length, 1);
}));
test('no message: the phone asks, or the server finds it by itself', w({}, async s => {
  const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'bundle_smg' }, a); s.W.pay(o.ref); const c = await s.call('/v1/pay/check', {}, a); assert.equal(c.count, 1); assert.ok(c.profile.weapons.includes('smg'));
  assert.equal((await s.call('/v1/pay/order', { product: 'bundle_smg' }, a)).code, 'owned'); const p = await s.call('/v1/pay/order', { product: 'lp_3300' }, a); s.W.pay(p.ref, 'Delivered'); s.T.t += 2 * 6e4; await s.game.pay.round(); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 1500 + 3300);
}));
test('only the owner of an order can ask about it, strangers get nothing', w({}, async s => {
  const a = await s.join(), b = await s.join(), o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); s.W.pay(o.ref); assert.equal((await s.call('/v1/pay/check', { ref: o.ref }, b)).status, 404); assert.equal((await s.call('/v1/pay/check', { ref: o.ref })).status, 401); assert.equal((await s.call('/v1/profile', undefined, b)).profile.lp, 0);
  assert.equal((await s.call('/v1/pay/order', { product: 'lp_1800', iqd: 1 }, b)).status, 400); assert.equal((await s.call('/v1/pay/order', { product: 'nothing' }, b)).status, 422);
}));
test('a smaller amount than the price gives nothing', w({}, async s => { const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'lp_45000' }, a); s.W.links.get(o.ref).total = '1000'; s.W.pay(o.ref); await hook(s, o.ref); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 0); assert.ok(s.logs.some(l => l.e === 'pay_wrong')); }));
test('the same page again, no second one; a refused payment closes it', w({}, async s => {
  const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a), p = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); assert.equal(p.ref, o.ref); s.W.pay(o.ref, 'Rejected'); assert.equal((await s.call('/v1/pay/check', { ref: o.ref }, a)).state, 'dead'); assert.notEqual((await s.call('/v1/pay/order', { product: 'lp_1800' }, a)).ref, o.ref);
}));
test('refunds take the goods back, in part or whole', w({}, async s => {
  const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'lp_3300' }, a); s.W.pay(o.ref); await hook(s, o.ref); s.T.t += 1000; s.W.refunds = [{ referenceId: o.ref, amount: 1500, status: 'Refunded' }, { referenceId: o.ref, amount: 6000, status: 'Requested' }]; await s.game.sweep(); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 2640);
  s.T.t += 1000; s.W.pay(o.ref, 'Returned'); await s.game.sweep(); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 0);
}));
test('test payments are only for the named player', w({ wayl: 'test', testers: ['Mustafa'] }, async s => {
  const a = await s.join(), b = await s.join(); assert.equal(a.stores.wayl, false); assert.equal((await s.call('/v1/pay/order', { product: 'lp_1800' }, a)).status, 503); assert.ok((await s.call('/v1/links/register', { user: 'mustafa', pass: 'long enough 1' }, a)).ok); assert.equal((await s.call('/v1/profile', undefined, a)).stores.wayl, true);
  const o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); assert.equal(s.W.links.get(o.ref).env, 'test'); assert.equal((await s.call('/v1/pay/order', { product: 'lp_1800' }, b)).status, 503);
}));
test('Wayl does not answer: nothing is lost', w({}, async s => { const a = await s.join(); s.W.down = true; assert.equal((await s.call('/v1/pay/order', { product: 'lp_1800' }, a)).status, 503); s.W.down = false; const o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); s.W.pay(o.ref); s.W.down = true; assert.equal((await hook(s, o.ref)).result, 'later'); await s.game.sweep(); s.W.down = false; s.T.t += 1e5; await s.game.pay.round(); assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 1800); }));
test('a deleted account: its open order is not an obstacle', w({}, async s => { const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'lp_1800' }, a); assert.ok((await s.call('/v1/account/delete', {}, a)).ok); s.W.pay(o.ref); await hook(s, o.ref); assert.ok(s.logs.some(l => l.e === 'pay_nobody')); }));
test('settings: test or live must be said', () => { const env = { TICKET_SECRET: 'x'.repeat(40), PUBLIC_URL: 'https://api.test', WAYL_KEY: 'k' }; assert.throws(() => readConfig(env), /WAYL_ENV/); assert.equal(readConfig({ ...env, WAYL_ENV: 'live' }).wayl.env, 'live'); assert.equal(readConfig({ ...env, WAYL_KEY: '' }).wayl, null); });

// ---- the phone's side
const phoneSide = (kind, f, channel = 'apk') => w({}, async s => {
  const m = new Map(), ev = {}, opened = []; globalThis.localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; let win = null;
  if (kind === 'web') globalThis.open = () => win = { closed: false, location: { set href(u) { opened.push(u); } }, close() { this.closed = true; } };
  else globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => kind, nativeCallback: (p, x, o, cb) => { ev[o.eventName] = cb; }, async nativePromise(p, x, o) { if (p === 'Browser' && x === 'open') opened.push(o.url); return {}; } };
  try { const a = await openAccount({ server: 'https://api.test', channel, beat: 70, fetch: (u, o) => fetch(u.replace('https://api.test', s.url), { ...o, referrerPolicy: undefined, cache: undefined, credentials: undefined }) }); for (let i = 0; i < 100 && !a.online; i++) await tick(10); await tick(50); await f({ s, a, ev, opened, win: () => win, last: () => [...s.W.links.keys()].pop(), later: () => { s.T.t += 1e4; } }); } finally { delete globalThis.Capacitor; delete globalThis.localStorage; delete globalThis.open; }
});
for (const kind of ['android', 'web']) test(`${kind}: buy, pay on the page, receive`, phoneSide(kind, async x => {
  assert.equal(x.a.store.way, 'wayl'); assert.ok(x.a.store.available); assert.equal((await x.a.store.products()).find(p => p.id === 'lp_1800').iqd, 4500); const r = x.a.store.purchase('lp_1800'); for (let i = 0; i < 100 && !x.opened.length; i++) await tick(10); assert.match(x.opened[0], /thewayl/); assert.equal((await x.a.store.purchase('lp_1800')).code, 'unavailable'); x.s.W.pay(x.last()); x.later(); const b = await r; assert.ok(b.ok, JSON.stringify(b)); assert.equal(b.got.lp, 1800); assert.equal(x.a.profile.lp, 1800);
}));
test('android: closing the page without paying is a cancelled purchase; paying later still counts', phoneSide('android', async x => { const r = x.a.store.purchase('lp_1800'); for (let i = 0; i < 100 && !x.opened.length; i++) await tick(10); x.ev.browserFinished(); assert.equal((await r).code, 'cancelled'); x.s.W.pay(x.last()); x.later(); const b = await x.a.store.restore(); assert.deepEqual(b, { ok: true, count: 1 }); assert.equal(x.a.profile.lp, 1800); }));
test('copies from Google Play and iPhones never offer Wayl', async () => { await phoneSide('android', async x => { assert.equal(x.a.store.way, 'store'); assert.equal(x.a.store.available, false); }, 'play')(); await phoneSide('ios', async x => assert.equal(x.a.store.way, 'store'))(); });
test('set: the server puts it in the hands; nobody pays for what he already has; a refund takes it out again', w({}, async s => {
  const a = await s.join(), o = await s.call('/v1/pay/order', { product: 'set_launcher' }, a); assert.equal(o.iqd, E.iqd('set_launcher')); s.W.pay(o.ref); await hook(s, o.ref); let p = (await s.call('/v1/profile', undefined, a)).profile; assert.equal(p.eq.weapon, 'launcher'); assert.equal(p.eq.skins.launcher, 'dragon');
  for (const x of ['gun_launcher', 'skin_dragon', 'set_launcher']) assert.equal((await s.call('/v1/pay/order', { product: x }, a)).code, 'owned', x); s.T.t += 1000; s.W.pay(o.ref, 'Returned'); await s.game.sweep(); p = (await s.call('/v1/profile', undefined, a)).profile; assert.ok(!p.weapons.includes('launcher')); assert.equal(p.eq.weapon, 'pistol'); assert.equal(p.eq.skins.launcher, undefined);
}));
