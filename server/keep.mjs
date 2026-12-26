// Moving an account to another phone, and deleting it. Nothing is ever merged: a phone has one account, and when two meet the player picks one.
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import * as E from '../www/js/economy.js';
import { Refused } from './jws.mjs';
import { createLogins } from './logins.mjs';
import { makeCode, inFours, plainCode, returnTo, donePage } from './links.mjs';
const sha = s => createHash('sha256').update(s).digest(), hex = s => sha(s).toString('hex'), same = (a, b) => timingSafeEqual(sha(String(a)), sha(String(b))), LIFE = 600000;

export function createKeep({ db, now, load, view, save, ticket, social, signIn, origins, google, finish, log }) {
  const methods = signIn?.methods || [], linked = id => db.all('SELECT method FROM links WHERE account = ? ORDER BY method', id).map(r => r.method), short = id => { const p = load(id).profile; return { level: E.levelOf(p.xp), lp: p.lp }; };
  const hasCode = id => !!db.get('SELECT code_hash FROM accounts WHERE id = ?', id)?.code_hash, state = id => ({ methods, linked: linked(id), hasCode: hasCode(id), user: logins.user(id) });
  /** Nothing would be lost: never played, never paid, nobody knows it. */
  const untouched = id => { const p = load(id).profile; return !p.xp && !p.lp && !p.bought.length && !linked(id).length && !hasCode(id) && !logins.user(id) && !db.get('SELECT 1 FROM purchases WHERE account = ?', id) && !db.get(`SELECT 1 FROM orders WHERE account = ? AND state = 'open'`, id) && !db.get('SELECT 1 FROM friends WHERE a = ?1 OR b = ?1', id) && !db.get('SELECT 1 FROM members WHERE account = ?', id); };
  /** Gives this phone the account and shuts out the phone that had it before. */
  function moveTo(id, from) { const secret = randomBytes(32).toString('base64url'); db.run('UPDATE accounts SET secret_hash = ?, seen = ? WHERE id = ?', sha(secret), now(), id); if (untouched(from)) wipe(from); const a = load(id); log('moved', {}); return { ok: true, id, secret, ...view(a), ticket: ticket(a, now()), link: state(id), me: social.me(id) }; }
  const conflict = (there, here) => ({ ok: false, code: 'conflict', there: short(there), here: short(here) });
  function wipe(id) {
    // A receipt must stay unusable for ever, so its fingerprint stays, without any trace of who it belonged to.
    db.run(`UPDATE purchases SET account = NULL, order_id = NULL, token = NULL, got = '{}', portion = 1, taken = 0, finished = 1, updated = ? WHERE account = ?`, now(), id);
    db.run('UPDATE orders SET account = NULL WHERE account = ?', id); social.forget(id); for (const t of ['tickets', 'ledger', 'ops', 'links', 'flows', 'logins']) db.run(`DELETE FROM ${t} WHERE account = ?`, id); db.run('DELETE FROM accounts WHERE id = ?', id);
  }
  const codeOwner = raw => { const c = plainCode(raw); return c.length === 24 ? db.get('SELECT id FROM accounts WHERE code_hash = ?', hex(c))?.id : undefined; };
  const logins = createLogins({ db, now, load, view, save, social, state, conflict, untouched, moveTo, codeOwner, log });
  return {
    state, untouched, register: logins.register, logIn: logins.logIn, setPassword: logins.setPassword,
    /** This phone lets go of the account. Only when there is a way back in. */
    logOut: id => db.tx(() => { const s = state(id); if (!s.user && !s.hasCode && !s.linked.length) throw new Refused('bad_request', 'no way back'); db.run('UPDATE accounts SET secret_hash = ? WHERE id = ?', randomBytes(32), id); return { ok: true }; }),
    createCode: id => db.tx(() => { load(id); const c = makeCode(24); db.run('UPDATE accounts SET code_hash = ? WHERE id = ?', hex(c), id); return { ok: true, code: inFours(c) }; }),
    // The code keeps working after it was used; making a new one or signing in elsewhere replaces what an old phone could do.
    useCode: (id, raw, keep) => db.tx(() => { const c = plainCode(raw), r = c.length === 24 && db.get('SELECT id FROM accounts WHERE code_hash = ?', hex(c)); if (!r) throw new Refused('wrong'); if (r.id === id) return { ok: true, link: state(id) }; if (keep === 'here') return { ok: true, link: state(id) }; if (keep !== 'there' && !untouched(id)) return conflict(r.id, id); return moveTo(r.id, id); }),
    begin(id, method, ret) { if (!methods.includes(method)) throw new Refused('unavailable'); const f = { id: randomBytes(24).toString('base64url'), verifier: randomBytes(32).toString('base64url'), nonce: randomBytes(16).toString('base64url'), pkce: randomBytes(32).toString('base64url') }, to = returnTo(ret, origins); db.run('DELETE FROM flows WHERE account = ? OR created < ?', id, now() - LIFE); db.run('INSERT INTO flows (id, account, method, ret, verifier, nonce, pkce, created) VALUES (?,?,?,?,?,?,?,?)', f.id, id, method, to, hex(f.verifier), f.nonce, f.pkce, now()); return { ok: true, url: signIn.page(method, { state: f.id, nonce: f.nonce, pkce: f.pkce }), flow: f.id, verifier: f.verifier }; },
    /** The provider sends the browser here. The browser gets a one-time code; only the phone that began, and holds the verifier, can use it. */
    async callback(method, q) {
      const f = typeof q.state === 'string' && db.get('SELECT * FROM flows WHERE id = ? AND method = ? AND created > ?', q.state, method, now() - LIFE); if (!f || f.code || f.person) throw new Refused('wrong'); if (typeof q.code !== 'string' || !q.code || q.code.length > 2000) { db.run('DELETE FROM flows WHERE id = ?', f.id); return donePage(f.ret, { flow: f.id, error: 'cancelled' }); }
      if (db.run(`UPDATE flows SET code = 'busy' WHERE id = ? AND code IS NULL`, f.id).changes !== 1) throw new Refused('wrong'); let w; try { w = await signIn.who(method, q.code, f); } catch (e) { db.run('DELETE FROM flows WHERE id = ?', f.id); log('sign_in_failed', { method, why: e.message }); return donePage(f.ret, { flow: f.id, error: 'failed' }); }
      const code = randomBytes(24).toString('base64url'); db.run('UPDATE flows SET code = ?, person = ?, refresh = ? WHERE id = ?', hex(code), w.key, w.refresh, f.id); return donePage(f.ret, { flow: f.id, code });
    },
    finish: (id, { flow, verifier, code, keep }) => db.tx(() => {
      const f = db.get('SELECT * FROM flows WHERE id = ? AND account = ? AND created > ?', flow, id, now() - LIFE); if (!f?.person || !same(f.verifier, hex(verifier)) || !same(f.code, hex(code))) throw new Refused('wrong');
      const owner = db.get('SELECT account FROM links WHERE method = ? AND person = ?', f.method, f.person)?.account, give = to => { db.run('DELETE FROM links WHERE (method = ? AND person = ?) OR (method = ? AND account = ?)', f.method, f.person, f.method, to); db.run('INSERT INTO links (method, person, account, refresh, created) VALUES (?,?,?,?,?)', f.method, f.person, to, f.refresh, now()); }, end = () => db.run('DELETE FROM flows WHERE id = ?', flow);
      if (owner && owner !== id) { const move = keep === 'there' || untouched(id); if (!move && keep !== 'here') return conflict(owner, id); if (move) { give(owner); end(); return moveTo(owner, id); } }
      give(id); end(); return { ok: true, link: state(id) };
    }),
    signOut: id => { const l = db.all('SELECT refresh FROM links WHERE account = ? AND refresh IS NOT NULL', id); db.run('DELETE FROM links WHERE account = ?', id); for (const r of l) signIn?.revoke(r.refresh).catch(e => log('revoke_failed', { why: e.message })); return { ok: true, link: state(id) }; },
    /** Deletes the account and everything that belongs to it, now and for good. */
    async remove(id) {
      for (const r of db.all(`SELECT key FROM purchases WHERE account = ? AND store = 'google' AND finished = 0 AND portion < 1`, id)) await finish(r.key).catch(() => { }); const l = db.all('SELECT refresh FROM links WHERE account = ? AND refresh IS NOT NULL', id);
      db.tx(() => wipe(id)); for (const r of l) await signIn?.revoke(r.refresh).catch(e => log('revoke_failed', { why: e.message })); log('deleted', {}); return { ok: true };
    },
    /** Accounts nobody has opened for two years are deleted, unless something was bought with them. */
    tidy() { const t = now(); db.run('DELETE FROM flows WHERE created < ?', t - LIFE); for (const r of db.all('SELECT id FROM accounts a WHERE seen < ? AND NOT EXISTS (SELECT 1 FROM purchases p WHERE p.account = a.id) LIMIT 500', t - 730 * 864e5)) db.tx(() => wipe(r.id)); },
  };
}
