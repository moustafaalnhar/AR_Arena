// Team battles on the player's own screen: limited ammunition, going down, taking ammo, who is who through the camera, and the siege tower.
// The host phone decides everything; this file shows it and sends wishes. X gives access to the running match, see main.js.
import { MODES, SIDEARM, AMMO, SIEGE } from './rules.js'; import * as Vis from './vision.js'; import * as Who from './who.js'; import * as W from './world.js'; import { sfx, buzz } from './audio.js';
import { $, el, ico, num, grip } from './ui-core.js'; import { t } from './i18n.js'; import { tip } from './ui-tips.js';
let X = null; export const setup = x => X = x;
export const isTeams = m => !!MODES[m]?.teams;
const send = d => X.room?.send(d);
const CLOSE_BODY = .2, CLOSE_TOWER = .16;                                                    // share of the short side of the picture that a torso, or the marker, must fill

/* Where something in the camera picture is on the screen, in CSS pixels. The picture covers a box 14 px larger than the screen on each side and is enlarged when aiming. */
export function toScreen(px, py) {
  const v = $('cam'), vw = v.videoWidth, vh = v.videoHeight, bw = innerWidth + 28, bh = innerHeight + 28, s = Math.max(bw / vw, bh / vh) * X.zoom(); return { x: innerWidth / 2 + (px - vw / 2) * s, y: innerHeight / 2 + (py - vh / 2) * s, s };
}

/* Ammunition: this phone counts its own rounds. reserve is null where ammo is free. */
export function outfit(G, mode) { G.res = isTeams(mode) ? Object.fromEntries([G.main, SIDEARM].map(k => [k, X.spec(k).mag * AMMO.mags])) : null; G.told = 1; G.toldAt = 0; G.prey = null; }
export function refill(G) { for (const k in G.mag) G.mag[k] = X.spec(k).mag; G.reloadEnd = 0; if (G.res) outfit(G, X.st.mode); }
/** Rounds that go into the magazine when a reload ends */
export function load(G) { const k = G.cur, want = X.spec(k).mag - G.mag[k]; if (!G.res) { G.mag[k] += want; return; } const n = Math.min(want, G.res[k]); G.mag[k] += n; G.res[k] -= n; }
export function canReload(G) { if (!G.res || G.res[G.cur] > 0) return true; if (G.mag[G.cur] <= 0 && X.now > (G.dryAt || 0)) { G.dryAt = X.now + 2500; X.msg('', t('empty'), 1400); tip('empty'); } return false; }
export function resupply(G) { G.res[G.main] = Math.min(X.spec(G.main).mag * AMMO.max, G.res[G.main] + X.spec(G.main).mag); }
function tell(G) {                                                      // the host needs to know what is left on us, in case we go down
  const M = X.spec(G.main).mag, mags = G.res[G.main] / M, f = Math.min(1, (G.mag[G.main] + G.res[G.main]) / (M * (AMMO.mags + 1))), k = f + mags; if (Math.abs(k - G.told) < .02 || performance.now() - G.toldAt < 400) return; G.told = k; G.toldAt = performance.now(); send({ t: 'ammo', f: +f.toFixed(3), mags: +mags.toFixed(2) });
}
let pipKey = ''; function pips(G) {                                    // one small magazine per spare magazine, the last one filled as far as it goes
  const M = X.spec(G.cur).mag, r = G.res ? G.res[G.cur] : 0, key = G.res ? `${r}/${M}` : ''; if (key === pipKey) return; pipKey = key; const box = $('spare'); box.hidden = !G.res; if (!G.res) return; const n = Math.ceil(r / M);
  box.replaceChildren(el('b', '', '/ ' + num(r)), ...Array.from({ length: Math.max(2, n) }, (_, i) => { const p = el('i'), f = el('u'); f.style.transform = `scaleY(${Math.max(0, Math.min(1, r / M - i))})`; p.append(f); return p; })); box.classList.toggle('none', !r); box.ariaLabel = t('reserve', n);
}

/* People. Everyone in the picture who can be named is marked, wherever they stand: a second detector finds up to six people, who.js says who
   they are by clothes, armband and where they were a moment ago. Someone it is not sure about gets nothing. Until that detector runs, and on
   phones too weak for it, the person at the crosshair is still marked. A border means playing, a filled body means out, the colour is the team. */
