// Match rules. Pure logic, no browser code: the host phone runs this and is the only judge of hits.
export const WEAPONS = {
  rifle:   { dmg: 14, cd: 110,  mag: 30, reload: 1900, auto: true,  spread: 1.3, zoom: 1.8 },
  smg:     { dmg: 10, cd: 75,   mag: 35, reload: 1500, auto: true,  spread: 1.9, zoom: 1.5 },
  lmg:     { dmg: 13, cd: 95,   mag: 80, reload: 4200, auto: true,  spread: 1.8, zoom: 1.7 },
  shotgun: { dmg: 42, cd: 800,  mag: 7,  reload: 2600, auto: false, spread: 6,   zoom: 1.3 },
  sniper:  { dmg: 75, cd: 1400, mag: 5,  reload: 2900, auto: false, spread: .9,  zoom: 4.5, scope: true },
  // like: whose grip, reload and place in the hand it shares
  blaster: { dmg: 30, cd: 290,  mag: 10, reload: 1300, auto: false, spread: 1.6, zoom: 1.5, like: 'pistol' },
  zap:     { dmg: 9,  cd: 68,   mag: 45, reload: 1700, auto: true,  spread: 2.2, zoom: 1.5, like: 'smg' },
  crossbow:{ dmg: 85, cd: 1500, mag: 4,  reload: 2800, auto: false, spread: 1,   zoom: 2.8, like: 'sniper' },
  minigun: { dmg: 8,  cd: 58,   mag: 150, reload: 5200, auto: true, spread: 2.6, zoom: 1.4, like: 'lmg' },
  magnum:  { dmg: 46, cd: 520,  mag: 7,  reload: 1600, auto: false, spread: 1.3, zoom: 1.5, like: 'pistol' },
  dmr:     { dmg: 36, cd: 340,  mag: 15, reload: 2200, auto: false, spread: .9,  zoom: 2.6, like: 'rifle' },
  frost:   { dmg: 9,  cd: 80,   mag: 40, reload: 1900, auto: true,  spread: 2.4, zoom: 1.5, like: 'smg' },        // slows drones down
  launcher:{ dmg: 70, cd: 1050, mag: 6,  reload: 3000, auto: false, spread: 3,   zoom: 1.6, like: 'rifle' },     // every hit is a blast
  rail:    { dmg: 95, cd: 1700, mag: 4,  reload: 3000, auto: false, spread: .8,  zoom: 3.2, like: 'sniper' },    // goes through everything in line
  sandstorm: { dmg: 19, cd: 135, mag: 25, reload: 2100, auto: true, spread: 1.7, zoom: 1.8, like: 'rifle' },     // hits hard, kicks hard
  cobra:   { dmg: 12, cd: 84,   mag: 30, reload: 1700, auto: true,  spread: 1.7, zoom: 1.6, like: 'rifle' },
  viper:   { dmg: 17, cd: 66,   mag: 30, reload: 1900, auto: false, spread: 1.1, zoom: 2.2, like: 'rifle', burst: 3, rest: 290 },   // three rounds for each pull
  avalanche: { dmg: 15, cd: 100, mag: 120, reload: 5000, auto: true, spread: 2.1, zoom: 1.6, like: 'lmg' },
  ghost:   { dmg: 64, cd: 1200, mag: 7,  reload: 2500, auto: false, spread: .8,  zoom: 4,   like: 'sniper', scope: true },
  eclipse: { dmg: 92, cd: 1850, mag: 5,  reload: 3400, auto: false, spread: .8,  zoom: 6,   like: 'sniper', scope: true },
  owl:     { dmg: 48, cd: 620,  mag: 10, reload: 2300, auto: false, spread: .9,  zoom: 5,   like: 'rifle', scope: true },
  sword:   { dmg: 60, cd: 720,  mag: 6,  reload: 1800, auto: false, spread: 9,   zoom: 1.3, close: true },       // every swing throws a cut through the air; close up it ends the fight
  katana:  { dmg: 44, cd: 500,  mag: 8,  reload: 1500, auto: false, spread: 8,   zoom: 1.3, close: true, like: 'sword' },       // lighter and quicker than the Damascus sword
  pistol:  { dmg: 22, cd: 230,  mag: 12, reload: 1200, auto: false, spread: 1.6, zoom: 1.4 },
};
export const PRIMARY = ['rifle', 'smg', 'lmg', 'shotgun', 'sniper', 'blaster', 'zap', 'crossbow', 'minigun', 'magnum', 'dmr', 'frost', 'launcher', 'rail', 'sandstorm', 'cobra', 'viper', 'avalanche', 'ghost', 'eclipse', 'owl', 'sword', 'katana'], SIDEARM = 'pistol', MAINS = [...PRIMARY, SIDEARM];               // new players carry the pistol alone
export const like = w => WEAPONS[w]?.like || w;
export const GADGETS = {
  shield:  { cd: 20000 }, ammo: { cd: 18000 }, flash: { cd: 25000 },
  medkit:  { cd: 30000 }, rocket:  { cd: 30000 },
};
export const ZONES = { head: 1.5, torso: 1, limb: 0.6 };
export const MODES = {
  coop:   { time: 3000, respawn: 10000, goal: 10, min: 2, squad: true },      // everyone together against the drones; goal is waves
  dm:     { time: 300, respawn: 4000, goal: 10, min: 2 },
  infect: { time: 180, respawn: 5000, goal: 0,  min: 3 },
  tdm:    { time: 600, respawn: 10000, goal: 20, min: 2, teams: true },
  siege:  { time: 240, respawn: 30000, goal: 2,  min: 2, teams: true },       // time is one round, goal is rounds to win
};
Object.defineProperty(MODES, 'team', { value: MODES.tdm });                    // the old name of tdm still works, but no list shows it
export const SHIELD_MS = 3000, FLASH_MS = 2500, HP = 100, COUNTDOWN = 5000;
export const OPTIONS = { goal: [0, 10, 20, 30, 50], minutes: [3, 5, 10, 15], maxTeam: 20 };
// Team battles: every life starts with this many spare magazines, and nobody carries more than max.
export const AMMO = { mags: 2, max: 4, killerMs: 12000, aimMs: 1200 };
export const SIEGE = { base: 600, perPlayer: 150, plant: 4000, fuse: 25000, blast: .45, defuse: 5000, repair: 12, repairTo: .6, low: .25, pause: 15000, stale: 1000 };

