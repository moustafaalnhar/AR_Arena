// The whole economy in one place. Pure logic with no browser or server code: the game uses it to show prices,
// the server uses the same file to decide what a player really gets. Change balance here.
//   XP          only ever goes up; it sets the player's level.
//   LP          level points, the one currency: earned by playing and levelling, or bought in the store.
import { WEAPONS, MAINS } from './rules.js';

export const VERSION = 2, START_WEAPON = 'pistol', START_SKIN = 'black';
export const WEAPON_SHOP = { smg: { lp: 1000, level: 1 }, rifle: { lp: 3000, level: 1 }, shotgun: { lp: 4000, level: 1 }, lmg: { lp: 6500, level: 1 }, sniper: { lp: 9000, level: 1 }, blaster: { lp: 1800, level: 1 }, zap: { lp: 5000, level: 1 }, crossbow: { lp: 7500, level: 1 }, minigun: { lp: 12000, level: 1 }, magnum: { lp: 2200, level: 1 }, dmr: { lp: 5500, level: 1 }, frost: { lp: 7000, level: 1 }, launcher: { lp: 10000, level: 1 }, rail: { lp: 14000, level: 1 }, cobra: { lp: 4500, level: 1 }, viper: { lp: 5200, level: 1 }, sandstorm: { lp: 5800, level: 1 }, ghost: { lp: 8000, level: 1 }, avalanche: { lp: 9500, level: 1 }, owl: { lp: 11000, level: 1 }, eclipse: { lp: 16000, level: 1 }, sword: { lp: 18000, level: 1 }, katana: { lp: 15000, level: 1 }, pistol: { lp: 0, level: 1 } };
// Weapons need no level: whoever has the LP, earned or bought, can have them at once. For skins and medals `level` must be reached first; real-money sets skip that.
export const SKINS = {
  black:   { rarity: 'common',    lp: 0,    level: 1 }, desert: { rarity: 'common', lp: 200, level: 1 }, wood: { rarity: 'common', lp: 200, level: 1 }, urban: { rarity: 'common', lp: 250, level: 2 }, arctic: { rarity: 'common', lp: 250, level: 2 },
  digital: { rarity: 'rare',      lp: 500,  level: 3 }, carbon: { rarity: 'rare', lp: 600, level: 4 }, tiger: { rarity: 'rare', lp: 700, level: 5 }, crimson: { rarity: 'rare', lp: 700, level: 6 },
  mosaic:  { rarity: 'epic',      lp: 1400, level: 8 }, babil: { rarity: 'epic', lp: 1600, level: 10 }, damascus: { rarity: 'epic', lp: 1600, level: 12 },
  // Season skins have no price: they are only earned on the season track.
  dunes: { rarity: 'rare', season: 1 }, monsoon: { rarity: 'epic', season: 1 }, ember: { rarity: 'legendary', season: 1 }, lapis: { rarity: 'epic', season: 1, pass: true }, aurora: { rarity: 'legendary', season: 1, pass: true }, jade: { rarity: 'epic', season: 2, pass: true }, comet: { rarity: 'legendary', season: 2, pass: true }, glacier: { rarity: 'rare', season: 2 }, nightfall: { rarity: 'epic', season: 2 }, sunstone: { rarity: 'legendary', season: 2 },
  // Holiday gift: comes free with the first match played between 15 December and 7 January, and is never sold.
  noel: { rarity: 'epic', gift: true },
  candy: { rarity: 'rare', lp: 600, level: 3 }, comic: { rarity: 'rare', lp: 700, level: 4 }, slime: { rarity: 'epic', lp: 1500, level: 7 }, graffiti: { rarity: 'epic', lp: 1500, level: 9 }, monster: { rarity: 'epic', lp: 1700, level: 11 }, ocean: { rarity: 'epic', lp: 1800, level: 13 }, dragon: { rarity: 'legendary', lp: 3400, level: 16 }, holo: { rarity: 'legendary', lp: 3800, level: 20 },
  // The second collection: no level needed, and each one is made for a weapon (see PAIRS).
  sadu: { rarity: 'epic', lp: 1800, level: 1 }, leopard: { rarity: 'epic', lp: 1800, level: 1 }, arcade: { rarity: 'epic', lp: 1800, level: 1 }, koi: { rarity: 'epic', lp: 1900, level: 1 }, porcelain: { rarity: 'epic', lp: 1900, level: 1 }, peacock: { rarity: 'epic', lp: 2000, level: 1 }, mecha: { rarity: 'epic', lp: 2000, level: 1 }, stained: { rarity: 'legendary', lp: 3400, level: 1 }, galaxy: { rarity: 'legendary', lp: 3800, level: 1 }, thunder: { rarity: 'legendary', lp: 3800, level: 1 },
  // The third collection
  snake: { rarity: 'epic', lp: 1900, level: 1 }, oasis: { rarity: 'epic', lp: 1800, level: 1 }, lantern: { rarity: 'epic', lp: 2000, level: 1 }, venom: { rarity: 'legendary', lp: 3500, level: 1 }, crystal: { rarity: 'legendary', lp: 3600, level: 1 }, butterfly: { rarity: 'legendary', lp: 3600, level: 1 }, solar: { rarity: 'legendary', lp: 3800, level: 1 }, sultan: { rarity: 'legendary', lp: 3800, level: 1 },
  // Made for the katana
  sakura: { rarity: 'legendary', lp: 3800, level: 1 }, kintsugi: { rarity: 'epic', lp: 2000, level: 1 }, wave: { rarity: 'epic', lp: 1900, level: 1 },
  circuit: { rarity: 'legendary', lp: 3000, level: 15 }, gold: { rarity: 'legendary', lp: 3500, level: 18 },
};
// Upgrades change ammunition, reload time and steadiness, never damage, so a paying player cannot out-damage anyone.
export const UPGRADES = { mag: { max: 5, step: .10 }, reload: { max: 5, step: .06 }, steady: { max: 5, step: .07 } };
export const UPGRADE_LP = [150, 300, 600, 1000, 1600];
// Earned medals come from play and are never sold; the rest are decorations bought with LP.
export const MEDALS = {
  first_blood: { earn: ['kills', 1] }, hunter: { earn: ['kills', 100] }, ace: { earn: ['kills', 1000] }, wave10: { earn: ['bestWave', 10] }, wave20: { earn: ['bestWave', 20] }, bossbane: { earn: ['bosses', 10] }, champion: { earn: ['wins', 10] }, headhunter: { earn: ['heads', 50] }, veteran: { earn: ['matches', 100] },
  falcon: { lp: 400, level: 3 }, lion: { lp: 800, level: 6 }, palm: { lp: 1200, level: 9 }, crown: { lp: 2500, level: 14 },
};
// The companion: a drone of the player's own that flies along in Solo. It comes free with level 2. LP pays for its levels and paint.
export const MATE = { roles: ['attack', 'heal', 'shield'], from: 2, max: 5, lp: [0, 400, 800, 1400, 2200], level: [2, 3, 5, 8, 12], paint: { snow: { lp: 0, level: 1 }, sand: { lp: 200, level: 2 }, night: { lp: 300, level: 3 }, coral: { lp: 300, level: 4 }, royal: { lp: 900, level: 8 } } };
// Each weapon has a finish made for it. For real money a player can take the weapon alone, the finish alone, or both for about a fifth less.
export const PAIRS = { smg: ['arcade', 3], magnum: ['gold', 3], blaster: ['galaxy', 3], rifle: ['leopard', 4], shotgun: ['sadu', 5], zap: ['thunder', 6], dmr: ['mecha', 7], lmg: ['koi', 8], frost: ['porcelain', 8], crossbow: ['peacock', 9], sniper: ['ocean', 10], launcher: ['dragon', 12], minigun: ['stained', 14], rail: ['holo', 16], cobra: ['snake', 6], viper: ['venom', 7], sandstorm: ['oasis', 7], ghost: ['lantern', 9], avalanche: ['crystal', 11], owl: ['butterfly', 13], eclipse: ['solar', 18], sword: ['sultan', 20], katana: ['sakura', 16] };
const sale = () => { const o = {}; for (const [w, [s, usd]] of Object.entries(PAIRS)) { const k = SKINS[s].rarity === 'legendary' ? 5 : 3, more = w === 'smg' ? { lp: 1000 } : {}; o['gun_' + w] = { type: 'once', give: { weapons: [w], ...more }, usd }; o['skin_' + s] = { type: 'once', give: { skins: [s] }, usd: k }; o['set_' + w] = { type: 'once', give: { weapons: [w], skins: [s], ...more }, usd: Math.max(usd + 1, Math.round((usd + k) * .8)) }; } return o; };
// Real-money products. `id` is the product id in Google Play and App Store Connect. The game always shows the price the store returns.
export const PRODUCTS = {
  // Nothing costs less than 3 dollars. The more LP a pack has, the more a dollar buys, and a set is always worth more than the LP pack of the same price.
  lp_1800:  { type: 'consumable', give: { lp: 1800 }, usd: 3 }, lp_3300: { type: 'consumable', give: { lp: 3300 }, usd: 5 }, lp_7500: { type: 'consumable', give: { lp: 7500 }, usd: 10 }, lp_16000: { type: 'consumable', give: { lp: 16000 }, usd: 20 }, lp_45000: { type: 'consumable', give: { lp: 45000 }, usd: 50 },
  // old: no longer shown, but still honoured for those who bought them or use an older version
  bundle_rifle:  { type: 'once', give: { weapons: ['rifle'], skins: ['desert'], lp: 500 }, usd: 4, old: true },
  bundle_smg:    { type: 'once', give: { weapons: ['smg'], skins: ['arctic'], lp: 1500 }, usd: 3, old: true },
  bundle_heavy:  { type: 'once', give: { weapons: ['shotgun', 'lmg'], skins: ['crimson'], lp: 1000 }, usd: 10, old: true },
  bundle_sniper: { type: 'once', give: { weapons: ['sniper'], skins: ['carbon'], lp: 1000 }, usd: 8, old: true },
  season_pass:   { type: 'consumable', give: { pass: 1 }, usd: 5 },          // for the season that runs when it is bought
  skins_epic:    { type: 'once', give: { skins: ['mosaic', 'babil', 'damascus'] }, usd: 5 },
  ...sale(),
};
export const MAX_LEVEL = 60, DAILY_LP_CAP = 120, DAILY_XP_CAP = 6000;                 // the XP cap also limits the LP that level rewards can pay in a day
// Level n needs 250·(n-1)·n XP in total: 500, 1500, 3000, 5000 ...
export const xpFor = n => 250 * (n - 1) * n;
export const levelOf = xp => { let n = 1; while (n < MAX_LEVEL && xp >= xpFor(n + 1)) n++; return n; };
export const levelProgress = xp => { const n = levelOf(xp); return n >= MAX_LEVEL ? 1 : (xp - xpFor(n)) / (xpFor(n + 1) - xpFor(n)); };
// What reaching a level gives. Only the first steps up from the pistol are free; the strong weapons cost LP. Playing pays little on purpose:
// half an hour a day is roughly 200 LP with missions and levels, so every weapon can be earned, but the good ones take weeks.
export function levelReward(n) { const r = { lp: n % 5 ? 20 : 60 }; const s = { 3: 'desert', 6: 'urban', 12: 'tiger', 20: 'babil', 30: 'circuit' }[n]; if (s) r.skins = [s]; const w = { 6: 'smg', 14: 'blaster', 25: 'rifle' }[n]; if (w) r.weapons = [w]; return r; }
export const MISSIONS = {                                              // three are active each day, the same for everyone
  kills30: { stat: 'kills', goal: 30, lp: 12 }, kills80: { stat: 'kills', goal: 80, lp: 22 }, heads10: { stat: 'heads', goal: 10, lp: 15 }, play5: { stat: 'matches', goal: 5, lp: 12 }, waves15: { stat: 'waves', goal: 15, lp: 15 }, boss2: { stat: 'bosses', goal: 2, lp: 20 }, win1: { stat: 'wins', goal: 1, lp: 15 }, medkits: { stat: 'gadgets', goal: 8, lp: 10 },
};
// Seasons last eight weeks and roll over by themselves. Season points are the XP earned while the season runs. The track is free.
export const SEASON_DAYS = 56, SEASON_START = 20808, SEASON_TIERS = 30, TIER_XP = 1500;
export const seasonOn = day => { const i = Math.max(0, Math.floor((day - SEASON_START) / SEASON_DAYS)); return { n: i + 1, ends: SEASON_START + (i + 1) * SEASON_DAYS, skins: i % 2 ? ['glacier', 'nightfall', 'sunstone'] : ['dunes', 'monsoon', 'ember'] }; };
export function tierReward(n, tier) { const s = seasonOn(SEASON_START + (n - 1) * SEASON_DAYS).skins, k = { 5: 0, 15: 1, 30: 2 }[tier]; return k === undefined ? { lp: tier % 5 ? 8 : 25 } : { skins: [s[k]], lp: 8 }; }
// The season pass adds a second row to the same track. Step 0 comes with the purchase; a second pass in one season pays LP instead.
export const PASS_AGAIN = 3300, passSkins = n => n % 2 ? ['lapis', 'aurora'] : ['jade', 'comet'];
export const passReward = (n, tier) => tier === 0 ? { skins: [passSkins(n)[0]], lp: 0 } : tier === SEASON_TIERS ? { skins: [passSkins(n)[1]], lp: 200 } : { lp: tier % 5 ? 60 : 200 };
// One weapon a day may be tried for one match, or for twenty minutes, whichever ends first.
export const TRIAL_MS = 12e5, trying = (p, now) => p.trial && p.trial.until > now && !p.weapons.includes(p.trial.w) ? p.trial.w : null, canTry = (p, w, now) => own(WEAPON_SHOP, w) && !p.weapons.includes(w) && p.trial?.day !== dayOf(now);
function handBack(p) { const x = p.trial; if (!x) return p; x.until = 0; if (p.eq.weapon === x.w && !p.weapons.includes(x.w)) p.eq.weapon = p.weapons.includes(x.back) ? x.back : START_WEAPON; return p; }
/** The profile as it is at this moment: a trial that has run out is over. */
export const settle = (p, now) => p.trial?.until && p.trial.until <= now ? handBack(clone(p)) : p;
export const tierOf = xp => Math.min(SEASON_TIERS, Math.floor(xp / TIER_XP));
export const WEEKLY = { wkills: { stat: 'kills', goal: 200, lp: 40 }, wwins: { stat: 'wins', goal: 5, lp: 40 }, wmatches: { stat: 'matches', goal: 20, lp: 40 }, wwaves: { stat: 'waves', goal: 60, lp: 40 }, wheads: { stat: 'heads', goal: 50, lp: 40 }, wbosses: { stat: 'bosses', goal: 6, lp: 40 } };
export const weekOf = day => Math.floor((day + 3) / 7);                  // weeks start on Monday
export function weeklyOn(week) { const k = Object.keys(WEEKLY), a = week % k.length; return [k[a], k[(a + 2) % k.length], k[(a + 3) % k.length]]; }
export const dayOf = now => Math.floor(now / 864e5);
export const holidayOn = day => { const d = new Date(day * 864e5), m = d.getUTCMonth(), n = d.getUTCDate(); return (m === 11 && n >= 15) || (m === 0 && n <= 7); };
export function missionsOn(day) { const k = Object.keys(MISSIONS), a = day * 7 % k.length; return [k[a], k[(a + 3) % k.length], k[(a + 5) % k.length]]; }

