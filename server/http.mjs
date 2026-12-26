// The HTTP face of the server: routes, limits, CORS and safe errors. All game logic is in game.mjs.
import http from 'node:http'; import https from 'node:https';
import { randomUUID } from 'node:crypto';
import { Refused } from './jws.mjs';
import { nameKey } from './names.mjs';
import { createLimiter, addressOf } from './limit.mjs';

const STATUS = { auth: 401, bad_request: 400, ticket: 409, expired: 410, claimed: 409, revoked: 409, pending: 409, sandbox: 409, invalid: 422, unavailable: 503, retry: 503, not_found: 404, origin: 403, method: 405, too_big: 413, type: 415, slow_down: 429, wrong: 404 };
export const LIMITS = { ip: 600, create: 30, badAuth: 60, web: 2000, account: 120, start: 30, purchase: 20, fakeReceipts: 20, guess: 10, social: 60 };   // per minute, except create, fakeReceipts and guess (recovery codes, friend and clan codes that do not exist): per hour. Whole neighbourhoods share one mobile address, so the address limits are wide.
const MIN = 60000;

function readJson(req, limit) {
  return new Promise((ok, no) => {
    if (!/^application\/json\s*(;|$)/i.test(req.headers['content-type'] || '')) return no(new Refused('type'));
    if (+req.headers['content-length'] > limit) return no(new Refused('too_big'));
    const parts = []; let n = 0, over = false;
    req.on('data', c => { if (over) return; n += c.length; if (n > limit) { over = true; parts.length = 0; no(new Refused('too_big')); } else parts.push(c); });
    req.on('end', () => { if (over) return; try { const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts))); if (!v || typeof v !== 'object' || Array.isArray(v)) throw 0; ok(v); } catch { no(new Refused('bad_request', 'JSON')); } });
    req.on('error', () => no(new Refused('bad_request', 'aborted'))); req.on('aborted', () => no(new Refused('bad_request', 'aborted')));
  });
}

