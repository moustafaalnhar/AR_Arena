// App Store checks: StoreKit 2 signed transactions and App Store Server Notifications V2.
// Same steps as Apple's own app-store-server-library (chain of three, Apple marker extensions, pinned root, dates at signing time).
// It does not ask Apple's OCSP server whether a certificate was withdrawn; see docs/BACKEND.md.
import { X509Certificate } from 'node:crypto';
import { split, checkSignature, Refused } from './jws.mjs';

// SHA-256 of "Apple Root CA - G3", as printed in Apple's list of trusted roots: https://support.apple.com/126047
export const APPLE_ROOT_G3 = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';
const LEAF = '2a864886f76364060b01', MIDDLE = '2a864886f76364060201', SKEW = 60000;   // OIDs 1.2.840.113635.100.6.11.1 and .6.2.1

function der(b, at) { let len = b[at + 1], p = at + 2; if (len & 128) { const n = len & 127; if (!n || n > 4) throw Error('der'); len = 0; for (let i = 0; i < n; i++) len = len * 256 + b[p++]; } if (!(p + len <= b.length)) throw Error('der'); return { tag: b[at], from: p, to: p + len }; }
const kids = (b, n) => { const r = []; for (let p = n.from; p < n.to;) { const c = der(b, p); r.push(c); p = c.to; } return r; };
/** The object ids of a certificate's extensions, as hex. */
export function extensionIds(raw) {
  const tbs = kids(raw, der(raw, 0))[0], ext = kids(raw, tbs).find(n => n.tag === 0xa3); if (!ext) return [];
  return kids(raw, kids(raw, ext)[0]).map(e => { const id = kids(raw, e)[0]; return raw.subarray(id.from, id.to).toString('hex'); });
}

export function createApple({ bundleId, appId, allowSandbox = false, roots = [APPLE_ROOT_G3], now = Date.now }) {
  const envOk = e => e === 'Production' || (allowSandbox && e === 'Sandbox');
  function open(jws) {
    const t = split(jws, 'ES256'), { x5c } = t.header, at = t.payload.signedDate;
    if (!Array.isArray(x5c) || x5c.length !== 3 || !x5c.every(c => typeof c === 'string')) throw new Refused('invalid', 'chain length');
    if (!Number.isFinite(at) || at > now() + 5 * SKEW) throw new Refused('invalid', 'signed date');
    let leaf, mid, root, marks; try { [leaf, mid, root] = x5c.map(c => new X509Certificate(Buffer.from(c, 'base64'))); marks = extensionIds(leaf.raw).includes(LEAF) && extensionIds(mid.raw).includes(MIDDLE); } catch { throw new Refused('invalid', 'certificate'); }
    if (!roots.includes(root.fingerprint256)) throw new Refused('invalid', 'root');
    let chain = false; try { chain = mid.checkIssued(root) && mid.verify(root.publicKey) && leaf.checkIssued(mid) && leaf.verify(mid.publicKey) && mid.ca && root.ca && !leaf.ca; } catch { }
    if (!chain || !marks) throw new Refused('invalid', 'chain');
    for (const c of [leaf, mid, root]) if (Date.parse(c.validFrom) > at + SKEW || Date.parse(c.validTo) < at - SKEW) throw new Refused('invalid', 'certificate dates');
    if (leaf.publicKey.asymmetricKeyType !== 'ec' || leaf.publicKey.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw new Refused('invalid', 'key');
    checkSignature(t, leaf.publicKey, true); return t.payload;
  }
  function transaction(jws) {
    const p = open(jws);
    if (p.bundleId !== bundleId) throw new Refused('invalid', 'bundle');
    if (!envOk(p.environment)) throw new Refused(p.environment === 'Sandbox' ? 'sandbox' : 'invalid', 'environment');
    if (![p.transactionId, p.originalTransactionId].every(x => typeof x === 'string' && /^\d{1,32}$/.test(x)) || typeof p.productId !== 'string') throw new Refused('invalid', 'fields');
    const q = p.quantity ?? 1; if (!Number.isInteger(q) || q < 1 || q > 100) throw new Refused('invalid', 'quantity');
    // A restored purchase gets a new transactionId, so the original one is what identifies the payment.
    return { store: 'apple', key: `a:${p.environment}:${p.originalTransactionId}`, order: null, product: p.productId, type: p.type, quantity: q, env: p.environment, owner: typeof p.appAccountToken === 'string' ? p.appAccountToken.toLowerCase() : null,
      shared: p.inAppOwnershipType !== undefined && p.inAppOwnershipType !== 'PURCHASED', revoked: p.revocationDate !== undefined, portion: p.revocationType === 'REFUND_PRORATED' && Number.isFinite(p.revocationPercentage) ? Math.max(0, Math.min(1, p.revocationPercentage / 1e5)) : 1 };
  }
  return {
    transaction,
    notification(jws) {
      const p = open(jws), d = p.data; if (typeof p.notificationUUID !== 'string' || p.notificationUUID.length > 64 || typeof p.notificationType !== 'string') throw new Refused('invalid', 'fields');
      if (!d) return { id: p.notificationUUID, type: 'other', at: p.signedDate };                     // summaries and other apps' business
      if (d.bundleId !== bundleId || (d.environment === 'Production' && String(d.appAppleId) !== String(appId))) throw new Refused('invalid', 'app');
      if (!envOk(d.environment)) return { id: p.notificationUUID, type: 'ignored', at: p.signedDate };
      return { id: p.notificationUUID, type: p.notificationType, at: p.signedDate, tx: d.signedTransactionInfo ? transaction(d.signedTransactionInfo) : null };
    },
  };
}