const STATS = ['kills', 'heads', 'wins', 'matches', 'waves', 'bosses', 'gadgets', 'bestWave', 'bestScore'], own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k), int = (v, max) => Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;
export function newProfile() {
  return { v: VERSION, xp: 0, lp: 0, weapons: [START_WEAPON], skins: [START_SKIN], medals: [], up: {}, eq: { weapon: START_WEAPON, skins: {}, medal: null }, stats: Object.fromEntries(STATS.map(s => [s, 0])), mate: { lv: 0, role: 'attack', paint: 'snow', paints: ['snow'] }, bought: [], daily: { day: 0, lp: 0, xp: 0, prog: {}, done: [] }, weekly: { week: 0, prog: {}, done: [] }, season: { n: 0, xp: 0 }, trial: null };
}
const clone = p => JSON.parse(JSON.stringify(p)), fail = code => ({ ok: false, code });
function give(p, g) { const got = { lp: 0, weapons: [], skins: [], medals: [] }; if (g.lp) { p.lp += g.lp; got.lp += g.lp; } for (const k of ['weapons', 'skins', 'medals']) for (const x of g[k] || []) if (!p[k].includes(x)) { p[k].push(x); got[k].push(x); } return got; }
const add = (a, b) => { a.lp += b.lp; for (const k of ['weapons', 'skins', 'medals']) a[k].push(...b[k]); };
function today(p, now) { const d = dayOf(now); if (p.daily.day !== d) p.daily = { day: d, lp: 0, xp: 0, prog: {}, done: [] }; const w = weekOf(d), n = seasonOn(d).n; if (p.weekly.week !== w) p.weekly = { week: w, prog: {}, done: [] }; if (p.season.n !== n) p.season = { n, xp: 0 }; }