function readRaw(req, limit) { return new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', c => { n += c.length; if (n > limit) no(new Refused('too_big')); else parts.push(c); }); req.on('end', () => ok(Buffer.concat(parts))); req.on('error', () => no(new Refused('bad_request', 'aborted'))); req.on('aborted', () => no(new Refused('bad_request', 'aborted'))); }); }

export function createApp({ game, db, origins = [], proxies = 0, limits = {}, tls = null, pages = null, now = Date.now, log = () => { } }) {
  const L = { ...LIMITS, ...limits }, limiter = createLimiter({ now }), S = game.SHAPES, allowed = new Set(origins);
  const slow = (key, n, ms) => { const s = limiter.hit(key, n, ms); if (s) throw Object.assign(new Refused('slow_down'), { wait: s }); };
  const user = f => async c => {
    let id; try { id = game.auth(c.req.headers.authorization); } catch (e) { slow('bad:' + c.ip, L.badAuth, MIN); throw e; }
    slow('acc:' + id, L.account, MIN); return f(id, c);
  };
  const post = (parse, f) => user(async (id, c) => f(id, parse(await c.json(16384)), c));
  // Codes can only be found by guessing, so wrong ones are counted, by account and by address.
  const guess = f => async (id, b, c) => { for (const k of ['guess:' + id, 'guess:' + c.ip]) { const n = L.guess * (k.endsWith(id) ? 1 : 5); if (limiter.over(k, n)) slow(k, n, 60 * MIN); } const miss = () => { limiter.hit('guess:' + id, L.guess, 60 * MIN); limiter.hit('guess:' + c.ip, L.guess * 5, 60 * MIN); }; try { const r = await f(id, b); if (r?.code === 'wrong') miss(); return r; } catch (e) { if (e instanceof Refused && e.code === 'wrong') miss(); throw e; } };
  const G = game.social, K = game.keep, soc = (parse, f) => post(parse, (id, b, c) => { slow('soc:' + id, L.social, MIN); return f(id, b, c); }), back = m => async c => { const p = await K.callback(m, Object.fromEntries(new URL(c.req.url, 'http://x').searchParams)); c.page = p; };
  const routes = {
    'GET /v1/links/callback/google': back('google'), 'GET /v1/links/callback/apple': back('apple'),
    'POST /v1/links/code': post(S.none, id => K.createCode(id)), 'POST /v1/links/use': post(S.code, guess((id, b) => K.useCode(id, b.code, b.keep))),
    'POST /v1/links/register': post(S.register, (id, b, c) => { slow('reg:' + id, 20, 60 * MIN); slow('reg:' + c.ip, 100, 60 * MIN); return K.register(id, b); }), 'POST /v1/links/password': post(S.password, guess((id, b) => K.setPassword(id, b))), 'POST /v1/links/logout': post(S.none, id => K.logOut(id)),
    // One name can be tried thirty times an hour, from however many phones.
    'POST /v1/links/login': post(S.login, guess(async (id, b) => { const k = 'name:' + nameKey(b.user); if (limiter.over(k, 30)) slow(k, 30, 60 * MIN); try { return await K.logIn(id, b); } catch (e) { if (e instanceof Refused && e.code === 'wrong') limiter.hit(k, 30, 60 * MIN); throw e; } })),
    'POST /v1/links/begin': post(S.begin, (id, b) => K.begin(id, b.method, b.ret)), 'POST /v1/links/finish': post(S.finishLink, guess((id, b) => K.finish(id, b))), 'POST /v1/links/drop': post(S.none, id => K.signOut(id)),
    'POST /v1/account/delete': post(S.none, id => K.remove(id)),
    'POST /v1/social/name': soc(S.name, (id, b) => G.setName(id, b.name)), 'POST /v1/social/friends': soc(S.none, id => G.friends(id)), 'POST /v1/social/add': soc(S.code, guess((id, b) => G.addFriend(id, b.code))), 'POST /v1/social/answer': soc(S.answer, (id, b) => G.answer(id, b.id, b.yes)),
    'POST /v1/social/unfriend': soc(S.id, (id, b) => G.removeFriend(id, b.id)), 'POST /v1/social/block': soc(S.id, (id, b) => G.block(id, b.id)), 'POST /v1/social/report': soc(S.id, (id, b) => G.report(id, b.id)), 'POST /v1/social/board': soc(S.board, (id, b) => G.board(id, b.kind, b.scope, b.page)),
    'POST /v1/clan': soc(S.none, id => G.clan(id)), 'POST /v1/clan/create': soc(S.clan, (id, b) => G.createClan(id, b.name, b.tag)), 'POST /v1/clan/join': soc(S.code, guess((id, b) => G.joinClan(id, b.code))), 'POST /v1/clan/leave': soc(S.none, id => G.leaveClan(id)), 'POST /v1/clan/kick': soc(S.id, (id, b) => G.kick(id, b.id)),
    'GET /v1/app': () => game.app(), 'POST /v1/oops': async c => { slow('oops:' + c.ip, 30, 60 * MIN); return game.oops(S.oops(await c.json(8192))); },
    'GET /healthz': () => { db.get('SELECT 1'); return { ok: true }; },
    'POST /v1/accounts': async c => { slow('new:' + c.ip, L.create, 60 * MIN); c.status = 201; return { ok: true, ...game.create(S.create(await c.json(65536))) }; },
    'GET /v1/profile': user(id => ({ ok: true, ...game.profile(id) })),
    'POST /v1/match/start': post(S.start, id => { slow('start:' + id, L.start, MIN); return { ok: true, ...game.start(id) }; }),
    'POST /v1/match/finish': post(S.finish, (id, b) => game.finish(id, b)),
    'POST /v1/proof': post(S.proof, (id, b) => game.proof(id, b.room)), 'POST /v1/vouch': post(S.vouch, (id, b) => game.vouch(b.room, b.proof)),
    'POST /v1/buy': post(S.buy, (id, b) => game.buy(id, b)),
    'POST /v1/equip': post(S.equip, (id, b) => game.equip(id, b)),
    'POST /v1/purchases': user(async (id, c) => { slow('pay:' + id, L.purchase, MIN); const b = S.purchase(await c.json(32768)); if (limiter.over('lie:' + id, L.fakeReceipts)) slow('lie:' + id, L.fakeReceipts, 60 * MIN);
      try { return await game.purchase(id, b); } catch (e) { if (e instanceof Refused && e.code === 'invalid' && !e.retry) limiter.hit('lie:' + id, L.fakeReceipts, 60 * MIN); throw e; } }),
    'POST /v1/pay/order': post(S.order, (id, b) => { slow('pay:' + id, L.purchase, MIN); return game.pay.order(id, b); }), 'POST /v1/pay/check': post(S.check, (id, b) => { slow('look:' + id, 40, MIN); return game.pay.check(id, b); }),
    // Wayl sends JSON but calls it plain text, and signs the exact bytes.
    'POST /v1/webhooks/wayl': async c => { const raw = await c.raw(65536); return { ok: true, result: await game.pay.notice(raw, c.req.headers['x-wayl-signature-256']) }; },
    'POST /v1/webhooks/apple': async c => { const b = await c.json(131072); return { ok: true, result: await game.appleNotice(b.signedPayload) }; },
    'POST /v1/webhooks/google': async c => { const b = await c.json(65536); return { ok: true, result: await game.googleNotice(c.req.headers.authorization, b) }; },
  };
  const paths = new Set(Object.keys(routes).map(k => k.split(' ')[1]));

  async function handle(req, res) {
    const c = { req, ip: addressOf(req, proxies), status: 200, json: n => readJson(req, n), raw: n => readRaw(req, n) }, origin = req.headers.origin, path = (req.url || '').split('?')[0], head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Origin' };
    let body;
    try {
      if (pages && (req.method === 'GET' || req.method === 'HEAD') && !paths.has(path) && !path.startsWith('/v1/')) { slow('web:' + c.ip, L.web, MIN); if (await pages(req, res, path)) return; }
      if (origin !== undefined) { if (!allowed.has(origin)) throw new Refused('origin'); head['access-control-allow-origin'] = origin; }
      if (req.method === 'OPTIONS') { Object.assign(head, { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '600' }); res.writeHead(204, head).end(); return; }
      if (path !== '/healthz') slow('ip:' + c.ip, L.ip, MIN);
      if (!paths.has(path)) throw new Refused('not_found'); const f = routes[`${req.method} ${path}`]; if (!f) throw new Refused('method');
      body = await f(c);
    } catch (e) {
      // Only our own refusals are explained. Anything unexpected gets a number to look up in the log, never its message.
      if (e instanceof Refused) { c.status = STATUS[e.code] || 400; body = { ok: false, code: e.retry ? 'retry' : e.code }; if (e.retry) c.status = 503; if (e.wait) head['retry-after'] = String(e.wait); if (e.retry || path.includes('webhooks')) log('refused', { path, why: e.message }); }
      else { const id = randomUUID(); log('error', { id, path, error: String(e?.stack || e) }); c.status = 500; body = { ok: false, code: 'error', id }; }
      if (!req.complete) head.connection = 'close';
    }
    if (res.headersSent || res.destroyed) return;
    if (c.page) { const b = Buffer.from(c.page.html); res.writeHead(200, { ...head, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': c.page.csp, 'referrer-policy': 'no-referrer', 'content-length': b.length }).end(b); return; }
    const out = Buffer.from(JSON.stringify(body)); res.writeHead(c.status, { ...head, 'content-type': 'application/json; charset=utf-8', 'content-length': out.length }).end(out);
    if (!req.complete) { req.resume(); setTimeout(() => req.destroy(), 1000).unref(); }                // stop someone who keeps sending after the refusal
  }
  const server = (tls ? https : http).createServer({ ...tls, maxHeaderSize: 16384, requestTimeout: 15000, headersTimeout: 10000, keepAliveTimeout: 65000 }, (req, res) => { handle(req, res).catch(e => { log('error', { error: String(e?.stack || e) }); res.destroy(); }); });
  server.maxConnections = 5000; return server;
}