const modeId = x => x === 'team' ? 'tdm' : typeof x === 'string' && Object.hasOwn(MODES, x) ? x : null;
export function createMatch(mode = 'dm', settings) {
  const m = { mode: modeId(mode) || 'dm', phase: 'lobby', startAt: 0, endsAt: 0, players: Object.create(null), winner: null, teamScore: [0, 0], log: [], options: { teamSize: 0, goal: 0, minutes: 10, marker: 'a4', bands: 'off' }, siege: null, coop: null, events: [] };
  setOptions(m, settings); return m;
}
// News for single players or for everyone (to: null). Whoever runs the match collects it with drain() after each call.
const tell = (m, to, msg) => m.events.push({ to, msg }); export const drain = m => m.events.splice(0);
/** Lobby only. goal and minutes are for tdm; teamSize is for both team battles. Wrong values are ignored. Returns whether anything was accepted. */
export function setOptions(m, o) {
  if (m.phase !== 'lobby' || !o || typeof o !== 'object') return false; let ok = false;
  if (modeId(o.mode)) { m.mode = modeId(o.mode); ok = true; } if (['a4', 'tablet', 'phone'].includes(o.marker)) { m.options.marker = o.marker; ok = true; } if (o.bands === 'on' || o.bands === 'off') { m.options.bands = o.bands; ok = true; } if (Number.isInteger(o.teamSize) && o.teamSize >= 0 && o.teamSize <= OPTIONS.maxTeam) { m.options.teamSize = o.teamSize; ok = true; }
  for (const k of ['goal', 'minutes']) if (OPTIONS[k].includes(o[k])) { m.options[k] = o[k]; ok = true; } if (ok) seat(m); return ok;
}
/* Armbands: with the option on, everyone wears a colour on both upper arms, so the camera can tell sides or people apart. */
export const BANDS = ['red', 'blue', 'green', 'yellow', 'orange', 'purple'];
// Teams wear red (0) or blue (1). Otherwise each player keeps one of six colours; the seventh shares one, and the camera then needs the clothes too.
export function bandOf(m, p) { if (m.options.bands !== 'on' || MODES[m.mode].squad) return null; return isTeams(m) ? BANDS[p.team] : BANDS[p.hue % BANDS.length]; }
function freeHue(m) { const n = BANDS.map(() => 0); for (const p of Object.values(m.players)) n[p.hue % 6]++; return n.indexOf(Math.min(...n)); }
/** Must clothes be scanned before the start? Not when bands leave only one player per side. */
export const mustScan = m => { const ps = active(m); return !MODES[m.mode].squad && ps.length > 1 && !(m.options.bands === 'on' && isTeams(m) && size(m, 0) <= 1 && size(m, 1) <= 1); };
/** Who still has to be scanned before the start, the host too. Those who only watch are not needed. st: a snapshot */
export const unscanned = st => st.mustScan ? st.players.filter(p => !p.waiting && !p.sig) : [];
/** Back to the lobby after a match. */
export function toLobby(m) { m.phase = 'lobby'; m.winner = m.siege = m.coop = null; seat(m); }
const isTeams = m => !!MODES[m.mode].teams, size = (m, t, not) => Object.values(m.players).reduce((n, p) => n + (p !== not && !p.waiting && p.team === t), 0), full = (m, t, not) => m.options.teamSize > 0 && size(m, t, not) >= m.options.teamSize;
// Gives everyone a place between matches, in the order they came. Someone without a place watches (waiting) until one is free.
function seat(m) {
  const all = Object.values(m.players); if (!isTeams(m)) { for (const p of all) p.waiting = false; return; }
  const was = all.map(p => p.waiting); for (const p of all) p.waiting = true;
  for (const first of [false, true]) all.forEach((p, i) => { if (was[i] !== first || !p.waiting) return; const t = full(m, p.team) || (first && size(m, 1 - p.team) < size(m, p.team)) ? 1 - p.team : p.team; if (!full(m, t)) { p.team = t; p.waiting = false; } });
}
/** Changes sides in the lobby; a full side says no. The host may also place someone who is only watching while a match runs. */
export function setTeam(m, id, team, byHost = false) {
  const p = m.players[id]; if (!p || (team !== 0 && team !== 1) || !isTeams(m)) return false;
  if (m.phase !== 'lobby') { if (!byHost || !p.waiting) return false; p.team = team; return true; }
  if (full(m, team, p)) return false; p.team = team; p.waiting = false; seat(m); return true;
}
const fresh = () => ({ hp: HP, alive: true, respawnAt: 0, downAt: 0, downBy: null, looted: false, mags: AMMO.mags, ammo: 1, shieldUntil: 0, blindUntil: 0, lastShot: 0 });
// Another phone sends this, so only a plain id gets through: never markup, a long string or a name that every object has.
export const medalId = x => typeof x === 'string' && /^[a-z][a-z0-9_]{0,23}$/.test(x) && !(x in {}) ? x : null;
export function addPlayer(m, id, name, weapon = 'rifle', medal = null) {
  if (m.players[id]) return true;
  const waiting = m.phase !== 'lobby';                       // late arrivals sit out until the next round
  const n = [0, 0]; Object.values(m.players).forEach(p => n[p.team] += !p.waiting || waiting);
  m.players[id] = { id, name: String(name || 'Player').slice(0, 14), weapon: MAINS.includes(weapon) ? weapon : SIDEARM, medal: medalId(medal), team: n[0] <= n[1] ? 0 : 1, sig: null,
    hue: freeHue(m), waiting, voice: null, floor: 0, ...fresh(), alive: !waiting, score: 0, kills: 0, deaths: 0, infected: false, used: {} };
  if (!waiting && isTeams(m) && full(m, m.players[id].team, m.players[id])) { m.players[id].waiting = true; seat(m); }
  return true;
}
const active = m => Object.values(m.players).filter(p => !p.waiting);
export const goalOf = m => m.mode !== 'tdm' ? MODES[m.mode].goal : m.options.goal || Math.max(MODES.tdm.goal, active(m).length * 3);
export function removePlayer(m, id, now) {
  delete m.players[id]; if (m.siege) delete m.siege.holds[id]; if (m.coop) { m.coop.bosses.delete(id); waveOver(m, now); }
  if (m.phase === 'lobby') seat(m); else if (m.phase === 'play' || (m.phase === 'count' && m.siege)) checkEnd(m, now);
}
export function canStart(m) {
  const ps = active(m);
  if (ps.length < MODES[m.mode].min) return false;
  return !MODES[m.mode].teams || (ps.some(p => p.team === 0) && ps.some(p => p.team === 1));
}
export function start(m, now, rnd = Math.random) {
  if (m.phase === 'count' || m.phase === 'play') return false; seat(m); if (!canStart(m)) return false;
  const ps = active(m), time = m.mode === 'tdm' ? m.options.minutes * 60 : MODES[m.mode].time;
  Object.values(m.players).forEach(p => Object.assign(p, fresh(), { alive: !p.waiting, score: 0, kills: 0, deaths: 0, infected: false, used: {} }));
  if (m.mode === 'infect') for (let k = Math.ceil(ps.length / 8), pool = [...ps]; k > 0; k--) pool.splice(Math.floor(rnd() * pool.length), 1)[0].infected = true;
  Object.assign(m, { phase: 'count', startAt: now + COUNTDOWN, endsAt: now + COUNTDOWN + time * 1000, winner: null, teamScore: [0, 0], log: [], siege: null, coop: null, events: [] });
  if (m.mode === 'coop') m.coop = { wave: 0, left: 0, size: 0, bosses: new Set(), next: now + COUNTDOWN, fed: Object.create(null) };
  if (m.mode === 'siege') { m.siege = { round: 1, score: [0, 0], attackers: 0, coin: rnd() < .5 ? 0 : 1, charge: null, holds: Object.create(null), fed: 0 }; tower(m); } return true;
}
export const isFoe = (m, a, b) => a.id !== b.id && !MODES[m.mode].squad &&
  (MODES[m.mode].teams ? a.team !== b.team : m.mode === 'infect' ? a.infected !== b.infected : true);

