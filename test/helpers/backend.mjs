// Shared by the server tests: a private certificate authority that looks like Apple's, a fake Google, and a server on a random port.
import { createHmac, generateKeyPairSync, createHash, createSign, sign as rawSign, X509Certificate, randomUUID } from 'node:crypto';
import { openDb } from '../../server/db.mjs';
import { createApple } from '../../server/apple.mjs';
import { createGoogle } from '../../server/google.mjs';
import { createWayl } from '../../server/wayl.mjs';
import { createSignIn } from '../../server/links.mjs';
import { createGame } from '../../server/game.mjs';
import { createApp } from '../../server/http.mjs';

// ---- just enough DER to write certificates
const tlv = (tag, ...c) => { const b = Buffer.concat(c), n = b.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), b]); };
const seq = (...c) => tlv(0x30, ...c), oid = h => tlv(6, Buffer.from(h, 'hex')), dn = cn => seq(tlv(0x31, seq(oid('550403'), tlv(12, Buffer.from(cn))))), time = d => tlv(0x18, Buffer.from(d.toISOString().replace(/[-:T]|\.\d+/g, '')));
export const MARK = { leaf: '2a864886f76364060b01', mid: '2a864886f76364060201' }, ECDSA = seq(oid('2a8648ce3d040302'));
export const ecKey = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
export function cert({ name, issuer, key, by, ca = false, mark, from = new Date('2020-01-01'), to = new Date('2040-01-01') }) {
  const ext = []; if (ca) ext.push(seq(oid('551d13'), tlv(1, Buffer.from([255])), tlv(4, seq(tlv(1, Buffer.from([255])))))); if (mark) ext.push(seq(oid(mark), tlv(4, tlv(5))));
  const tbs = seq(tlv(0xa0, tlv(2, Buffer.from([2]))), tlv(2, Buffer.from([1 + Math.floor(Math.random() * 120)])), ECDSA, dn(issuer), seq(time(from), time(to)), dn(name), key.publicKey.export({ type: 'spki', format: 'der' }), ...(ext.length ? [tlv(0xa3, seq(...ext))] : []));
  return seq(tbs, ECDSA, tlv(3, Buffer.from([0]), createSign('sha256').update(tbs).sign(by.privateKey)));
}
export function authority(o = {}) {
  const root = ecKey(), mid = ecKey(), leaf = ecKey(), rootDer = cert({ name: 'Test Root', issuer: 'Test Root', key: root, by: root, ca: true });
  const midDer = cert({ name: 'Test Middle', issuer: 'Test Root', key: mid, by: root, ca: true, mark: MARK.mid, ...o.mid }), leafDer = cert({ name: 'Test Leaf', issuer: 'Test Middle', key: leaf, by: mid, mark: MARK.leaf, ...o.leaf });
  return { x5c: [leafDer, midDer, rootDer].map(b => b.toString('base64')), key: leaf.privateKey, print: new X509Certificate(rootDer).fingerprint256 };
}
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
export const jws = (payload, a, header = {}) => { const h = b64({ alg: 'ES256', x5c: a.x5c, ...header }) + '.' + b64(payload); return h + '.' + rawSign('sha256', Buffer.from(h), { key: a.key, dsaEncoding: 'ieee-p1363' }).toString('base64url'); };