let seen = [], names = new Map(), camps = new Map(), seenAt = -1e9, watching = null, drawnAt = 0, drawn = null, drawnB = null, marked = false, shown = []; const clear = () => { if (marked) { marked = false; shown = []; W.showBodies([]); } };
const others = () => X.st.players.filter(p => p.id !== X.st.me && !p.waiting); let HOLD = 1500;       // the detector itself forgets people after 1.5 s
async function watch() {                                                // solo: only to hide drones behind people. In a match: who is who
  const run = watching = {}; while (watching === run) {
    const G = X.G; if (!document.hidden && X.camOn() && G && !G.paused) {
      const list = await Vis.everyone($('cam'), X.zoom()); if (watching !== run) return;                // it paces itself and answers with the last look in between
      if (list.length) seenAt = list[0].t; if (list !== seen) { seen = list; if (G.kind === 'solo') W.setOccluders(list.map(shape)); else if (X.st) { names = Who.assign(list, others(), X.st.me); camps = Who.sides(list, others(), X.st.me, isTeams(X.st.mode)); } }
    } await new Promise(r => setTimeout(r, 60));
  }
}
export function lookout(on) { if (on) { if (!watching) watch(); return; } if (watching) W.setOccluders([]); watching = null; seen = []; names = new Map(); camps = new Map(); Who.forget(); }
/** For tests: person id -> player id */
export const known = () => [...names], drawnNow = () => shown.map(b => ({ team: b.team, out: b.out, label: b.label })), slowTest = ms => { HOLD = ms; };      // for tests: a machine without a GPU needs seconds for one look
const points = b => { const v = $('cam'); return b.k.map(k => { const q = toScreen(k.x * v.videoWidth, k.y * v.videoHeight); return { x: q.x, y: q.y, s: k.s }; }); };
// How far away: someone of 1.7 m is about 1.5 m from nose to ankle, or half a metre from shoulder to hip when the feet are out of the picture.
function shape(b) {
  const p = points(b), mid = (a, c) => p[a].s > .3 && p[c].s > .3 ? { x: (p[a].x + p[c].x) / 2, y: (p[a].y + p[c].y) / 2 } : null, d = (a, c) => a && c ? Math.hypot(a.x - c.x, a.y - c.y) : 0, foot = mid(15, 16), size = Math.max(p[0].s > .3 && foot ? d(p[0], foot) / 1.5 : 0, d(mid(5, 6), mid(11, 12)) / .5);
  return { points: p, q: b.q, t: b.t, distance: size > 1 ? (innerHeight + 28) / 2 / Math.tan(W.camera.fov * Math.PI / 360) / size : 3 };
}
function look(p, me) { const T = isTeams(X.st.mode), mate = T && p.team === me.team, left = leftOf(p); return { team: T ? p.team : null, out: !p.alive, mate, label: !p.alive ? left ? `${p.name}  ${t('down_s', Math.ceil(left / 1000))}` : p.name : mate ? p.name : '', progress: p.alive ? 1 : left / (MODES[X.st.mode].respawn || 1) }; }
const whole = b => b.k.map(k => ({ x: b.box.x + k.x * b.box.w, y: b.box.y + k.y * b.box.h, s: k.s }));
/** Which of the people in the list is the one the crosshair's detector sees? Compared where they are on the screen now, as the two looks are not from the same moment. */
function same(b, list) {
  const at = o => { const p = points(o), c = i => W.carry(p[i].x, p[i].y, o.q), m = [5, 6, 11, 12].map(c), a = i => m.reduce((s, q) => s + q[i], 0) / 4; return [a(0), a(1), Math.hypot((m[0][0] + m[1][0] - m[2][0] - m[3][0]) / 2, (m[0][1] + m[1][1] - m[2][1] - m[3][1]) / 2)]; }, A = at(b); let best = null, d = .45;
  for (const s of list) { const B = at(s), L = Math.max(A[2], B[2], 1), v = Math.hypot(A[0] - B[0], A[1] - B[1]) / L; if (v < d && Math.min(A[2], B[2]) / L > .55) { d = v; best = s; } } return best;
}
function people(me) {
  const wall = performance.now(), b = Vis.vision.last, many = seen.length > 0 && wall - seenAt < HOLD, now = many ? seen : b; if (now === drawn && b === drawnB && wall - drawnAt < 250) return; drawn = now; drawnB = b; drawnAt = wall; let list = [];
  const quick = b?.k && b.box && wall - b.t < 450 ? { k: whole(b), q: b.q, at: b.at } : null, aimedAt = many && quick && same(quick, seen);      // the crosshair's own detector is faster and finer, so that person follows it
  if (many) list = seen.flatMap(s => { const p = X.st.players.find(p => p.id === names.get(s.id)); const c = !p && camps.get(s.id); const f = s === aimedAt ? quick : s, g = { id: s.id, of: p?.id, points: points(f), q: f.q, t: f.at || f.t }; return p ? [{ ...g, ...look(p, me) }] : c && c.out !== null ? [{ ...g, team: c.team, out: c.out, mate: c.team === me.team, label: '', progress: 1 }] : []; });   // no sure name, but surely that team
  if (many && quick && b.peek && !aimedAt) { const p = named(b); if (p && !list.some(x => x.of === p.id)) list.push({ id: 0, of: p.id, points: points(quick), q: quick.q, t: quick.at, ...look(p, me) }); }          // a head behind a wall that only the crosshair's detector found
  else if (!many && b?.k && b.box && (b.sig || b.peek) && wall - b.t < Math.max(Math.min(HOLD, 700), Math.min(1800, Vis.vision.ms * 2.5))) { const p = Vis.identify(b.sig, others(), b.band, b); if (p) list = [{ id: 0, points: points({ k: whole(b) }), q: b.q, t: b.at, ...look(p, me) }]; }
  if (!list.length) return clear(); marked = true; shown = list; W.showBodies(list); tip(isTeams(X.st.mode) ? 'colors' : 'colors_ffa');
}
/** Second opinion for a shot when the clothes alone do not say who was hit: the named person around the crosshair */
export function named(b) {
  const near = seen.length && performance.now() - seenAt < 500, s = near && b.box && b.k ? same({ k: whole(b), q: b.q }, seen) : null, sure = s && names.get(s.id); if (sure) return others().find(p => p.id === sure) || null;
  const p = Vis.identify(b.sig, others(), b.band, b) || atCrosshair(); if (p && near && seen.some(x => x !== s && names.get(x.id) === p.id && (s || b.peek))) return null; return p;          // that player stands somewhere else in the picture
}
export function atCrosshair() {
  if (performance.now() - seenAt > 500) return null; const cx = innerWidth / 2, cy = innerHeight / 2;
  for (const s of seen) { const id = names.get(s.id), q = points(s).filter(p => p.s > .3).map(p => { const [x, y] = W.carry(p.x, p.y, s.q); return { x, y }; }); if (id === undefined || q.length < 4) continue; const x = q.map(p => p.x), y = q.map(p => p.y); if (cx > Math.min(...x) && cx < Math.max(...x) && cy > Math.min(...y) && cy < Math.max(...y)) return X.st.players.find(p => p.id === id) || null; } return null;
}
const leftOf = p => Math.max(0, p.downIn - (performance.now() - X.stAt));