function damage(m, a, b, dmg, now, zone) {
  if (b.shieldUntil > now) return { r: 'shield' };
  b.hp = Math.max(0, b.hp - dmg);
  if (b.hp > 0) return { r: 'hit', dmg, zone };
  b.alive = false; b.deaths++; a.kills++; a.score++; b.downAt = now; b.downBy = a.id; b.looted = false; if (m.siege) delete m.siege.holds[b.id];
  if (MODES[m.mode].teams) m.teamScore[a.team]++;
  const rs = MODES[m.mode].respawn;
  b.respawnAt = rs ? now + rs : 0;
  if (m.mode === 'infect' && a.infected) b.infected = true;
  m.log.push({ a: a.name, b: b.name, zone, t: now }); if (m.log.length > 4) m.log.shift();
  checkEnd(m, now);
  return { r: 'kill', dmg, zone };
}
/** near: the phone saw the other player within reach of a blade. It counts only for a weapon made for it. */
export function hit(m, from, to, zone, now, sidearm = false, near = false) {
  const a = m.players[from], b = m.players[to];
  if (m.phase !== 'play' || !a || !b || !a.alive || !b.alive || !isFoe(m, a, b) || !Object.hasOwn(ZONES, zone)) return null;
  const w = WEAPONS[sidearm === true ? SIDEARM : a.weapon];
  if (now - a.lastShot < w.cd * 0.6) return null;            // network jitter allowance, still stops rapid-fire cheating
  a.lastShot = now;
  return damage(m, a, b, w.close && near === true ? HP : Math.round(w.dmg * ZONES[zone]), now, zone);
}
export function gadget(m, id, g, target, now) {
  const p = m.players[id];
  if (m.phase !== 'play' || !p || !p.alive || !Object.hasOwn(GADGETS, g) || now < (p.used[g] || 0)) return null;
  p.used[g] = now + GADGETS[g].cd - 500;
  const t = m.players[target], ok = t && t.alive && isFoe(m, p, t);
  if (g === 'ammo' && isTeams(m)) p.mags = Math.min(AMMO.max, p.mags + 1);
  if (g === 'shield') p.shieldUntil = now + SHIELD_MS;
  if (g === 'medkit') p.hp = Math.min(HP, p.hp + 40);
  if (g === 'flash' && ok) t.blindUntil = now + FLASH_MS;
  if (g === 'rocket' && ok) return damage(m, p, t, 80, now, 'torso');
  return { r: g };
}
// Did this player win? null while the match is still running. `s` is a match or a snapshot of one.
export function won(s, id) {
  if (s.phase !== 'over' || !s.winner) return null;
  const w = s.winner, p = Array.isArray(s.players) ? s.players.find(x => x.id === id) : s.players[id]; if (!p || p.waiting) return false;
  return w.kind === 'player' ? w.id === id : w.kind === 'team' ? w.team === p.team : w.kind === 'infected' ? p.infected : w.kind === 'survivors' ? !p.infected : w.kind === 'squad';
}

