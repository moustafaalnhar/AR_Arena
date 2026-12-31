import * as W from './world.js'; import * as Vis from './vision.js'; import * as Net from './net.js'; import { clips as film } from './clips.js';
import * as E from './economy.js'; import { openAccount } from './account.js'; import { unscanned as unscannedIn, SIDEARM, PRIMARY, WEAPONS, GADGETS, MODES, HP, SHIELD_MS, SQUAD } from './rules.js'; import { POWERS, ICONS } from './drones.js'; import { PERKS, LEVELS, HELP, deal, boosted, pace } from './perks.js'; import * as Train from './ui-train.js'; import * as Tour from './ui-tour.js'; import * as Health from './health.js'; Health.listen();
import * as Sign from './ui-sign.js'; import { U, el, btn, grip, ico, fill, medal, stage, stageTrooper, toast, dismiss, ask } from './ui-core.js'; import { openArmory, armory, openStore, store, setGadIcon } from './ui-shop.js'; import { playerBar, career, openCareer, rewards, stopRewards, skipRewards } from './ui-career.js';
import { t, num, setLang, detect, rtl, tag as langTag, LANGS } from './i18n.js'; import * as Battle from './ui-battle.js'; import * as Voice from './ui-voice.js'; import * as Tips from './ui-tips.js'; import * as Room from './ui-room.js'; import * as Ping from './ui-ping.js'; import * as Clips from './ui-clips.js'; import * as Account from './ui-account.js'; import * as Social from './ui-social.js'; import { sfx, haptics, setVolume, music, unlock, snd, buzz } from './audio.js';
const $ = id => document.getElementById(id), hooks = window.claude, preview = !!hooks || (window.top !== window && !window.Capacitor);
const ICON = { shield: 'M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z', ammo: 'M6 12c0-4 1-6 3-8 2 2 3 4 3 8v12H6zM13 12c0-4 1-6 3-8 2 2 3 4 3 8v12h-6zM20 12c0-4 1-6 3-8 2 2 3 4 3 8v12h-6zM5 27h22', flash: 'M18 2L7 18h8l-2 12 12-17h-8z', medkit: 'M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8z', rocket: 'M16 2c6 5 7 12 5 19H11C9 14 10 7 16 2zM11 17l-5 7 6-1M21 17l5 7-6-1M14 25l2 5 2-5' };
const icon = g => `<svg viewBox="0 0 32 32" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="${ICON[g]}"/></svg>`;

const holiday = E.holidayOn(E.dayOf(Date.now() + 108e5));               // hats, snow and carols, 15 December to 7 January; Baghdad time

/* Saved on the phone */
const S = { lang: '', name: '', gads: ['shield', 'rocket'], snd: true, music: true, mode: 'dm', battle: 'coop', tips: [], clips: false, trained: false, diff: 'normal', help: 'normal', toured: [], vib: true, lefty: false, hints: true, cam: false, near: true, met: false, nagAt: 0, nagN: 0, vol: '60%', gfx: 'auto', q2: 1 };
try { const o = JSON.parse(localStorage.shuaa || '{}'); for (const k in S) if (typeof o[k] === typeof S[k]) S[k] = o[k]; } catch { }
S.toured = Array.isArray(S.toured) ? S.toured.filter(x => typeof x === 'string') : []; S.gads = S.gads.filter(g => GADGETS[g]).slice(0, 2); if (S.gads.length < 2) S.gads = ['shield', 'rocket']; S.tips = S.tips.filter(x => typeof x === 'string');
const FFA = ['dm', 'infect'], TEAMS = ['coop', 'tdm', 'siege']; if (!FFA.includes(S.mode)) S.mode = 'dm'; if (!TEAMS.includes(S.battle)) S.battle = 'coop'; if (!LANGS.some(l => l.id === S.lang)) S.lang = detect();
if (!LEVELS[S.diff]) S.diff = 'normal'; if (!HELP[S.help]) S.help = 'normal';
const save = () => { try { localStorage.shuaa = JSON.stringify(S); } catch { } };

/* The player's account: what they own, wear and have upgraded. Until it has opened, a new player's profile stands in. */
let acct = { profile: E.newProfile(), online: false, finishMatch: async () => ({ ok: false, code: 'offline' }), buy: async () => ({ ok: false, code: 'offline' }), equip: async () => ({ ok: false, code: 'offline' }), store: { available: false, reason: 'offline', products: async () => [], purchase: async () => ({ ok: false, code: 'unavailable' }), restore: async () => ({ ok: false, count: 0 }) } };
const primary = () => E.settle(acct.profile, Date.now()).eq.weapon, skinOf = k => E.skinOf(acct.profile, k), thumb = k => W.thumb(k, skinOf(k));
Object.assign(U, { t, W, S, save, store: () => openStore(), redraw: () => draw(), go: s => show(s), awake: on => stayAwake(on || !!G || !!room) }); Object.defineProperty(U, 'acct', { get: () => acct }); setGadIcon(icon);
let due = false, booted = false, begun = false, told = false; const ready = openAccount({ onChange: () => refresh() }).then(a => { acct = a; refresh(); }).catch(e => console.warn('account', e));
function refresh() { if (due || !booted) return; due = true; queueMicrotask(() => { due = false; if (acct.moved && !told) toast(t('acc_moved'), true); told = !!acct.moved; if (screen !== 'hud') draw(); }); }   // one redraw however many changes arrive together

