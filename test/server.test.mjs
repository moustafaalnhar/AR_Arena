// The server without the shops: accounts, matches, buying, limits and hostile input.
import test from 'node:test'; import assert from 'node:assert/strict'; import net from 'node:net'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import * as E from '../www/js/economy.js'; import { serve } from './helpers/backend.mjs'; import { trusted, IMPORT } from '../www/js/import.js'; import { addressOf } from '../server/limit.mjs'; import { readConfig } from '../server/config.mjs';
const run = { mode: 'solo', score: 8750, wave: 7, kills: 34, heads: 6, bosses: 1, gadgets: 4, seconds: 92 };
const with_ = (o, f) => async () => { const s = await serve(o); try { await f(s); } finally { await s.close(); } };

test('accounts: a secret is needed, only its hash is stored, others are locked out', with_({}, async s => {
  const a = await s.join(), b = await s.join(); assert.equal(a.status, 201); assert.notEqual(a.id, b.id); assert.equal(a.version, 1);
  assert(!JSON.stringify(s.db.all('SELECT id, profile, hex(secret_hash) h FROM accounts')).includes(a.secret));
  assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 0);
  for (const w of [null, { id: a.id, secret: b.secret }, { id: a.id, secret: '' }, { id: '0'.repeat(36), secret: a.secret }, { id: "' OR 1=1 --", secret: 'x' }]) assert.equal((await s.call('/v1/profile', undefined, w)).status, 401);
}));

test('a match is paid by the server clock, not by what the phone claims', with_({}, async s => {
  const a = await s.join(); let r = await s.call('/v1/match/finish', { ticket: a.ticket, result: { ...run, seconds: 3600, score: 1e12, kills: 1e9 } }, a);
  assert.equal(r.status, 200); assert.equal(r.xp, 0); assert.equal(r.profile.lp, 0);                              // no time has passed at all
  s.T.t += 60000; r = await s.call('/v1/match/finish', { ticket: r.ticket, result: { ...run, seconds: 3600, score: 1e12, kills: 1e9, wave: 1e6 } }, a);
  const max = E.applyMatch(E.newProfile(), { ...run, seconds: 60, score: 1e12, kills: 1e9, wave: 1e6 }, s.T.t); assert.equal(r.xp, max.xp); assert.equal(r.profile.lp, max.profile.lp);
}));

test('a used ticket gives the same answer and no second payment; other people\'s and forged tickets fail', with_({}, async s => {
  const a = await s.join(), b = await s.join(); s.T.t += 100000; const go = (t, w) => s.call('/v1/match/finish', { ticket: t, result: run }, w);
  const first = await go(a.ticket, a); assert(first.lp > 0); s.T.t += 100000; const again = await go(a.ticket, a);
  assert(again.repeat); assert.equal(again.lp, first.lp); assert.equal(again.profile.lp, first.profile.lp); assert.equal(again.version, first.version);
  assert.equal((await go(a.ticket, b)).code, 'ticket'); const [id, start, sig] = b.ticket.split('.');
  for (const t of [`${id}.${+start - 36e5}.${sig}`, `${id}.${start}.${sig.slice(0, -2)}AA`, `${id}.${start}`, 'x', `${b.ticket}.x`]) assert.equal((await go(t, b)).code, 'ticket');
  const all = await Promise.all(Array.from({ length: 10 }, () => go(b.ticket, b))); assert.equal(all.filter(r => !r.repeat).length, 1); assert.equal((await s.call('/v1/profile', undefined, b)).profile.stats.matches, 1);
}));

test('collecting many tickets does not multiply time', with_({}, async s => {
  const a = await s.join(), ts = []; for (let i = 0; i < 5; i++) ts.push((await s.call('/v1/match/start', {}, a)).ticket); s.T.t += 100000; let paid = 0;
  for (const t of ts) { const r = await s.call('/v1/match/finish', { ticket: t, result: { ...run, seconds: 95 } }, a); if (r.xp) paid++; } assert.equal(paid, 1);
}));

test('matches played offline are paid later, within the real time that passed; old tickets expire', with_({}, async s => {
  const a = await s.join(); s.T.t += 300000; let t = a.ticket, xp = []; for (let i = 0; i < 5; i++) { const r = await s.call('/v1/match/finish', { ticket: t, result: run }, a); xp.push(r.xp > 0); t = r.ticket; }
  assert.deepEqual(xp, [true, true, true, true, false]);                // 300 s hold three matches of 92 s, 24 s of a fourth and nothing of a fifth
  s.T.t += 8 * 864e5; assert.equal((await s.call('/v1/match/finish', { ticket: t, result: run }, a)).code, 'expired');
}));