/* Ammunition in team battles. Each phone counts its own rounds and reports; the host decides who gets whose. */
/** f: primary rounds left, magazine plus reserve, as a share of the starting three magazines (0 to 1). mags: spare magazines, if the phone says. */
/** Which way this phone's camera points and who is in its sight: a player's id, '?' for somebody without a name, or null. Only a help for telling people apart. */
export function signs(m, id, to, eye) {
  const p = m.players[id]; if (!p) return false; const t = typeof to === 'number' && to >= 0 && to < 360 ? Math.round(to / 15) * 15 % 360 : null, e = eye === '?' || (typeof eye === 'string' && Object.hasOwn(m.players, eye) && eye !== id) ? eye : null;
  if (p.to === t && p.eye === e) return false; p.to = t; p.eye = e; return true;
}
export function ammo(m, id, f, mags) {
  const p = m.players[id]; if (!p || !p.alive || typeof f !== 'number' || !(f >= 0)) return; p.ammo = Math.min(1, f);
  if (typeof mags === 'number' && mags >= 0) p.mags = Math.min(AMMO.max, mags); else if (f < 1) p.mags = Math.min(p.mags, f * (AMMO.mags + 1));
}
const down = (m, p, now) => isTeams(m) && m.phase === 'play' && !p.waiting && !p.alive && p.respawnAt > now;
/** Once per fall. The killer needs one tap within 12 s; any other enemy aims from close up. Returns { r: 'loot', mags } or { r: 'full' } or null. */
export function loot(m, from, victim, now, viaAim = false) {
  const a = m.players[from], v = m.players[victim]; if (!a || !v || !a.alive || !down(m, v, now) || !isFoe(m, a, v) || v.looted) return null;
  if (!(from === v.downBy && now - v.downAt <= AMMO.killerMs) && !(viaAim === true && now - v.downAt >= AMMO.aimMs)) return null;
  const room = Math.ceil(AMMO.max - a.mags - .05); if (room < 1) return { r: 'full' };               // left lying there for someone who needs it
  const mags = Math.min(room, Math.max(1, Math.min(2, Math.ceil(v.ammo * 2)))); v.looted = true; a.mags = Math.min(AMMO.max, a.mags + mags);
  tell(m, from, { t: 'loot', mags, from: v.name }); tell(m, victim, { t: 'looted', by: a.name }); return { r: 'loot', mags };
}

