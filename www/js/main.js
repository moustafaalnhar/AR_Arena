import * as W from './world.js'; import * as Vis from './vision.js'; import * as Net from './net.js';
import { WEAPONS, PRIMARY, SIDEARM, GADGETS, MODES, HP, SHIELD_MS } from './rules.js'; import { CAMOS } from './guns.js';
const thumb = (id, camo) => W.thumb(id, camo); import { TEXT } from './i18n.js'; import { sfx, unlock, snd, buzz } from './audio.js';
const $ = id => document.getElementById(id), hooks = window.claude, preview = !!hooks || (window.top !== window && !window.Capacitor);
const ICON = { shield: 'M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z', ammo: 'M6 12c0-4 1-6 3-8 2 2 3 4 3 8v12H6zM13 12c0-4 1-6 3-8 2 2 3 4 3 8v12h-6zM20 12c0-4 1-6 3-8 2 2 3 4 3 8v12h-6zM5 27h22', flash: 'M18 2L7 18h8l-2 12 12-17h-8z', medkit: 'M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z', rocket: 'M16 2c6 5 7 12 5 19H11C9 14 10 7 16 2zM11 17l-5 7 6-1M21 17l5 7-6-1M14 25l2 5 2-5' };
const icon = g => `<svg viewBox="0 0 32 32" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${ICON[g]}"/></svg>`;

/* Saved on the phone */
const S = { lang: /^ar/.test(navigator.language) ? 'ar' : 'en', name: '', weapon: 'rifle', gads: ['shield', 'rocket'], camo: 0, best: 0, xp: 0, snd: true, mode: 'last' };
try { const o = JSON.parse(localStorage.shuaa || '{}'); for (const k in S) if (typeof o[k] === typeof S[k]) S[k] = o[k]; } catch { }
if (!PRIMARY.includes(S.weapon)) S.weapon = 'rifle'; S.gads = S.gads.filter(g => GADGETS[g]).slice(0, 2); if (S.gads.length < 2) S.gads = ['shield', 'rocket']; if (!MODES[S.mode]) S.mode = 'last';
const save = () => { try { localStorage.shuaa = JSON.stringify(S); } catch { } };
const t = (k, ...a) => { const v = TEXT[S.lang][k]; return typeof v === 'function' ? v(...a) : v; };
const rankOf = xp => Math.floor(Math.sqrt(xp / 1500)) + 1;

/* Screens */
const SCREENS = ['home', 'gear', 'friends', 'lobby', 'hud', 'over'];
let screen = 'home';
function show(s) { screen = s; SCREENS.forEach(x => $(x).hidden = x !== s); $('title').hidden = !['home', 'gear'].includes(s) || (s === 'gear' && innerHeight > innerWidth); document.body.classList.toggle('menu', s !== 'hud'); W.showBlaster(s === 'hud'); W.showDisplay(s === 'home' || s === 'gear' || s === 'friends'); if (s !== 'hud') { $('scope').hidden = true; } }
function texts() {
  document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('lang').textContent = t('other'); $('mute').textContent = t(S.snd ? 'sndOn' : 'sndOff'); $('pname').placeholder = $('pname').ariaLabel = t('yourname'); $('code').placeholder = $('code').ariaLabel = t('roomcode'); $('code').style.fontSize = '17px';
  const r = rankOf(S.xp), a = (r - 1) ** 2 * 1500, b = r ** 2 * 1500; $('rank').textContent = `${t('rank')} ${r}`; $('xp').style.width = (S.xp - a) / (b - a) * 100 + '%'; $('best').textContent = `${t('best')} ${S.best}`;
  gear(); modes();
}
function gear() {
  const opt = (on, html, fn, dis) => { const b = document.createElement('button'); b.className = 'opt'; b.ariaPressed = on; b.innerHTML = html; b.disabled = !!dis; b.onclick = () => { sfx.swap(); fn(); save(); gear(); }; return b; };
  const w = WEAPONS[S.weapon], pct = v => Math.round(Math.max(6, Math.min(100, v)));
  $('gearT').textContent = `${t(S.weapon)} · ${t(S.weapon + '_d')}`; $('gunName').textContent = $('gearT').textContent;
  $('stats').innerHTML = [['dmg', w.dmg / .75], ['rate', 7500 / w.cd], ['magz', w.mag / .8]].map(([k, v]) => `<span>${t(k)}</span><i><b style="width:${pct(v)}%"></b></i>`).join('');
  $('weapons').replaceChildren(...PRIMARY.map(k => opt(S.weapon === k, `<img src="${thumb(k, S.camo)}" alt="">${t(k)}<small>${t(k + '_d')}</small>`, () => S.weapon = k)));
  $('gads').replaceChildren(...Object.keys(GADGETS).map(g => opt(S.gads.includes(g), `${icon(g)}${t(g)}<small>${t(g + '_d')}</small>`, () => { if (!S.gads.includes(g)) S.gads = [S.gads[1], g]; })));
  const r = rankOf(S.xp); $('camos').replaceChildren(...CAMOS.map((c, i) => opt(S.camo === i, `<span class="sw" style="background:linear-gradient(135deg,${c.c.length > 1 ? c.c.map((x, n) => `${x} ${n * 25}% ${n * 25 + 25}%`).join(',') : c.c[0] + ',' + c.c[0]})"></span>${r < c.rank ? `<small>${t('unlock', c.rank)}</small>` : ''}`, () => S.camo = i, r < c.rank)));
  W.display(S.weapon, S.camo);
}
const FFA = ['last', 'dm', 'infect']; let entry = 'ffa';
const modes = () => $('modes').replaceChildren(...FFA.map(m => { const b = document.createElement('button'); b.className = 'opt'; b.ariaPressed = S.mode === m; b.innerHTML = `${t(m)}<small>${t(m + '_d')}</small>`; b.onclick = () => { S.mode = m; save(); modes(); sfx.click(); }; return b; }));

