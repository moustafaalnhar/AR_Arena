// Small, strict helpers for signed tokens (JWS). The accepted algorithm is always chosen by us, never by the token.
import { createSign, verify } from 'node:crypto';

/** A refusal with a code that is safe to show. `retry` means "ask again later", not "this is false". */
export class Refused extends Error { constructor(code, detail = '', retry = false) { super(`${code}${detail ? ': ' + detail : ''}`); this.code = code; this.retry = retry; } }
const B64 = /^[A-Za-z0-9_-]+$/, plain = x => x && typeof x === 'object' && !Array.isArray(x);

export function split(token, alg) {
  if (typeof token !== 'string' || token.length > 60000) throw new Refused('invalid', 'not a token');
  const p = token.split('.'); if (p.length !== 3 || !p.every(s => B64.test(s))) throw new Refused('invalid', 'not a token');
  let header, payload; try { [header, payload] = p.slice(0, 2).map(s => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'))); } catch { throw new Refused('invalid', 'not JSON'); }
  if (!plain(header) || !plain(payload) || header.alg !== alg || header.crit !== undefined) throw new Refused('invalid', 'header');
  return { header, payload, signed: Buffer.from(p[0] + '.' + p[1]), signature: Buffer.from(p[2], 'base64url') };
}
export const checkSignature = (t, key, ec) => { let ok = false; try { ok = verify('sha256', t.signed, ec ? { key, dsaEncoding: 'ieee-p1363' } : key, t.signature); } catch { } if (!ok) throw new Refused('invalid', 'signature'); };
export function signRS256(claims, privateKey, kid) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url'), head = enc({ alg: 'RS256', typ: 'JWT', ...(kid && { kid }) }) + '.' + enc(claims);
  return head + '.' + createSign('sha256').update(head).sign(privateKey, 'base64url');
}