// Side of the marker's black square in metres, by what it is shown on. The room says which one (options.marker); without that, the A4 page counts.
export const MARKS = { a4: .148, tablet: .124, phone: .054 };
/* The tower: a marker in the real place, looked for ten times a second while a siege runs */
let mk = null, misses = 0, seeker = null, finder = null; const near = () => mk && (performance.now() - mk.at < 600 || misses < 3) ? mk : null;       // lost only when we really looked and saw nothing: a phone that stutters has not lost it
async function seek() {
  finder ||= import('./marker.js').catch(e => { console.warn(e); return null; }); const F = await finder; if (!F) return; const mine_ = seeker = {};
  while (seeker === mine_) { if (!document.hidden && X.camOn()) { try { const r = await F.findMarker($('cam'), X.zoom()); if (r) { mk = { ...r, at: performance.now() }; misses = 0; } else misses++; } catch (e) { console.warn(e); } } await new Promise(r => setTimeout(r, 90)); }
}
export function stop() { seeker = null; mk = null; lookout(false); Who.newcomers(); eyeing = null; told = ''; eye = null; clear(); lower(false); W.showTower?.(null); release(); $('siege').hidden = $('act').hidden = true; pipKey = ''; }
export const towerAim = () => X.st?.mode === 'siege' && !!W.towerAim?.();
// The tower stands three quarters of a metre in front of its marker, so someone close enough to plant a charge would be inside it and see nothing.
// Its nearest place is therefore 2.4 m away: up close the marker counts as larger than it is, which moves only the drawing, not the rules.
const NEAREST = 2.4; function sizeFor(q) { const real = MARKS[X.st.options?.marker] || MARKS.a4; if (!q) return real; const side = q.reduce((s, p, i) => s + Math.hypot(p.x - q[(i + 1) % 4].x, p.y - q[(i + 1) % 4].y), 0) / 4; return Math.max(real, NEAREST * side / (innerHeight + 28) * 2 * Math.tan(W.camera.fov * Math.PI / 360)); }
let shook = 0; function siege(me) {
  const g = X.st.siege, box = $('siege'); if (!g) { box.hidden = true; return; } if (!seeker) seek(); box.hidden = false; const m = near(), wall = performance.now(), f = g.tower.hp / g.tower.max, attack = me.team === g.attackers, fuse = g.charge ? Math.max(0, g.charge.in - (wall - X.stAt)) : null, v = $('cam');
  const at = m && m.corners.map(c => { const q = toScreen(c.x * v.videoWidth, c.y * v.videoHeight); return { x: q.x, y: q.y }; });
  W.showTower?.({ corners: at, hp: f, team: 1 - g.attackers, charge: fuse === null ? null : fuse / SIEGE.fuse, shake: wall < shook, size: sizeFor(at) });
  X.txt('sgRole', t(attack ? 'attack' : 'defend')); X.txt('sgHp', `${Math.ceil(f * 100)}%`); X.txt('sgOwn', t(g.attackers ? 'red' : 'teal')); $('sgBar').style.transform = `scaleX(${f})`; box.dataset.team = 1 - g.attackers; box.classList.toggle('low', f <= SIEGE.low);
  const lost = !m && (!mk || wall - mk.at > 1500); $('sgNote').hidden = fuse === null && !lost; if (fuse !== null) { const s = Math.ceil(fuse / 1000); X.txt('sgNote', t('charge_in', s)); $('sgNote').className = 'hot'; if (s !== X.G.fuse) { X.G.fuse = s; if (s <= 10) sfx.tick(); } } else if (lost) { X.txt('sgNote', t('find_tower')); $('sgNote').className = ''; tip('marker'); }
}