/* Screens */
const SCREENS = ['home', 'gear', 'store', 'career', 'friends', 'lobby', 'marker', 'account', 'social', 'hud', 'over'];
let screen = 'home', earned = false;                     // earned: the results screen is showing rewards, not the pause menu
function show(s) {
  if (s !== screen) Tour.stop(); if (screen === 'over' && s !== 'over') { stopRewards(); earned = false; } dismiss(); screen = s; music.scene(s === 'hud' ? 'match' : 'menu'); const c = document.body.classList, page = ['store', 'career', 'marker', 'account', 'social'].includes(s); SCREENS.forEach(x => $(x).hidden = x !== s);
  $('title').hidden = $('me').hidden = $('gunTag').hidden = $('heroPad').hidden = s !== 'home'; $('bar').hidden = s !== 'gear' && !page; $('gunName').hidden = s !== 'gear'; c.toggle('lobby', s === 'home' || s === 'friends'); c.toggle('side', s === 'friends'); if (s === 'home') peek(); c.toggle('menu', s !== 'hud'); c.toggle('ar', s === 'gear'); c.toggle('pg', page); c.toggle('solo', G?.kind === 'solo');
  W.showBlaster(s === 'hud'); W.showDisplay(['home', 'gear', 'friends'].includes(s) || (s === 'over' && earned)); if (s !== 'hud') { $('scope').hidden = true; } draw();
}
/* The tour: the main screen once for somebody new, and the room once for everybody */
const mayTour = id => S.hints && S.met && !S.toured.includes(id) && !preview && !Tour.running() && $('dlg').hidden && (!navigator.webdriver || window.SHUAA_TOUR), toured = id => { if (!S.toured.includes(id)) { S.toured.push(id); save(); } };
function tourHome(again) {
  if (screen !== 'home' || (!again && (S.trained || !mayTour('home')))) return; toured('home');
  Tour.run([['#bSolo', 'to_solo'], ['#bFfa', 'to_ffa'], ['#bTeams', 'to_teams'], ['#bJoinRoom', 'to_join'], ['#bGear', 'to_gear'], ['#meLp', 'to_lp'], ['#bTrain', 'to_train']].map(([at, k]) => ({ at, text: t(k) })), { last: t('train'), end: all => all && train() });
}
function tourRoom() {
  if (screen !== 'lobby' || !st || !mayTour('room')) return; toured('room'); const R = MODES[st.mode];
  Tour.run([['#bigCode', t('to_code')], R.teams && ['#plist', t('to_side', t('join'))], !R.squad && ['#plist', t('to_scan', t('scan'))], room.isHost ? ['#bStart', t('to_start')] : ['#lobNote', t('to_wait')]].filter(Boolean).map(([at, text]) => ({ at, text })));
}
function draw() {                                                     // fill the open screen from the profile
  if (screen === 'home' && !S.trained && mayTour('home')) setTimeout(tourHome, 900);
  playerBar(); if (holiday && S.met && screen === 'home' && !acct.profile.skins.includes('noel') && !draw.told) { draw.told = 1; setTimeout(() => screen === 'home' && !Tour.running() && toast(t('gift_earn')), 1400); } if (screen === 'home' || screen === 'friends') { stageTrooper(primary(), skinOf(primary())); $('gunTag').replaceChildren(el('b', '', t(primary())), el('span', '', t(primary() + '_d'))); }
  if (screen === 'gear') { $('barT').textContent = t('armory'); armory(); } if (screen === 'store') { $('barT').textContent = t('store'); store(); } if (screen === 'career') { $('barT').textContent = t('career'); career(); } if (screen === 'marker') { $('barT').textContent = t('marker'); Room.marker($('markIn')); } if (screen === 'account') { $('barT').textContent = t('account'); Account.draw(); } if (screen === 'social') { $('barT').textContent = t('social'); Social.draw(); } $('barLp').hidden = ['marker', 'account', 'social'].includes(screen); $('bSocial').hidden = !acct.social?.available; Sign.draw(); if (screen === 'home' && begun) Sign.meet();
}
function texts() {
  document.documentElement.lang = langTag(); document.documentElement.dir = rtl() ? 'rtl' : 'ltr'; document.documentElement.dataset.l = S.lang;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
  $('lang').replaceChildren(ico('globe'), el('span', '', LANGS.find(l => l.id === S.lang).name.replace(/ \(.*/, ''))); $('lang').ariaLabel = t('language'); $('mute').replaceChildren(ico('gear'), el('span', '', t('settings'))); $('mute').ariaLabel = $('mute').title = t('settings'); $('gearDone').replaceChildren(ico('back')); $('gearDone').ariaLabel = t('back'); $('pname').placeholder = $('pname').ariaLabel = t('yourname'); $('code').placeholder = $('code').ariaLabel = t('roomcode'); $('code').style.fontSize = '17px';
  modes(); lobKey = ''; if (room) lobby(); draw();
}
async function pickLang(id) { if (await setLang(id)) { S.lang = id; save(); texts(); } else toast(t('e_timeout'), true); }
let entry = 'ffa'; const chosen = () => entry === 'teams' ? S.battle : S.mode;
const modes = () => { const team = entry === 'teams', set = m => { S[team ? 'battle' : 'mode'] = m; save(); modes(); sfx.click(); }; $('modes').classList.toggle('two', !team); $('modes').replaceChildren(...(team ? TEAMS : FFA).map(m => { const b = btn('opt', m, () => set(m), t(m), el('small', '', t(m + '_d'))); b.ariaPressed = chosen() === m; return b; })); $('modeLab').textContent = t(team ? 'battle' : 'mode'); $('bMarker').hidden = !(team && S.battle === 'siege'); };

/* Camera and motion */
const cam = { on: false, denied: false, stream: null }; let perms = null, sensorAt = 0, dodgeAt = -9e9, dodgeUsed = -9e9, listening = false;
if (hooks?.use) hooks.use('permissions').then(p => perms = p).catch(() => { });
function listen() {
  if (listening) return; listening = true;
  const turn = e => { if (e.alpha === null || e.beta === null) return; sensorAt = performance.now(); W.orient(e.alpha, e.beta, e.gamma, screen_angle(), e.timeStamp || performance.now()); };
  addEventListener('deviceorientation', turn); setTimeout(() => { if (!sensorAt) addEventListener('deviceorientationabsolute', turn); }, 1500);          // some phones only send the second kind
  addEventListener('devicemotion', e => { const a = e.acceleration; if (a && a.x !== null && Math.hypot(a.x, a.y || 0, a.z || 0) > 4.2) dodgeAt = performance.now(); });
}
/* Which way the camera points, in degrees from north. Only phones that know north tell it; the others are simply not used for this. */
let north = null; addEventListener('deviceorientationabsolute', e => { if (e.alpha === null || e.beta === null || !listening) return; const r = Math.PI / 180, a = e.alpha * r, b = e.beta * r, g = e.gamma * r, x = -(Math.cos(a) * Math.sin(g) + Math.cos(g) * Math.sin(a) * Math.sin(b)), y = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.cos(g) * Math.sin(b)); if (Math.hypot(x, y) < .35) return; north = { d: (Math.atan2(x, y) / r + 360) % 360, t: performance.now() }; });
const heading = () => north && performance.now() - north.t < 1500 ? north.d : null;
const screen_angle = () => window.screen.orientation?.angle ?? window.orientation ?? 0;
/* The lobby floats in the real place too, once the player has allowed the camera in an earlier match. It never asks by itself, so Safari, which would ask every time, keeps the skyline. */
async function peek() { if (!S.cam || cam.on || cam.denied || ('standalone' in navigator && !window.Capacitor?.isNativePlatform?.())) return; listen(); await camera(); }
async function sensors() {
  unlock();
  const ask = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(E => typeof E?.requestPermission === 'function').map(E => E.requestPermission().catch(() => 0));   // iOS wants this inside the tap itself
  if (perms?.request && !cam.on && !cam.denied) { try { await perms.request(['camera', 'motion']); } catch { } }
  await Promise.all(ask); listen(); await camera();
}
/* How old the shown picture is, where the browser tells */
function watchLag(v, stream) { if (!v.requestVideoFrameCallback) return; const f = (at, m) => { if (cam.stream !== stream) return; if (m.captureTime) W.setLag(m.expectedDisplayTime - m.captureTime); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
/* A tower marker far away needs a sharper picture than drones do */
const sharp = on => cam.stream?.getVideoTracks()[0]?.applyConstraints({ width: { ideal: on ? 1920 : 1280 }, height: { ideal: on ? 1080 : 720 } }).catch(() => { });
async function camera() {
  if (cam.on && cam.stream?.getVideoTracks()[0]?.readyState === 'live') return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    cam.stream = stream; $('cam').srcObject = stream; $('cam').hidden = false; await $('cam').play(); cam.on = true; cam.denied = false; document.body.classList.add('seen'); if (!S.cam) { S.cam = true; save(); } const v = $('cam'), size = () => W.setLens(v.videoWidth, v.videoHeight); size(); v.onresize = size; watchLag(v, stream);
  } catch (e) { cam.on = false; cam.denied = true; document.body.classList.remove('seen'); $('cam').hidden = true; }
  return cam.on;
}
let wake = null; const stayAwake = async on => { try { if (on) wake = await navigator.wakeLock?.request('screen'); else { await wake?.release(); wake = null; } } catch { } };

/* Shared shooting state */
let G = null, now = 0, held = false, zoomed = false, last = performance.now(), msgEnd = 0, room = null, st = null, stAt = 0, aiOn = false, scan = null;
// The local player's weapon numbers, upgrades included. Kept for the length of a match.
const spec = k => G ? G.spec[k] ||= boosted(E.tuned(acct.profile, k), G.perk || {}) : E.tuned(acct.profile, k);
const arm = (k, quick) => { W.equip(k, skinOf(k), quick); W.setRecoil(spec(k).recoil); };
const reset = kind => { const main = primary(), g = { kind, hp: HP, res: null, cur: main, main, spec: {}, mag: { [main]: E.tuned(acct.profile, main).mag, [SIDEARM]: E.tuned(acct.profile, SIDEARM).mag }, heads: 0, bosses: 0, used: 0, t0: now, sent: false, reloadEnd: 0, readyAt: 0, bloom: 0, shotAt: -9e9, cd: {}, shield: 0, free: 0, hurt: 0, score: 0, shots: 0, hits: 0, kills: 0, wave: 0, combo: 0, comboEnd: 0, rest: 0, queue: [], tier: 1, heat: 0, threat: 1, met: { scout: 1 }, loan: null, slow: 0, perk: {}, pick: null, hero: 0, ward: 0, wardAt: 0, tend: 0, lv: LEVELS[S.diff], allyMax: 1, live: false, paused: false, done: false }; drawGads(); setZoom(false); G = null; arm(main); $('card').hidden = false; $('cardG').src = thumb(main); $('white').style.opacity = 0; $('feed').replaceChildren(); $('arrows').replaceChildren(); held = false; return g; };
const still = matchMedia('(prefers-reduced-motion:reduce)');
function msg(big, small = '', ms = 1500) { const m = $('msg'); m.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; m.append(s); } msgEnd = now + ms; m.dir = document.documentElement.dir; if (ms > 400 && !still.matches) m.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,1.5,.4,1)' }); }
const mark = (c = '#fff') => { $('hm').style.stroke = c; $('hm').classList.add('show'); setTimeout(() => $('hm').classList.remove('show'), 110); };
const zoomOf = () => zoomed ? spec(G?.cur || primary()).zoom : 1;
function setZoom(z) { zoomed = z; const k = zoomOf(); W.setZoom(k); W.setAds(z); $('cam').style.setProperty('--z', k); $('aimB').classList.toggle('down', z); }
let gadBtns = {}; function drawGads() { gadBtns = {}; $('gbar').replaceChildren(...S.gads.map(g => { const b = document.createElement('button'); b.className = 'gb'; b.id = 'g_' + g; gadBtns[g] = b; b.ariaLabel = t(g); b.innerHTML = icon(g) + '<u></u>'; b.onpointerdown = e => { e.preventDefault(); useGadget(g); }; return b; })); }

function reload() { if (G?.loan && G.cur === G.loan.id && !G.reloadEnd) { if (G.loan.mags < 1) { if (G.mag[G.cur] <= 0) endLoan(); return; } if (G.mag[G.cur] < spec(G.cur).mag) G.loan.mags--; }
  if (!G || G.reloadEnd || G.mag[G.cur] >= spec(G.cur).mag || !Battle.canReload(G)) return; G.bn = 0; const ms = spec(G.cur).reload; G.reloadEnd = now + ms; W.startReload(ms, spec(G.cur).mag - G.mag[G.cur]); spec(G.cur).close ? sfx.blade() : sfx.reload(ms); }
