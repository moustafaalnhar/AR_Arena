// Music, menu and combat sounds are files that tools/make-audio.py makes from nothing, so nothing needs a licence. Small ones are made here, live, and stand in until the files have arrived.
import { UI, FX, LOOP, LOOP_NOEL } from './audio-map.js';
let ac, out, main, noise, volume = .36; export const snd = { on: true };
/** Loudness of everything, 0..1. The ear hears power, so half on the slider is a quarter of the signal. */
export const setVolume = v => { volume = v * v; if (main) main.gain.setTargetAtTime(volume, ac.currentTime, .03); };
export function unlock() { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); if (!out) { main = ac.createGain(); main.gain.value = volume; main.connect(ac.destination); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.knee.value = 12; out.ratio.value = 5; out.connect(main); noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } } catch { } fetchAll(); }

/* Files: fetched once sound is allowed, then kept */
const bufs = {}, asked = {}; const ALL = ['ui.wav', 'fx.wav', 'start.mp3', 'theme.mp3']; let theme = 'theme.mp3';
function fetchAll() { if (ac) for (const f of ALL) asked[f] ||= fetch('audio/' + f).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(b => ac.decodeAudioData(b)).then(b => { bufs[f] = b; }).catch(e => { console.warn('sound', f, e); }); return Promise.all(ALL.map(f => asked[f])); }
/** One sound from the sheet. Returns false while the file is still on its way. */
function ui(k, vol = .5, delay = 0) { if (!ac || !snd.on) return true; const b = bufs['ui.wav']; if (!b) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(out); s.start(ac.currentTime + delay, UI[k][0], UI[k][1]); return true; }
/** One combat sound: rate changes its pitch, x places it from left (-1) to right (1). */
function fx(k, vol = .6, rate = 1, x = 0) { if (!ac || !snd.on) return true; const b = bufs['fx.wav']; if (!b) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); if (x && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = x * .85; g.connect(p).connect(out); } else g.connect(out); s.start(ac.currentTime, ...FX[k]); return true; }
const vary = (a = .05) => 1 + (Math.random() - .5) * 2 * a; let flip = 0; const gunshot = (k, vol) => fx(FX[k] ? k : k + (flip ^= 1), vol, vary(.045));
/* Rotors: the nearest drones hum from where they are. Closer is louder and brighter, coming at you is higher. */
const PITCH = { scout: 1.5, striker: 2.1, gunner: 1.12, guardian: 1, phantom: 1.75, stomper: .72, boss: .5, carrier: .42, courier: 1.25 }, voices = new Map(); let cut = null;
function voice() { const b = bufs['fx.wav']; if (!cut) { const n = Math.floor(FX.rotor[1] * b.sampleRate), o = Math.floor(FX.rotor[0] * b.sampleRate); cut = ac.createBuffer(1, n, b.sampleRate); cut.copyToChannel(b.getChannelData(0).slice(o, o + n), 0); } const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner?.(); s.buffer = cut; s.loop = true; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g); p ? g.connect(p).connect(out) : g.connect(out); s.start(0, Math.random()); return { s, f, g, p }; }
function air(d) {
  if (!ac || !bufs['fx.wav']) return; const t = ac.currentTime, list = d && snd.on ? d.hum : [], keep = new Set(list.map(h => h.id));
  for (const [id, v] of voices) if (!keep.has(id)) { v.g.gain.setTargetAtTime(0, t, .06); v.s.stop(t + .4); voices.delete(id); }
  for (const h of list) { let v = voices.get(h.id); if (!v) voices.set(h.id, v = voice()); const near = Math.max(1.5, h.d), big = h.k === 'boss' || h.k === 'carrier' ? 2.2 : h.k === 'stomper' ? 1.6 : h.k === 'phantom' ? .5 : 1; v.g.gain.setTargetAtTime(h.off ? .01 : Math.min(.15, .22 * big / near) * (h.dive ? 1.8 : 1), t, .08); v.s.playbackRate.setTargetAtTime((PITCH[h.k] || 1.2) * (h.off ? .5 : 1 - h.v * .035) * (h.dive ? 1.35 : 1), t, .07); v.f.frequency.setTargetAtTime(700 + 9000 / near, t, .1); v.p?.pan.setTargetAtTime(h.x * .9, t, .05); }
  if (d) for (const s of d.shots) s.rkt ? fx('rocket', .5, vary(), s.x) : fx('foe', .34, vary(.08), s.x);
}
/** What a tap means can be read from the button itself, so every menu gets the right sound without asking for it. */
function tapKind() { const b = window.event?.target?.closest?.('button'); if (!b) return 'tap'; if (b.dataset.k === 'no' || /^(b?back|gearDone|ovC|leave|pause)$/i.test(b.id)) return 'back'; return b.role === 'tab' || b.closest('.seg, .pickrow, .strip') ? 'tab' : 'tap'; }