// ---- Google: sign-in, purchases, consume, voided list and Pub/Sub certificates, all in memory
export function fakeGoogle() {
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }), push = generateKeyPairSync('rsa', { modulusLength: 2048 }), reply = (status, body) => new Response(body === undefined ? '' : JSON.stringify(body), { status });
  const g = {
    tokens: new Map(), voided: [], calls: [], down: false, finishDown: false, account: { client_email: 'svc@test', private_key: rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }), private_key_id: 'k' },
    sell(product, more = {}) { const token = 'tok-' + randomUUID(); g.tokens.set(token, { product, body: { purchaseState: 0, consumptionState: 0, acknowledgementState: 0, orderId: 'GPA.' + randomUUID(), productId: product, ...more } }); return token; },
    async fetch(url, init = {}) {
      g.calls.push(`${init.method || 'GET'} ${url}`); if (g.down) throw TypeError('fetch failed'); const u = new URL(url);
      if (u.host === 'oauth2.googleapis.com') return reply(200, { access_token: 'at', expires_in: 3600 });
      if (u.pathname === '/oauth2/v3/certs') return reply(200, { keys: [{ ...push.publicKey.export({ format: 'jwk' }), kid: 'p1', alg: 'RS256' }] });
      if (init.headers?.authorization !== 'Bearer at') return reply(401, {});
      if (u.pathname.endsWith('/voidedpurchases')) return reply(200, { voidedPurchases: g.voided });
      const v2 = /productsv2\/tokens\/([^/]+)$/.exec(u.pathname); if (v2) { const t = g.tokens.get(v2[1]); return t ? reply(200, { productLineItem: [{ productId: t.product }] }) : reply(404, {}); }
      const m = /applications\/([^/]+)\/purchases\/products\/([^/]+)\/tokens\/([^/:]+)(?::(\w+))?$/.exec(decodeURIComponent(u.pathname)), t = m && g.tokens.get(m[3]);
      if (!t || m[1] !== 'com.ararena.game') return reply(404, { error: 'none' });
      if (m[4]) { if (g.finishDown) return reply(503, {}); if (m[4] === 'consume') t.body.consumptionState = 1; t.body.acknowledgementState = 1; return reply(200); }
      return reply(200, t.body);
    },
    pushToken(claims = {}, key = push.privateKey) { const h = b64({ alg: 'RS256', typ: 'JWT', kid: 'p1' }) + '.' + b64({ iss: 'https://accounts.google.com', aud: 'https://api.test/hook', email: 'push@test', email_verified: true, exp: 4e9, ...claims }); return 'Bearer ' + h + '.' + createSign('sha256').update(h).sign(key, 'base64url'); },
    message: n => ({ message: { data: Buffer.from(JSON.stringify({ version: '1.0', packageName: 'com.ararena.game', eventTimeMillis: '5', ...n })).toString('base64'), messageId: randomUUID() }, subscription: 's' }),
  };
  return g;
}

/** Wayl in memory. pay(ref) plays the player on the payment page. */
export function fakeWayl() {
  const W = { links: new Map(), refunds: [], down: false, calls: [], async fetch(url, init = {}) {
    if (W.down) throw TypeError('down'); const u = new URL(url), re = (s, data) => new Response(JSON.stringify({ data, message: 'x' }), { status: s }), b = init.body && JSON.parse(init.body); W.calls.push(`${init.method} ${u.pathname}`); if (u.origin !== 'https://api.thewayl.com' || init.headers['X-WAYL-AUTHENTICATION'] !== 'wayl-key') return re(401);
    if (u.pathname === '/api/v1/links/batch') return re(200, b.referenceIds.map(r => W.links.get(r)).filter(Boolean)); if (u.pathname === '/api/v1/refunds') return re(200, W.refunds);
    if (u.pathname === '/api/v1/links' && init.method === 'POST') { if (W.links.has(b.referenceId) || !(b.total >= 1000) || b.lineItem[0].amount !== b.total || b.lineItem[0].label.length < 3) return re(400); const l = { ...b, lineItem: undefined, total: String(b.total), status: 'Created', url: 'https://checkout.thewayl.com/pay/' + W.links.size }; W.links.set(b.referenceId, l); return re(201, l); }
    const l = W.links.get(decodeURIComponent(u.pathname.split('/').pop())); return l ? re(200, l) : re(404);
  }, pay: (ref, status = 'Complete') => { W.links.get(ref).status = status; },
  notice(ref, word) { const l = W.links.get(ref), body = JSON.stringify({ event: 'order.updated', referenceId: ref, paymentStatus: 'Paid', total: +l.total }); return [body, { headers: { 'content-type': 'text/plain', 'x-wayl-signature-256': createHmac('sha256', word || l.webhookSecret).update(body).digest('hex') } }]; } }; return W;
}