// What the player can hold right now: a weapon on loan, their own, and the pistol
const rack = () => [...new Set([G.loan?.id, G.main, SIDEARM].filter(Boolean))];
function hold(k) { G.cur = k; G.bn = G.rest = 0; G.reloadEnd = 0; G.readyAt = now + 380; setZoom(false); arm(k); $('cardG').src = thumb(k); sfx.swap(); }
function swap() { if (!G || G.done || G.paused || scan) return; const l = rack(); if (l.length < 2) { sfx.empty(); Tips.tip('onegun'); return; } hold(l[(l.indexOf(G.cur) + 1) % l.length]); }
const points = n => { const p = $('pts'); p.textContent = '+' + n; p.classList.add('show'); clearTimeout(points.t); points.t = setTimeout(() => p.classList.remove('show'), 500); };
function trigger() {
  if (!G || G.paused || G.done || !G.live || G.down || scan || G.reloadEnd || now < G.readyAt || now < G.rest) return; const w = spec(G.cur);
  const tier = G.kind === 'solo' ? G.tier - 1 : 0; if (now - G.shotAt < w.cd / (1 + tier * .13)) return;
  if (G.kind === 'tag' && !mine()?.alive) return;
  if (G.mag[G.cur] <= 0) { sfx.empty(); reload(); return; }
  G.shotAt = now; if (now > G.free) G.mag[G.cur]--; G.shots++; G.bloom = Math.min(1, G.bloom + (w.auto ? .16 : .5)); sfx[G.cur](); buzz(12); W.shake({ shotgun: .42, sniper: .5, lmg: .16, rifle: .13, pistol: .16, smg: .1, magnum: .3, dmr: .22, launcher: .5, rail: .55, frost: .05, sandstorm: .22, avalanche: .18, ghost: .28, eclipse: .62, owl: .34, sword: .16, katana: .12 }[G.cur] ?? .12); if (!still.matches) $('fire').animate([{ transform: 'none' }, { transform: 'scale(.93)' }, { transform: 'none' }], 100);
  const heavy = ['shotgun', 'sniper', 'crossbow', 'magnum', 'launcher', 'rail', 'ghost', 'eclipse', 'owl', 'sword', 'katana'].includes(G.cur);
  if (w.burst) { G.bn = (G.bn || 0) + 1; if (G.bn >= w.burst || G.mag[G.cur] <= 0) { G.bn = 0; G.rest = now + w.rest; } }
  if (G.kind === 'solo') { const r = W.shoot(w.dmg * (1 + tier * .3), (zoomed ? w.spread * .6 : w.spread * (1 + G.bloom * .4)) * HELP[S.help], G.cur === 'shotgun' ? 1.2 : G.cur === 'rail' ? -1 : w.close ? 1.6 : G.cur === 'eclipse' ? 1.3 : 0, w.close ? 8 : 0); W.shot(r?.on || r?.point, heavy, false, G.mag[G.cur] <= 0); struck(r); }
  else { const tw = Battle.towerAim(), attack = tw && mine().team === st.siege?.attackers; W.shot(tw ? W.towerPoint?.() : null, heavy, false, G.mag[G.cur] <= 0); if (tag('hit', attack) === null && attack) room.send({ t: 'towerhit', side: G.cur === SIDEARM }); }
  if (G.mag[G.cur] <= 0) setTimeout(() => G && G.mag[G.cur] <= 0 && reload(), 260);
}
function struck(r) {
  if (!r) { G.combo = 0; return; }
  if (r.blocked) { msg('', t('boss'), 900); return; }
  G.hits++; mark(r.crit ? '#ffd23f' : undefined); sfx.hit(); G.score += r.bolts * 25;
  if (G.cur === 'zap' && r.hits && r.point && Math.random() < .5) { const x = W.ricochet(r.point, spec('zap').dmg * .7, true); if (x) downed(x, false, false); }                 // lightning jumps on
  if (G.cur === 'crossbow' && r.hits && r.point) for (const d of W.blast(r.on || r.point, 2.7, 60)) downed(d, false, false);
  if (G.cur === 'launcher' && r.hits && r.point) for (const d of W.blast(r.on || r.point, 3.3, spec('launcher').dmg * .75)) downed(d, false, false); if (G.cur === 'frost') W.chill(r.on2);
  if (r.bolts && Train.running()) Train.step(0, 'bolt'); if (r.guard) sfx.clang(); if (G.perk.ricochet && r.hits && r.point && Math.random() < .5 + G.perk.ricochet * .25) { const x = W.ricochet(r.point, spec(G.cur).dmg * .45 * G.perk.ricochet); if (x) downed(x, false, false); } for (const d of r.kills) downed(d, r.crit);
}
/** A drone is finished, by the player or by a friendly one. Every kill raises the heat, and heat raises the threat. */
const HEAT = [0, 18, 40, 68, 102, 144, 194, 252, 318, 392];
function downed(d, crit, mine = true) {
  G.combo = now < G.comboEnd ? Math.min(5, G.combo + 1) : 1; G.comboEnd = now + 3500; G.kills++; if (G.coop && !d.power) room?.send({ t: 'down', n: 1, boss: !!W.KINDS[d.kind].boss }); if (crit) G.heads++; if (W.KINDS[d.kind].boss) { G.bosses++; G.hero = now + 420; W.setPace(.22); } const pts = Math.round(G.lv.score * W.KINDS[d.kind].pts * (1 + (d.mk - 1) * .25) * (1 + (G.combo - 1) * .25)); G.score += pts; if (mine) points(pts);
  sfx.blast(W.KINDS[d.kind].r); buzz(25); if (mine) { mark('#ff3b28'); if (W.KINDS[d.kind].boss) hitStop = .12; } W.shake(W.KINDS[d.kind].boss ? 1 : d.kind === 'stomper' ? .45 : .14); if (G.combo > 1 && !d.power) msg(t('multi', G.combo), '', 900); if (d.power) { power(d.power, d.o.position.clone()); return; }
  if (G.perk.leech) G.hp = Math.min(HP, G.hp + 3 * G.perk.leech); if (G.perk.boom && mine && Math.random() < .2 * G.perk.boom) { const at = d.o.position.clone(); setTimeout(() => { if (G?.kind === 'solo' && !G.done) for (const x of W.blast(at, 3.4, 70)) downed(x, false, false); }, 70); }
  G.heat += G.lv.heat * ({ stomper: 3, phantom: 2, guardian: 2, boss: 7, carrier: 9 }[d.kind] || 1); const lv = HEAT.filter(x => G.heat >= x).length; if (lv > G.threat) { G.threat = lv; msg(t('threat', lv), t('threat_up'), 2000); sfx.alarm(); }
}
/* Powers: dropped by courier drones */
function power(k, at) {
  G.used++; sfx.power(k === 'emp' ? 'emp' : 'power'); buzz(45); white(.28); let text = t('pw_' + k, 1), small = '';
  if (k === 'heal') G.hp = HP;
  if (k === 'upgrade') { if (G.tier < 5) { G.tier++; text = t('pw_upgrade', G.tier); } else { G.free = now + 10000; text = t('pw_free'); } G.mag[G.cur] = spec(G.cur).mag; G.reloadEnd = 0; arm(G.cur, true); }
  if (k === 'ally') { G.allyMax = 26; W.addAlly(26, 1 + G.threat * .12); }
  if (k === 'loan') { const l = PRIMARY.filter(x => x !== G.main && x !== G.loan?.id), fresh = l.filter(x => !acct.profile.weapons.includes(x)), pool = fresh.length ? fresh : l, id = pool[Math.floor(Math.random() * pool.length)]; G.loan = { id, mags: 2 }; G.mag[id] = spec(id).mag; hold(id); text = t('pw_loan', t(id)); small = t(id + '_d'); }
  if (k === 'emp') W.stunAll(5.5);
  if (k === 'bomb') { W.shake(.9); setTimeout(() => { if (G?.kind === 'solo' && !G.done) for (const d of W.blast(at, 8, 150)) downed(d, false, false); }, 90); }
  if (holiday) sfx.jingle(); if (k === 'shield') G.shield = now + 9000;
  if (k === 'slow') { G.slow = now + 8000; W.setPace(.34); }
  msg(text, small, 1900);
}
function endLoan() { G.loan = null; hold(G.main); msg('', t('loan_end', t(G.main)), 1500); }
/** What is worth most to the player right now comes more often */
function pickPower() { const w = { heal: Math.max(0, (92 - G.hp) / 11), upgrade: G.tier < 5 ? 3 : 1.2, ally: G.wave < HELP_WAVE || W.allies.filter(a => !a.mate).length > 1 ? 0 : 2.6, loan: G.loan ? 0 : 2, emp: 1.4, bomb: 1.6, shield: 1.2, slow: 1.3 }; if (G.last) w[G.last] *= .15; let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) if ((r -= w[k]) <= 0) return G.last = k; return G.last = 'upgrade'; }
/* The row of active powers under the radar */
const chips = new Map(); function drawPowers() {
  const tmp = W.allies.filter(x => !x.mate), a = tmp.reduce((m, x) => Math.max(m, x.left), 0), mt = acct.profile.mate, L = [G.mateOn && mt.role === 'shield' && ['ward', G.ward ? 1 : Math.max(0, 1 - (G.wardAt - now) / wardMs()), ''], G.tier > 1 && ['upgrade', 1, G.tier], G.free > now && ['upgrade2', (G.free - now) / 10000, '∞'], a > 0 && ['ally', a / G.allyMax, tmp.length > 1 ? tmp.length : ''], G.loan && ['loan', 1, G.loan.mags], G.shield > now && ['shield', Math.min(1, (G.shield - now) / 9000), ''], G.slow > now && ['slow', (G.slow - now) / 8000, '']].filter(Boolean), seen = new Set();
  for (const [k, f, n] of L) { seen.add(k); let c = chips.get(k); const id = k === 'ward' ? 'shield' : k.replace('2', ''); if (!c) { c = el('span', 'pw'); c.innerHTML = `<svg viewBox="0 0 32 32" fill="currentColor"><path d="${ICONS[id]}"/></svg><b></b><u></u>`; c.style.color = k === 'ward' ? '#ffd86b' : POWERS[id]; chips.set(k, c); $('pows').append(c); } if (c.n !== n) { c.n = n; c.children[1].textContent = n; } c.lastChild.style.transform = `scaleX(${f.toFixed(3)})`; }
  for (const [k, c] of chips) if (!seen.has(k)) { c.remove(); chips.delete(k); }
  const lo = HEAT[G.threat - 1], hi = HEAT[G.threat]; txt('thT', t('threat', G.threat)); $('thB').style.transform = `scaleX(${hi ? (G.heat - lo) / (hi - lo) : 1})`; $('threat').dataset.hot = G.threat > 6 ? 2 : G.threat > 3 ? 1 : 0;
}
function target() {                                                   // who is under the crosshair right now
  const b = Vis.vision.last; if (!b || performance.now() - b.t > Math.min(1800, Math.max(400, Vis.vision.ms * 2.5))) return null;
  const v = $('cam'), size = b.len * b.side / Math.min(v.videoWidth, v.videoHeight); let zone = b.zone;
  if (b.q) { const z = Battle.toScreen(0, 0).s, S = b.side * z, cx = innerWidth / 2, cy = innerHeight / 2; zone = Vis.classify(b.k.map(p => { const [x, y] = W.carry(cx + (p.x - .5) * S, cy + (p.y - .5) * S, b.q); return { x: (x - cx) / S + .5, y: (y - cy) / S + .5, s: p.s }; }))?.zone || null; }     // the answer is about an older picture: move that body to where it is on the screen now
  return zone ? { b: zone === b.zone ? b : { ...b, zone }, far: size < .16, near: size > .27 } : null;
}
function tag(kind, quiet) {                                            // quiet: no complaint about an unknown shirt when the shot can hit the tower instead
  const h = target(); if (!h) return null;
  if (G.cur === 'shotgun' && kind === 'hit' && h.far) return null;
  if (G.kind === 'range') { G.hits++; mark(h.b.zone === 'head' ? '#ffd23f' : undefined); sfx.hit(); G.score += h.b.zone === 'head' ? 150 : h.b.zone === 'torso' ? 100 : 60; return null; }
  const p = Battle.named(h.b);
  if (!p) { if (!quiet) { msg('', t('who'), 1800); Tips.tip('scan'); } return null; }
  const me = mine(), R = MODES[st.mode]; if (R.teams && p.team === me.team) { if (kind === 'hit' && !quiet) msg('', t('teammate'), 700); return null; } if (R.teams && !p.alive) { if (kind === 'hit' && !quiet) msg('', t('is_down', p.name), 700); return null; }
  if (kind === 'hit') room.send({ t: 'hit', to: p.id, zone: h.b.zone, side: G.cur === SIDEARM, near: h.near }); return p.id;
}
function useGadget(g) {
  if (!G || G.paused || G.done || !G.live || G.down || scan || now < (G.cd[g] || 0) || (G.kind === 'tag' && !mine()?.alive)) return;
  let to = null; if ((g === 'rocket' || g === 'flash') && G.kind === 'tag') { to = tag('gadget'); if (!to) { buzz(20); return; } }
  G.used++; G.cd[g] = now + GADGETS[g].cd * .75 ** (G.perk.cool || 0); sfx.gadget(); buzz(30);
  if (g === 'ammo' && G.res) { Battle.resupply(G); msg(t('got_ammo', 1), '', 1000); }
  else if (g === 'ammo') { G.mag[G.main] = spec(G.main).mag; G.mag[SIDEARM] = spec(SIDEARM).mag; G.reloadEnd = 0; G.free = now + 5000; arm(G.cur, true); }
  if (g === 'shield') G.shield = now + SHIELD_MS;
  if (G.kind === 'tag') { room.send({ t: 'gadget', g, to }); if (g === 'rocket') W.shot(null, true, true); return; }
  if (g === 'medkit') G.hp = Math.min(HP, G.hp + 40);
  if (g === 'flash') { W.stunAll(3.5); white(.6); }
  if (g === 'rocket') { sfx.boom(); if (G.kind === 'solo') { const r = W.shoot(160, 4, 4.5); W.shot(r?.point, true, true); struck(r); } }
}
const white = o => { $('white').animate([{ opacity: o }, { opacity: 0 }], 700); };

