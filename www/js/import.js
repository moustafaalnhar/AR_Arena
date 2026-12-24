// What progress from outside is worth: a phone's own profile when its first account is made, or a pasted backup. Both can be edited by anyone,
// so together they are worth at most level 5 and one day of play: 1,000 LP, counting every item and upgrade at its price and the LP itself.
// Used by the server and by the game, so that both answer the same.
import * as E from './economy.js';
const LISTS = ['weapons', 'skins', 'medals'];
export const IMPORT = { level: 5, lp: E.DAILY_LP_CAP, stats: { kills: 99, heads: 49, wins: 5, matches: 50, waves: 150, bosses: 9, gadgets: 100, bestWave: 9, bestScore: 20000 } };
/** Before the public launch (IMPORT_EARLY=1 on the server) friends who tested without a server keep everything they have, up to a level and an amount nobody reaches by accident. */
export const EARLY = { level: 40, lp: 25000 };
/** Throws when raw cannot be read at all. */
export function trusted(raw, now, early = false) {
  const x = E.sanitize(raw); if (early) return E.sanitize({ ...x, xp: Math.min(x.xp, E.xpFor(EARLY.level)), lp: Math.min(x.lp, EARLY.lp), bought: [] }); const p = E.newProfile(); let left = IMPORT.lp; const pay = n => n <= left && (left -= n, true);
  p.xp = Math.min(x.xp, E.xpFor(IMPORT.level)); const level = E.levelOf(p.xp), free = new Set();
  for (let n = 2; n <= level; n++) { const r = E.levelReward(n); for (const k of LISTS) for (const i of r[k] || []) free.add(k + i); }
  for (const [k, T] of [['weapons', E.WEAPON_SHOP], ['skins', E.SKINS], ['medals', E.MEDALS]]) for (const i of x[k]) if (!p[k].includes(i) && (free.has(k + i) || (T[i].lp !== undefined && T[i].level <= level && pay(T[i].lp)))) p[k].push(i);
  for (const w of p.weapons) for (const u of Object.keys(x.up[w] || {})) for (let i = 0; i < x.up[w][u] && pay(E.UPGRADE_LP[i]); i++) (p.up[w] ||= {})[u] = i + 1;
  p.mate = { ...p.mate, role: x.mate.role, lv: level >= E.MATE.from ? 1 : 0 }; while (p.mate.lv && p.mate.lv < x.mate.lv && E.MATE.level[p.mate.lv] <= level && pay(E.MATE.lp[p.mate.lv])) p.mate.lv++; for (const k of x.mate.paints) if (!p.mate.paints.includes(k) && E.MATE.paint[k].level <= level && pay(E.MATE.paint[k].lp)) p.mate.paints.push(k); if (p.mate.paints.includes(x.mate.paint)) p.mate.paint = x.mate.paint;
  p.lp = Math.min(x.lp, left);
  for (const s of Object.keys(IMPORT.stats)) p.stats[s] = Math.min(x.stats[s], IMPORT.stats[s]);
  for (const [id, m] of Object.entries(E.MEDALS)) if (m.earn && p.stats[m.earn[0]] >= m.earn[1]) p.medals.push(id);
  // Today's cap and missions cannot be used twice. This week's finished missions stay finished, and season points are not brought along.
  const day = E.dayOf(now); if (x.daily.day === day) p.daily = x.daily; if (x.weekly.week === E.weekOf(day)) p.weekly = x.weekly;
  return E.sanitize({ ...p, eq: x.eq });
}
/** Backup as plain text. Leaves out purchases. The check number only catches typing and copying mistakes; it does not protect against changes. */
const sum = s => { let a = 5381; for (const c of s) a = (a * 33 ^ c.codePointAt(0)) >>> 0; return a.toString(36); }, HEAD = 'AR ARENA BACKUP 1';
export function toText(profile) { const { bought, ...p } = profile, b = btoa(unescape(encodeURIComponent(JSON.stringify(p)))); return `${HEAD}\n${b.replace(/(.{60})(?=.)/g, '$1\n')}\n#${sum(b)}`; }
export function fromText(text) { const m = /AR ARENA BACKUP 1([\sA-Za-z0-9+/=]+)#([0-9a-z]+)/.exec(String(text)), b = m?.[1].replace(/\s/g, ''); if (!b || b.length > 60000 || sum(b) !== m[2]) return null; try { return JSON.parse(decodeURIComponent(escape(atob(b)))); } catch { return null; } }