/* Siege: one team attacks a tower that stands on a marker in the real place, the other keeps it standing. */
function tower(m) { const max = SIEGE.base + SIEGE.perPlayer * Math.min(size(m, 0), size(m, 1)); m.siege.tower = { hp: max, max }; }
function harm(m, dmg, now) {
  const { tower: w } = m.siege, was = w.hp, low = w.max * SIEGE.low; w.hp = Math.max(0, w.hp - dmg);
  if (!w.hp) endRound(m, m.siege.attackers, now); else if (was > low && w.hp <= low) tell(m, null, { t: 'tower', kind: 'low' });
}
export function towerHit(m, from, now, sidearm = false) {
  const a = m.players[from], g = m.siege; if (!g || m.phase !== 'play' || !a?.alive || a.team !== g.attackers) return null;
  const w = WEAPONS[sidearm === true ? SIDEARM : a.weapon]; if (now - a.lastShot < w.cd * 0.6) return null; a.lastShot = now; harm(m, w.dmg, now); return { r: 'tower', dmg: w.dmg };
}
const NEED = { plant: SIEGE.plant, defuse: SIEGE.defuse, repair: 0 };
function holdOk(m, p, action) {
  const g = m.siege; if (!g || m.phase !== 'play' || !p?.alive) return false; if (action === 'plant') return p.team === g.attackers && !g.charge;
  return p.team !== g.attackers && (action === 'defuse' ? !!g.charge : action === 'repair' && !g.charge && g.tower.hp < g.tower.max * SIEGE.repairTo);
}
/** Starts, keeps alive (repeat with on = true) or stops a hold. One that is not repeated for a second is dropped: the phone lost the marker or went to sleep. */
export function hold(m, from, action, on, now) {
  const g = m.siege; if (!g || !Object.hasOwn(NEED, action)) return null; const h = g.holds[from];
  if (on !== true) { if (h?.action === action) delete g.holds[from]; return { r: 'off' }; }
  if (!holdOk(m, m.players[from], action)) { delete g.holds[from]; return null; }
  if (h?.action === action) h.last = now; else g.holds[from] = { action, since: now, last: now }; return { r: action };
}
function siegeTick(m, now) {
  const g = m.siege, w = g.tower, dt = Math.min(1000, Math.max(0, now - g.fed)) / 1000; g.fed = now; let repairing = false;
  for (const [id, h] of Object.entries(g.holds)) {
    if (now - h.last > SIEGE.stale || !holdOk(m, m.players[id], h.action)) { delete g.holds[id]; continue; } if (h.action === 'repair') { repairing = true; continue; } if (now - h.since < NEED[h.action]) continue;
    if (h.action === 'plant') g.charge = { at: now + SIEGE.fuse }; else g.charge = null; g.holds = Object.create(null); tell(m, null, { t: 'tower', kind: h.action === 'plant' ? 'planted' : 'defused' }); break;
  }
  if (repairing) w.hp = Math.min(w.max * SIEGE.repairTo, w.hp + SIEGE.repair * dt);                  // more hands do not repair faster
  if (g.charge && now >= g.charge.at) { g.charge = null; g.holds = Object.create(null); tell(m, null, { t: 'tower', kind: 'exploded' }); harm(m, w.max * SIEGE.blast, now); }
}
function endRound(m, team, now) {
  const g = m.siege; g.score[team]++; g.charge = null; g.holds = Object.create(null); const over = g.score[team] >= MODES.siege.goal;
  for (const p of active(m)) tell(m, p.id, { t: 'round', won: p.team === team, next: over ? 0 : SIEGE.pause });
  if (over) { m.phase = 'over'; m.winner = { kind: 'team', team }; return; }
  g.round++; g.attackers = g.round === 3 ? g.coin : 1 - g.attackers; m.phase = 'count'; m.startAt = now + SIEGE.pause; m.endsAt = m.startAt + MODES.siege.time * 1000; seat(m);        // time to change places; late arrivals join in
  for (const p of Object.values(m.players)) { Object.assign(p, fresh(), { alive: !p.waiting, used: {} }); if (!p.waiting) tell(m, p.id, { t: 'respawn' }); } tower(m);
}