/* Camera and motion */
const cam = { on: false, denied: false, stream: null }; let perms = null, sensorAt = 0, dodgeAt = -9e9, dodgeUsed = -9e9, listening = false;
if (hooks?.use) hooks.use('permissions').then(p => perms = p).catch(() => { });
function listen() {
  if (listening) return; listening = true;
  addEventListener('deviceorientation', e => { if (e.alpha === null || e.beta === null) return; sensorAt = performance.now(); W.orient(e.alpha, e.beta, e.gamma, screen_angle()); });
  addEventListener('devicemotion', e => { const a = e.acceleration; if (a && a.x !== null && Math.hypot(a.x, a.y || 0, a.z || 0) > 4.2) dodgeAt = performance.now(); });
}
const screen_angle = () => window.screen.orientation?.angle ?? window.orientation ?? 0;
async function sensors() {
  unlock();
  const ask = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(E => typeof E?.requestPermission === 'function').map(E => E.requestPermission().catch(() => 0));   // iOS wants this inside the tap itself
  if (perms?.request && !cam.on && !cam.denied) { try { await perms.request(['camera', 'motion']); } catch { } }
  await Promise.all(ask); listen(); await camera();
}
async function camera() {
  if (cam.on && cam.stream?.getVideoTracks()[0]?.readyState === 'live') return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    cam.stream = stream; $('cam').srcObject = stream; $('cam').hidden = false; await $('cam').play(); cam.on = true; cam.denied = false;
  } catch (e) { cam.on = false; cam.denied = true; $('cam').hidden = true; }
  return cam.on;
}
let wake = null; const stayAwake = async on => { try { if (on) wake = await navigator.wakeLock?.request('screen'); else { await wake?.release(); wake = null; } } catch { } };

/* Shared shooting state */
let G = null, now = 0, held = false, zoomed = false, last = performance.now(), msgEnd = 0, room = null, st = null, stAt = 0, aiOn = false, scan = null;
const reset = kind => { const g = { kind, hp: HP, cur: S.weapon, mag: { [S.weapon]: WEAPONS[S.weapon].mag, [SIDEARM]: WEAPONS[SIDEARM].mag }, reloadEnd: 0, readyAt: 0, bloom: 0, shotAt: -9e9, cd: {}, shield: 0, free: 0, hurt: 0, score: 0, shots: 0, hits: 0, kills: 0, wave: 0, combo: 0, comboEnd: 0, rest: 0, queue: [], live: false, paused: false, done: false }; drawGads(); setZoom(false); W.equip(S.weapon, S.camo); $('card').hidden = false; $('cardG').src = thumb(S.weapon, S.camo); $('white').style.opacity = 0; $('feed').replaceChildren(); $('arrows').replaceChildren(); held = false; return g; };
function msg(big, small = '', ms = 1500) { const m = $('msg'); m.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; m.append(s); } msgEnd = now + ms; m.dir = document.documentElement.dir; if (ms > 400) { m.classList.remove('pop'); m.offsetWidth; m.classList.add('pop'); } }
const mark = (c = '#fff') => { $('hm').style.stroke = c; $('hm').classList.add('show'); setTimeout(() => $('hm').classList.remove('show'), 110); };
const zoomOf = () => zoomed ? WEAPONS[G?.cur || S.weapon].zoom : 1;
function setZoom(z) { zoomed = z; const k = zoomOf(); W.setZoom(k); W.setAds(z); $('cam').style.setProperty('--z', k); $('aimB').classList.toggle('down', z); }
function drawGads() { $('gbar').replaceChildren(...S.gads.map(g => { const b = document.createElement('button'); b.className = 'gb'; b.id = 'g_' + g; b.ariaLabel = t(g); b.innerHTML = icon(g) + '<u></u>'; b.onpointerdown = e => { e.preventDefault(); useGadget(g); }; return b; })); }

