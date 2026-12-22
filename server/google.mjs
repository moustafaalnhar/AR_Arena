// Google Play checks: purchases, consuming or acknowledging them, voided purchases, and signed Pub/Sub messages.
// Docs: developers.google.com/android-publisher/api-ref/rest/v3/purchases.products and docs.cloud.google.com/pubsub/docs/authenticate-push-subscriptions
import { createHash, createPublicKey } from 'node:crypto';
import { split, checkSignature, signRS256, Refused } from './jws.mjs';

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/', TOKEN = 'https://oauth2.googleapis.com/token', CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
const later = d => new Refused('retry', d, true), e = encodeURIComponent;
export const googleKey = token => 'g:' + createHash('sha256').update(token).digest('hex');
export const validToken = t => typeof t === 'string' && /^[A-Za-z0-9._:-]{16,1500}$/.test(t) && !/^\.+$/.test(t);

export function createGoogle({ packageName, account, pushAudience, pushEmail, allowSandbox = false, now = Date.now, fetch = globalThis.fetch }) {
  let access = null, asking = null, keys = { until: 0, list: [] };
  const ask = async (url, init) => { try { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000), redirect: 'error' }), text = await r.text(); let body = {}; if (text) body = JSON.parse(text); return { status: r.status, body, maxAge: +(/max-age=(\d+)/.exec(r.headers?.get?.('cache-control') || '')?.[1] || 0) }; } catch (x) { throw later('google unreachable: ' + x.name); } };
  async function login() {
    if (access && access.until > now()) return access.token;
    return asking ||= (async () => {
      const iat = Math.floor(now() / 1000), assertion = signRS256({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: TOKEN, iat, exp: iat + 3600 }, account.private_key, account.private_key_id);
      const r = await ask(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString() });
      if (r.status !== 200 || typeof r.body.access_token !== 'string') throw later('google sign-in ' + r.status);
      access = { token: r.body.access_token, until: now() + Math.max(60, (r.body.expires_in || 3600) - 120) * 1000 }; return access.token;
    })().finally(() => asking = null);
  }
  async function call(path, method = 'GET') {
    const r = await ask(API + e(packageName) + path, { method, headers: { authorization: 'Bearer ' + await login() } });
    if (r.status >= 200 && r.status < 300) return r.body;
    if (r.status === 401) access = null;
    // 400, 404 and 410 are Google's answer about this token. Anything else (keys, quota, outage) is our problem, not the player's.
    if ([400, 404, 410].includes(r.status)) throw new Refused('invalid', 'google ' + r.status);
    throw later('google ' + r.status);
  }
  const path = (product, token, verb = '') => `/purchases/products/${e(product)}/tokens/${e(token)}${verb}`;
  return {
    async purchase(product, token) {
      if (!validToken(token)) throw new Refused('invalid', 'token');
      const p = await call(path(product, token));
      if (p.purchaseToken !== undefined && p.purchaseToken !== token) throw new Refused('invalid', 'token');
      let id = p.productId;                                   // Google may leave it out: then ask the newer endpoint, which always lists the products
      if (id === undefined) { const l = (await call('/purchases/productsv2/tokens/' + e(token))).productLineItem; id = Array.isArray(l) && l.length === 1 ? l[0]?.productId : null; }
      if (id !== product) throw new Refused('invalid', 'product');
      if (p.purchaseState === 2) throw new Refused('pending'); if (p.purchaseState === 1) throw new Refused('revoked'); if (p.purchaseState !== 0) throw new Refused('invalid', 'state');
      if (p.purchaseType === 0 && !allowSandbox) throw new Refused('sandbox');
      const bought = p.quantity ?? 1, left = p.refundableQuantity ?? bought; if (![bought, left].every(n => Number.isInteger(n) && n >= 0 && n <= 1000) || bought < 1) throw new Refused('invalid', 'quantity');
      if (left < 1) throw new Refused('revoked');
      return { store: 'google', key: googleKey(token), order: typeof p.orderId === 'string' && p.orderId ? 'g:' + p.orderId : null, token, product, quantity: Math.min(bought, left), env: p.purchaseType === 0 ? 'Test' : 'Production', owner: typeof p.obfuscatedExternalAccountId === 'string' && p.obfuscatedExternalAccountId ? p.obfuscatedExternalAccountId.toLowerCase() : null, consumed: p.consumptionState === 1, acknowledged: p.acknowledgementState === 1 };
    },
    /** Units of this purchase that have not been refunded. */
    async remaining(product, token) { const p = await call(path(product, token)); return p.purchaseState === 1 ? 0 : p.refundableQuantity ?? null; },
    /** Without this Google gives the money back after three days. Consuming also acknowledges, and lets the player buy the pack again. */
    finish: (product, token, consumable) => call(path(product, token, consumable ? ':consume' : ':acknowledge'), 'POST'),
    async voided() {
      const all = []; let next = '';
      for (let i = 0; i < 20; i++) { const r = await call(`/purchases/voidedpurchases?type=0&includeQuantityBasedPartialRefund=true&maxResults=1000${next ? '&token=' + e(next) : ''}`); all.push(...(Array.isArray(r.voidedPurchases) ? r.voidedPurchases : [])); next = r.tokenPagination?.nextPageToken; if (!next) break; }
      return all.filter(v => validToken(v?.purchaseToken)).map(v => ({ token: v.purchaseToken, at: +v.voidedTimeMillis || 0, partial: v.voidedQuantity !== undefined }));
    },
    /** Checks that a push message really came from our own Pub/Sub subscription, then returns Google Play's notification. */
    async push(authorization, body) {
      if (!pushAudience || !pushEmail) throw new Refused('unavailable', 'push not set up', true);
      const t = split(/^Bearer (\S+)$/.exec(authorization || '')?.[1], 'RS256'), c = t.payload, sec = now() / 1000;
      let jwk = keys.list.find(k => k.kid === t.header.kid);
      if (!jwk || keys.until < now()) { if (keys.asked > now() - 60000 && keys.until >= now()) throw new Refused('invalid', 'key'); const r = await ask(CERTS, {}); if (r.status !== 200 || !Array.isArray(r.body.keys)) throw later('google certs'); keys = { list: r.body.keys, until: now() + Math.min(86400, Math.max(300, r.maxAge)) * 1000, asked: now() }; jwk = keys.list.find(k => k.kid === t.header.kid); }
      if (!jwk || jwk.kty !== 'RSA') throw new Refused('invalid', 'key');
      checkSignature(t, createPublicKey({ key: jwk, format: 'jwk' }));
      if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== pushAudience || c.email !== pushEmail || c.email_verified !== true || !(c.exp > sec - 60)) throw new Refused('invalid', 'claims');
      const m = body?.message; if (typeof m?.data !== 'string' || typeof m.messageId !== 'string' || m.messageId.length > 128) throw new Refused('invalid', 'message');
      let n; try { n = JSON.parse(Buffer.from(m.data, 'base64').toString('utf8')); } catch { throw new Refused('invalid', 'message'); }
      if (n?.packageName !== packageName) throw new Refused('invalid', 'package');
      return { ...n, id: m.messageId };
    },
  };
}