/* Teams vs drones. Every phone shows its own drones, the wave is shared: whoever shoots one down takes it off the same count, so the quick help the slow. Each player has to beat their own boss. */
export const SQUAD = { pause: 4000, cards: 12500, every: 3 };
function nextWave(m, now) {
  const g = m.coop, ps = active(m); g.wave++; g.next = 0; g.size = g.left = Math.round((8 + g.wave * 2) * ps.length); g.bosses = new Set(g.wave % 5 ? [] : ps.map(p => p.id));
  for (const p of ps) if (!p.alive) { Object.assign(p, fresh()); tell(m, p.id, { t: 'up' }); }
}
function waveOver(m, now) {
  const g = m.coop; if (m.phase !== 'play' || !g.wave || g.next || g.left > 0 || g.bosses.size) return; if (g.wave >= MODES.coop.goal) { m.phase = 'over'; m.winner = { kind: 'squad' }; return; }
  g.next = now + (g.wave % SQUAD.every ? SQUAD.pause : SQUAD.cards);
}
/** A phone reports drones it has shot down. No phone gets more than twelve a second, however often it reports. */
export function downedDrones(m, id, n, boss, now) {
  const p = m.players[id], g = m.coop; if (!g || m.phase !== 'play' || !p?.alive || !g.wave || g.next || !(n > 0)) return null; const f = g.fed[id] ||= { n: 24, t: now }; f.n = Math.min(24, f.n + (now - f.t) * .012); f.t = now;
  n = Math.min(Math.floor(n), Math.floor(f.n)); if (n < 1) return null; f.n -= n; p.kills += n; p.score += n; if (boss === true && g.bosses.delete(id)) p.score += 9; else g.left = Math.max(0, g.left - n); waveOver(m, now); return { r: 'down' };
}
/** A player's own phone says that the drones got them */
export function fell(m, id, now) {
  const p = m.players[id]; if (!m.coop || m.phase !== 'play' || !p?.alive || p.waiting) return null; Object.assign(p, { alive: false, hp: 0, downAt: now, respawnAt: now + MODES.coop.respawn }); p.deaths++; checkEnd(m, now); return { r: 'fell' };
}

