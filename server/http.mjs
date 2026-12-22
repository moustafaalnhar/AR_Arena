// The HTTP face of the server: routes, limits, CORS and safe errors. All game logic is in game.mjs.
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { Refused } from './jws.mjs';
import { createLimiter, addressOf } from './limit.mjs';

const STATUS = { auth: 401, bad_request: 400, ticket: 409, expired: 410, claimed: 409, revoked: 409, pending: 409, sandbox: 409, invalid: 422, unavailable: 503, retry: 503, not_found: 404, origin: 403, method: 405, too_big: 413, type: 415, slow_down: 429 };
export const LIMITS = { ip: 600, create: 30, badAuth: 60, account: 120, start: 30, purchase: 20, fakeReceipts: 20 };   // per minute, except create and fakeReceipts: per hour. Whole neighbourhoods share one mobile address, so the address limits are wide.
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

export function createApp({ game, db, origins = [], proxies = 0, limits = {}, now = Date.now, log = () => { } }) {
  const L = { ...LIMITS, ...limits }, limiter = createLimiter({ now }), S = game.SHAPES, allowed = new Set(origins);
  const slow = (key, n, ms) => { const s = limiter.hit(key, n, ms); if (s) throw Object.assign(new Refused('slow_down'), { wait: s }); };
  const user = f => async c => {
    let id; try { id = game.auth(c.req.headers.authorization); } catch (e) { slow('bad:' + c.ip, L.badAuth, MIN); throw e; }
    slow('acc:' + id, L.account, MIN); return f(id, c);
  };
  const post = (parse, f) => user(async (id, c) => f(id, parse(await c.json(16384)), c));
  const routes = {
    'GET /healthz': () => { db.get('SELECT 1'); return { ok: true }; },
    'POST /v1/accounts': async c => { slow('new:' + c.ip, L.create, 60 * MIN); c.status = 201; return { ok: true, ...game.create(S.create(await c.json(65536))) }; },
    'GET /v1/profile': user(id => ({ ok: true, ...game.profile(id) })),
    'POST /v1/match/start': post(S.start, id => { slow('start:' + id, L.start, MIN); return { ok: true, ...game.start(id) }; }),
    'POST /v1/match/finish': post(S.finish, (id, b) => game.finish(id, b)),
    'POST /v1/buy': post(S.buy, (id, b) => game.buy(id, b)),
    'POST /v1/equip': post(S.equip, (id, b) => game.equip(id, b)),
    'POST /v1/purchases': user(async (id, c) => { slow('pay:' + id, L.purchase, MIN); const b = S.purchase(await c.json(32768)); if (limiter.over('lie:' + id, L.fakeReceipts)) slow('lie:' + id, L.fakeReceipts, 60 * MIN);
      try { return await game.purchase(id, b); } catch (e) { if (e instanceof Refused && e.code === 'invalid' && !e.retry) limiter.hit('lie:' + id, L.fakeReceipts, 60 * MIN); throw e; } }),
    'POST /v1/webhooks/apple': async c => { const b = await c.json(131072); return { ok: true, result: await game.appleNotice(b.signedPayload) }; },
    'POST /v1/webhooks/google': async c => { const b = await c.json(65536); return { ok: true, result: await game.googleNotice(c.req.headers.authorization, b) }; },
  };
  const paths = new Set(Object.keys(routes).map(k => k.split(' ')[1]));

  async function handle(req, res) {
    const c = { req, ip: addressOf(req, proxies), status: 200, json: n => readJson(req, n) }, origin = req.headers.origin, path = (req.url || '').split('?')[0], head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Origin' };
    let body;
    try {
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
    const out = Buffer.from(JSON.stringify(body)); res.writeHead(c.status, { ...head, 'content-type': 'application/json; charset=utf-8', 'content-length': out.length }).end(out);
    if (!req.complete) { req.resume(); setTimeout(() => req.destroy(), 1000).unref(); }                // stop someone who keeps sending after the refusal
  }
  const server = http.createServer({ maxHeaderSize: 16384, requestTimeout: 15000, headersTimeout: 10000, keepAliveTimeout: 65000 }, (req, res) => { handle(req, res).catch(e => { log('error', { error: String(e?.stack || e) }); res.destroy(); }); });
  server.maxConnections = 5000; return server;
}
