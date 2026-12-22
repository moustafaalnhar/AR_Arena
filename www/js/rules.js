// Match rules. Pure logic, no browser code: the host phone runs this and is the only judge of hits.
export const WEAPONS = {
  rifle:   { dmg: 14, cd: 110,  mag: 30, reload: 1900, auto: true,  spread: 1.3, zoom: 1.8 },
  smg:     { dmg: 10, cd: 75,   mag: 35, reload: 1500, auto: true,  spread: 1.9, zoom: 1.5 },
  lmg:     { dmg: 13, cd: 95,   mag: 80, reload: 4200, auto: true,  spread: 1.8, zoom: 1.7 },
  shotgun: { dmg: 42, cd: 800,  mag: 7,  reload: 2600, auto: false, spread: 6,   zoom: 1.3 },
  sniper:  { dmg: 75, cd: 1400, mag: 5,  reload: 2900, auto: false, spread: .9,  zoom: 4.5 },
  pistol:  { dmg: 22, cd: 230,  mag: 12, reload: 1200, auto: false, spread: 1.6, zoom: 1.4 },
};
export const PRIMARY = ['rifle', 'smg', 'lmg', 'shotgun', 'sniper'], SIDEARM = 'pistol';
export const GADGETS = {
  shield:  { cd: 20000 }, ammo: { cd: 18000 }, flash: { cd: 25000 },
  medkit:  { cd: 30000 }, rocket:  { cd: 30000 },
};
export const ZONES = { head: 1.5, torso: 1, limb: 0.6 };
export const MODES = {
  last:   { time: 300, respawn: 0,    goal: 0,  min: 2 },
  dm:     { time: 300, respawn: 4000, goal: 10, min: 2 },
  team:   { time: 420, respawn: 5000, goal: 20, min: 2, teams: true },
  infect: { time: 180, respawn: 5000, goal: 0,  min: 3 },
};
export const SHIELD_MS = 3000, FLASH_MS = 2500, HP = 100, COUNTDOWN = 5000;

export function createMatch(mode = 'last') {
  return { mode, phase: 'lobby', startAt: 0, endsAt: 0, players: Object.create(null), winner: null, teamScore: [0, 0], log: [] };
}
export function addPlayer(m, id, name, weapon = 'rifle') {
  if (m.players[id]) return true;
  const waiting = m.phase !== 'lobby';                       // no player limit: late arrivals sit out until the next round
  const n = [0, 0]; Object.values(m.players).forEach(p => n[p.team]++);
  m.players[id] = { id, name: String(name || 'Player').slice(0, 14), weapon: PRIMARY.includes(weapon) ? weapon : 'rifle', team: n[0] <= n[1] ? 0 : 1, sig: null,
    waiting, hp: HP, alive: !waiting, score: 0, kills: 0, deaths: 0, respawnAt: 0, shieldUntil: 0, blindUntil: 0, infected: false, lastShot: 0, used: {} };
  return true;
}
const active = m => Object.values(m.players).filter(p => !p.waiting);
export const goalOf = m => MODES[m.mode].teams ? Math.max(MODES[m.mode].goal, active(m).length * 3) : MODES[m.mode].goal;
export function removePlayer(m, id, now) {
  delete m.players[id];
  if (m.phase === 'play') checkEnd(m, now);
}
export function canStart(m) {
  const ps = Object.values(m.players);
  if (ps.length < MODES[m.mode].min) return false;
  return !MODES[m.mode].teams || (ps.some(p => p.team === 0) && ps.some(p => p.team === 1));
}
export function start(m, now, rnd = Math.random) {
  if (!canStart(m)) return false;
  const ps = Object.values(m.players);
  ps.forEach(p => Object.assign(p, { waiting: false, hp: HP, alive: true, score: 0, kills: 0, deaths: 0, respawnAt: 0, shieldUntil: 0, blindUntil: 0, infected: false, lastShot: 0, used: {} }));
  if (m.mode === 'infect') for (let k = Math.ceil(ps.length / 8), pool = [...ps]; k > 0; k--) pool.splice(Math.floor(rnd() * pool.length), 1)[0].infected = true;
  Object.assign(m, { phase: 'count', startAt: now + COUNTDOWN, endsAt: now + COUNTDOWN + MODES[m.mode].time * 1000, winner: null, teamScore: [0, 0], log: [] });
  return true;
}
export const isFoe = (m, a, b) => a.id !== b.id &&
  (MODES[m.mode].teams ? a.team !== b.team : m.mode === 'infect' ? a.infected !== b.infected : true);

