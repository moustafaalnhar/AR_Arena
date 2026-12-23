// The guns and hits are made here, live. The music and the menu sounds are files that tools/make-audio.py makes from nothing, so nothing needs a licence.
import { UI, LOOP } from './audio-map.js';
let ac, out, noise; export const snd = { on: true };
export function unlock() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (!out) { out = ac.createDynamicsCompressor(); out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch { } fetchAll(); }

/* Files: fetched once sound is allowed, then kept */
const bufs = {}, asked = {}; const ALL = ['ui.wav', 'start.mp3', 'theme.mp3'];
function fetchAll() { if (ac) for (const f of ALL) asked[f] ||= fetch('audio/' + f).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { bufs[f] = b; }).catch(e => { console.warn('sound', f, e); }); return Promise.all(ALL.map(f => asked[f])); }
/** One sound from the sheet. Returns false while the file is still on its way. */
function ui(k, vol = .5, delay = 0) { if (!ac || !snd.on) return true; const b = bufs['ui.wav']; if (!b) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(out); s.start(ac.currentTime + delay, UI[k][0], UI[k][1]); return true; }
/** What a tap means can be read from the button itself, so every menu gets the right sound without asking for it. */
function tapKind() { const b = window.event?.target?.closest?.('button'); if (!b) return 'tap'; if (b.dataset.k === 'no' || /^(b?back|gearDone|ovC|leave|pause)$/i.test(b.id)) return 'back'; return b.role === 'tab' || b.closest('.seg, .pickrow, .strip') ? 'tab' : 'tap'; }

