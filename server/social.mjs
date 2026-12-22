// Friends, clans and rankings. Other players only ever see a card: made-up id, chosen or made-up name, level, medal, clan tag and ranked numbers.
// The account id never leaves its owner. There is no chat and no search by name: people find each other by giving out a code.
import { randomBytes } from 'node:crypto';
import * as E from '../www/js/economy.js';
import { Refused } from './jws.mjs';
import { checkName, nameKey, madeUp } from './names.mjs';
import { makeCode, inFours, plainCode } from './links.mjs';
export const MAX = { friends: 100, asked: 50, clan: 30, page: 50, pages: 20, reports: 5 };
const no = code => ({ ok: false, code });

export function createSocial({ db, now, log }) {
  const card = id => db.get('SELECT * FROM cards WHERE account = ?', id) || (db.run('INSERT INTO cards (account, pid, friend_code, name) VALUES (?,?,?,?)', id, randomBytes(9).toString('base64url'), makeCode(8), madeUp()), db.get('SELECT * FROM cards WHERE account = ?', id));
  const other = pid => { const c = typeof pid === 'string' && db.get('SELECT account FROM cards WHERE pid = ?', pid); if (!c) throw new Refused('wrong'); return c.account; };
  const see = (more = '') => `c.pid AS id, c.name, c.level, c.medal, (SELECT tag FROM clans WHERE id = m.clan) AS tag${more} FROM cards c LEFT JOIN members m ON m.account = c.account`, out = r => ({ ...r, tag: r.tag || undefined });
  const state = (a, b) => db.get('SELECT state FROM friends WHERE a = ? AND b = ?', a, b)?.state, cut = (a, b) => db.run(`DELETE FROM friends WHERE ((a = ? AND b = ?) OR (a = ? AND b = ?)) AND state <> 'block'`, a, b, b, a);
  const count = (sql, ...a) => db.get(sql, ...a).n, friendsOf = id => count(`SELECT count(*) n FROM friends WHERE a = ? AND state = 'yes'`, id), befriend = (a, b) => { cut(a, b); for (const [x, y] of [[a, b], [b, a]]) db.run(`INSERT INTO friends (a, b, state, at) VALUES (?,?,'yes',?)`, x, y, now()); };
  /** Leaving passes the clan on to whoever has been there longest; the last one takes it down. */
  function leave(id) { const m = db.get('SELECT clan FROM members WHERE account = ?', id); if (!m) return; db.run('DELETE FROM members WHERE account = ?', id); const next = db.get('SELECT account FROM members WHERE clan = ? ORDER BY joined, account LIMIT 1', m.clan); if (!next) db.run('DELETE FROM clans WHERE id = ?', m.clan); else db.run('UPDATE clans SET owner = ? WHERE id = ? AND owner = ?', next.account, m.clan, id); }
  const tx = f => (...a) => db.tx(() => f(...a));
  return {
    card,
    /** Called with every saved profile, so that rankings need no second look at it. */
    update(id, p) { card(id); db.run('UPDATE cards SET level = ?, medal = ?, season = ?, season_xp = ?, kills = ?, wave = ? WHERE account = ?', E.levelOf(p.xp), p.eq.medal, p.season.n, p.season.xp, p.stats.kills, p.stats.bestWave, id); },
    me: tx(id => { const c = card(id); return { id: c.pid, name: c.name, code: inFours(c.friend_code) }; }),
    setName: tx((id, raw) => { const n = checkName(raw); if (!n.ok) return n; card(id); db.run('UPDATE cards SET name = ? WHERE account = ?', n.name, id); return { ok: true, name: n.name }; }),
    friends: id => { const list = st => db.all(`SELECT ${see()} JOIN friends f ON ${st === 'yes' ? 'f.b = c.account AND f.a = ?' : 'f.a = c.account AND f.b = ?'} WHERE f.state = ? ORDER BY c.level DESC, c.name LIMIT 200`, id, st).map(out); return { ok: true, friends: list('yes'), requests: list('asked') }; },
    // The answer is the same whether someone blocked you or simply has not answered yet.
    addFriend: tx((id, code) => {
      const c = db.get('SELECT account FROM cards WHERE friend_code = ?', plainCode(code)); if (!c) return no('wrong'); const o = c.account; if (o === id) return no('self'); card(id); if (state(id, o) === 'yes') return { ok: true }; if (state(o, id) === 'block') return { ok: true }; if (state(id, o) === 'block') db.run('DELETE FROM friends WHERE a = ? AND b = ?', id, o);
      if (friendsOf(id) >= MAX.friends) return no('full'); if (state(o, id) === 'asked') { if (friendsOf(o) >= MAX.friends) return no('full'); befriend(id, o); return { ok: true }; }
      if (count(`SELECT count(*) n FROM friends WHERE a = ? AND state = 'asked'`, id) >= MAX.asked || count(`SELECT count(*) n FROM friends WHERE b = ? AND state = 'asked'`, o) >= MAX.asked * 2) return no('full'); db.run(`INSERT OR IGNORE INTO friends (a, b, state, at) VALUES (?,?,'asked',?)`, id, o, now()); return { ok: true };
    }),
    answer: tx((id, pid, yes) => { const o = other(pid); if (state(o, id) !== 'asked') return no('wrong'); if (!yes) { cut(id, o); return { ok: true }; } if (friendsOf(id) >= MAX.friends || friendsOf(o) >= MAX.friends) return no('full'); befriend(id, o); return { ok: true }; }),
    removeFriend: tx((id, pid) => { cut(id, other(pid)); return { ok: true }; }),
    block: tx((id, pid) => { const o = other(pid); if (o === id) return no('self'); cut(id, o); db.run(`INSERT OR REPLACE INTO friends (a, b, state, at) VALUES (?,?,'block',?)`, id, o, now()); return { ok: true }; }),
    // Five different people have to complain about the same name; then it is replaced by a made-up one. The owner of the game sees it in the log.
    report: tx((id, pid) => { const o = other(pid); if (o === id) return no('self'); const c = card(o); db.run('INSERT OR REPLACE INTO reports (by_account, about, name, at) VALUES (?,?,?,?)', id, o, c.name, now()); const n = count('SELECT count(*) n FROM reports WHERE about = ? AND name = ?', o, c.name); log('name_reported', { name: c.name, times: n }); if (n >= MAX.reports) { db.run('UPDATE cards SET name = ? WHERE account = ?', madeUp(), o); db.run('DELETE FROM reports WHERE about = ?', o); } return { ok: true }; }),
    clan: id => { const c = db.get('SELECT c.* FROM clans c JOIN members m ON m.clan = c.id WHERE m.account = ?', id); if (!c) return { ok: true, clan: null }; return { ok: true, clan: { name: c.name, tag: c.tag, code: inFours(c.code), owner: c.owner === id, members: db.all(`SELECT ${see(', c.account = ? AS owner')} WHERE m.clan = ? ORDER BY m.joined, c.name`, c.owner, c.id).map(r => ({ ...out(r), owner: !!r.owner })) } }; },
    createClan: tx((id, rawName, rawTag) => {
      if (db.get('SELECT 1 FROM members WHERE account = ?', id)) return no('full'); const n = checkName(rawName, 3, 20); if (!n.ok) return n; const g = checkName(typeof rawTag === 'string' ? rawTag.toUpperCase() : '', 2, 4); if (!g.ok) return g; if (!/^[\p{L}\p{N}]+$/u.test(g.name)) return no('rude'); const key = nameKey(n.name); if (!key) return no('rude');
      if (db.get('SELECT 1 FROM clans WHERE name_key = ? OR tag = ?', key, g.name)) return no('taken'); card(id); const r = db.run('INSERT INTO clans (name, name_key, tag, code, owner, created) VALUES (?,?,?,?,?,?)', n.name, key, g.name, makeCode(8), id, now()); db.run('INSERT INTO members (account, clan, joined) VALUES (?,?,?)', id, r.lastInsertRowid, now()); return { ok: true };
    }),
    joinClan: tx((id, code) => { const c = db.get('SELECT id FROM clans WHERE code = ?', plainCode(code)); if (!c) return no('wrong'); if (db.get('SELECT 1 FROM members WHERE account = ?', id) || count('SELECT count(*) n FROM members WHERE clan = ?', c.id) >= MAX.clan) return no('full'); card(id); db.run('INSERT INTO members (account, clan, joined) VALUES (?,?,?)', id, c.id, now()); return { ok: true }; }),
    leaveClan: tx(id => { leave(id); return { ok: true }; }),
    // Whoever is sent away knows the old code, so the clan gets a new one.
    kick: tx((id, pid) => { const o = other(pid), c = db.get('SELECT id FROM clans WHERE owner = ?', id); if (o === id) return no('self'); if (!c || !db.get('SELECT 1 FROM members WHERE account = ? AND clan = ?', o, c.id)) return no('wrong'); db.run('DELETE FROM members WHERE account = ?', o); db.run('UPDATE clans SET code = ? WHERE id = ?', makeCode(8), c.id); return { ok: true }; }),
    board(id, kind, scope, page) {
      const col = { season: 'season_xp', kills: 'kills', wave: 'wave' }[kind], n = E.seasonOn(E.dayOf(now())).n, when = kind === 'season' ? `c.season = ${n} AND ` : ''; const [who, args] = scope === 'friends' ? [`(c.account = ? OR c.account IN (SELECT b FROM friends WHERE a = ? AND state = 'yes'))`, [id, id]] : scope === 'clan' ? ['(c.account = ? OR m.clan = (SELECT clan FROM members WHERE account = ?))', [id, id]] : ['1', []];
      const from = 'FROM cards c LEFT JOIN members m ON m.account = c.account WHERE ' + when + `c.${col} > 0 AND ` + who, rows = db.all(`SELECT ${see(`, c.${col} AS value, c.account = ? AS me, rank() OVER (ORDER BY c.${col} DESC) AS rank`)} WHERE ${when}c.${col} > 0 AND ${who} ORDER BY c.${col} DESC, c.pid LIMIT ? OFFSET ?`, id, ...args, MAX.page + 1, page * MAX.page);
      const my = db.get(`SELECT ${col} AS value, season FROM cards WHERE account = ?`, id), value = my && (kind !== 'season' || my.season === n) ? my.value : 0, mine = value ? { rank: count(`SELECT count(*) n ${from} AND c.${col} > ?`, ...args, value) + 1, value } : null;
      return { ok: true, rows: rows.slice(0, MAX.page).map(r => ({ ...out(r), me: !!r.me })), me: mine, more: rows.length > MAX.page && page + 1 < MAX.pages };
    },
    /** Everything about one account that lives here. */
    forget(id) { leave(id); for (const t of ['friends WHERE a = ? OR b = ?', 'reports WHERE by_account = ? OR about = ?']) db.run('DELETE FROM ' + t, id, id); db.run('DELETE FROM cards WHERE account = ?', id); },
  };
}