/** Google and Apple sign-in in memory. login(url, person) plays the player on the provider's page and returns where the browser goes next. */
export function fakeProvider() {
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }), key = ecKey(), P = { codes: new Map(), revoked: [], twist: {}, down: false, google: { id: 'g-client', secret: 'g-secret' }, apple: { id: 'com.ararena.web', team: 'TEAM', keyId: 'KID', key: key.privateKey.export({ type: 'pkcs8', format: 'pem' }) },
    login(page, person) { const u = new URL(page), q = Object.fromEntries(u.searchParams), code = randomUUID(); P.codes.set(code, { q, person, m: u.host.includes('google') ? 'google' : 'apple' }); return `${new URL(q.redirect_uri).pathname}?${new URLSearchParams({ code, state: q.state })}`; },
    async fetch(url, init) {
      if (P.down) throw TypeError('down'); const u = new URL(url), f = Object.fromEntries(new URLSearchParams(init?.body || '')), re = (s, b) => new Response(b ? JSON.stringify(b) : '', { status: s }); if (/certs$|keys$/.test(u.pathname)) return re(200, { keys: [{ ...rsa.publicKey.export({ format: 'jwk' }), kid: 'r1' }] });
      if (u.pathname === '/auth/revoke') { P.revoked.push(f.token); return re(200); } const c = P.codes.get(f.code); P.codes.delete(f.code); if (!c || f.client_id !== c.q.client_id || f.redirect_uri !== c.q.redirect_uri) return re(400, { error: 'invalid_grant' });
      if (c.m === 'google' && (f.client_secret !== 'g-secret' || createHash('sha256').update(f.code_verifier || '').digest('base64url') !== c.q.code_challenge)) return re(400, { error: 'invalid_grant' });
      const h = b64({ alg: 'RS256', kid: 'r1' }) + '.' + b64({ iss: c.m === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com', aud: f.client_id, sub: c.person, nonce: c.q.nonce, iat: P.now() / 1000, exp: P.now() / 1000 + 600, ...P.twist }); return re(200, { id_token: h + '.' + createSign('sha256').update(h).sign(rsa.privateKey, 'base64url'), ...(c.m === 'apple' && { refresh_token: 'refresh-' + c.person }) });
    } }; return P;
}

export async function serve({ wayl = null, testers = [], signIn = true,  stores = true, sandbox = false, limits, proxies = 0, file } = {}) {
  const T = { t: Date.UTC(2026, 11, 22, 9) }, now = () => T.t, ca = authority(), g = fakeGoogle(), db = openDb(file), logs = [], log = (e, d) => logs.push({ e, ...d });
  const apple = stores && createApple({ bundleId: 'com.ararena.game', appId: '123456', allowSandbox: sandbox, roots: [ca.print], now }), google = stores && createGoogle({ packageName: 'com.ararena.game', account: g.account, pushAudience: 'https://api.test/hook', pushEmail: 'push@test', allowSandbox: sandbox, now, fetch: g.fetch });
  const W = fakeWayl(), P = fakeProvider(); P.now = now; const game = createGame({ db, origins: ['https://localhost', 'https://play.test'], signIn: signIn ? createSignIn({ publicUrl: 'https://api.test', google: P.google, apple: P.apple, secret: 'x'.repeat(40), now, fetch: P.fetch }) : null, secret: 'x'.repeat(40), apple: apple || null, google: google || null, wayl: wayl && createWayl({ key: 'wayl-key', env: wayl, testers, publicUrl: 'https://api.test', back: 'https://ararenas.online/paid/', secret: 'x'.repeat(40), fetch: W.fetch }), now, log }), server = createApp({ game, db, origins: ['https://localhost'], proxies, limits: { create: 1e4, account: 1e4, ip: 1e5, purchase: 1e4, start: 1e4, social: 1e4, guess: 1e4, ...limits }, now, log });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + server.address().port;
  const call = async (path, body, who, more = {}) => { const r = await fetch(url + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(who && { authorization: `Bearer ${who.id}.${who.secret}` }), ...more.headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, headers: r.headers, ...(await r.json().catch(() => ({}))) }; };
  let n = 1000; const appleTx = (who, productId, more = {}) => { const id = String(++n); return { transactionId: id, originalTransactionId: id, bundleId: 'com.ararena.game', productId, type: productId.startsWith('lp_') ? 'Consumable' : 'Non-Consumable', quantity: 1, environment: 'Production', inAppOwnershipType: 'PURCHASED', signedDate: T.t, purchaseDate: T.t, appAccountToken: who?.id, ...more }; };
  const notice = (type, tx, more = {}) => ({ signedPayload: jws({ notificationType: type, notificationUUID: randomUUID(), version: '2.0', signedDate: T.t, data: { bundleId: 'com.ararena.game', appAppleId: 123456, environment: 'Production', ...(tx && { signedTransactionInfo: jws(tx, ca) }), ...more.data }, ...more.top }, ca) });
  return { W, P, T, ca, g, db, game, server, url, call, logs, appleTx, notice, join: async profile => call('/v1/accounts', profile ? { profile } : {}), signed: tx => jws(tx, ca),
    ledger: who => db.all('SELECT delta, balance, kind FROM ledger WHERE account = ? ORDER BY id', who.id), rich: (who, lp, xp = 0) => { const a = JSON.parse(db.get('SELECT profile FROM accounts WHERE id = ?', who.id).profile); db.run('UPDATE accounts SET profile = ? WHERE id = ?', JSON.stringify({ ...a, lp, xp }), who.id); },
    close: () => new Promise(r => { server.close(() => { db.close(); r(); }); server.closeAllConnections(); }) };
}