export function tick(m, now) {
  if (m.phase === 'count' && now >= m.startAt) { m.phase = 'play'; if (m.siege) m.siege.fed = now; }
  if (m.phase !== 'play') return;
  Object.values(m.players).forEach(p => {
    if (!p.alive && p.respawnAt && now >= p.respawnAt) { Object.assign(p, fresh(), { shieldUntil: now + (isTeams(m) ? 2000 : 1500) }); if (isTeams(m)) tell(m, p.id, { t: 'respawn' }); if (m.coop) tell(m, p.id, { t: 'up' }); }
  });
  if (m.coop?.next && now >= m.coop.next) nextWave(m, now);
  if (m.siege) siegeTick(m, now);
  checkEnd(m, now);
}
function checkEnd(m, now) {
  if (m.phase !== 'play' && !(m.siege && m.phase === 'count')) return;
  const ps = active(m), R = MODES[m.mode], late = now >= m.endsAt;
  let w = null;
  if (m.coop) { if (!ps.length) w = { kind: 'draw' }; else if (late || ps.every(p => !p.alive)) w = { kind: 'drones' }; }
  else if (m.mode === 'infect') {
    const clean = ps.filter(p => !p.infected);
    if (!clean.length) w = { kind: 'infected' };
    else if (late || clean.length === ps.length) w = { kind: 'survivors' };
  } else if (R.teams) {
    const has = [0, 1].map(t => ps.some(p => p.team === t)), s = m.teamScore;
    if (!has[0] && !has[1]) w = { kind: 'draw' }; else if (!has[0] || !has[1]) w = { kind: 'team', team: has[0] ? 0 : 1 };
    else if (m.siege) { if (late && m.phase === 'play' && !m.siege.charge) endRound(m, 1 - m.siege.attackers, now); }
    else if (Math.max(...s) >= goalOf(m) || late) w = s[0] === s[1] ? { kind: 'draw' } : { kind: 'team', team: s[0] > s[1] ? 0 : 1 };
  } else {
    if (ps.length < 2) w = ps[0] ? { kind: 'player', id: ps[0].id } : { kind: 'draw' };
    else if (late || (R.goal && ps.some(p => p.score >= R.goal))) {
      const s = [...ps].sort((a, b) => b.score - a.score || a.deaths - b.deaths);
      w = s[0].score === s[1].score && s[0].hp === s[1].hp && s[0].deaths === s[1].deaths ? { kind: 'draw' } : { kind: 'player', id: s[0].id };
    }
  }
  if (w) { m.phase = 'over'; m.winner = w; }
}
// What each phone receives: absolute state, with every time as "ms from now" so phone clocks don't have to agree.
export function snapshot(m, now) {
  const left = t => Math.max(0, t - now), g = m.siege, n = [size(m, 0), size(m, 1)];
  return { mode: m.mode, phase: m.phase, startIn: left(m.startAt), endIn: left(m.endsAt), winner: m.winner, teamScore: m.teamScore, goal: goalOf(m), log: m.log.map(l => ({ a: l.a, b: l.b, zone: l.zone })),
    canStart: canStart(m), mustScan: mustScan(m), options: { ...m.options }, uneven: isTeams(m) && n[0] !== n[1],
    coop: m.coop && { wave: m.coop.wave, left: m.coop.left, size: m.coop.size, bosses: [...m.coop.bosses], next: m.coop.next && Math.max(1, left(m.coop.next)) },
    siege: g && { round: g.round, score: [...g.score], attackers: g.attackers, tower: { hp: Math.ceil(g.tower.hp), max: g.tower.max }, charge: g.charge && { in: left(g.charge.at) }, holds: Object.entries(g.holds).map(([id, h]) => ({ id, action: h.action, done: +Math.min(1, h.action === 'repair' ? g.tower.hp / (g.tower.max * SIEGE.repairTo) : (now - h.since) / NEED[h.action]).toFixed(2) })) },
    players: Object.values(m.players).map(p => ({ id: p.id, name: p.name, old: p.old || undefined, medal: p.medal, band: bandOf(m, p), team: p.team, waiting: p.waiting, hp: p.hp, alive: p.alive, score: p.score, kills: p.kills, deaths: p.deaths, infected: p.infected, sig: p.sig, to: p.to ?? null, eye: p.eye ?? null, voice: p.voice, floor: !!p.floor, lootable: down(m, p, now) && !p.looted, mags: +p.mags.toFixed(2), respawnIn: left(p.respawnAt), downIn: p.alive ? 0 : left(p.respawnAt), shieldIn: left(p.shieldUntil), blindIn: left(p.blindUntil) })) };
}