function damage(m, a, b, dmg, now, zone) {
  if (b.shieldUntil > now) return { r: 'shield' };
  b.hp = Math.max(0, b.hp - dmg);
  if (b.hp > 0) return { r: 'hit', dmg, zone };
  b.alive = false; b.deaths++; a.kills++; a.score++;
  if (MODES[m.mode].teams) m.teamScore[a.team]++;
  const rs = MODES[m.mode].respawn;
  b.respawnAt = rs ? now + rs : 0;
  if (m.mode === 'infect' && a.infected) b.infected = true;
  m.log.push({ a: a.name, b: b.name, zone, t: now }); if (m.log.length > 4) m.log.shift();
  checkEnd(m, now);
  return { r: 'kill', dmg, zone };
}
export function hit(m, from, to, zone, now, sidearm = false) {
  const a = m.players[from], b = m.players[to];
  if (m.phase !== 'play' || !a || !b || !a.alive || !b.alive || !isFoe(m, a, b) || !Object.hasOwn(ZONES, zone)) return null;
  const w = WEAPONS[sidearm === true ? SIDEARM : a.weapon];
  if (now - a.lastShot < w.cd * 0.6) return null;            // network jitter allowance, still stops rapid-fire cheating
  a.lastShot = now;
  return damage(m, a, b, Math.round(w.dmg * ZONES[zone]), now, zone);
}
export function gadget(m, id, g, target, now) {
  const p = m.players[id];
  if (m.phase !== 'play' || !p || !p.alive || !Object.hasOwn(GADGETS, g) || now < (p.used[g] || 0)) return null;
  p.used[g] = now + GADGETS[g].cd - 500;
  const t = m.players[target], ok = t && t.alive && isFoe(m, p, t);
  if (g === 'shield') p.shieldUntil = now + SHIELD_MS;
  if (g === 'medkit') p.hp = Math.min(HP, p.hp + 40);
  if (g === 'flash' && ok) t.blindUntil = now + FLASH_MS;
  if (g === 'rocket' && ok) return damage(m, p, t, 80, now, 'torso');
  return { r: g };
}
export function tick(m, now) {
  if (m.phase === 'count' && now >= m.startAt) m.phase = 'play';
  if (m.phase !== 'play') return;
  Object.values(m.players).forEach(p => {
    if (!p.alive && p.respawnAt && now >= p.respawnAt) Object.assign(p, { alive: true, hp: HP, respawnAt: 0, shieldUntil: now + 1500 });
  });
  checkEnd(m, now);
}
function checkEnd(m, now) {
  if (m.phase !== 'play') return;
  const ps = active(m), R = MODES[m.mode], late = now >= m.endsAt;
  let w = null;
  if (m.mode === 'infect') {
    const clean = ps.filter(p => !p.infected);
    if (!clean.length) w = { kind: 'infected' };
    else if (late || clean.length === ps.length) w = { kind: 'survivors' };
  } else if (R.teams) {
    const has = [0, 1].map(t => ps.some(p => p.team === t)), s = m.teamScore;
    if (!has[0] || !has[1]) w = { kind: 'team', team: has[0] ? 0 : 1 };
    else if (Math.max(...s) >= goalOf(m) || late) w = s[0] === s[1] ? { kind: 'draw' } : { kind: 'team', team: s[0] > s[1] ? 0 : 1 };
  } else {
    const live = ps.filter(p => p.alive);
    if (ps.length < 2) w = ps[0] ? { kind: 'player', id: ps[0].id } : { kind: 'draw' };
    else if (m.mode === 'last' && live.length <= 1) w = live[0] ? { kind: 'player', id: live[0].id } : { kind: 'draw' };
    else if (late || (R.goal && ps.some(p => p.score >= R.goal))) {
      const s = [...ps].sort((a, b) => b.score - a.score || (m.mode === 'last' ? b.hp - a.hp : a.deaths - b.deaths));
      w = s[0].score === s[1].score && s[0].hp === s[1].hp && s[0].deaths === s[1].deaths ? { kind: 'draw' } : { kind: 'player', id: s[0].id };
    }
  }
  if (w) { m.phase = 'over'; m.winner = w; }
}
// What each phone receives: absolute state, with every time as "ms from now" so phone clocks don't have to agree.
export function snapshot(m, now) {
  const left = t => Math.max(0, t - now);
  return { mode: m.mode, phase: m.phase, startIn: left(m.startAt), endIn: left(m.endsAt), winner: m.winner, teamScore: m.teamScore, goal: goalOf(m), log: m.log.map(l => ({ a: l.a, b: l.b, zone: l.zone })),
    canStart: canStart(m), players: Object.values(m.players).map(p => ({ id: p.id, name: p.name, team: p.team, waiting: p.waiting, hp: p.hp, alive: p.alive, score: p.score, kills: p.kills, deaths: p.deaths, infected: p.infected, sig: p.sig, respawnIn: left(p.respawnAt), shieldIn: left(p.shieldUntil), blindIn: left(p.blindUntil) })) };
}