/* One button for everything that is done close up. Which one it is follows from what the camera sees. */
let act = null, holding = null;                                        // holding: { kind, of, at }
function wish(me) {
  const G = X.G, st = X.st, g = st.siege; if (!me.alive || !G.live || X.busy()) return null;
  if (g && (near()?.size || 0) >= CLOSE_TOWER) { if (me.team === g.attackers) { return { kind: g.charge ? 'fuse' : 'plant' }; } else if (g.charge) return { kind: 'defuse' }; }
  if (G.res) { const prey = G.prey && performance.now() < G.prey.until && st.players.find(p => p.id === G.prey.id); if (prey?.lootable) return { kind: 'take', of: prey.id, name: prey.name }; const a = aimed(); if (a?.lootable && a.team !== me.team) return { kind: 'hold', of: a.id, name: a.name }; }
  if (g && me.team !== g.attackers && !g.charge && g.tower.hp < g.tower.max * SIEGE.repairTo - 1 && (near()?.size || 0) >= CLOSE_TOWER) return { kind: 'repair' }; return passerBy();
}
function aimed() { const h = X.target(); if (!h) return null; const b = h.b, v = $('cam'); if (b.len * b.side / Math.min(v.videoWidth, v.videoHeight) < CLOSE_BODY) return null; return named(b); }
/* Someone who is not in the game but was taken for a player: aim at them for a moment without shooting, hold the button, and this phone leaves them out until the match ends. The same way back. */
let eyeing = null; const passerBy = () => {
  const b = X.target()?.b, wall = performance.now(); if (X.now - (X.G.shotAt || 0) < 1200) { eyeing = null; return null; } if (!b?.sig) { if (eyeing && wall - eyeing.seen > 700) eyeing = null; return null; } const out = Who.passer(b.sig), p = out ? null : named(b); if (!out && !p) { eyeing = null; return null; }
  const k = out ? 'out' : p.id; if (eyeing?.k !== k) eyeing = { k, at: wall }; eyeing.sig = b.sig; eyeing.seen = wall; return wall - eyeing.at < 1300 ? null : { kind: out ? 'player' : 'passer', of: k, name: p?.name };
};
const SITE = ['plant', 'defuse', 'repair'], LABEL = { fuse: 'planted', plant: 'plant', defuse: 'defuse', repair: 'repair', take: 'take_ammo', hold: 'take_ammo', passer: 'passer', player: 'passer_off' }, ICON = { fuse: 'charge', plant: 'charge', defuse: 'cut', repair: 'wrench', take: 'mag', hold: 'mag', passer: 'close', player: 'check' };
const st = () => X.st; let lostAt = 0, okAt = 0; function action(me) {
  const w = wish(me), wall = performance.now(), b = $('act');
  if (holding) {                                                       // a short glitch in the picture must not cancel a hold; the host forgives one second, we forgive 0.6
    const same = w && w.kind === holding.kind && w.of === holding.of; if (same) lostAt = 0; else lostAt ||= wall; if (!same && (wall - lostAt > 600 || !me.alive)) { release(); return; }
    const who = holding.kind === 'passer' || holding.kind === 'player', done = who ? (wall - holding.at) / 900 : holding.kind === 'hold' ? (wall - holding.at) / AMMO.aimMs : X.st.siege?.holds.find(h => h.id === X.st.me)?.done || 0; $('actRing').style.strokeDashoffset = 201 * (1 - Math.min(1, done));
    if (who && done >= 1) { const s = eyeing?.sig; if (s) { if (holding.kind === 'passer') Who.ignore(s); else Who.unignore(s); drawn = null; names = new Map(); camps = new Map(); Who.forget(); sfx.pickup(); buzz(40); X.msg('', t(holding.kind === 'passer' ? 'passer_ok' : 'passer_undo'), 2200); } eyeing = null; release(); return; }
    if (holding.kind === 'hold' && done >= 1) { send({ t: 'loot', of: holding.of, aim: true }); release(); } return;
  }
  const k = w ? w.kind + (w.of || '') : ''; if (w) okAt = wall; if (w?.kind === 'fuse') { const s = Math.max(0, st().siege.charge.in - (wall - X.stAt)); $('actRing').style.strokeDashoffset = 201 * (1 - s / SIEGE.fuse); if (act?.k === 'fuse') X.txt('actT', t('down_s', Math.ceil(s / 1000))); } if ((act?.k || '') === k || (!w && wall - okAt < 450 && me.alive)) return; act = w && { ...w, k }; b.hidden = !w; if (!w) return; if (w.kind !== 'fuse') $('actRing').style.strokeDashoffset = 201; $('actI').replaceChildren(ico(ICON[w.kind])); X.txt('actT', t(LABEL[w.kind])); $('actN').textContent = w.name || ''; b.dataset.kind = w.kind; b.ariaLabel = `${t(w.kind === 'hold' ? 'hold_take' : LABEL[w.kind])} ${w.name || ''}`;
  if (w.kind === 'hold') tip('loot_aim'); else if (SITE.includes(w.kind)) tip(w.kind);
}
function press(e) {
  e.preventDefault(); if (!act || act.kind === 'fuse') return; grip($('act'), e); if (act.kind === 'take') { sfx.click(); send({ t: 'loot', of: act.of, aim: false }); return; }
  holding = { ...act, at: performance.now() }; lostAt = 0; $('act').classList.add('down'); sfx.click(); if (SITE.includes(act.kind)) send({ t: 'hold', action: act.kind, on: true });
}
function release() { if (!holding) return; const h = holding; holding = null; act = null; $('act').hidden = true; $('act').classList.remove('down'); $('actRing').style.strokeDashoffset = 201; if (SITE.includes(h.kind)) send({ t: 'hold', action: h.kind, on: false }); }
{ const b = $('act'); b.onpointerdown = press; b.onpointerup = b.onpointercancel = release; }

