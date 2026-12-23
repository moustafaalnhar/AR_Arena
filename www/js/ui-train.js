// The first minute: one thing at a time, nothing can hurt the player, and it can be skipped at any moment.
import { $ } from './ui-core.js'; import { t } from './i18n.js'; import * as W from './world.js'; import { sfx } from './audio.js';
const STEPS = ['look', 'shoot', 'aim', 'reload', 'dodge', 'power']; let on = null;
/** X: { G, now, zoomed, end(skipped) } */
export function start(X) { on = { X, i: -1, at: 0, d: null, mark: 0 }; document.body.classList.add('train'); $('train').hidden = false; $('trX').textContent = t('skip'); $('trX').onclick = () => { sfx.click(); stop(); X.end(true); }; next(); }
export function stop() { on = null; $('train').hidden = true; document.body.classList.remove('train'); }
export const running = () => !!on;
const target = (yaw, pitch, dist, kind = 'scout', power = null) => { const d = W.spawn(kind, 0, W.heading() + yaw, 1, power); d.pitch = d.py = d.gp = pitch; d.dist = dist + 4; d.near = dist; d.next = 1e9; d.life = 1e9; return d; };
function next() {
  const o = on; o.i++; o.at = 0; o.mark = 0; if (o.i >= STEPS.length) { stop(); o.X.end(false); return; } const k = STEPS[o.i], G = o.X.G; $('trD').textContent = `${o.i + 1}/${STEPS.length}`; $('trT').textContent = t('tr_' + k); if (o.i) sfx.unlock();
  if (k === 'look') o.d = target(1.05, .12, 5.5); if (k === 'aim') o.d = target(-.35, .16, 10); if (k === 'reload') { G.mag[G.cur] = Math.min(3, G.mag[G.cur]); G.reloadEnd = 0; } if (k === 'dodge') { o.d = target(0, .1, 7); o.d.next = 2.2; } if (k === 'power') o.d = target(.3, .16, 5.5, 'courier', 'ally');
}
/** ev: 'strike' or 'dodge' when a round arrived, 'bolt' when the player shot one down */
export function step(dt, ev) {
  const o = on; if (!o) return; o.at += dt; const k = STEPS[o.i], X = o.X, gone = o.d && !W.drones.includes(o.d);
  if (o.at > 14 && k !== 'dodge') { W.drones.slice().forEach(d => W.blast(d.o.position.clone(), .5, 1e4)); return next(); }             // never stuck on one step
  if (k === 'look' && o.at > .6 && (W.onTarget(3) || gone)) return next(); if (k === 'shoot' && gone) return next(); if (k === 'aim') { if (X.zoomed()) o.mark = 1; if (gone && (o.mark || o.at > 1)) { if (o.mark) return next(); o.d = target(.3, .16, 10); } }
  if (k === 'reload') { if (X.G.reloadEnd) o.mark = 1; else if (o.mark) return next(); }
  if (k === 'dodge') { if (ev === 'dodge' || ev === 'bolt' || (ev === 'strike' && ++o.mark > 2) || o.at > 20) { W.drones.slice().forEach(d => d.hp = 1); return next(); } if (gone) { o.d = target(0, .1, 7); o.d.next = 1.5; } else if (o.d.next > 3) o.d.next = 1.6; }
  if (k === 'power' && gone) { if (W.allies.some(a => !a.mate)) return next(); o.d = target(.3, .16, 5.5, 'courier', 'ally'); }
}