function reload() { if (!G || G.reloadEnd || G.mag[G.cur] >= WEAPONS[G.cur].mag) return; const ms = WEAPONS[G.cur].reload; G.reloadEnd = now + ms; W.startReload(ms, WEAPONS[G.cur].mag - G.mag[G.cur]); sfx.reload(ms); }
function swap() { if (!G || G.done || G.paused || scan) return; G.cur = G.cur === SIDEARM ? S.weapon : SIDEARM; G.reloadEnd = 0; G.readyAt = now + 380; setZoom(false); W.equip(G.cur, G.cur === SIDEARM ? 0 : S.camo); $('cardG').src = thumb(G.cur, G.cur === SIDEARM ? 0 : S.camo); sfx.swap(); }
const points = n => { const p = $('pts'); p.textContent = '+' + n; p.classList.add('show'); clearTimeout(points.t); points.t = setTimeout(() => p.classList.remove('show'), 500); };
function trigger() {
  if (!G || G.paused || G.done || !G.live || scan || G.reloadEnd || now < G.readyAt) return; const w = WEAPONS[G.cur];
  if (now - G.shotAt < w.cd) return;
  if (G.kind === 'tag' && !mine()?.alive) return;
  if (G.mag[G.cur] <= 0) { sfx.empty(); reload(); return; }
  G.shotAt = now; if (now > G.free) G.mag[G.cur]--; G.shots++; G.bloom = Math.min(1, G.bloom + (w.auto ? .16 : .5)); sfx[G.cur](); buzz(12); W.shake({ shotgun: .42, sniper: .5, lmg: .16, rifle: .13, pistol: .16, smg: .1 }[G.cur]); $('fire').classList.remove('kick'); $('fire').offsetWidth; $('fire').classList.add('kick');
  const heavy = G.cur === 'shotgun' || G.cur === 'sniper';
  if (G.kind === 'solo') { const r = W.shoot(w.dmg, zoomed ? w.spread * .6 : w.spread * (1 + G.bloom * .4), G.cur === 'shotgun' ? 1.2 : 0); W.shot(r?.point, heavy, false, G.mag[G.cur] <= 0); struck(r); }
  else { W.shot(null, heavy, false, G.mag[G.cur] <= 0); tag('hit'); }
  if (G.mag[G.cur] <= 0) setTimeout(() => G && G.mag[G.cur] <= 0 && reload(), 260);
}
function struck(r) {
  if (!r) { G.combo = 0; return; }
  if (r.blocked) { msg('', t('boss'), 900); return; }
  G.hits++; mark(r.crit ? '#ffd23f' : undefined); sfx.hit(); G.score += r.bolts * 25;
  for (const d of r.kills) { G.combo = now < G.comboEnd ? Math.min(5, G.combo + 1) : 1; G.comboEnd = now + 3500; G.kills++; G.score += Math.round(W.KINDS[d.kind].pts * (1 + (G.combo - 1) * .25)); points(Math.round(W.KINDS[d.kind].pts * (1 + (G.combo - 1) * .25))); sfx.boom(); buzz(25); mark('#ff3b28'); hitStop = d.kind === 'boss' ? .16 : .06; W.shake(d.kind === 'scout' ? .25 : d.kind === 'boss' ? 1 : .45); if (G.combo > 1) msg(t('multi', G.combo), '', 900); }
}
function target() {                                                   // who is under the crosshair right now
  const b = Vis.vision.last; if (!b || !b.zone || performance.now() - b.t > Math.min(1000, Math.max(400, Vis.vision.ms * 2.5))) return null;
  const v = $('cam'), size = b.len * b.side / Math.min(v.videoWidth, v.videoHeight); return { b, far: size < .16 };
}
function tag(kind, g) {
  const h = target(); if (!h) return null;
  if (G.cur === 'shotgun' && kind === 'hit' && h.far) return null;
  if (G.kind === 'range') { G.hits++; mark(h.b.zone === 'head' ? '#ffd23f' : undefined); sfx.hit(); G.score += h.b.zone === 'head' ? 150 : h.b.zone === 'torso' ? 100 : 60; return null; }
  const p = Vis.identify(h.b.sig, st.players.filter(p => p.id !== st.me && !p.waiting));
  if (!p) { msg('', t('who'), 1800); return null; }
  if (kind === 'hit') room.send({ t: 'hit', to: p.id, zone: h.b.zone, side: G.cur === SIDEARM }); return p.id;
}
function useGadget(g) {
  if (!G || G.paused || G.done || !G.live || scan || now < (G.cd[g] || 0) || (G.kind === 'tag' && !mine()?.alive)) return;
  let to = null; if ((g === 'rocket' || g === 'flash') && G.kind === 'tag') { to = tag('gadget'); if (!to) { buzz(20); return; } }
  G.cd[g] = now + GADGETS[g].cd; sfx.gadget(); buzz(30);
  if (g === 'ammo') { G.mag[S.weapon] = WEAPONS[S.weapon].mag; G.mag[SIDEARM] = WEAPONS[SIDEARM].mag; G.reloadEnd = 0; G.free = now + 5000; W.equip(G.cur, G.cur === SIDEARM ? 0 : S.camo, true); }
  if (g === 'shield') G.shield = now + SHIELD_MS;
  if (G.kind === 'tag') { room.send({ t: 'gadget', g, to }); if (g === 'rocket') W.shot(null, true, true); return; }
  if (g === 'medkit') G.hp = Math.min(HP, G.hp + 40);
  if (g === 'flash') { W.stunAll(3.5); white(.6); }
  if (g === 'rocket') { sfx.boom(); if (G.kind === 'solo') { const r = W.shoot(160, 4, 4.5); W.shot(r?.point, true, true); struck(r); } }
}
const white = o => { const e = $('white'); e.style.transition = 'none'; e.style.opacity = o; e.offsetWidth; e.style.transition = 'opacity .7s'; e.style.opacity = 0; };

