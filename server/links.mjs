// Keeping an account: recovery code, and signing in with Google or Apple. We ask those two for nothing but "is this the same person as before":
// no name, no address, no contacts. Their answer is stored only as a keyed hash.
import { createCipheriv, createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, createSign, hkdfSync, randomBytes, randomInt } from 'node:crypto';
import { split, checkSignature, Refused } from './jws.mjs';
const ABC = '23456789ABCDEFGHJKMNPQRSTVWXYZ', MIN = 60000, sha = s => createHash('sha256').update(s).digest('base64url'), later = d => new Refused('retry', d, true);
export const makeCode = n => Array.from({ length: n }, () => ABC[randomInt(ABC.length)]).join('');
export const inFours = c => c.replace(/(.{4})(?=.)/g, '$1-');
export const plainCode = c => typeof c === 'string' ? c.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';

const SITES = {
  google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', keys: 'https://www.googleapis.com/oauth2/v3/certs', iss: ['https://accounts.google.com', 'accounts.google.com'] },
  apple: { auth: 'https://appleid.apple.com/auth/authorize', token: 'https://appleid.apple.com/auth/token', keys: 'https://appleid.apple.com/auth/keys', revoke: 'https://appleid.apple.com/auth/revoke', iss: ['https://appleid.apple.com'] },
};
/** cfg: { publicUrl, google: { id, secret }, apple: { id, team, keyId, key } }, either may be missing. */
export function createSignIn({ publicUrl, google = null, apple = null, secret, now = Date.now, fetch = globalThis.fetch }) {
  const conf = { google, apple }, methods = Object.keys(SITES).filter(m => conf[m] && publicUrl), keys = {}, back = m => `${publicUrl}/v1/links/callback/${m}`, box = Buffer.from(hkdfSync('sha256', secret, '', 'apple refresh token', 32));
  async function ask(url, form) { try { const r = await fetch(url, { ...(form && { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString() }), signal: AbortSignal.timeout(10000), redirect: 'error' }), t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : {} }; } catch (e) { throw later('sign-in unreachable: ' + e.name); } }
  // Apple wants a freshly signed secret instead of a fixed one.
  const appleSecret = () => { const e = o => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(now() / 1000), h = e({ alg: 'ES256', kid: apple.keyId }) + '.' + e({ iss: apple.team, iat: t, exp: t + 300, aud: 'https://appleid.apple.com', sub: apple.id }); return h + '.' + createSign('sha256').update(h).sign({ key: createPrivateKey(apple.key), dsaEncoding: 'ieee-p1363' }, 'base64url'); };
  const client = m => ({ client_id: conf[m].id, client_secret: m === 'apple' ? appleSecret() : conf[m].secret });
  async function keyOf(m, kid) {
    let k = keys[m]; if (!k || k.until < now() || (!k.list.some(x => x.kid === kid) && k.asked < now() - MIN)) { const r = await ask(SITES[m].keys); if (r.status !== 200 || !Array.isArray(r.body.keys)) throw later('sign-in keys'); k = keys[m] = { list: r.body.keys, asked: now(), until: now() + 6 * 60 * MIN }; }
    const j = k.list.find(x => x.kid === kid && x.kty === 'RSA'); if (!j) throw new Refused('wrong', 'key'); return createPublicKey({ key: j, format: 'jwk' });
  }
  return {
    methods,
    /** Address of the provider's own page. */
    page(m, { state, nonce, pkce }) { const u = new URL(SITES[m].auth); for (const [k, v] of Object.entries({ client_id: conf[m].id, redirect_uri: back(m), response_type: 'code', state, nonce, ...(m === 'google' ? { scope: google.scope || 'openid', code_challenge: sha(pkce), code_challenge_method: 'S256', prompt: 'select_account' } : { response_mode: 'query' }) })) u.searchParams.set(k, v); return u.href; },
    /** Swaps the one-time code for a signed statement and checks it: signature, issuer, audience, time and nonce. */
    async who(m, code, { nonce, pkce }) {
      const r = await ask(SITES[m].token, { ...client(m), code, grant_type: 'authorization_code', redirect_uri: back(m), ...(m === 'google' && { code_verifier: pkce }) }); if (r.status >= 500 || r.status === 429) throw later('sign-in ' + r.status); if (r.status !== 200 || typeof r.body.id_token !== 'string') throw new Refused('wrong', 'code');
      const t = split(r.body.id_token, 'RS256'), c = t.payload, sec = now() / 1000; checkSignature(t, await keyOf(m, t.header.kid));
      if (!SITES[m].iss.includes(c.iss) || c.aud !== conf[m].id || !(c.exp > sec - 60) || !(c.iat < sec + 300) || c.nonce !== nonce || typeof c.sub !== 'string' || !c.sub || c.sub.length > 255) throw new Refused('wrong', 'statement');
      return { key: createHmac('sha256', secret).update(`person|${m}|${c.sub}`).digest('base64url'), refresh: m === 'apple' && typeof r.body.refresh_token === 'string' ? seal(r.body.refresh_token) : null };
    },
    /** Tells Apple that this person's data is gone, as Apple asks for. */
    async revoke(sealed) { if (!apple || !sealed) return false; let token; try { token = open(sealed); } catch { return false; } const r = await ask(SITES.apple.revoke, { ...client('apple'), token, token_type_hint: 'refresh_token' }); return r.status === 200; },
  };
  function seal(s) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', box, iv), b = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString('base64url'); }
  function open(s) { const b = Buffer.from(s, 'base64url'), d = createDecipheriv('aes-256-gcm', box, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
}
/** Where a finished sign-in may return to: our app, or a web page from the list. */
export function returnTo(ret, origins) { if (ret === 'com.ararena.game://link') return ret; try { const u = new URL(ret); if (/^https?:$/.test(u.protocol) && origins.includes(u.origin)) return u.origin; } catch { } throw new Refused('bad_request', 'return address'); }
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** The small page after signing in. It hands the one-time code to the app on this phone, or to the game page that opened this window. */
export function donePage(ret, data) {
  const app = ret.startsWith('com.ararena.game:'), nonce = randomBytes(16).toString('base64'), q = new URLSearchParams(data).toString(), link = app ? `${ret}?${q}` : '', js = app ? `location.replace(${JSON.stringify(link)})` : `if(window.opener){opener.postMessage(${JSON.stringify({ arArenaLink: data })},${JSON.stringify(ret)});close()}`;
  return { html: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AR Arenas</title><style nonce="${nonce}">body{font:18px system-ui;background:#121415;color:#fff;display:grid;place-items:center;height:90vh;margin:0;text-align:center}a{color:#121415;background:#fff;padding:14px 26px;border-radius:12px;text-decoration:none}</style><main><p>AR Arenas</p>${app ? `<a href="${esc(link)}">AR Arenas &#8594;</a>` : '<p>&#10003;</p>'}</main><script nonce="${nonce}">${js.replace(/</g, '\\u003c')}</script>`, csp: `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'` };
}