/* Handing a match over. The phone that hosts sends pack() to its deputies; if it disappears, one of them goes on from unpack().
   Every phone has its own clock, so all times move by the difference, and the match stands still for as long as the change took. */
export function pack(m, now) { const { events, ...x } = m; return JSON.parse(JSON.stringify({ ...x, coop: m.coop && { ...m.coop, bosses: [...m.coop.bosses] }, at: now })); }
export function unpack(x, now) {
  if (!x || !modeId(x.mode) || !['lobby', 'count', 'play', 'over'].includes(x.phase) || !Number.isFinite(x.at) || !x.players || typeof x.players !== 'object') throw Error('match');
  const d = now - x.at, sh = (o, ...ks) => { for (const k of ks) if (o[k]) o[k] += d; }, bare = o => Object.assign(Object.create(null), o), m = { ...createMatch(x.mode), ...x, players: bare(x.players), events: [] }; delete m.at;
  sh(m, 'startAt', 'endsAt'); for (const l of m.log) sh(l, 't'); for (const p of Object.values(m.players)) { sh(p, 'respawnAt', 'downAt', 'shieldUntil', 'blindUntil', 'lastShot'); sh(p.used, ...Object.keys(p.used)); p.floor = 0; }
  if (m.coop) { sh(m.coop, 'next'); m.coop.bosses = new Set(m.coop.bosses); m.coop.fed = bare(m.coop.fed); for (const f of Object.values(m.coop.fed)) sh(f, 't'); }
  if (m.siege) { sh(m.siege, 'fed'); if (m.siege.charge) sh(m.siege.charge, 'at'); m.siege.holds = Object.create(null); } return m;
}