/* Down: the player keeps watching the real scene in grey. Everyone else sees them marked on their own phones, so nothing has to be shown to anyone. */
const RING = 238.8; let isDown = false;
function lower(on) { if (on === isDown) return; isDown = on; document.body.classList.toggle('downed', on); $('hud').classList.toggle('downed', on); $('down').hidden = !on; W.setDown(on); }
function downed(me) {
  const on = !me.alive && isTeams(X.st.mode) && !me.waiting && X.st.phase === 'play', was = isDown; if (on && !was) $('hud').dataset.team = me.team; lower(on); if (!on) return; const left = leftOf(me);
  if (!was) { X.released(); X.txt('downT', t('down')); X.txt('downBy', X.G.by ? t('down_by', X.G.by) : ''); X.txt('downL', ''); const fresh = !X.S.tips.includes('down'); X.txt('downTip', fresh ? t('tip_down', num(MODES[X.st.mode].respawn / 1000)) : ''); if (fresh) { X.S.tips.push('down'); X.save(); } }
  X.txt('downN', num(Math.ceil(left / 1000))); $('downRing').style.strokeDashoffset = RING * (1 - left / MODES[X.st.mode].respawn);
}

/* Tell the others which way this camera points and whom it has in its sight. That is how a player of whom only the head and the phone show gets a name. */
let told = '', toldAt = 0, sawAt = 0, eye = null; function signs(me) {
  const wall = performance.now(), to = X.heading(), b = me.alive ? X.target()?.b : null; if (b) { eye = named(b)?.id || '?'; sawAt = wall; } else if (wall - sawAt > 900) eye = null; Who.stand({ id: me.id, to });
  const k = `${to === null ? '' : Math.round(to / 15)}|${eye}`; if (k === told || wall - toldAt < 350) return; told = k; toldAt = wall; send({ t: 'signs', to, eye });
}
export function step() {
  const G = X.G, me = X.mine(); if (!me) return; if (!X.busy()) signs(me); if (!X.busy()) { lookout(true); people(me); } if (!isTeams(X.st.mode)) { if (!X.busy()) action(me); return; } if (G.res) { pips(G); if (me.alive && G.live) tell(G); if (G.live && !G.tipped && X.now - (G.startAt || X.now) > 4000) { G.tipped = true; tip('ammo'); } }
  if (X.busy()) return; siege(me); action(me); downed(me);
}
/** The same fall in a fight against drones. left: ms until the player is back, 0 = standing */
export function squadDown(left) {
  const was = isDown; lower(left > 0); if (!(left > 0)) return; if (!was) { X.released(); $('hud').dataset.team = 1; X.txt('downT', t('down')); X.txt('downBy', ''); X.txt('downL', ''); X.txt('downTip', t('coop_down')); }
  X.txt('downN', num(Math.ceil(left / 1000))); $('downRing').style.strokeDashoffset = RING * (1 - left / MODES.coop.respawn);
}
/** Events that only exist in team battles. Returns true when it was one of them. */
export function event(e) {
  const G = X.G, st = X.st, me = X.mine(); if (e.t === 'confirm' && e.r === 'kill' && G.res) { G.prey = { id: e.of, until: performance.now() + AMMO.killerMs - 400 }; tip('loot'); return false; }
  if (e.t === 'hurt' && e.r === 'kill') { G.by = e.by; return false; }
  if (e.t === 'confirm' && e.r === 'tower') { G.hits++; shook = performance.now() + 120; X.mark(); sfx.hit(); X.points(e.dmg); return true; }
  if (e.t === 'loot') { if (!e.mags) { sfx.deny(); X.msg('', t('mags_full'), 1400); return true; } const M = X.spec(G.main).mag; G.res[G.main] = Math.min(M * AMMO.max, G.res[G.main] + e.mags * M); G.prey = null; sfx.pickup(); buzz(40); X.msg(t('got_ammo', e.mags), t('from_n', e.from), 1600); return true; }
  if (e.t === 'looted') { X.txt('downL', t('looted_by', e.by)); sfx.robbed(); buzz(60); return true; }
  if (e.t === 'respawn') { refill(G); G.by = null; lower(false); if (G.live) { X.msg(t('respawned'), t('fresh_ammo'), 1800); sfx.level(); buzz(80); } return true; }
  if (e.t === 'tower') { const def = me && st.siege && me.team !== st.siege.attackers; if (e.kind === 'exploded') { shook = performance.now() + 900; sfx.boom(); W.shake(near() ? 1 : .4); X.msg(t('exploded'), '', 1800); } else if (e.kind === 'planted') { sfx.boss(); buzz(120); X.msg(t(def ? 'planted_def' : 'planted'), '', 2400); if (def) tip('defuse'); } else if (e.kind === 'defused') { sfx.kill(); X.msg(t('defused'), '', 1800); } else { sfx.tick(); X.msg('', t('tower_low'), 1800); } return true; }
  if (e.t === 'round') { release(); (e.won ? sfx.wave : sfx.lose)(); if (e.next) { G.live = false; G.dry = 0; X.msg(t(e.won ? 'round_won' : 'round_lost'), '', 3200); setTimeout(() => { const s = X.st, m = X.mine(); if (X.G === G && s?.siege && m && s.phase === 'count') X.msg(t(m.team === s.siege.attackers ? 'next_attack' : 'next_defend'), t(m.team === s.siege.attackers ? 'attack_d' : 'defend_d'), 5000); }, 3300); } return true; }
  return false;
}