/* Solo: drone waves */
function needCam(again) { results(t('camT'), '', [], t('retry'), () => { cam.denied = false; again(); }); const p = document.createElement('p'); p.textContent = t(preview ? 'camP' : 'camB'); $('ovL').replaceChildren(p); }
async function solo() {
  await sensors(); await ready; if (!cam.on) return needCam(solo); W.look.base = null; if (!S.trained) return train(); W.clearField(); G = reset('solo'); G.live = true; Object.assign(W.rules, { crit: 1.5, bolt: 1, hp: G.lv.hp }); W.setMate(null); W.warmup(); show('hud'); stayAwake(true); nextWave(); hideBehind(G); Clips.begin();
}
/* The first minute, once. It pays nothing and costs nothing. */
async function train() {
  await sensors(); await ready; if (!cam.on) return needCam(train); W.look.base = null; W.clearField(); G = reset('solo'); G.live = G.train = G.sent = true; Object.assign(W.rules, { crit: 1.5, bolt: .75, hp: 1 }); show('hud'); stayAwake(true); const g = G;
  Train.start({ G: g, zoomed: () => zoomed, end: skipped => { S.trained = true; save(); if (G !== g) return; if (skipped) return solo(); msg(t('tr_done'), '', 2600); sfx.level(); setTimeout(() => { if (G === g) solo(); }, 2600); } });
}
// Best graphics only, because the detector and the game share one graphics chip: drones pass behind real people once it has loaded. It loads quietly: the run does not wait for it, and a phone that cannot run it plays as before.
async function hideBehind(g) { if (S.gfx !== 'high') return; try { await Vis.loadCrowd($('cam')); } catch (e) { console.warn(e); return; } if (G === g && !g.done) Battle.lookout(true); }
// A wave is bought from a budget: which drones it can afford depends on the wave, and which exist depends on the threat the player has earned.
const mkOf = k => Math.max(1, Math.min(4, 1 + Math.floor((G.threat - W.KINDS[k].from) / 2)));
const wardMs = () => (26 - 2.6 * acct.profile.mate.lv) * 1000;
const CARDS = 3;
/* Cards: one boost after every third wave. The game waits a few seconds, then deals the first one, so nobody is stuck. */
function offerCards() {
  const l = deal(G.perk, acct.profile.mate.lv > 0 && G.wave >= HELP_WAVE - 1); if (!l.length) return G.coop ? null : nextWave(); held = false; setZoom(false); G.pick = { list: l, end: now + 11000 }; $('cardsT').textContent = t('pick'); sfx.open();
  $('cardsL').replaceChildren(...l.map(k => { const b = el('button'), n = G.perk[k] || 0; b.dataset.k = k; b.innerHTML = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"><path d="${PERKS[k].icon}"/></svg><span></span><i></i>`; b.children[1].textContent = t('pk_' + k); b.children[2].textContent = PERKS[k].show + (n ? '  ' + '•'.repeat(n + 1) : ''); b.onclick = () => take(k); return b; })); $('cards').hidden = false;
}
function take(k) {
  if (!G?.pick) return; const cur = G.cur, was = spec(cur).mag; G.pick = null; $('cards').hidden = true; G.perk[k] = (G.perk[k] || 0) + 1; G.spec = {}; sfx.upgrade(); buzz(30); W.rules.crit = 1.5 + .35 * (G.perk.crit || 0); W.rules.bolt = .82 ** (G.perk.calm || 0); const m = W.allies.find(a => a.mate); if (m) m.bond = 1 + .5 * (G.perk.bond || 0); if (k === 'mag') G.mag[cur] += spec(cur).mag - was; W.setRecoil(spec(cur).recoil); if (!G.coop) nextWave();
}
/* The player fights the first waves alone. The companion joins when it gets hard, and only from then on do supply drones bring helpers. */
const HELP_WAVE = 6; function joinMate() { const m = acct.profile.mate; if (G.mateOn || G.train || !m.lv || G.wave < HELP_WAVE) return false; G.mateOn = true; W.setMate({ paint: m.paint, role: m.role, lv: m.lv }); const a = W.allies.find(x => x.mate); if (a) a.bond = 1 + .5 * (G.perk.bond || 0); G.tend = G.wardAt = now + 5000; sfx.power('ally'); return true; }
/* The companion's own work: healing now and then, or holding a shield ready */
function tendMate() {
  const m = acct.profile.mate; if (!G.mateOn) return; const k = 1 + .5 * (G.perk.bond || 0);
  if (m.role === 'heal' && now > G.tend) { G.tend = now + 5000; if (G.hp < HP) { G.hp = Math.min(HP, G.hp + Math.round((1.5 + m.lv) * k)); W.matePulse(); } } if (m.role === 'shield' && !G.ward && now > G.wardAt) { G.ward = 1; W.matePulse(); }
}
function nextWave() {
  const n = ++G.wave, K = W.KINDS, open = ['scout', 'striker', 'gunner', 'guardian', 'phantom', 'stomper'].filter(k => K[k].from <= G.threat), cap = { guardian: 1 + n / 7, stomper: 1 + n / 8, phantom: 1 + n / 7, striker: 2 + n / 4 }, had = {}; G.queue = []; let left = G.coop ? Math.min(34, 13 + n * 2) : pace(n).size; if (!G.coop) W.rules.hp = G.lv.hp * pace(n).hp;
  if (n % 5 === 0) { const ship = n % 10 ? 'boss' : 'carrier'; G.queue.push({ k: ship, mk: Math.min(4, Math.max(1, Math.floor(n / 5) - 1 + Math.floor(G.threat / 4))) }); left *= .45; sfx.boss(); msg(t('wave', n), t(ship), 2600); } else { sfx.wave(); msg(t('wave', n), n > 1 ? t('cleared') : '', 1800); }
  while (left >= 1) { const can = open.filter(k => K[k].cost <= left && (had[k] || 0) < (cap[k] || 99)), w = can.map(k => .55 + K[k].from * .3); let r = Math.random() * w.reduce((a, b) => a + b, 0), k = can.find((_, i) => (r -= w[i]) <= 0) || 'scout'; had[k] = (had[k] || 0) + 1; left -= K[k].cost; G.queue.push({ k }); }
  for (let i = 0, c = n % 2 ? 0 : 1 + (G.perk.luck || 0); i < c; i++) G.queue.splice(1 + Math.floor(Math.random() * G.queue.length), 0, { k: 'courier' });
  if (joinMate()) msg(t('wave', n), t('pw_ally', 1), 2400);
  G.size = G.queue.filter(q => q.k !== 'courier').length; G.next = now + 1200;
}
/* Drones of this wave still to beat; what a mothership launches is extra and does not count */
const soloLeft = () => G.coop ? st.coop.left : Math.min(G.size, G.queue.filter(q => q.k !== 'courier').length + W.drones.reduce((n, d) => n + !d.power, 0));
function soloStep(dt) {
  const foes = W.drones.reduce((n, d) => n + !d.power, 0);
  if (G.queue.length && now > G.next && (G.coop ? !G.down && foes < squadShare() : foes < pace(G.wave).field)) {
    const q = G.queue.shift(), k = q.k, arc = Math.min(Math.PI, .6 + G.wave * .2), side = Math.random() * 2 - 1; G.next = now + (k === 'courier' ? 300 : G.coop ? 550 : pace(G.wave).gap * (.8 + Math.random() * .4));
    if (k === 'courier') { W.spawn(k, G.wave, W.heading() + side * .55, 1, pickPower()); Tips.tip('courier'); }
    else { const big = W.KINDS[k].boss; W.spawn(k, G.wave, big ? 0 : side * arc, q.mk || mkOf(k)); if (!G.met[k] && !big) { G.met[k] = 1; msg('', t('new_d', t('d_' + k)), 2200); if (k === 'striker' || k === 'guardian') Tips.tip(k); } }
  }
  if (G.hero && now > G.hero) { G.hero = 0; W.setPace(G.slow ? .34 : 1); } if (G.slow && now > G.slow) { G.slow = 0; W.setPace(1); } tendMate();
  W.step(dt, true, b => {
    if (b.crash) { sfx.blast(.5); W.shake(.5); } if (G.done || G.down) return;
    if (now < G.shield) { sfx.dodge(); return; } if (G.ward) { G.ward = 0; G.wardAt = now + wardMs(); W.matePulse(); sfx.clang(); return; }
    if (performance.now() - dodgeAt < 450 && now - dodgeUsed > 1400) { dodgeUsed = now; G.score += 50; sfx.dodge(); msg(t('dodged'), '+50', 700); if (G.train) Train.step(0, 'dodge'); return; }
    if (G.train) { G.hurt = .5; sfx.hurt(); Train.step(0, 'strike'); return; }
    const dmg = b.dmg * G.lv.dmg * (G.coop ? Math.min(1, .36 + G.wave * .06) : pace(G.wave).dmg) * .86 ** (G.perk.plate || 0); G.hp = Math.max(0, G.hp - dmg); G.hurt = Math.min(1, .45 + b.dmg / 30); G.combo = 0; sfx.hurt(); buzz(90); W.shake(Math.min(.8, .2 + b.dmg / 30)); if (!G.hp) G.coop ? squadFell() : soloEnd();
  }, a => { sfx.allyShot(a.x); if (a.kill && !G.done) downed(a.kill, false, false); });
  sfx.air(W.sounds()); if (G.train) { Train.step(dt); drawPowers(); arrows(); return; }
  if (G.pick) { $('cardsB').style.transform = `scaleX(${Math.max(0, (G.pick.end - now) / 11000)})`; if (now > G.pick.end) take(G.pick.list[0]); drawPowers(); return; } if (G.coop) { arrows(); drawPowers(); return; }
  if (!G.queue.length && !foes && !G.done) { if (!G.rest) G.rest = now + 1500; else if (now > G.rest) { G.rest = 0; G.hp = Math.min(HP, G.hp + pace(G.wave).heal); G.wave % CARDS ? nextWave() : offerCards(); } } else G.rest = 0;
  arrows(); drawPowers();
}
function arrows() {
  const th = W.threats(), box = $('arrows'); while (box.children.length < th.length) box.append(document.createElement('i')); while (box.children.length > th.length) box.lastChild.remove();
  th.forEach((a, i) => { const c = box.children[i]; c.style.transform = `rotate(${a.a}rad)`; c.className = a.hot ? 'hot' : ''; c.style.setProperty('--c', a.power || ''); });
}
const acc = () => Math.min(100, Math.round(G.hits / Math.max(1, G.shots) * 100)) + '%', soloCells = () => [[t('score'), num(G.score)], [t('waves'), G.wave], [t('acc'), acc()]];
const hush = () => { Train.stop(); $('cards').hidden = true; sfx.air(null); W.setPace(1); chips.forEach(c => c.remove()); chips.clear(); };
function soloEnd() {
  G.done = true; hush(); Battle.lookout(false); sfx.lose(); held = false; const g = G, best = G.score > acct.profile.stats.bestScore, pay = report(true);
  setTimeout(() => { if (G !== g) return; const cells = soloCells(); W.clearField(); results(t('over'), best ? t('newbest') : '', cells, t('again'), solo, [], pay); }, 900);
}
function endRun() {                                                   // leaving a run early still pays for what was done
  const g = G; g.done = true; hush(); Battle.lookout(false); const pay = report(true); if (now - g.t0 < 10000) { quit(); return; } const cells = soloCells(); W.clearField(); results(t('runover'), '', cells, t('again'), solo, [], pay);
}
/** Hands the match to the account, once. Resolves to { before, r } for the rewards, or null when it could not be saved. */
function report(solo, won = false, kills = G.kills) {
  if (!G || G.sent || G.kind === 'range' || G.kind === 'scan') return null; G.sent = true; Clips.finish(); const before = acct.profile;
  const result = { mode: G.coop ? 'coop' : solo ? 'solo' : st?.mode || 'dm', score: solo ? G.score : 0, wave: solo ? G.wave : 0, kills, heads: Math.min(kills, G.heads), bosses: G.bosses, gadgets: G.used, won, seconds: Math.round((now - (G.startAt ?? G.t0)) / 1000) };
  return ready.then(() => acct.finishMatch(result)).then(r => r?.ok ? { before, r } : null).catch(e => { console.warn(e); return null; });
}
function results(title, sub, cells, label, fn, rows = [], pay = null) {
  stopRewards(); earned = !!pay; const solo = G?.kind === 'solo', paused = !!G?.paused; $('over').classList.toggle('rw', earned); $('ovW').replaceChildren(...(pay ? [el('p', 'note', t('saving'))] : [])); $('ovC').hidden = !earned || !solo; $('ovB').textContent = t(paused && solo ? 'endrun' : 'menu'); $('ovB').onclick = () => { sfx.click(); if (paused && solo && G) { G.paused = false; endRun(); } else quit(); };
  if (pay) { const run = results.n = (results.n || 0) + 1; stage(primary(), skinOf(primary())); pay.then(x => { if (run !== results.n || screen !== 'over' || !earned) return; if (!x) $('ovW').replaceChildren(el('p', 'note', t('save_fail'))); else if (!x.r.xp && !x.r.lp) $('ovW').replaceChildren(el('p', 'note', t('short_run'))); else rewards(x.before, x.r); }); }
  $('ovT').textContent = title + (sub ? ' · ' + sub : ''); $('ovR').replaceChildren(...cells.map(([k, v]) => { const d = document.createElement('div'), b = document.createElement('b'); b.textContent = v; d.append(b, k); return d; }));
  $('ovL').replaceChildren(...rows); $('ovA').textContent = label; $('ovA').hidden = !label; $('ovA').onclick = () => { sfx.click(); fn(); }; show('over'); $('over').scrollTop = 0; setZoom(false); if (pay) Clips.panel();
}
function quit() { stopRewards(); hush(); Clips.stop(); Vis.unloadCrowd(); Battle.stop(); Voice.close(); Tips.clear(); room?.leave(); window.ArenaPhone?.wifi(false); sharp(false); room = null; st = null; scan = null; G = null; aiOn = false; W.clearField(); stayAwake(false); setZoom(false); held = false; W.look.sensor || (W.look.yaw = 0, W.look.pitch = .06, W.applyDrag()); $('arrows').replaceChildren(); show('home'); }

/* Range and matches share the player detector */
Vis.setStamp(W.facing);
async function startAI() { msg(t('loadingAI'), '', 60000); try { await Vis.load(); msg('', '', 0); if (!aiOn) { aiOn = true; aiLoop(); } if (room) Vis.loadCrowd($('cam')).catch(e => console.warn(e)); return true; } catch (e) { console.warn(e); Health.oops(e); msg(t('e_ai'), '', 6000); return false; } }
async function aiLoop() { while (aiOn) { if (!cam.on || document.hidden || G?.paused || G?.coop) { await new Promise(r => setTimeout(r, 200)); continue; } try { await Vis.look($('cam'), zoomOf()); } catch (e) { console.warn(e); await new Promise(r => setTimeout(r, 500)); } if (scan) scanStep(); await new Promise(r => setTimeout(r, Vis.vision.last ? Math.max(16, Math.min(60, Vis.vision.ms * .5)) : 70)); } }           // the game gets the graphics chip back between two looks
async function range() {
  await sensors(); await ready; if (!cam.on) return needCam(range); W.clearField(); G = reset('range'); G.live = true; show('hud'); stayAwake(true);
  if (await startAI()) msg(t('rangeTip'), '', 2600);
}

/* Friends */
const mine = () => st?.players.find(p => p.id === st.me);
const netErr = e => { const k = e?.type === 'peer-unavailable' ? 'e_code' : { lost: 'e_lost', refused: 'e_refused', locked: 'e_locked', busy: 'e_locked', nolink: 'e_link' }[e?.message] || 'e_timeout'; if (e?.message === 'stopped') return; if (room || screen === 'lobby') { if (G?.kind === 'tag' && G.live && !G.done) report(false, false, mine()?.kills || 0); if (G?.coop && G.live && !G.done) report(true); quit(); friends('joinroom'); } $('netMsg').textContent = t(k); };
/* The host decides who comes in. Both phones show the same number; when they differ, somebody else is on the line. */
async function askIn({ name, pin, gone }) { sfx.join(); buzz(60); const w = setInterval(() => { if (gone()) { clearInterval(w); dismiss(); } }, 500); try { return await ask({ title: t('ask_join', name), body: [el('div', 'pin', pin), el('p', '', t('ask_pin'))], yes: t('admit'), no: t('refuse') }); } finally { clearInterval(w); } }
let halt = null, showing = false;
async function lookAround() {
  const b = $('bNear'); if (b.disabled) return; b.disabled = true; $('near').replaceChildren(); $('netMsg').textContent = t('near_wait'); S.name = $('pname').value.trim() || S.name; save();
  const draw = l => { if (screen !== 'friends' || !l.length) return; if (!$('near').firstChild) sfx.join(); $('netMsg').textContent = ''; $('near').replaceChildren(...l.map(r => { const k = btn('nr', r.code, () => { sfx.click(); $('code').value = r.code; connect(false); }, el('span', '', r.name, ' ', el('small', '', t(r.mode))), el('small', '', r.m ? t('near_m', r.m) : t('near_by'))); return k; })); };
  try { const l = await Net.nearby(draw); if (!l.length && $('netMsg').textContent === t('near_wait')) $('netMsg').textContent = t('near_none'); }
  catch (e) { console.warn(e); $('netMsg').textContent = t(e?.message === 'location' ? 'e_loc' : 'e_timeout'); } finally { b.disabled = false; }
}
const drawShow = () => { $('bShow').hidden = !room?.isHost; $('bShow').textContent = `${t('near_on')}: ${t(showing ? 'on' : 'off')}`; };
async function showNear(auto) { const r = room; if (!r?.isHost) return; const want = !showing; if (auto !== true) { S.near = want; save(); } $('bShow').disabled = true; try { showing = await r.near(want) && room === r; if (showing) toast(t('near_note')); } catch (e) { console.warn(e); showing = false; toast(t('e_loc'), true); } $('bShow').disabled = false; drawShow(); }
async function connect(isHost) {
  const code = $('code').value.trim().toUpperCase(); S.name = $('pname').value.trim() || S.name || 'Player ' + Math.ceil(Math.random() * 99); save();
  if (!isHost && code.length !== 6) { $('code').focus(); return; }
  $('bHost').disabled = $('bJoin').disabled = true; $('netMsg').textContent = t('connecting');
  try {
    await sensors(); await ready; if (!cam.on) { $('netMsg').textContent = t('e_cam'); return; }
    const o = { code, name: S.name, weapon: primary(), medal: acct.profile.eq.medal, mode: chosen(), onState, onEvent, onError: netErr, onAsk: askIn, prove: async c => acct.proof(c), vouch: async (p, c) => acct.vouch(p, c), onPin: p => { $('netMsg').replaceChildren(t('pin_wait'), el('div', 'pin', p)); }, stop: f => { halt = f; } };
    window.ArenaPhone?.wifi(true); room = await (isHost ? Net.host(o) : Net.join(o)); $('netMsg').textContent = ''; stayAwake(true); startAI(); showing = false; drawShow(); lobby(); if (isHost && S.near) showNear(true);
  } catch (e) { console.warn(e); window.ArenaPhone?.wifi(false); room = null; netErr(e); } finally { halt = null; $('bHost').disabled = $('bJoin').disabled = false; }
}
function onState(s) {
  const was = st?.phase; st = s; stAt = performance.now(); if (!room) return;
  const m = mine(), n = s.players.length; if (heads.room === room && s.phase === 'lobby' && n !== heads.n) (n > heads.n ? sfx.join : sfx.leave)(); heads = { room, n };
  if (s.phase === 'lobby') { if (screen !== 'lobby' && screen !== 'marker' && !scan) { if (G?.coop) { hush(); W.clearField(); } G = null; Battle.stop(); show('lobby'); } lobby(); }
  if (s.phase !== 'lobby' && !G && m?.waiting) { if (screen !== 'lobby') show('lobby'); lobby(); }
  if (s.mode === 'coop') return squadState(s, was, m);
  if (s.phase === 'count' && m && !m.waiting && (G?.kind !== 'tag' || G.done)) { scan = null; if (s.mode === 'siege') sharp(true); dismiss(); W.clearField(); G = reset('tag'); Battle.outfit(G, s.mode); show('hud'); Clips.begin(); const att = s.siege && m.team === s.siege.attackers; msg(t(s.mode), s.mode === 'infect' ? t(m.infected ? 'youInf' : 'runInf') : s.siege ? t(att ? 'attack_d' : 'defend_d') : MODES[s.mode].teams ? t(m.team ? 'teal' : 'red') : '', s.siege ? 3200 : 1900); }
  else if (s.phase === 'count' && was === 'play' && G) G.live = false;    // a new round of a siege
  if (!G) return;
  if (s.phase === 'play' && !G.live && G.kind === 'tag') { G.live = true; G.startAt ??= now; msg(t('go'), '', 900); sfx.go(); }
  if (s.phase === 'over' && was !== 'over') matchOver();
  if (m && G.kind === 'tag') { if (m.alive && G.dead && !G.res) { Battle.refill(G); sfx.gadget(); } G.dead = !m.alive; G.hp = m.hp; G.shield = now + m.shieldIn; }
}
function onEvent(e) {
  if (e.t === 'moving') { sfx.alarm(); if (screen === 'hud') msg(t('mv_wait'), '', 60000); else toast(t('mv_wait'), true); return; }
  if (e.t === 'moved') { msg('', '', 0); if (e.me) { showing = false; drawShow(); lobKey = ''; } const s = e.me ? t('mv_me') : t('mv_ok'); if (screen === 'hud') msg(s, '', 2200); else toast(s); return; }
  if (e.t === 'busy') { Voice.busy(); return; } if (e.t === 'up') { squadUp(); return; } if (!G || Battle.event(e)) return;
  if (e.t === 'confirm') { if (e.r === 'shield') { msg('', t('blocked'), 700); return; } G.hits++; mark(e.zone === 'head' ? '#ffd23f' : undefined); if (e.r === 'kill') { G.kills++; if (e.zone === 'head') G.heads++; sfx.kill(); buzz(60); msg('✓ ' + e.to, e.zone === 'head' ? t('head') : '', 1200); } else sfx.hit(); }
  if (e.t === 'hurt') { if (e.r === 'shield') { sfx.dodge(); return; } G.hurt = 1; W.shake(.55); sfx.hurt(); buzz(e.r === 'kill' ? 400 : 110); }
  if (e.t === 'flashed') { const w = $('white'); w.style.transition = 'none'; w.style.opacity = .96; setTimeout(() => { w.style.transition = 'opacity 1s'; w.style.opacity = 0; }, 1700); buzz(200); }
}
const hueCol = s => { if (!s) return 'transparent'; s = s.slice(0, 16); const i = s.indexOf(Math.max(...s)); return i < 12 ? `hsl(${i * 30} 80% 50%)` : ['#161616', '#666', '#b5b5b5', '#fff'][i - 12]; };
Ping.watch(() => room); let lobKey = ''; const startScan = p => { scan = { id: p.id, name: p.name, n: 0 }; G = reset('scan'); show('hud'); msg(t('scanAim', p.name), '', 60000); };
function lobby() {
  if (!st || !room) return; Voice.panel($('vox')); const key = JSON.stringify([S.lang, room.isHost, room.dated, st.mode, st.phase, st.canStart, st.mustScan, st.code, st.options, st.goal, st.players.map(p => [p.id, p.name, p.team, p.waiting, p.sig, p.medal, p.band, p.old, p.voice, Voice.state(p.id)])]); if (key === lobKey && screen === 'lobby') return; lobKey = key;   // redraw only on change, so taps and scrolling are not lost
  const R = MODES[st.mode], many = !R.squad && st.players.length > 1, miss = unscannedIn(st), must = miss.length > 0, unscanned = p => p.id !== st.me && miss.includes(p), X = { st, room, hue: hueCol, scan: startScan, unscanned, mustMe: miss.some(p => p.id === st.me) };
  $('bigCode').textContent = st.code; $('lobMode').textContent = R.teams ? t(st.mode) : `${t('count', st.players.length)} · ${t(st.mode)} · ${t(st.mode + '_d')}`; $('lobMark').hidden = st.mode !== 'siege'; fill($('lobOpts'), Room.options(X)); $('plist').classList.toggle('teams', !!R.teams);
  fill($('plist'), ...(R.teams ? Room.sides(X) : st.players.map(p => {
    const sw = el('span', 'sw'), r = el('div', 'pl', (many || p.sig) && sw, Room.bandDot(Room.bandOf(st, p)), medal(p.medal), el('span', 'nm', p.name), p.id === st.me && miss.includes(p) && el('span', 'miss', t('scan_need')), Ping.tag(p.id)), v = Voice.state(p.id); sw.style.background = hueCol(p.sig); if (p.voice) { const m = btn('chip sq', 'm' + p.id, () => { if (p.id !== st.me) { sfx.click(); Voice.mute(p.id); } }, ico(v.muted ? 'micoff' : 'mic', v.talking ? 'live' : '')); m.ariaLabel = t(v.muted ? 'unmute' : 'mute'); r.append(m); }
    if (many && p.id !== st.me) r.append(btn('chip', 's' + p.id, () => { sfx.click(); startScan(p); }, t(p.sig ? 'rescan' : 'scan')));
    if (room?.isHost && p.id !== st.me) { const k = btn('chip sq', 'x' + p.id, async () => { sfx.click(); if (await ask({ title: p.name, yes: t('kick'), no: t('cancel') })) room?.kick(p.id); }, ico('close')); k.ariaLabel = t('kick'); r.append(k); }
    return r;
  })));
  let note = R.teams ? Room.roomNote(X) : st.players.length < R.min ? t('need', R.min) : ''; const full = st.canStart; if (full && must) note = miss.some(p => p.id === st.me) ? t('scan_me', t('scan')) : t('scan_left', miss.map(p => p.name).join(', '));
  else if (full) { let two = ''; outer: for (const a of st.players) for (const b of st.players) if (many && a.id < b.id && (!R.teams || a.team !== b.team) && Vis.similarity(a.sig, b.sig) > .72) { two = t('alike', a.name, b.name); break outer; } note = two || note || (room.isHost ? '' : t('waitHost')); }
  if (st.phase !== 'lobby') note = t('late'); { const old = st.players.filter(p => p.old && p.id !== st.me).map(p => p.name); if (old.length) note = t('old_app', old.join(', ')); else if (room.dated) note = t('old_host'); }
  $('lobNote').textContent = note; $('bStart').hidden = !room.isHost; $('bStart').disabled = !st.canStart; $('bStart').toggleAttribute('data-wait', full && must); setTimeout(tourRoom, 700);
}
function scanStep() {                                                 // average five good looks at the shirt
  const b = Vis.vision.last; if (!b || b.zone !== 'torso' || !b.sig || b.again || b === scan.seen) return; scan.seen = b; (scan.all ||= []).push(b.sig); scan.n++; mark(); sfx.tick();
  if (scan.n >= 5) { room?.send({ t: 'sig', of: scan.id, sig: Vis.average(scan.all) }); scan = null; G = null; sfx.kill(); msg('', '', 0); show('lobby'); }
}
function matchOver() {
  G.done = true; held = false; Battle.stop(); const w = st.winner, me = mine(), nm = id => st.players.find(p => p.id === id)?.name || '?', T = MODES[st.mode].teams; if (!me) return;
  const won = w.kind === 'player' ? w.id === me.id : w.kind === 'team' ? w.team === me.team : w.kind === 'infected' ? me.infected : w.kind === 'survivors' ? !me.infected : false;
  const text = w.kind === 'draw' ? t('draw') : w.kind === 'player' ? (won ? t('win') : t('winner', nm(w.id))) : w.kind === 'team' ? t(w.team ? 'blue_wins' : 'red_wins') : t(w.kind + 'W');
  (won ? sfx.wave : sfx.lose)(); const pay = report(false, won, me.kills), line = acc(); msg(text, '', 1800); const r = room;
  setTimeout(() => { if (room !== r || st?.phase !== 'over') return; results(text, '', [[t('tags'), me.kills], [t('deaths'), me.deaths], [t('acc'), line]], r.isHost ? t('lobby') : '', () => r.lobby(), st.players.filter(p => !p.waiting).sort((a, b) => (T && a.team - b.team) || b.score - a.score).map(p => { const d = document.createElement('div'); d.className = 'pl' + (T ? ' t' + p.team : ''); const a = document.createElement('span'), b = document.createElement('b'); a.className = 'nm'; a.textContent = p.name; b.textContent = p.score; d.append(...[medal(p.medal)].filter(Boolean), a, b); return d; }), pay); }, 1800);
}
/* Teams vs drones: the engine of Solo on every phone, with one wave for all. The host counts, says when the next wave starts and who is down. */
function squadState(s, was, m) {
  if (s.phase === 'lobby' || !m || m.waiting) return;
  if (s.phase !== 'over' && (!G?.coop || G.done)) { scan = null; dismiss(); W.look.base = null; W.clearField(); G = reset('solo'); G.coop = true; Object.assign(W.rules, { crit: 1.5, bolt: 1, hp: G.lv.hp }); W.setMate(null); W.warmup(); show('hud'); Clips.begin(); msg(t('coop'), t('coop_d'), 2200); }
  if (!G?.coop) return; if (s.phase === 'play' && !G.live) { G.live = true; G.startAt ??= now; sfx.go(); } if (s.phase === 'over' && was !== 'over') { squadOver(s, m); return; }
  const c = s.coop; if (s.phase !== 'play' || !c) return; if (c.wave > G.wave && !c.next) { if (G.pick) take(G.pick.list[0]); G.wave = c.wave - 1; G.calm = false; nextWave(); G.size = c.size; if (!c.bosses.includes(s.me)) G.queue = G.queue.filter(q => !W.KINDS[q.k].boss); }
  if (c.next && c.wave && !G.calm) { G.calm = true; G.queue = []; for (const d of [...W.drones]) W.blast(d.o.position.clone(), .3, 1e6); if (!G.down) G.hp = Math.min(HP, G.hp + 40); msg(t('coop_clear', c.wave), c.wave % SQUAD.every ? '' : t('pick'), 2000); sfx.wave(); if (c.wave % SQUAD.every === 0) setTimeout(() => { if (G?.coop && G.calm && !G.done) offerCards(); }, 1400); }
}
/** How many drones this phone may have in the air: near the end of a wave the rest is shared out */
const squadShare = () => { const c = st.coop, n = Math.max(1, st.players.filter(p => p.alive && !p.waiting).length); if (G.queue[0] && W.KINDS[G.queue[0].k].boss) return 9; return c.next || !c.left ? 0 : Math.min(7, 3.5 + G.wave * .4, Math.ceil(c.left / n)); };
function squadFell() { if (G.down) return; G.down = performance.now(); held = false; setZoom(false); G.combo = 0; sfx.lose(); room.send({ t: 'fell' }); }
function squadUp() { if (!G?.coop || G.done) return; G.down = 0; G.hp = HP; G.shield = now + 3000; for (const k in G.mag) G.mag[k] = spec(k).mag; G.reloadEnd = 0; Battle.squadDown(0); arm(G.cur, true); sfx.gadget(); }
function squadStep() {
  const el = performance.now() - stAt; if (st.phase === 'count') { const n = Math.ceil((st.startIn - el) / 1000); if (n <= 3 && n > 0 && n !== G.n) { G.n = n; msg(String(n), '', 1000); sfx.tick(); } }
  if (G.down) Battle.squadDown(Math.max(1, MODES.coop.respawn - (performance.now() - G.down)));
  const c = st.coop; if (G.live && c && !c.next && !G.queue.length && !G.down) { const boss = c.bosses.includes(st.me) && !W.drones.some(d => W.KINDS[d.kind].boss); if (boss) G.queue.push({ k: c.wave % 10 ? 'boss' : 'carrier', mk: 1 }); else if (c.left) G.queue.push({ k: ['scout', 'scout', 'striker', 'gunner'].filter(k => W.KINDS[k].from <= G.threat)[Math.floor(Math.random() * 3)] || 'scout' }); }
  const l = st.players.filter(p => !p.waiting).sort((a, b) => b.score - a.score).slice(0, 5), k = JSON.stringify(l.map(p => [p.name, p.score, p.alive])); if (G.feed === k) return; G.feed = k; $('feed').replaceChildren(...l.map(p => el2(p)));
}
const el2 = p => { const d = el('div', p.id === st.me ? 'me' : '', `${p.name}  ${num(p.score)}`); if (!p.alive) { d.style.opacity = .55; d.textContent += '  ✕'; } return d; };
function squadOver(s, me) {
  G.done = true; held = false; hush(); Battle.squadDown(0); const won = s.winner?.kind === 'squad', text = t(won ? 'squadW' : 'dronesW'), kills = me.kills, w = s.coop?.wave || G.wave; if (won) G.wave = w; (won ? sfx.wave : sfx.lose)(); msg(text, '', 1800); const pay = report(true, won, kills), r = room, line = [[t('score'), num(G.score)], [t('waves'), won ? w : Math.max(0, w - 1)], [t('acc'), acc()]];
  setTimeout(() => { if (room !== r || st?.phase !== 'over') return; W.clearField(); results(text, '', line, r.isHost ? t('lobby') : '', () => r.lobby(), st.players.filter(p => !p.waiting).sort((a, b) => b.score - a.score).map(p => el('div', 'pl', medal(p.medal), el('span', 'nm', p.name), el('b', '', num(p.score)))), pay); }, 1800);
}
function tagStep() {
  const el = performance.now() - stAt, m = mine(); if (!m) return;
  if (st.phase === 'count') { const n = Math.ceil((st.startIn - el) / 1000); if (n > 3) G.n = 0; if (n <= 3 && n > 0 && n !== G.n) { G.n = n; msg(String(n), '', 1000); sfx.tick(); } }
  Battle.step(); if (st.phase === 'play' && !m.alive && !G.res) { const n = Math.ceil((m.respawnIn - el) / 1000); msg(t('out'), m.respawnIn ? t('back_in', Math.max(0, n)) : t('watch'), 300); }
  const s = Math.max(0, Math.ceil(((st.phase === 'count' ? st.endIn - st.startIn : st.endIn - el)) / 1000)); G.clock = !s && st.siege?.charge ? t('overtime') : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const fk = JSON.stringify(st.log.slice(-3)); if (G.feed === fk) return; G.feed = fk; $('feed').replaceChildren(...st.log.slice(-3).map(l => { const d = document.createElement('div'); const me = mine()?.name; d.className = l.a === me || l.b === me ? 'me' : ''; d.textContent = `${l.a} ${l.zone === 'head' ? '◎' : '›'} ${l.b}`; return d; }));
}

/* HUD */
const wrote = {}, txt = (id, v) => { v = String(v); if (wrote[id] !== v) { wrote[id] = v; $(id).textContent = v; } };
const cell = (id, big, small) => { const e = $(id); e.hidden = big === null; if (big === null) return; const k = big + '|' + small; if (e.dataset.k === k) return; e.dataset.k = k; const b = document.createElement('b'), s = document.createElement('small'); b.textContent = big; s.textContent = small; e.replaceChildren(b, s); };
function hud(dt) {
  const w = spec(G.cur);
  if (G.reloadEnd && now >= G.reloadEnd) { G.reloadEnd = 0; Battle.load(G); }
  G.bloom = Math.max(0, G.bloom - dt * 2.6); const gap = 7 + w.spread * 1.8 + G.bloom * 15, q = (id, d) => $(id).setAttribute('d', d); q('lU', `M0-${gap}v-9`); q('lD', `M0 ${gap}v9`); q('lL', `M-${gap} 0h-9`); q('lR', `M${gap} 0h9`);
  const scoped = zoomed && w.scope && !G.reloadEnd; $('scope').hidden = !scoped; W.hideGun(scoped); $('lines').style.opacity = zoomed ? 0 : 1; $('dotc').style.opacity = zoomed && !scoped ? 0 : 1; $('dotc').setAttribute('fill', scoped ? '#ff3b28' : '#fff');
  G.hurt = Math.max(0, G.hurt - dt * 1.7); $('hurt').style.opacity = Math.max(G.hurt, G.hp < 35 && G.kind !== 'range' ? .45 : 0); $('shieldFx').style.opacity = G.shield > now ? .9 : 0;
  const tg = G.kind !== 'solo' && target(), aimT = G.kind === 'tag' && Battle.towerAim() && mine()?.team === st.siege?.attackers; $('cross').classList.toggle('on', !!tg || aimT || (G.kind === 'solo' && W.onTarget(w.spread)));
  const plain = G.kind === 'range' || G.kind === 'scan'; $('vit').hidden = plain; txt('hpT', Math.ceil(G.hp)); $('hpBar').style.width = $('hpGhost').style.width = G.hp + '%'; $('vit').classList.toggle('low', G.hp < 35);
  txt('ammo', G.free > now ? '∞' : G.mag[G.cur]); $('ammo').className = G.mag[G.cur] <= w.mag * .25 && G.free < now ? 'lo' : ''; txt('magT', G.reloadEnd ? t('reloading') : t(G.cur)); $('relBar').style.transform = `scaleX(${G.reloadEnd ? Math.min(1, 1 - (G.reloadEnd - now) / w.reload) : 0})`;
  const Tm = G.kind === 'tag' && MODES[st.mode].teams, sg = G.kind === 'tag' && st.siege, pt = sg ? sg.score : st?.teamScore; $('score').dir = 'ltr';
  cell('scA', Tm ? pt[0] : null, t('red')); cell('scB', Tm ? pt[1] : null, t('teal'));
  G.shown = Math.abs(G.score - (G.shown || 0)) < 3 ? G.score : Math.round((G.shown || 0) + (G.score - (G.shown || 0)) * Math.min(1, dt * 11));
  if (G.kind === 'solo') cell('scM', G.shown, t('wave', Math.max(1, G.wave)) + (G.size && !G.train ? ` · ${G.size - soloLeft()}/${G.size}` : '')); else if (G.kind === 'range') cell('scM', tg ? t(tg.b.zone) : '–', tg ? String(G.score) : t('rangeNo')); else if (G.kind === 'scan') cell('scM', `${scan?.n || 0}/5`, scan?.name || ''); else cell('scM', G.clock || '', sg ? t('round', sg.round) : Tm ? `/ ${num(st.goal)}` : `${t('tags')} ${mine()?.score ?? 0}`);
  $('mic').hidden = G.kind !== 'tag' && !G.coop || !!sgHide(); radar(); S.gads.forEach(g => { const b = gadBtns[g]; if (b) b.lastChild.style.transform = `scaleY(${Math.max(0, ((G.cd[g] || 0) - now) / GADGETS[g].cd)})`; });
  if (G.kind !== 'tag') $('chan').hidden = true; $('says').hidden = G.kind !== 'tag' && !G.coop; $('gbar').hidden = $('fire').hidden = $('aimB').hidden = $('rel').hidden = $('card').hidden = G.kind === 'scan'; if (now > msgEnd && $('msg').textContent) $('msg').textContent = '';
}
const sgHide = () => G.done;
function radar() {
  const on = G.kind === 'solo'; $('radar').hidden = !on; if (!on) return; const c = $('radar').getContext('2d'), P = Math.PI; c.clearRect(0, 0, 208, 208); c.save(); c.translate(104, 104);
  c.fillStyle = '#0d0f10b8'; c.beginPath(); c.arc(0, 0, 100, 0, 7); c.fill(); c.strokeStyle = '#ffffff30'; c.lineWidth = 2; for (const r of [34, 67, 100]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  c.fillStyle = '#ffffff24'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 100, -P / 2 - .5, -P / 2 + .5); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -11); c.lineTo(8, 9); c.lineTo(0, 4); c.lineTo(-8, 9); c.fill();
  for (const b of W.blips()) { if (b.ghost) continue; c.fillStyle = b.power || '#ff3b28'; const r = Math.min(92, b.d * 5.6); c.beginPath(); c.arc(Math.sin(b.a) * r, -Math.cos(b.a) * r, b.big ? 11 : 7, 0, 7); c.fill(); } c.restore();
}
function pause(on) { if (on && G?.train) { S.trained = true; save(); quit(); return; } if (!G || G.done || G.kind === 'tag' || G.coop || G.paused === on) return; G.paused = on; held = false; if (on) sfx.air(null); if (on) results(t('paused'), '', [], t('resume'), () => { show('hud'); pause(false); }); }
$('pause').onclick = () => { sfx.click(); if (scan) { scan = null; G = null; msgEnd = 0; show('lobby'); } else if (G?.kind === 'range') quit(); else if (G?.kind === 'tag' || G?.coop) { if (G.leave > now) quit(); else { G.leave = now + 2500; msg(t('leave_q'), '', 2400); } } else pause(true); };

let heads = {};                                                       // who was in the lobby a moment ago, for the coming and going sounds

/* Every kind of drone is built before it is needed: one piece at a time in the lobby, or between two waves. Built in the middle of a fight, it stops the picture for a moment. */
let prepAt = 0, prepped = false; function prepare(ts) { if (prepped || ts < prepAt) return; prepAt = Math.max(prepAt, 4000); if (screen === 'home' ? ts < prepAt + 400 : !(screen === 'hud' && G?.live && !W.drones.length)) return; prepAt = ts + (screen === 'home' ? 450 : 250); prepped = !W.prebuild(); }
/* Loop */
let lightAt = 0, hitStop = 0, loud = 0;                 // loud: shots of the lobby figure that may be heard
let drawn = false; film.setup({ fresh: () => drawn });            // a skipped frame leaves the 3D layer empty, so a clip must not take its picture then
function frame(ts) {
  drawn = ts - last > 10.4; if (!drawn) return void requestAnimationFrame(frame);                 // a 120 Hz screen would draw everything twice as often as the game needs, and only heat the phone until it slows down
  const raw = (ts - last) / 1000, dt = Math.min(.05, raw); last = ts; W.pose(); if (screen === 'home') { const d = W.drift(Math.min(.05, raw)), h = $('home').style; h.setProperty('--dx', d.x.toFixed(3)); h.setProperty('--dy', d.y.toFixed(3)); if (W.trooperShot() && loud-- > 0) sfx[primary()]?.(); } if (screen === 'hud' && !G?.paused) { W.adapt(raw); if (S.gfx === 'auto' && S.q2 !== W.quality()) { S.q2 = W.quality(); save(); } } if (!G?.paused) now += dt * 1000; if (cam.on && ts - lightAt > 2000) { lightAt = ts; W.matchLight($('cam')); }
  if (hitStop > 0) { hitStop -= dt; tickFrame(dt * .06); } else tickFrame(dt);                 // a few hundredths of a second of near-freeze sells the kill
  Tips.tick(); W.shakeStep(dt, [$('cam'), $('gl')]); W.render(); prepare(ts); requestAnimationFrame(frame);
}
function tickFrame(dt) {
  if (!G) { if (screen !== 'hud') W.step(dt, false, () => { }); return; }
  if (G.paused) return;
  if (G.bn && (!spec(G.cur).burst || now - G.shotAt > 400)) G.bn = 0; if (G.bn || held && spec(G.cur).auto) trigger();
  if (G.kind === 'solo') { if (G.coop) squadStep(); soloStep(dt); } else { W.step(dt, false, () => { }); if (G.kind === 'tag') tagStep(); }
  if (screen === 'hud') hud(dt);
}
/* Settings with a list of answers: [text key, answers, read, write] */
const yes = v => v ? 'on' : 'off', MORE = [['vol', ['30%', '60%', '100%'], () => S.vol, v => { S.vol = v; save(); setVolume(parseInt(v) / 100); }], ['gfx', ['auto', 'smooth', 'high'], () => S.gfx, v => { S.gfx = v; if (v === 'auto') S.q2 = 1; save(); W.setGfx(v, S.q2); }], ['diff', Object.keys(LEVELS), () => S.diff, v => { S.diff = v; save(); }], ['help', Object.keys(HELP), () => S.help, v => { S.help = v; save(); }], ['vib', ['on', 'off'], () => yes(S.vib), v => { S.vib = haptics.on = v === 'on'; save(); buzz(40); }], ['hints', ['on', 'off'], () => yes(S.hints), v => { S.hints = v === 'on'; if (!S.hints) Tips.clear(); save(); }], ['lefty', ['off', 'on'], () => yes(S.lefty), v => { S.lefty = v === 'on'; save(); document.body.classList.toggle('lefty', S.lefty); }]];
if (!/^\d+%$/.test(S.vol)) S.vol = '60%'; if (!['auto', 'smooth', 'high'].includes(S.gfx)) S.gfx = 'auto'; S.q2 = Math.max(0, Math.min(3, S.q2 | 0)); setVolume(parseInt(S.vol) / 100);
haptics.on = S.vib; document.body.classList.toggle('lefty', S.lefty);
/* Controls */
const on = (id, f) => $(id).onclick = () => { unlock(); sfx.click(); f(); };
{ const h = $('heroPad'); let x = 0, moved = 0; h.onpointerdown = e => { x = e.clientX; h.setPointerCapture?.(e.pointerId); moved = 0; }; h.onpointermove = e => { if (!e.buttons) return; W.spinStand((e.clientX - x) * .012); moved += Math.abs(e.clientX - x); x = e.clientX; }; h.onclick = () => { if (moved < 12) { unlock(); loud = 5; W.trooperFire(5); } }; }
on('bTrain', train); on('bSolo', solo); on('bRange', range); on('bGear', () => openArmory()); on('gunTag', () => openArmory()); on('bStore', openStore); on('meLp', openStore); on('barLp', () => { if (screen !== 'store') { from = screen; openStore(); } }); on('bCareer', openCareer); on('meCard', openCareer); on('ovC', () => { quit(); openArmory(); });
const toMarker = () => { from = screen; show('marker'); $('marker').scrollTop = 0; }; on('bMarker', toMarker); on('lobMark', toMarker);
let from = 'home'; on('gearDone', () => { const s = screen === 'store' || screen === 'marker' ? from : 'home'; from = 'home'; show(s); });
$('over').addEventListener('pointerdown', skipRewards);
function friends(kind) { entry = kind; modes(); $('frT').textContent = t(kind); $('hostPart').hidden = kind === 'joinroom'; if (kind === 'joinroom') $('bMarker').hidden = true; $('noNet').hidden = !preview; $('netForm').hidden = preview; $('pname').value = S.name; $('netMsg').textContent = ''; $('near').replaceChildren(); show('friends'); }
on('bFfa', () => friends('ffa')); on('bTeams', () => friends('teams')); on('bJoinRoom', () => friends('joinroom')); on('frBack', () => { halt?.(); show('home'); }); on('bNear', lookAround); on('bShow', () => showNear());
on('bHost', () => connect(true)); on('bJoin', () => connect(false)); on('bStart', async () => {
  const miss = st ? unscannedIn(st) : []; if (!miss.length) return room?.start();                     // says who is missing, and never locks the host out
  if (await ask({ title: t('scan_left', miss.map(p => p.name).join(', ')), body: [miss.some(p => p.id === st.me) && el('p', '', t('scan_me', t('scan'))), el('p', '', t('start_any_d'))].filter(Boolean), yes: t('start_any'), no: t('close') })) room?.start();
}); on('bLeave', quit);
on('lang', () => Room.languages(S.lang, pickLang)); on('mute', () => Room.settings({ lang: S.lang, sound: S.snd, setSound: x => { S.snd = snd.on = x; save(); }, tune: S.music, setTune: x => { S.music = x; music.set(x); save(); }, more: MORE, info: W.report(), train: () => { quit(); train(); }, tour: () => { quit(); S.toured = S.toured.filter(x => x !== 'room'); save(); tourHome(true); }, pickLang, account: Account.open })); on('bSocial', Social.open);
on('share', async () => { const web = /^https/.test(location.protocol) && location.hostname !== 'localhost', txt = `${t('name')} · ${t('roomcode')}: ${st.code}\n${web ? location.origin + location.pathname : 'https://ararenas.online/play/'}?join=${st.code}`; try { if (navigator.share) await navigator.share({ text: txt }); else { await navigator.clipboard.writeText(txt); $('share').textContent = t('copied'); setTimeout(() => $('share').textContent = t('share'), 1200); } } catch { } });
for (const id of ['fire']) { const f = $(id); let px = 0, py = 0;
  f.onpointerdown = e => { e.preventDefault(); grip(f, e); held = true; px = e.clientX; py = e.clientY; f.classList.add('down'); trigger(); };
  f.onpointerup = f.onpointercancel = () => { held = false; f.classList.remove('down'); }; f.onpointermove = e => { if (held) { W.drag(px - e.clientX, py - e.clientY); px = e.clientX; py = e.clientY; } }; }
$('rel').onpointerdown = e => { e.preventDefault(); reload(); }; $('card').onclick = swap;
{ const a = $('aimB'); let t0 = 0, px = 0, py = 0, was = false;          // left thumb: tap to toggle, hold to aim only while held
  a.onpointerdown = e => { e.preventDefault(); grip(a, e); t0 = e.timeStamp || 1; px = e.clientX; py = e.clientY; was = zoomed; if (!zoomed) setZoom(true); };
  a.onpointerup = a.onpointercancel = e => { if (t0 && (was || e.timeStamp - t0 > 280)) setZoom(false); t0 = 0; };
  a.onpointermove = e => { if (t0) { W.drag(px - e.clientX, py - e.clientY); px = e.clientX; py = e.clientY; } }; }
let dp = null; addEventListener('pointerdown', e => { if (screen === 'hud' && !e.target.closest('button')) dp = { id: e.pointerId, x: e.clientX, y: e.clientY }; }); addEventListener('pointermove', e => { if (dp?.id !== e.pointerId) return; W.drag(e.clientX - dp.x, e.clientY - dp.y); dp.x = e.clientX; dp.y = e.clientY; }); addEventListener('pointerup', e => { if (dp?.id === e.pointerId) dp = null; });
addEventListener('keydown', e => { if (e.code === 'Space' && screen === 'hud' && !e.repeat) { e.preventDefault(); held = true; trigger(); } if (e.code === 'KeyZ' && screen === 'hud') setZoom(!zoomed); if (e.code === 'KeyR' && screen === 'hud') reload(); if (e.code === 'KeyQ' && screen === 'hud') swap(); }); addEventListener('keyup', e => { if (e.code === 'Space') held = false; });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', async () => { if (document.hidden) pause(true); else if (cam.stream) { await camera(); if (G) stayAwake(true); } });

/* A newer version: said once a day, or every time when this one is too old to play with others */
async function checkAge() {
  const a = preview ? null : await Health.age(), today = String(E.dayOf(Date.now())); if (!a || screen !== 'home' || !$('dlg').hidden || (a === 'can' && localStorage.ararenaNew === today)) return; try { localStorage.ararenaNew = today; } catch { }
  if (await ask({ title: t('up_t'), body: [el('p', '', t(a === 'must' ? 'up_must' : 'up_b'))], yes: t('up_go'), no: t('later') })) { const u = Health.source(); u ? window.open(u, '_blank') : location.reload(); }
}
const people = { get G() { return G; }, get st() { return st; }, get stAt() { return stAt; }, get room() { return room; }, get now() { return now; }, S, save, mine: () => mine(), spec, target, msg, mark, points, txt, zoom: zoomOf, camOn: () => cam.on, busy: () => !!(G?.done || scan), released: () => { held = false; setZoom(false); },
  heading, teams: () => !!MODES[st?.mode]?.teams, name: id => st?.players.find(p => p.id === id)?.name || '', redraw: () => { if (screen === 'lobby') lobby(); } }; Battle.setup(people); Voice.setup(people);
snd.on = S.snd; if (holiday) { W.festive(); document.body.classList.add('xmas'); } music.boot(S.music, holiday); W.setGfx(S.gfx, S.q2); W.initRenderer($('gl')); booted = true; arm(primary(), true); W.applyDrag(); texts(); show('home'); if (S.lang !== 'en') setLang(S.lang).then(ok => ok && texts());
/* An invitation: the code is filled in, the player still has to tap Join. In the app the link arrives as an event, or it started the app. */
const invited = url => { let j; try { j = new URL(url).searchParams.get('join'); } catch { } if (!j || !/^[A-Za-z0-9]{4,6}$/.test(j) || preview || room || G) return; friends('joinroom'); $('code').value = j.toUpperCase(); };
invited(location.href); { const c = window.Capacitor; if (c?.isNativePlatform?.() && c.nativePromise) { c.nativeCallback('App', 'addListener', { eventName: 'appUrlOpen' }, e => invited(e?.url)); c.nativePromise('App', 'getLaunchUrl', {}).then(r => invited(r?.url), () => { }); } }
requestAnimationFrame(frame); ready.then(() => { begun = true; if (screen === 'home') draw(); }); checkAge();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !preview && !window.Capacitor) navigator.serviceWorker.register('sw.js').catch(() => { });
window.__shuaa = { W, Vis, S, E, ready, get acct() { return acct; }, get screen() { return screen; }, spec, armory: openArmory, openStore, career: openCareer, setLang: pickLang, Battle, Voice, Tips, music, train, Tour, tourHome, tourRoom, get G() { return G; }, get st() { return st; }, get room() { return room; }, get now() { return now; }, tickFrame(dt) { now += dt * 1000; tickFrame(dt); }, trigger, show, cam, swap, reload, setZoom, ...(window.SHUAA_PEER ? { downed, fall: squadFell } : {}) };