/* Solo: drone waves */
function needCam(again) { results(t('camT'), '', [], t('retry'), () => { cam.denied = false; again(); }); const p = document.createElement('p'); p.textContent = t(preview ? 'camP' : 'camB'); $('ovL').replaceChildren(p); }
async function solo() {
  await sensors(); if (!cam.on) return needCam(solo); W.look.base = null; W.clearField(); G = reset('solo'); G.live = true; show('hud'); stayAwake(true); nextWave();
}
function nextWave() {
  const n = ++G.wave; G.queue = []; const q = (k, c) => { for (let i = 0; i < c; i++) G.queue.push(k); };
  if (n % 5 === 0) { q('boss', 1); q('scout', Math.floor(n / 2.5)); sfx.boss(); msg(t('wave', n), t('boss'), 2600); }
  else { q('scout', Math.min(8, 2 + n)); q('gunner', Math.min(5, Math.floor(n / 2))); q('stomper', Math.min(3, Math.floor(n / 4))); if (n > 5) G.queue.sort(() => Math.random() - .5); sfx.wave(); msg(t('wave', n), n > 1 ? t('cleared') : '', 1800); }
  G.next = now + 1200;
}
function soloStep(dt) {
  if (G.queue.length && now > G.next && W.drones.length < 7) {
    const arc = Math.min(Math.PI, .6 + G.wave * .22), k = G.queue.shift(); W.spawn(k, G.wave, (k === 'boss' ? 0 : (Math.random() * 2 - 1) * arc)); G.next = now + 700;
  }
  W.step(dt, true, b => {
    if (G.done) return;
    if (now < G.shield) { sfx.dodge(); return; }
    if (performance.now() - dodgeAt < 450 && now - dodgeUsed > 1400) { dodgeUsed = now; G.score += 50; sfx.dodge(); msg(t('dodged'), '+50', 700); return; }
    G.hp = Math.max(0, G.hp - b.dmg); G.hurt = 1; G.combo = 0; sfx.hurt(); buzz(90); W.shake(.55); if (!G.hp) soloEnd();
  });
  if (!G.queue.length && !W.drones.length && !G.done) { if (!G.rest) G.rest = now + 1300; else if (now > G.rest) { G.rest = 0; G.hp = Math.min(HP, G.hp + 30); nextWave(); } }
  const th = W.threats(), box = $('arrows'); while (box.children.length < th.length) box.append(document.createElement('i')); while (box.children.length > th.length) box.lastChild.remove();
  th.forEach((a, i) => { box.children[i].style.transform = `rotate(${a.a}rad)`; box.children[i].className = a.hot ? 'hot' : ''; });
}
function soloEnd() {
  G.done = true; sfx.lose(); const best = G.score > S.best; if (best) S.best = G.score; S.xp += Math.round(G.score / 4); save(); held = false;
  setTimeout(() => { if (G?.done && G.kind === 'solo') results(t('over'), best ? t('newbest') : '', [[t('score'), G.score], [t('waves'), G.wave], [t('acc'), Math.round(G.hits / Math.max(1, G.shots) * 100) + '%']], t('again'), solo); }, 900);
}
function results(title, sub, cells, label, fn, rows = []) {
  $('ovT').textContent = title + (sub ? ' · ' + sub : ''); $('ovR').replaceChildren(...cells.map(([k, v]) => { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = v; d.append(b, k); return d; }));
  $('ovL').replaceChildren(...rows); $('ovA').textContent = label; $('ovA').hidden = !label; $('ovA').onclick = () => { sfx.click(); fn(); }; show('over'); setZoom(false);
}
function quit() { room?.leave(); room = null; st = null; scan = null; G = null; aiOn = false; W.clearField(); stayAwake(false); setZoom(false); held = false; W.look.sensor || (W.look.yaw = 0, W.look.pitch = .06, W.applyDrag()); $('arrows').replaceChildren(); texts(); show('home'); }

/* Range and matches share the player detector */
async function startAI() { msg(t('loadingAI'), '', 60000); try { await Vis.load(); msg('', '', 0); if (!aiOn) { aiOn = true; aiLoop(); } return true; } catch (e) { console.warn(e); msg(t('e_ai'), '', 6000); return false; } }
async function aiLoop() { while (aiOn) { if (!cam.on || document.hidden || G?.paused) { await new Promise(r => setTimeout(r, 200)); continue; } try { await Vis.look($('cam'), zoomOf()); } catch (e) { console.warn(e); await new Promise(r => setTimeout(r, 500)); } if (scan) scanStep(); await new Promise(r => setTimeout(r, 25)); } }
async function range() {
  await sensors(); if (!cam.on) return needCam(range); W.clearField(); G = reset('range'); G.live = true; show('hud'); stayAwake(true);
  if (await startAI()) msg(t('rangeTip'), '', 2600);
}