test('parallel buying never spends the same LP twice', with_({}, async s => {
  const a = await s.join(); s.rich(a, 1300, E.xpFor(3)); const all = await Promise.all([...Array(8)].map(() => s.call('/v1/buy', { kind: 'weapon', id: 'smg' }, a)));
  assert.equal(all.filter(r => r.ok).length, 1); assert(all.filter(r => !r.ok).every(r => r.code === 'owned')); const p = (await s.call('/v1/profile', undefined, a)).profile; assert.equal(p.lp, 300);
  s.rich(a, 450, 0); const up = await Promise.all([...Array(6)].map(() => s.call('/v1/buy', { kind: 'upgrade', id: 'pistol.mag' }, a))); assert.equal(up.filter(r => r.ok).length, 2);          // 150 + 300
  assert.equal((await s.call('/v1/profile', undefined, a)).profile.lp, 0); assert(up.some(r => r.code === 'poor'));
}));

test('a repeated buy after a lost answer is charged once', with_({}, async s => {
  const a = await s.join(); s.rich(a, 5000); const o = { kind: 'upgrade', id: 'pistol.mag', op: 'op-12345678' }; await s.call('/v1/buy', o, a); const r = await s.call('/v1/buy', o, a); assert(r.ok && r.repeat); assert.equal(r.profile.up.pistol.mag, 1); assert.equal(r.profile.lp, 4850);
  assert.equal((await s.call('/v1/buy', { ...o, id: 'pistol.reload' }, a)).profile.lp, 4700);
}));

test('the ledger adds up to the balance', with_({}, async s => {
  const a = await s.join({ ...E.newProfile(), lp: 900, xp: 600 }); let t = a.ticket; for (let i = 0; i < 12; i++) { s.T.t += 100000; const r = await s.call('/v1/match/finish', { ticket: t, result: run }, a); t = r.ticket; } await s.call('/v1/buy', { kind: 'skin', id: 'desert' }, a); await s.call('/v1/buy', { kind: 'upgrade', id: 'pistol.mag' }, a);
  const l = s.ledger(a), p = (await s.call('/v1/profile', undefined, a)).profile; assert(l.length > 10); assert.equal(l.reduce((n, x) => n + x.delta, 0), p.lp); assert.equal(l.at(-1).balance, p.lp);
}));

test('a day of invented matches stays inside the daily limits', with_({}, async s => { s.T.t = 864e5 * 21000; const a = await s.join(); let t = a.ticket, r; for (let i = 0; i < 23; i++) { s.T.t += 36e5; r = await s.call('/v1/match/finish', { ticket: t, result: { mode: 'solo', score: 1e12, wave: 200, kills: 400, heads: 400, bosses: 40, gadgets: 400, seconds: 3600 } }, a); t = r.ticket; } assert.equal(r.profile.xp, E.DAILY_XP_CAP); assert.equal(r.profile.daily.lp, E.DAILY_LP_CAP); }));

test('equip: rules apply', with_({}, async s => { const a = await s.join(); assert.equal((await s.call('/v1/equip', { slot: 'weapon', id: 'sniper' }, a)).code, 'locked'); assert((await s.call('/v1/equip', { slot: 'skin', id: 'black', weapon: 'pistol' }, a)).ok); assert((await s.call('/v1/equip', { slot: 'medal', id: null }, a)).ok); }));

test('an edited phone profile is worth at most level 5 and 500 LP', () => {
  const all = { ...E.newProfile(), xp: 1e9, lp: 1e8, weapons: Object.keys(E.WEAPON_SHOP), skins: Object.keys(E.SKINS), medals: Object.keys(E.MEDALS), up: Object.fromEntries(Object.keys(E.WEAPON_SHOP).map(w => [w, { mag: 5, reload: 5, steady: 5 }])), stats: Object.fromEntries(Object.keys(E.newProfile().stats).map(k => [k, 1e9])), bought: [{ id: 'lp_16000', txn: 'fake' }] };
  const p = trusted(all, 0), free = new Set(['desert']); assert.equal(E.levelOf(p.xp), 5);
  const worth = p.lp + p.weapons.reduce((n, w) => n + (free.has(w) ? 0 : E.WEAPON_SHOP[w].lp), 0) + p.skins.reduce((n, k) => n + (free.has(k) ? 0 : E.SKINS[k].lp), 0) + p.medals.reduce((n, m) => n + (E.MEDALS[m].lp || 0), 0) + Object.values(p.up).flatMap(Object.values).reduce((n, l) => n + E.UPGRADE_LP.slice(0, l).reduce((a, b) => a + b, 0), 0);
  assert(worth <= IMPORT.lp, String(worth)); assert.deepEqual(p.bought, []); for (const m of ['ace', 'hunter', 'champion', 'wave20', 'veteran', 'bossbane', 'headhunter']) assert(!p.medals.includes(m), m); assert(!p.weapons.includes('sniper'));
  const small = { ...E.newProfile(), xp: 700, lp: 220 }; assert.deepEqual({ xp: trusted(small, 0).xp, lp: trusted(small, 0).lp }, { xp: 700, lp: 220 }); assert.doesNotThrow(() => trusted(JSON.parse('{"__proto__":{"lp":5},"up":{"rifle":7},"eq":4,"daily":[],"weapons":{}}'), 0));
});