/** result: { mode, score, wave, kills, heads, bosses, gadgets, won, seconds }. Never mutates p. Returns { ok, profile, xp, lp, levels:[n], tiers:[n], got, missions:[id] (daily and weekly) } */
export function applyMatch(prev, result, now) {
  const p = clone(prev), sec = int(result?.seconds, 3600); today(p, now);
  if (sec < 10) return { ok: true, profile: p, xp: 0, lp: 0, levels: [], tiers: [], got: give(p, {}), missions: [] }; handBack(p);
  const solo = result.mode === 'solo', squad = result.mode === 'coop', waves = solo || squad, r = { kills: int(result.kills, Math.min(400, sec * 2)), heads: 0, bosses: int(result.bosses, waves ? Math.floor(int(result.wave, 200) / 5) : 0), gadgets: int(result.gadgets, Math.ceil(sec / 8)), waves: waves ? int(result.wave, Math.ceil(sec / 4)) : 0, wins: !solo && result.won === true ? 1 : 0, matches: 1 };
  r.heads = int(result.heads, r.kills); const score = waves ? int(result.score, r.kills * 700 + r.bosses * 4000 + sec * 40) : 0;
  for (const k of ['kills', 'heads', 'wins', 'matches', 'waves', 'bosses', 'gadgets']) p.stats[k] += r[k]; if (solo) { p.stats.bestWave = Math.max(p.stats.bestWave, r.waves); p.stats.bestScore = Math.max(p.stats.bestScore, score); }
  const xp = Math.min(DAILY_XP_CAP - p.daily.xp, Math.round(waves ? score / 24 + r.waves * 8 + (r.wins ? 110 : 0) : r.kills * 22 + r.heads * 8 + (r.wins ? 110 : 40))), want = Math.round(waves ? r.waves + r.kills * .1 + r.bosses * 3 + (r.wins ? 8 : 0) : r.kills + (r.wins ? 8 : 3)), lp = Math.min(want, Math.max(0, DAILY_LP_CAP - p.daily.lp));
  const l0 = levelOf(p.xp), got = give(p, {}), missions = []; p.xp += xp; p.daily.xp += xp; p.lp += lp; p.daily.lp += lp;
  for (const id of missionsOn(p.daily.day)) { const m = MISSIONS[id]; p.daily.prog[id] = Math.min(m.goal, (p.daily.prog[id] || 0) + r[m.stat]); if (p.daily.prog[id] >= m.goal && !p.daily.done.includes(id)) { p.daily.done.push(id); missions.push(id); add(got, give(p, { lp: m.lp })); } }
  for (const id of weeklyOn(p.weekly.week)) { const m = WEEKLY[id]; p.weekly.prog[id] = Math.min(m.goal, (p.weekly.prog[id] || 0) + r[m.stat]); if (p.weekly.prog[id] >= m.goal && !p.weekly.done.includes(id)) { p.weekly.done.push(id); missions.push(id); add(got, give(p, { lp: m.lp })); } }
  const t0 = tierOf(p.season.xp), tiers = []; p.season.xp += xp; for (let t = t0 + 1; t <= tierOf(p.season.xp); t++) { tiers.push(t); add(got, give(p, tierReward(p.season.n, t))); if (p.season.pass) add(got, give(p, passReward(p.season.n, t))); }
  const levels = []; for (let n = l0 + 1; n <= levelOf(p.xp); n++) { levels.push(n); add(got, give(p, levelReward(n))); }
  if (!p.mate.lv && levelOf(p.xp) >= MATE.from) { p.mate.lv = 1; got.mate = true; }
  if (holidayOn(p.daily.day)) add(got, give(p, { skins: ['noel'] }));
  for (const [id, m] of Object.entries(MEDALS)) if (m.earn && p.stats[m.earn[0]] >= m.earn[1]) add(got, give(p, { medals: [id] }));
  return { ok: true, profile: p, xp, lp, levels, tiers, got, missions };
}
/** kind: 'weapon' | 'skin' | 'medal' | 'upgrade' (id 'rifle.mag'). Returns { ok, profile } or { ok:false, code } with code unknown|owned|level|poor|locked|max */
export function priceOf(p, kind, id) {
  if (kind === 'upgrade') { const [w, u, more] = String(id).split('.'); if (more !== undefined || !own(WEAPONS, w) || !own(UPGRADES, u)) return fail('unknown'); if (!p.weapons.includes(w)) return fail('locked'); const l = p.up[w]?.[u] || 0; return l >= UPGRADES[u].max ? fail('max') : { ok: true, lp: UPGRADE_LP[l], level: 1 }; }
  if (kind === 'mate') return id !== 'level' ? fail('unknown') : !p.mate.lv ? fail('locked') : p.mate.lv >= MATE.max ? fail('max') : { ok: true, lp: MATE.lp[p.mate.lv], level: MATE.level[p.mate.lv] };
  if (kind === 'paint') return !own(MATE.paint, id) ? fail('unknown') : p.mate.paints.includes(id) ? fail('owned') : !p.mate.lv ? fail('locked') : { ok: true, ...MATE.paint[id] };
  const K = { weapon: [WEAPON_SHOP, 'weapons'], skin: [SKINS, 'skins'], medal: [MEDALS, 'medals'] }, [T, list] = own(K, kind) ? K[kind] : []; if (!T || !own(T, id)) return fail('unknown'); if (p[list].includes(id)) return fail('owned'); return T[id].lp === undefined ? fail('locked') : { ok: true, lp: T[id].lp, level: T[id].level };
}
export function buy(prev, kind, id, now = Date.now()) {
  if (kind === 'trial') { if (!own(WEAPON_SHOP, id)) return fail('unknown'); if (prev.weapons.includes(id)) return fail('owned'); if (!canTry(prev, id, now)) return fail('max'); const p = clone(prev); p.trial = { day: dayOf(now), w: id, until: now + TRIAL_MS, back: p.eq.weapon }; p.eq.weapon = id; return { ok: true, profile: p }; }
  const c = priceOf(prev, kind, id); if (!c.ok) return c; if (levelOf(prev.xp) < c.level) return fail('level'); if (prev.lp < c.lp) return fail('poor'); const p = clone(prev); p.lp -= c.lp;
  if (kind === 'upgrade') { const [w, u] = id.split('.'); (p.up[w] ||= {})[u] = (p.up[w][u] || 0) + 1; } else if (kind === 'mate') p.mate.lv++; else if (kind === 'paint') p.mate.paints.push(id); else p[{ weapon: 'weapons', skin: 'skins', medal: 'medals' }[kind]].push(id); return { ok: true, profile: p };
}
/** slot: 'role' and 'paint' (companion), 'weapon' (id), 'skin' (id, weapon), 'medal' (id or null) */
export function equip(prev, slot, id, weapon, now = Date.now()) {
  const p = clone(prev); if (slot === 'weapon' && MAINS.includes(id) && (p.weapons.includes(id) || trying(p, now) === id)) p.eq.weapon = id; else if (slot === 'skin' && p.skins.includes(id) && p.weapons.includes(weapon)) p.eq.skins[weapon] = id; else if (slot === 'medal' && (id === null || p.medals.includes(id))) p.eq.medal = id; else if (slot === 'role' && MATE.roles.includes(id)) p.mate.role = id; else if (slot === 'paint' && p.mate.paints.includes(id)) p.mate.paint = id; else return fail('locked'); return { ok: true, profile: p };
}
/** What was just paid for goes straight into the player's hands: the best weapon of the set, and its finish on every weapon of the set, or on the one he carries. */
function wear(p, { weapons = [], skins = [] }) { const w = weapons.filter(x => p.weapons.includes(x)).sort((a, b) => WEAPON_SHOP[b].lp - WEAPON_SHOP[a].lp); if (w[0]) p.eq.weapon = w[0]; if (skins[0]) for (const x of w.length ? w : [p.eq.weapon]) p.eq.skins[x] = skins[0]; }
/** Only call after the store has confirmed the payment. txn makes it safe to call twice. */
/** Price in Iraqi dinars, for payments through Wayl. The market rate was about 1,500 to the dollar in 2026. */
export const IQD = 1500, iqd = id => PRODUCTS[id].usd * IQD;
export function grantProduct(prev, product, txn, now = Date.now()) {
  if (!own(PRODUCTS, product) || typeof txn !== 'string' || !txn) return fail('unknown'); if (prev.bought.some(b => b.txn === txn)) return { ok: true, profile: prev, got: give(clone(prev), {}), repeat: true };
  const p = clone(prev), got = give(p, PRODUCTS[product].give); if (PRODUCTS[product].give.pass) { today(p, now); if (p.season.pass) add(got, give(p, { lp: PASS_AGAIN })); else { p.season.pass = true; got.pass = p.season.n; for (let t = 0; t <= tierOf(p.season.xp); t++) add(got, give(p, passReward(p.season.n, t))); } } wear(p, got.skins.length || got.weapons.length ? { weapons: PRODUCTS[product].give.weapons || [], skins: PRODUCTS[product].give.skins || got.skins } : {}); p.bought.push({ id: product, txn }); return { ok: true, profile: p, got };
}
export const skinOf = (p, w) => p.eq.skins[w] || START_SKIN;
/** Weapon numbers after upgrades. steady scales spread and recoil. */
export function tuned(p, w) { const b = WEAPONS[w], u = p.up[w] || {}, n = k => Math.min(UPGRADES[k].max, u[k] || 0), L = k => n(k) * UPGRADES[k].step; return { ...b, mag: b.mag < 10 ? b.mag + n('mag') : Math.round(b.mag * (1 + L('mag'))), reload: Math.round(b.reload * (1 - L('reload'))), spread: +(b.spread * (1 - L('steady'))).toFixed(2), recoil: +(1 - L('steady')).toFixed(2) }; }
/** Accepts anything and returns a valid profile, for saved data. */
export function sanitize(x) {
  const p = newProfile(); if (!x || typeof x !== 'object') return p; if (!(x.v >= 2) && Array.isArray(x.weapons)) x = { ...x, weapons: x.weapons.filter(w => w !== 'rifle') };     // the first test versions gave everyone the rifle
  p.xp = int(x.xp, 1e9); p.lp = int(x.lp, 1e8); for (const [k, T] of [['weapons', WEAPON_SHOP], ['skins', SKINS], ['medals', MEDALS]]) if (Array.isArray(x[k])) for (const i of x[k]) if (own(T, i) && !p[k].includes(i)) p[k].push(i);
  for (const w of p.weapons) for (const u in UPGRADES) { const l = int(x.up?.[w]?.[u], UPGRADES[u].max); if (l) (p.up[w] ||= {})[u] = l; } for (const s of STATS) p.stats[s] = int(x.stats?.[s], 1e9);
  if (Array.isArray(x.bought)) p.bought = x.bought.filter(b => b && own(PRODUCTS, b.id) && typeof b.txn === 'string').map(b => ({ id: b.id, txn: b.txn })); if (x.eq) { let r = equip(p, 'weapon', x.eq.weapon); if (r.ok) p.eq = r.profile.eq; for (const w of p.weapons) { r = equip(p, 'skin', x.eq.skins?.[w], w); if (r.ok) p.eq = r.profile.eq; } r = equip(p, 'medal', x.eq.medal ?? null); if (r.ok) p.eq = r.profile.eq; }
  const m = x.mate || {}; p.mate.lv = Math.max(int(m.lv, MATE.max), levelOf(p.xp) >= MATE.from ? 1 : 0); if (MATE.roles.includes(m.role)) p.mate.role = m.role; if (Array.isArray(m.paints)) for (const k of m.paints) if (own(MATE.paint, k) && !p.mate.paints.includes(k)) p.mate.paints.push(k); if (p.mate.paints.includes(m.paint)) p.mate.paint = m.paint;
  if (x.daily && Number.isInteger(x.daily.day) && x.daily.day >= 0) { p.daily = { day: x.daily.day, lp: int(x.daily.lp, DAILY_LP_CAP), xp: int(x.daily.xp, DAILY_XP_CAP), prog: {}, done: [] }; for (const m of missionsOn(x.daily.day)) { if (own(x.daily.prog || {}, m)) p.daily.prog[m] = int(x.daily.prog[m], MISSIONS[m].goal); if (x.daily.done?.includes?.(m)) p.daily.done.push(m); } }
  if (Number.isInteger(x.weekly?.week) && x.weekly.week >= 0) { p.weekly.week = x.weekly.week; for (const m of weeklyOn(x.weekly.week)) { if (own(x.weekly.prog || {}, m)) p.weekly.prog[m] = int(x.weekly.prog[m], WEEKLY[m].goal); if (x.weekly.done?.includes?.(m)) p.weekly.done.push(m); } }
  if (Number.isInteger(x.season?.n) && x.season.n > 0) p.season = { n: x.season.n, xp: int(x.season.xp, 1e8), ...(x.season.pass === true && { pass: true }) };
  const y = x.trial; if (y && own(WEAPON_SHOP, y.w) && own(WEAPON_SHOP, y.back) && Number.isInteger(y.day) && Number.isFinite(y.until)) { p.trial = { day: y.day, w: y.w, until: y.until, back: y.back }; if (y.until > 0 && x.eq?.weapon === y.w) p.eq.weapon = y.w; } return p;
}