/* Friends */
const mine = () => st?.players.find(p => p.id === st.me);
const netErr = e => { const k = e?.type === 'peer-unavailable' ? 'e_code' : e?.message === 'lost' ? 'e_lost' : 'e_timeout'; if (room || screen === 'lobby') { quit(); friends('joinroom'); } $('netMsg').textContent = t(k); };
async function connect(isHost) {
  const code = $('code').value.trim().toUpperCase(); S.name = $('pname').value.trim() || S.name || 'Player ' + Math.ceil(Math.random() * 99); save();
  if (!isHost && code.length !== 4) { $('code').focus(); return; }
  $('bHost').disabled = $('bJoin').disabled = true; $('netMsg').textContent = t('connecting');
  try {
    await sensors(); if (!cam.on) { $('netMsg').textContent = t('e_cam'); return; }
    const o = { code, name: S.name, weapon: S.weapon, mode: S.mode, onState, onEvent, onError: netErr };
    room = await (isHost ? Net.host(o) : Net.join(o)); $('netMsg').textContent = ''; stayAwake(true); startAI(); lobby();
  } catch (e) { console.warn(e); room = null; netErr(e); } finally { $('bHost').disabled = $('bJoin').disabled = false; }
}
function onState(s) {
  const was = st?.phase; st = s; stAt = performance.now(); if (!room) return;
  if (s.phase === 'lobby') { if (screen !== 'lobby' && !scan) { G = null; show('lobby'); } lobby(); }
  if (s.phase !== 'lobby' && !G && mine()?.waiting) { if (screen !== 'lobby') show('lobby'); lobby(); }
  if (s.phase === 'count' && was !== 'count') { scan = null; W.clearField(); G = reset('tag'); show('hud'); const m = mine(); msg(t(s.mode), s.mode === 'infect' ? t(m.infected ? 'youInf' : 'runInf') : s.mode === 'team' ? t(m.team ? 'teal' : 'red') : '', 1900); }
  if (!G) return;
  if (s.phase === 'play' && !G.live) { G.live = true; msg(t('go'), '', 900); sfx.wave(); }
  if (s.phase === 'over' && was !== 'over') matchOver();
  const m = mine(); if (m && G.kind === 'tag') { if (m.alive && G.dead) { for (const k in G.mag) G.mag[k] = WEAPONS[k].mag; G.reloadEnd = 0; sfx.gadget(); } G.dead = !m.alive; G.hp = m.hp; G.shield = now + m.shieldIn; }
}
function onEvent(e) {
  if (!G) return;
  if (e.t === 'confirm') { if (e.r === 'shield') { msg('', t('blocked'), 700); return; } G.hits++; mark(e.zone === 'head' ? '#ffd23f' : undefined); if (e.r === 'kill') { G.kills++; sfx.kill(); buzz(60); msg('✓ ' + e.to, e.zone === 'head' ? t('head') : '', 1200); } else sfx.hit(); }
  if (e.t === 'hurt') { if (e.r === 'shield') { sfx.dodge(); return; } G.hurt = 1; W.shake(.55); sfx.hurt(); buzz(e.r === 'kill' ? 400 : 110); }
  if (e.t === 'flashed') { const w = $('white'); w.style.transition = 'none'; w.style.opacity = .96; setTimeout(() => { w.style.transition = 'opacity 1s'; w.style.opacity = 0; }, 1700); buzz(200); }
}
const hueCol = s => { if (!s) return 'transparent'; s = s.slice(0, 16); const i = s.indexOf(Math.max(...s)); return i < 12 ? `hsl(${i * 30} 80% 50%)` : ['#161616', '#666', '#b5b5b5', '#fff'][i - 12]; };
let lobKey = '';
function lobby() {
  if (!st || !room) return; const key = JSON.stringify([S.lang, st.mode, st.phase, st.canStart, st.code, st.players.map(p => [p.id, p.name, p.team, p.sig])]); if (key === lobKey && screen === 'lobby') return; lobKey = key;   // redraw only on change, so taps and scrolling are not lost
  const many = st.players.length > 2, R = MODES[st.mode];
  $('bigCode').textContent = st.code; $('lobMode').textContent = `${t('count', st.players.length)} · ${t(st.mode)} · ${t(st.mode + '_d')}`;
  $('plist').replaceChildren(...st.players.map(p => {
    const r = document.createElement('div'); r.className = 'pl'; const sw = document.createElement('span'); sw.className = 'sw'; sw.style.background = hueCol(p.sig); const n = document.createElement('span'); n.className = 'nm'; n.textContent = p.name; r.append(sw, n);
    const btn = (txt, f, dis) => { const b = document.createElement('button'); b.className = 'chip'; b.textContent = txt; b.disabled = !!dis; b.onclick = () => { sfx.click(); f(); }; r.append(b); };
    if (R.teams) btn(t(p.team ? 'teal' : 'red'), () => room.send({ t: 'team', team: p.team ? 0 : 1 }), p.id !== st.me);
    if (many && p.id !== st.me) btn(t(p.sig ? 'rescan' : 'scan'), () => { scan = { id: p.id, name: p.name, n: 0 }; G = reset('scan'); show('hud'); msg(t('scanAim', p.name), '', 60000); }); return r;
  }));
  let note = ''; if (st.players.length < R.min) note = t('need', R.min); else if (R.teams && !st.canStart) note = t('needTeams'); else if (many && st.players.some(p => !p.sig)) note = t('scanWhy');
  else { outer: for (const a of st.players) for (const b of st.players) if (many && a.id < b.id && (!R.teams || a.team !== b.team) && Vis.similarity(a.sig, b.sig) > .72) { note = t('alike', a.name, b.name); break outer; } if (!note && !room.isHost) note = t('waitHost'); }
  if (st.phase !== 'lobby') note = t('late');
  $('lobNote').textContent = note; $('bStart').hidden = !room.isHost; $('bStart').disabled = !st.canStart || (many && st.players.some(p => !p.sig));
}
function scanStep() {                                                 // average five good looks at the shirt
  const b = Vis.vision.last; if (!b || b.zone !== 'torso' || !b.sig || b === scan.seen) return; scan.seen = b; (scan.all ||= []).push(b.sig); scan.n++; mark(); sfx.tick();
  if (scan.n >= 5) { room?.send({ t: 'sig', of: scan.id, sig: Vis.average(scan.all) }); scan = null; G = null; sfx.kill(); msg('', '', 0); show('lobby'); }
}
function matchOver() {
  G.done = true; held = false; const w = st.winner, me = mine(), nm = id => st.players.find(p => p.id === id)?.name || '?'; if (!me) return;
  const won = w.kind === 'player' ? w.id === me.id : w.kind === 'team' ? w.team === me.team : w.kind === 'infected' ? me.infected : w.kind === 'survivors' ? !me.infected : false;
  const text = w.kind === 'draw' ? t('draw') : w.kind === 'player' ? (won ? t('win') : t('winner', nm(w.id))) : w.kind === 'team' ? t('teamWin', t(w.team ? 'teal' : 'red')) : t(w.kind + 'W');
  (won ? sfx.wave : sfx.lose)(); S.xp += me.kills * 120 + (won ? 400 : 100); save(); msg(text, '', 1800); const r = room;
  setTimeout(() => { if (room !== r || st?.phase !== 'over') return; results(text, '', [[t('tags'), me.kills], [t('deaths'), me.deaths], [t('acc'), Math.round(G.hits / Math.max(1, G.shots) * 100) + '%']], r.isHost ? t('lobby') : '', () => r.lobby(), st.players.filter(p => !p.waiting).sort((a, b) => b.score - a.score).map(p => { const d = document.createElement('div'); d.className = 'pl'; const a = document.createElement('span'), b = document.createElement('b'); a.className = 'nm'; a.textContent = p.name; b.textContent = p.score; d.append(a, b); return d; })); }, 1800);
}
function tagStep() {
  const el = performance.now() - stAt, m = mine(); if (!m) return;
  if (st.phase === 'count') { const n = Math.ceil((st.startIn - el) / 1000); if (n <= 3 && n > 0 && n !== G.n) { G.n = n; msg(String(n), '', 1000); sfx.tick(); } }
  if (st.phase === 'play' && !m.alive) { const n = Math.ceil((m.respawnIn - el) / 1000); msg(t('out'), m.respawnIn ? t('back_in', Math.max(0, n)) : t('watch'), 300); }
  const s = Math.max(0, Math.ceil((st.endIn - el) / 1000)); G.clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('feed').replaceChildren(...st.log.slice(-3).map(l => { const d = document.createElement('div'); const me = mine()?.name; d.className = l.a === me || l.b === me ? 'me' : ''; d.textContent = `${l.a} ${l.zone === 'head' ? '◎' : '›'} ${l.b}`; return d; }));
}