test('bad JSON, wrong shapes and prototype keys are refused politely', with_({}, async s => {
  const a = await s.join(); s.rich(a, 1e6, 1e6); for (const b of ['{', '', '[]', 'null', '"x"', '{"a":1}{}', '\u0000', '{"kind":"weapon"}', '{"kind":"weapon","id":"smg","x":1}', '{"kind":"__proto__","id":"smg"}', '{"kind":"constructor","id":"smg"}', '{"kind":"weapon","id":"smg","__proto__":{"a":1}}', '{"kind":"weapon","id":["smg"]}', '{"kind":"weapon","id":"' + 'a'.repeat(99) + '"}']) { const r = await s.call('/v1/buy', b, a); assert.equal(r.status, 400, b); assert.equal(r.code, 'bad_request'); }
  for (const id of ['constructor', 'tostring', 'valueof']) for (const kind of ['weapon', 'skin', 'medal']) assert.equal((await s.call('/v1/buy', { kind, id }, a)).code, 'unknown'); assert.equal((await s.call('/v1/buy', { kind: 'upgrade', id: 'constructor.mag' }, a)).code, 'unknown');
  for (const result of [null, 5, [], {}, { ...run, kills: -1 }, { ...run, kills: '9' }, { ...run, mode: 'constructor' }, { ...run, won: 1 }, { ...run, extra: 1 }]) assert.equal((await s.call('/v1/match/finish', { ticket: a.ticket, result }, a)).status, 400);
  assert.equal((await s.call('/v1/buy', '{}', a, { headers: { 'content-type': 'text/plain' } })).status, 415); assert.equal((await s.call('/v1/buy', { kind: 'weapon', id: 'a'.repeat(20000) }, a)).status, 413);
  assert.equal((await s.join({ daily: { day: -3 } })).profile.lp, 0); assert.equal((await s.call('/v1/nothing')).status, 404); assert.equal((await s.call('/v1/buy', undefined, a)).status, 405); assert.equal((await s.call('/__proto__')).status, 404); assert.equal(({}).a, undefined); assert.equal(s.logs.filter(l => l.e === 'error').length, 0);
}));

test('a body without a declared length is cut off too', with_({}, async s => {
  const a = await s.join(), out = await new Promise((ok, no) => { const c = net.connect(s.server.address().port, '127.0.0.1', () => { c.write(`POST /v1/buy HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${a.id}.${a.secret}\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n`); const k = 'a'.repeat(1000); for (let i = 0; i < 40; i++) c.write(`3e8\r\n${k}\r\n`); }); let t = ''; c.on('data', d => t += d); c.on('close', () => ok(t)); c.on('error', () => ok(t)); setTimeout(() => no(Error('still open')), 5000).unref(); });
  assert.match(out, /^HTTP\/1\.1 413/);
}));