/* Music: the start-up theme once, then the menu loop. Silent in a match. It never goes into match clips. */
const VOL = .34; let on = true, scene = 'menu', quiet = false, bed = null, playing = null, begun = false;
const level = () => on && scene === 'menu' && !document.hidden ? VOL * (quiet ? .22 : 1) : 0;
const glide = s => { if (bed) { const t = ac.currentTime; bed.gain.cancelScheduledValues(t); bed.gain.setTargetAtTime(level(), t, s / 3); } };
function play(f, at, into, loop) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bufs[f]; if (loop) { s.loop = true; [s.loopStart, s.loopEnd] = theme === 'noel.mp3' ? LOOP_NOEL : LOOP; } g.gain.setValueAtTime(into ? .0001 : 1, at); if (into) g.gain.exponentialRampToValueAtTime(1, at + into); s.connect(g).connect(bed); s.start(at, loop ? LOOP[0] : 0); return s; }
async function begin() {
  if (begun || !ac || ac.state !== 'running' || !on) return; begun = true; await fetchAll(); if (!bufs[theme]) { begun = false; return; }
  bed = ac.createGain(); bed.gain.value = level(); bed.connect(main); const t = ac.currentTime + .05, intro = scene === 'menu' && bufs['start.mp3']; if (intro) play('start.mp3', t); playing = play(theme, t + (intro ? 3.6 : 0), intro ? 2.4 : 1.2, true);
}
export const music = {
  /** Tries at once (the app may), otherwise the first touch starts it (a browser insists on one). */
  boot(want, noel) { on = want; if (noel) ALL[3] = theme = 'noel.mp3'; const go = () => { unlock(); if (!ac) return; ac.resume().then(() => { begin(); if (ac.state === 'running') ['pointerup', 'keydown'].forEach(e => removeEventListener(e, go, true)); }).catch(() => { }); }; ['pointerup', 'keydown'].forEach(e => addEventListener(e, go, true)); if (window.Capacitor?.isNativePlatform?.() || navigator.userActivation?.hasBeenActive) go(); document.addEventListener('visibilitychange', () => glide(.3)); },
  set(v) { on = v; if (v) begin(); glide(.6); }, scene(s) { if (s !== scene) { scene = s; glide(s === 'menu' ? 2.4 : .9); } }, talk(v) { if (v !== quiet) { quiet = v; glide(.8); } },
  get state() { return { on, scene, quiet, begun, playing: !!playing, level: bed?.gain.value ?? 0, target: level(), ctx: ac?.state }; },
};
function tone(type, f0, f1, len, vol = .2, delay = 0) { if (!ac || !snd.on) return; const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); }
function hiss(f, len, vol = .3) { if (!ac || !snd.on) return; const t = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(60, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .3, len); }
function gun(low, len, vol, crack) { hiss(low, len, vol); tone('sine', 170, 38, len * .8, vol * 1.1); tone('square', crack, 90, .035, vol * .35); }
const metal = (f, d) => { tone('square', f, f * .7, .035, .07, d); tone('triangle', f * 2.6, f * 2, .05, .06, d); };
export const sfx = {
  rifle() { if (gunshot('rifle', .62)) return; gun(5200, .2, .42, 1500); }, smg() { if (gunshot('smg', 0.5)) return; gun(6400, .12, .3, 1900); }, lmg() { if (gunshot('lmg', 0.66)) return; gun(4200, .24, .46, 1200); }, shotgun() { if (gunshot('shotgun', 0.85)) return; gun(3400, .42, .62, 800); metal(500, .35); metal(700, .5); }, sniper() { if (gunshot('sniper', 0.9)) return; gun(3800, .75, .7, 1000); metal(620, .65); metal(820, .85); }, pistol() { if (gunshot('pistol', 0.62)) return; gun(6000, .15, .36, 1700); },
  blaster() { tone('sawtooth', 1700, 220, .17, .15); tone('square', 2600, 480, .08, .05); tone('sine', 240, 70, .12, .22); },
  zap() { const f = 90 + Math.random() * 70; hiss(9500, .06, .16); tone('sawtooth', f * 2, f, .08, .15); tone('square', 2400 + Math.random() * 900, 700, .045, .05); },
  crossbow() { tone('triangle', 420, 65, .17, .34); hiss(5200, .1, .24); tone('sine', 110, 45, .22, .34); metal(520, .5); }, minigun() { if (gunshot('smg', .42)) return; gun(6400, .1, .26, 1900); },
  magnum() { if (gunshot('sniper', .6)) return; gun(4600, .32, .55, 1300); }, dmr() { if (gunshot('rifle', .8)) return; gun(4400, .3, .5, 1200); },
  frost() { hiss(7800, .09, .13); tone('sine', 1500 + Math.random() * 500, 900, .07, .06); tone('triangle', 3100, 2300, .05, .035); }, launcher() { tone('sine', 190, 42, .3, .5); hiss(900, .22, .4); tone('triangle', 330, 90, .1, .22); metal(380, .42); metal(560, .6); },
  rail() { tone('sawtooth', 2400, 60, .34, .2); tone('sine', 120, 34, .42, .5); hiss(9000, .16, .3); tone('square', 5200, 700, .06, .06); tone('sine', 300, 900, .5, .05, .5); metal(620, .65); },
  sandstorm() { if (gunshot('rifle', .82)) { tone('sine', 120, 40, .16, .3); return; } gun(4400, .24, .5, 1100); }, cobra() { if (gunshot('smg', .6)) return; gun(6000, .15, .36, 1700); }, viper() { if (gunshot('rifle', .5)) return; gun(5800, .13, .36, 1800); },
  avalanche() { if (gunshot('lmg', .74)) return; gun(4000, .26, .5, 1100); }, ghost() { hiss(2100, .13, .42); tone('sine', 210, 60, .1, .26); metal(620, .55); metal(820, .75); }, eclipse() { tone('sine', 95, 28, .5, .5); if (gunshot('sniper', 1)) return; gun(3300, .9, .75, 900); metal(620, .7); }, owl() { if (gunshot('sniper', .66)) return; gun(4600, .4, .55, 1200); },
  sword() { hiss(6800, .2, .34); tone('sine', 520, 170, .2, .12); tone('sawtooth', 3400, 900, .13, .035); tone('triangle', 2450, 2380, .7, .05, .04); tone('sine', 3920, 3860, .5, .028, .04); }, blade() { tone('triangle', 1900, 2600, .5, .06); tone('sine', 2600, 3900, .7, .05, .15); hiss(5200, .4, .08); },
  reload(ms) { metal(520, ms * .00016); metal(380, ms * .00058); metal(760, ms * .00085); }, empty() { metal(900, 0); }, swap() { metal(600, 0); metal(480, .09); },
  hit() { if (fx('ping', .22, vary(.12))) return; tone('square', 2300, 1700, .035, .09); }, kill() { tone('triangle', 700, 1400, .1, .2); tone('triangle', 1050, 2100, .14, .2, .08); }, boom() { if (fx('boomM', .8, vary())) return; hiss(2400, .5, .45); tone('sine', 140, 35, .45, .4); }, hurt() { tone('square', 210, 70, .25, .18); hiss(900, .2, .25); },
  deny() { if (ui('deny', .4)) return; tone('square', 190, 150, .09, .12); tone('square', 150, 120, .12, .12, .11); }, buy() { if (ui('buy')) return; metal(700, 0); tone('triangle', 880, 880, .09, .16, .06); tone('triangle', 1320, 1320, .22, .16, .14); }, count(k) { tone('square', 520 + k * 520, 540 + k * 540, .03, .045); }, unlock() { if (ui('reward')) return; tone('triangle', 990, 1480, .09, .14); metal(820, .05); },
  level() { hiss(1800, .3, .22); tone('sine', 110, 55, .4, .35); [392, 523, 659, 784].forEach((f, i) => { tone('triangle', f, f, .32 - i * .03, .17, i * .075); tone('sawtooth', f / 2, f / 2, .2, .04, i * .075); }); },
  click() { if (ui(tapKind(), .42)) return; tone('triangle', 620, 880, .05, .12); }, toggle(v) { ui(v ? 'on' : 'off', .45); }, open() { ui('open', .34, .05); }, equip() { if (!ui('equip', .55)) sfx.swap(); }, upgrade() { if (!ui('upgrade', .55)) sfx.buy(); },
  pickup() { if (!ui('pickup', .7)) sfx.unlock(); }, robbed() { ui('robbed', .6); }, join() { ui('join', .45); }, leave() { ui('leave', .4); }, go() { if (!ui('go', .85)) sfx.wave(); },
  blast(r) { if (!fx(r > 1.2 ? 'boomL' : r > .7 ? 'boomM' : 'boomS', r > 1.2 ? 1 : .72, vary(.08))) sfx.boom(); }, jingle() { fx('jingle', .5, vary(.04)); }, clang() { fx('clang', .4, vary(.1)); }, alarm() { fx('alarm', .5); }, power(k) { if (!fx(k, .6)) sfx.unlock(); }, allyShot(x) { fx('ally', .3, vary(.07), x); }, air,
  gadget() { tone('sine', 400, 1300, .25, .18); }, dodge() { tone('sine', 1200, 300, .16, .15); }, wave() { [440, 554, 659, 880].forEach((f, i) => tone('triangle', f, f, .16, .16, i * .1)); }, boss() { [160, 150, 160, 120].forEach((f, i) => tone('sawtooth', f, f * .9, .3, .16, i * .28)); }, tick() { tone('square', 660, 660, .08, .1); }, lose() { [440, 392, 330, 220].forEach((f, i) => tone('triangle', f, f, .24, .18, i * .18)); }, foe() { tone('sawtooth', 500, 180, .16, .05); },
};
// For match clips: a copy of the mixer's output. It holds the game's own effects and nothing else.
let film = null; export function tap() { if (!ac || !out) return null; if (!film) { film = ac.createMediaStreamDestination(); out.connect(film); } return film.stream; }
export const haptics = { on: true }; export function buzz(ms) { if (!haptics.on) return; try { if (window.Capacitor?.isNativePlatform?.()) window.Capacitor.nativePromise('Haptics', 'vibrate', { duration: ms }).catch(() => { }); else navigator.vibrate?.(ms); } catch { } }