/* HUD */
const cell = (id, big, small) => { const e = $(id); e.hidden = big === null; if (big === null) return; const k = big + '|' + small; if (e.dataset.k === k) return; e.dataset.k = k; const b = document.createElement('b'), s = document.createElement('small'); b.textContent = big; s.textContent = small; e.replaceChildren(b, s); };
function hud(dt) {
  const w = WEAPONS[G.cur];
  if (G.reloadEnd && now >= G.reloadEnd) { G.reloadEnd = 0; G.mag[G.cur] = w.mag; }
  G.bloom = Math.max(0, G.bloom - dt * 2.6); const gap = 7 + w.spread * 1.8 + G.bloom * 15, q = (id, d) => $(id).setAttribute('d', d); q('lU', `M0-${gap}v-9`); q('lD', `M0 ${gap}v9`); q('lL', `M-${gap} 0h-9`); q('lR', `M${gap} 0h9`);
  const scoped = zoomed && G.cur === 'sniper' && !G.reloadEnd; $('scope').hidden = !scoped; W.hideGun(scoped); $('lines').style.opacity = zoomed ? 0 : 1; $('dotc').style.opacity = zoomed && !scoped ? 0 : 1; $('dotc').setAttribute('fill', scoped ? '#ff3b28' : '#fff');
  G.hurt = Math.max(0, G.hurt - dt * 1.7); $('hurt').style.opacity = Math.max(G.hurt, G.hp < 35 && G.kind !== 'range' ? .45 : 0); $('shieldFx').style.opacity = G.shield > now ? .9 : 0;
  const tg = G.kind !== 'solo' && target(); $('cross').classList.toggle('on', !!tg || (G.kind === 'solo' && W.onTarget(w.spread)));
  const plain = G.kind === 'range' || G.kind === 'scan'; $('vit').hidden = plain; $('hpT').textContent = Math.ceil(G.hp); $('hpBar').style.width = $('hpGhost').style.width = G.hp + '%'; $('vit').classList.toggle('low', G.hp < 35);
  $('ammo').textContent = G.free > now ? '∞' : G.mag[G.cur]; $('ammo').className = G.mag[G.cur] <= w.mag * .25 && G.free < now ? 'lo' : ''; $('magT').textContent = G.reloadEnd ? t('reloading') : t(G.cur); $('relBar').style.width = G.reloadEnd ? (1 - (G.reloadEnd - now) / w.reload) * 100 + '%' : 0;
  const Tm = G.kind === 'tag' && st.mode === 'team'; $('score').dir = 'ltr';
  cell('scA', Tm ? st.teamScore[0] : null, t('red')); cell('scB', Tm ? st.teamScore[1] : null, t('teal'));
  G.shown = Math.abs(G.score - (G.shown || 0)) < 3 ? G.score : Math.round((G.shown || 0) + (G.score - (G.shown || 0)) * Math.min(1, dt * 11));
  if (G.kind === 'solo') cell('scM', G.shown, t('wave', Math.max(1, G.wave))); else if (G.kind === 'range') cell('scM', tg ? t(tg.b.zone) : '–', tg ? String(G.score) : t('rangeNo')); else if (G.kind === 'scan') cell('scM', `${scan?.n || 0}/5`, scan?.name || ''); else cell('scM', G.clock || '', Tm ? `/ ${st.goal}` : `${t('tags')} ${mine()?.score ?? 0}`);
  radar(); S.gads.forEach(g => { const b = $('g_' + g); if (b) b.lastChild.style.height = Math.max(0, ((G.cd[g] || 0) - now) / GADGETS[g].cd * 100) + '%'; });
  $('gbar').hidden = $('fire').hidden = $('aimB').hidden = $('rel').hidden = $('card').hidden = G.kind === 'scan'; if (now > msgEnd && $('msg').textContent) $('msg').textContent = '';
}
function radar() {
  const on = G.kind === 'solo'; $('radar').hidden = !on; if (!on) return; const c = $('radar').getContext('2d'), P = Math.PI; c.clearRect(0, 0, 208, 208); c.save(); c.translate(104, 104);
  c.fillStyle = '#0d0f10b8'; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.fill(); c.strokeStyle = '#ffffff30'; c.lineWidth = 2; for (const r of [34, 67, 100]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  c.fillStyle = '#ffffff24'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 100, -P / 2 - .5, -P / 2 + .5); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.fill();
  c.fillStyle = '#ff3b28'; for (const b of W.blips()) { const r = Math.min(92, b.d * 5.6); c.beginPath(); c.arc(Math.sin(b.a) * r, -Math.cos(b.a) * r, b.big ? 11 : 7, 0, 7); c.fill(); } c.restore();
}
function pause(on) { if (!G || G.done || G.kind === 'tag' || G.paused === on) return; G.paused = on; held = false; if (on) results(t('paused'), '', [], t('resume'), () => { show('hud'); pause(false); }); }
$('pause').onclick = () => { sfx.click(); if (scan) { scan = null; G = null; msgEnd = 0; show('lobby'); } else if (G?.kind === 'range') quit(); else if (G?.kind === 'tag') { if (G.leave > now) quit(); else { G.leave = now + 2500; msg(t('leave') + '?', '', 2400); } } else pause(true); };

