// User name and password. No e-mail address, no phone number: whoever forgets the password needs the recovery code.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { checkName, nameKey } from './names.mjs';
import { Refused } from './jws.mjs';
export const WELCOME_LP = 300, COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COMMON = /^(.)\1*$|^(?:0?123456789?0?|12345678|87654321|password\d*|passw0rd|qwerty\w*|qwertyuiop|iloveyou|11223344|abcd1234|1q2w3e4r|ararena\d*)$/i;
// A few at a time: each hash needs 32 MB for a moment, and a flood of them must not take the memory.
let running = 0; const line = [], turn = async f => { if (running >= 4) { if (line.length > 60) throw new Refused('retry', 'busy', true); await new Promise(ok => line.push(ok)); } else running++; try { return await f(); } finally { const n = line.shift(); n ? n() : running--; } };
const hash = (pass, salt) => turn(() => new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, COST, (e, h) => e ? no(e) : ok(h))));
/** null when good, otherwise the refusal */
export const weak = (pass, user) => { const n = [...pass].length; return n < 8 || n > 100 || COMMON.test(pass) || nameKey(pass) === nameKey(user || '') ? { ok: false, code: 'weak' } : null; };

export function createLogins({ db, now, load, view, save, social, state, conflict, untouched, moveTo, codeOwner, log }) {
  const mine = id => db.get('SELECT * FROM logins WHERE account = ?', id), taken = key => !!db.get('SELECT 1 FROM logins WHERE key = ?', key), blank = randomBytes(16);
  /** Up to three names that are still free */
  function free(name) { const out = [], base = [...name].slice(0, 12).join('').replace(/\p{N}+$/u, '').trim() || name; for (let i = 0; i < 40 && out.length < 3; i++) { const n = `${base}${10 + Math.floor(Math.random() * (i < 20 ? 90 : 990))}`; if (!out.includes(n) && checkName(n).ok && !taken(nameKey(n))) out.push(n); } return out; }
  const put = async pass => { const salt = randomBytes(16); return { salt, hash: await hash(pass, salt) }; }, fits = async (row, pass) => { const h = await hash(pass, row ? Buffer.from(row.salt) : blank); return !!row && timingSafeEqual(h, Buffer.from(row.hash)); };
  return {
    user: id => mine(id)?.user || null,
    /** The guest's own account gets a name and a password. Nothing is copied, so nothing can get lost. */
    async register(id, { user, pass }) {
      const n = checkName(user); if (!n.ok) return n; const w = weak(pass, n.name); if (w) return w; const key = nameKey(n.name); if (key.length < 2) return { ok: false, code: 'short' };
      if (mine(id)) throw new Refused('bad_request', 'has a login'); if (taken(key)) return { ok: false, code: 'taken', free: free(n.name) }; const h = await put(pass);
      return db.tx(() => {
        const a = load(id); if (mine(id)) throw new Refused('bad_request', 'has a login'); if (taken(key)) return { ok: false, code: 'taken', free: free(n.name) };
        db.run('INSERT INTO logins (account, user, key, salt, hash, created, changed) VALUES (?,?,?,?,?,?,?)', id, n.name, key, h.salt, h.hash, now(), now()); social.setName(id, n.name);
        const b = db.get(`SELECT 1 FROM ledger WHERE account = ? AND kind = 'welcome'`, id) ? a : save(a, { ...a.profile, lp: a.profile.lp + WELCOME_LP }, 'welcome'); log('registered', {}); return { ok: true, ...view(b), gift: b === a ? 0 : WELCOME_LP, link: state(id), me: social.me(id) };
      });
    },
    async logIn(id, { user, pass, keep }) {
      const key = nameKey(user), row = db.get('SELECT * FROM logins WHERE key = ?', key); if (!await fits(row, pass)) throw new Refused('wrong');
      return db.tx(() => { if (!db.get('SELECT 1 FROM logins WHERE account = ? AND changed = ?', row.account, row.changed)) throw new Refused('wrong'); if (row.account === id || keep === 'here') return { ok: true, link: state(id) }; if (keep !== 'there' && !untouched(id)) return conflict(row.account, id); return moveTo(row.account, id); });
    },
    /** Needs the old password, or the recovery code of this account */
    async setPassword(id, { old, code, pass }) {
      const row = mine(id); if (!row) throw new Refused('bad_request', 'no login'); if (!(code ? codeOwner(code) === id : await fits(row, old || ''))) throw new Refused('wrong'); const w = weak(pass, row.user); if (w) return w; const h = await put(pass);
      db.run('UPDATE logins SET salt = ?, hash = ?, changed = ? WHERE account = ?', h.salt, h.hash, now(), id); return { ok: true, link: state(id) };
    },
  };
}
