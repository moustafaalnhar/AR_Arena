// Wayl (wayl.io), the Iraqi payment company: makes a payment page for one order, asks how it stands, and checks its messages. Amounts are whole Iraqi dinars.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Refused } from './jws.mjs';
const HOST = 'https://api.thewayl.com', PAID = ['Complete', 'Delivered'], DEAD = ['Cancelled', 'Rejected'];

export function createWayl({ key, env = 'test', testers = [], publicUrl, back, secret, fetch = globalThis.fetch }) {
  // Wayl gets this word with every order and signs its messages with it. It is made from our own secret, so there is nothing more to keep.
  const word = createHmac('sha256', secret).update('wayl-webhook').digest('hex');
  async function ask(method, path, body) {
    let r, b; try { r = await fetch(HOST + path, { method, headers: { 'X-WAYL-AUTHENTICATION': key, ...(body && { 'content-type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(9000), redirect: 'error' }); b = await r.json(); } catch (e) { throw new Refused('unavailable', 'wayl: no answer', true); }
    if (!r.ok || !b || b.success === false) throw new Refused('unavailable', `wayl ${r.status}: ${String(b?.message || '').slice(0, 200)}`, true); return b.data;
  }
  const read = d => ({ ref: String(d.referenceId), total: Number(d.total), currency: d.currency, state: PAID.includes(d.status) ? 'paid' : DEAD.includes(d.status) ? 'dead' : d.status === 'Returned' ? 'returned' : d.status === 'Processing' ? 'busy' : 'open' });
  return {
    env, testers,
    async create({ ref, iqd, label }) {
      const d = await ask('POST', '/api/v1/links', { env, referenceId: ref, total: iqd, currency: 'IQD', customParameter: '', lineItem: [{ label, amount: iqd, type: 'increase' }], webhookUrl: publicUrl + '/v1/webhooks/wayl', webhookSecret: word, redirectionUrl: back, linkExpiresIn: '1h' });
      if (!/^https:\/\/([a-z0-9-]+\.)*(thewayl\.com|wayl\.io)\//.test(d?.url || '')) throw new Refused('unavailable', 'wayl: strange address', true); return d.url;
    },
    get: async ref => read(await ask('GET', '/api/v1/links/' + encodeURIComponent(ref))),
    many: async refs => (await ask('POST', '/api/v1/links/batch', { referenceIds: refs })).map(read),
    /** Dinars given back so far, by order */
    async refunds() { const sum = new Map(); for (const r of await ask('GET', '/api/v1/refunds?take=100')) if (r.status === 'Refunded') sum.set(r.referenceId, (sum.get(r.referenceId) || 0) + Number(r.amount)); return sum; },
    /** The order a message is about, or null when Wayl did not sign it. What the message claims is never believed: the caller asks Wayl. */
    message(raw, sign) { const a = createHmac('sha256', word).update(raw).digest(), b = Buffer.from(/^[0-9a-f]{64}$/i.test(sign || '') ? sign : '', 'hex'); if (b.length !== 32 || !timingSafeEqual(a, b)) return null; try { const r = JSON.parse(raw).referenceId; return typeof r === 'string' ? r : ''; } catch { return ''; } },
  };
}