test('CORS: only listed pages, and preflight works', with_({}, async s => {
  const a = await s.join(), ok = await s.call('/v1/profile', undefined, a, { headers: { origin: 'https://localhost' } }); assert.equal(ok.headers.get('access-control-allow-origin'), 'https://localhost');
  const no = await s.call('/v1/profile', undefined, a, { headers: { origin: 'https://evil.test' } }); assert.equal(no.status, 403); assert.equal(no.headers.get('access-control-allow-origin'), null);
  const pre = await fetch(s.url + '/v1/buy', { method: 'OPTIONS', headers: { origin: 'https://localhost', 'access-control-request-method': 'POST' } }); assert.equal(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers'), /authorization/);
}));

test('rate limits: per account, per address and for wrong secrets', with_({ limits: { account: 5, create: 3, badAuth: 4 } }, async s => {
  const a = await s.join(); let r; for (let i = 0; i < 6; i++) r = await s.call('/v1/profile', undefined, a); assert.equal(r.status, 429); assert(+r.headers.get('retry-after') > 0); s.T.t += 61000; assert.equal((await s.call('/v1/profile', undefined, a)).status, 200);
  await s.join(); await s.join(); assert.equal((await s.join()).status, 429); for (let i = 0; i < 5; i++) r = await s.call('/v1/profile', undefined, { id: a.id, secret: 'A'.repeat(43) }); assert.equal(r.status, 429);
}));
test('the client address: headers count only behind a known proxy', () => { const q = (ip, xff) => ({ socket: { remoteAddress: ip }, headers: { 'x-forwarded-for': xff } }); assert.equal(addressOf(q('::ffff:1.2.3.4', '9.9.9.9'), 0), '1.2.3.4'); assert.equal(addressOf(q('127.0.0.1', 'fake, 5.5.5.5'), 1), '5.5.5.5'); assert.equal(addressOf(q('2001:db8:1:2:3::9'), 0), addressOf(q('2001:db8:1:2:ffff::1'), 0)); assert.notEqual(addressOf(q('2001:db8:1:2::9'), 0), addressOf(q('2001:db8:1:3::9'), 0)); });

test('an unexpected failure rolls back and leaks nothing', with_({}, async s => {
  const a = await s.join(); s.rich(a, 1300, E.xpFor(3)); s.db.raw.exec(`CREATE TRIGGER boom BEFORE UPDATE ON accounts BEGIN SELECT RAISE(ABORT, 'secret detail'); END`); const r = await s.call('/v1/buy', { kind: 'weapon', id: 'smg' }, a); assert.equal(r.status, 500); assert.equal(r.code, 'error'); assert(!JSON.stringify(r).includes('secret detail')); assert.equal(s.ledger(a).length, 0);
  s.db.raw.exec('DROP TRIGGER boom'); assert((await s.call('/v1/buy', { kind: 'weapon', id: 'smg' }, a)).ok);
}));

test('configuration is checked; nothing starts without a secret', () => { const k = { TICKET_SECRET: 'y'.repeat(40) }; assert.throws(() => readConfig({})); assert.throws(() => readConfig({ ...k, PORT: 'x' })); assert.throws(() => readConfig({ ...k, GOOGLE_SERVICE_ACCOUNT_JSON: '{}' })); const c = readConfig(k); assert.equal(c.apple, null); assert.equal(c.google, null); assert.equal(c.allowSandbox, false); assert.equal(c.host, '127.0.0.1'); });

test('the real process: starts, answers, keeps data over a restart, stops cleanly, and makes a backup', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'arena-')), file = join(dir, 'a.db'), root = new URL('..', import.meta.url).pathname;
  const start = () => new Promise((ok, no) => { const c = spawn(process.execPath, ['server/index.mjs'], { cwd: root, env: { PATH: process.env.PATH, TICKET_SECRET: 'z'.repeat(40), PORT: '0', DB_FILE: file } }); let t = ''; c.stdout.on('data', d => { t += d; const m = /"port":(\d+)/.exec(t); if (m) ok({ c, url: 'http://127.0.0.1:' + m[1], text: () => t }); }); c.on('exit', () => no(Error('exited ' + t))); });
  const stop = s => new Promise(r => { s.c.removeAllListeners('exit'); s.c.on('exit', code => r(code)); s.c.kill('SIGTERM'); });
  try {
    let s = await start(); assert.deepEqual(await (await fetch(s.url + '/healthz')).json(), { ok: true }); const a = await (await fetch(s.url + '/v1/accounts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })).json(); assert.deepEqual(a.stores, { apple: false, google: false, wayl: false });
    const buy = await fetch(s.url + '/v1/purchases', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${a.id}.${a.secret}` }, body: JSON.stringify({ store: 'google', product: 'lp_1800', token: 'x'.repeat(30) }) }); assert.equal(buy.status, 503); assert.equal((await buy.json()).code, 'unavailable');
    assert.equal(await stop(s), 0); assert(!s.text().includes(a.secret)); s = await start(); const p = await fetch(s.url + '/v1/profile', { headers: { authorization: `Bearer ${a.id}.${a.secret}` } }); assert.equal(p.status, 200);
    const b = spawn(process.execPath, ['server/backup.mjs', file, join(dir, 'b.db')], { cwd: root }); assert.equal(await new Promise(r => b.on('exit', r)), 0); assert.equal(await stop(s), 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