/* Music: the start-up theme once, then the menu loop. Silent in a match. It never goes into match clips. */
const VOL = .34; let on = true, scene = 'menu', quiet = false, bed = null, playing = null, begun = false;
const level = () => on && scene === 'menu' && !document.hidden ? VOL * (quiet ? .22 : 1) : 0;
const glide = s => { if (bed) { const t = ac.currentTime; bed.gain.cancelScheduledValues(t); bed.gain.setTargetAtTime(level(), t, s / 3); } };
function play(f, at, into, loop) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bufs[f]; if (loop) { s.loop = true; [s.loopStart, s.loopEnd] = LOOP; } g.gain.setValueAtTime(into ? .0001 : 1, at); if (into) g.gain.exponentialRampToValueAtTime(1, at + into); s.connect(g).connect(bed); s.start(at, loop ? LOOP[0] : 0); return s; }
async function begin() {
  if (begun || !ac || ac.state !== 'running' || !on) return; begun = true; await fetchAll(); if (!bufs['theme.mp3']) { begun = false; return; }
  bed = ac.createGain(); bed.gain.value = level(); bed.connect(ac.destination); const t = ac.currentTime + .05, intro = scene === 'menu' && bufs['start.mp3']; if (intro) play('start.mp3', t); playing = play('theme.mp3', t + (intro ? 3.6 : 0), intro ? 2.4 : 1.2, true);
}
export const music = {
  /** Tries at once (the app may), otherwise the first touch starts it (a browser insists on one). */
  boot(want) { on = want; const go = () => { unlock(); if (!ac) return; ac.resume().then(() => { begin(); if (ac.state === 'running') ['pointerup', 'keydown'].forEach(e => removeEventListener(e, go, true)); }).catch(() => { }); }; ['pointerup', 'keydown'].forEach(e => addEventListener(e, go, true)); if (window.Capacitor?.isNativePlatform?.() || navigator.userActivation?.hasBeenActive) go(); document.addEventListener('visibilitychange', () => glide(.3)); },
  set(v) { on = v; if (v) begin(); glide(.6); }, scene(s) { if (s !== scene) { scene = s; glide(s === 'menu' ? 2.4 : .9); } }, talk(v) { if (v !== quiet) { quiet = v; glide(.8); } },
  get state() { return { on, scene, quiet, begun, playing: !!playing, level: bed?.gain.value ?? 0, target: level(), ctx: ac?.state }; },
};
function tone(type, f0, f1, len, vol = .2, delay = 0) { if (!ac || !snd.on) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); }
function hiss(f, len, vol = .3) { if (!ac || !snd.on) return; const t = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(60, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .3, len); }
function gun(low, len, vol, crack) { hiss(low, len, vol); tone('sine', 170, 38, len * .8, vol * 1.1); tone('square', crack, 90, .035, vol * .35); }
const metal = (f, d) => { tone('square', f, f * .7, .035, .07, d); tone('triangle', f * 2.6, f * 2, .05, .06, d); };
export const sfx = {
  rifle() { gun(5200, .2, .42, 1500); }, smg() { gun(6400, .12, .3, 1900); }, lmg() { gun(4200, .24, .46, 1200); }, shotgun() { gun(3400, .42, .62, 800); metal(500, .35); metal(700, .5); }, sniper() { gun(3800, .75, .7, 1000); metal(620, .65); metal(820, .85); }, pistol() { gun(6000, .15, .36, 1700); },
  reload(ms) { metal(520, ms * .00016); metal(380, ms * .00058); metal(760, ms * .00085); }, empty() { metal(900, 0); }, swap() { metal(600, 0); metal(480, .09); },
  hit() { tone('square', 2300, 1700, .035, .09); }, kill() { tone('triangle', 700, 1400, .1, .2); tone('triangle', 1050, 2100, .14, .2, .08); }, boom() { hiss(2400, .5, .45); tone('sine', 140, 35, .45, .4); }, hurt() { tone('square', 210, 70, .25, .18); hiss(900, .2, .25); },
  deny() { if (ui('deny', .4)) return; tone('square', 190, 150, .09, .12); tone('square', 150, 120, .12, .12, .11); }, buy() { if (ui('buy')) return; metal(700, 0); tone('triangle', 880, 880, .09, .16, .06); tone('triangle', 1320, 1320, .22, .16, .14); }, count(k) { tone('square', 520 + k * 520, 540 + k * 540, .03, .045); }, unlock() { if (ui('reward')) return; tone('triangle', 990, 1480, .09, .14); metal(820, .05); },
  level() { hiss(1800, .3, .22); tone('sine', 110, 55, .4, .35); [392, 523, 659, 784].forEach((f, i) => { tone('triangle', f, f, .32 - i * .03, .17, i * .075); tone('sawtooth', f / 2, f / 2, .2, .04, i * .075); }); },
  click() { if (ui(tapKind(), .42)) return; tone('triangle', 620, 880, .05, .12); }, toggle(v) { ui(v ? 'on' : 'off', .45); }, open() { ui('open', .34, .05); }, equip() { if (!ui('equip', .55)) sfx.swap(); }, upgrade() { if (!ui('upgrade', .55)) sfx.buy(); },
  pickup() { if (!ui('pickup', .7)) sfx.unlock(); }, robbed() { ui('robbed', .6); }, join() { ui('join', .45); }, leave() { ui('leave', .4); }, go() { if (!ui('go', .85)) sfx.wave(); },
  gadget() { tone('sine', 400, 1300, .25, .18); }, dodge() { tone('sine', 1200, 300, .16, .15); }, wave() { [440, 554, 659, 880].forEach((f, i) => tone('triangle', f, f, .16, .16, i * .1)); }, boss() { [160, 150, 160, 120].forEach((f, i) => tone('sawtooth', f, f * .9, .3, .16, i * .28)); }, tick() { tone('square', 660, 660, .08, .1); }, lose() { [440, 392, 330, 220].forEach((f, i) => tone('triangle', f, f, .24, .18, i * .18)); }, foe() { tone('sawtooth', 500, 180, .16, .05); },
};
// For match clips: a copy of the mixer's output. It holds the game's own effects and nothing else.
let film = null; export function tap() { if (!ac || !out) return null; if (!film) { film = ac.createMediaStreamDestination(); out.connect(film); } return film.stream; }
export function buzz(ms) { try { if (window.Capacitor?.isNativePlatform?.()) window.Capacitor.nativePromise('Haptics', 'vibrate', { duration: ms }).catch(() => { }); else navigator.vibrate?.(ms); } catch { } }