/* Loop */
let lightAt = 0, hitStop = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000); last = ts; if (screen === 'hud') W.adapt(dt); if (!G?.paused) now += dt * 1000; if (cam.on && ts - lightAt > 500) { lightAt = ts; W.matchLight($('cam')); }
  if (hitStop > 0) { hitStop -= dt; tickFrame(dt * .06); } else tickFrame(dt);                 // a few hundredths of a second of near-freeze sells the kill
  W.shakeStep(dt, [$('cam'), $('gl')]); W.render(); requestAnimationFrame(frame);
}
function tickFrame(dt) {
  if (!G) { if (screen !== 'hud') W.step(dt, false, () => { }); return; }
  if (G.paused) return;
  if (held && WEAPONS[G.cur].auto) trigger();
  if (G.kind === 'solo') soloStep(dt); else { W.step(dt, false, () => { }); if (G.kind === 'tag') tagStep(); }
  if (screen === 'hud') hud(dt);
}
/* Controls */
const on = (id, f) => $(id).onclick = () => { unlock(); sfx.click(); f(); };
on('bSolo', solo); on('bRange', range); on('bGear', () => show('gear')); on('gearDone', () => show('home'));
function friends(kind) { entry = kind; if (kind === 'team') S.mode = 'team'; else if (S.mode === 'team') S.mode = 'last'; modes(); $('frT').textContent = t(kind); $('hostPart').hidden = kind === 'joinroom'; $('modes').hidden = $('modeLab').hidden = kind === 'team'; $('noNet').hidden = !preview; $('netForm').hidden = preview; $('pname').value = S.name; $('netMsg').textContent = ''; show('friends'); }
on('bFfa', () => friends('ffa')); on('bTeams', () => friends('team')); on('bJoinRoom', () => friends('joinroom')); on('frBack', () => show('home'));
on('bHost', () => connect(true)); on('bJoin', () => connect(false)); on('bStart', () => room?.start()); on('bLeave', quit); on('ovB', quit);
on('lang', () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; save(); texts(); }); on('mute', () => { S.snd = snd.on = !S.snd; save(); texts(); });
on('share', async () => { const web = /^https/.test(location.protocol) && location.hostname !== 'localhost', txt = `${t('name')} · ${t('roomcode')}: ${st.code}` + (web ? `\n${location.origin}${location.pathname}?join=${st.code}` : ''); try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); $('share').textContent = t('copied'); setTimeout(() => $('share').textContent = t('share'), 1200); } } catch { } });
for (const id of ['fire']) { const f = $(id); let px = 0, py = 0;
  f.onpointerdown = e => { e.preventDefault(); f.setPointerCapture?.(e.pointerId); held = true; px = e.clientX; py = e.clientY; f.classList.add('down'); trigger(); };
  f.onpointerup = f.onpointercancel = () => { held = false; f.classList.remove('down'); }; f.onpointermove = e => { if (held) { W.drag(px - e.clientX, py - e.clientY); px = e.clientX; py = e.clientY; } }; }
$('rel').onpointerdown = e => { e.preventDefault(); reload(); }; $('card').onclick = swap;
{ const a = $('aimB'); let t0 = 0, px = 0, py = 0, was = false;          // left thumb: tap to toggle, hold to aim only while held
  a.onpointerdown = e => { e.preventDefault(); a.setPointerCapture?.(e.pointerId); t0 = e.timeStamp || 1; px = e.clientX; py = e.clientY; was = zoomed; if (!zoomed) setZoom(true); };
  a.onpointerup = a.onpointercancel = e => { if (t0 && (was || e.timeStamp - t0 > 280)) setZoom(false); t0 = 0; };
  a.onpointermove = e => { if (t0) { W.drag(px - e.clientX, py - e.clientY); px = e.clientX; py = e.clientY; } }; }
let dp = null; addEventListener('pointerdown', e => { if (screen === 'hud' && !e.target.closest('button')) dp = { id: e.pointerId, x: e.clientX, y: e.clientY }; }); addEventListener('pointermove', e => { if (dp?.id !== e.pointerId) return; W.drag(e.clientX - dp.x, e.clientY - dp.y); dp.x = e.clientX; dp.y = e.clientY; }); addEventListener('pointerup', e => { if (dp?.id === e.pointerId) dp = null; });
addEventListener('keydown', e => { if (e.code === 'Space' && screen === 'hud' && !e.repeat) { e.preventDefault(); held = true; trigger(); } if (e.code === 'KeyZ' && screen === 'hud') setZoom(!zoomed); if (e.code === 'KeyR' && screen === 'hud') reload(); if (e.code === 'KeyQ' && screen === 'hud') swap(); }); addEventListener('keyup', e => { if (e.code === 'Space') held = false; });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', async () => { if (document.hidden) pause(true); else if (cam.stream) { await camera(); if (G) stayAwake(true); } });

snd.on = S.snd; W.initRenderer($('gl')); if (!CAMOS[S.camo] || rankOf(S.xp) < CAMOS[S.camo].rank) S.camo = 0; W.equip(S.weapon, S.camo, true); W.applyDrag(); texts(); show('home');
const j = new URLSearchParams(location.search).get('join'); if (j && !preview) { friends('joinroom'); $('code').value = j.slice(0, 4).toUpperCase(); }
requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:' && !preview && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => { });
window.__shuaa = { W, Vis, S, get G() { return G; }, get st() { return st; }, get room() { return room; }, get now() { return now; }, tickFrame(dt) { now += dt * 1000; tickFrame(dt); }, trigger, show, cam, swap, reload, setZoom };
