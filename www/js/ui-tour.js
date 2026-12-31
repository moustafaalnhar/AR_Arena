// The tour for new players: it lights up one thing on the screen after the other and says in one sentence what it is for. It can be left at any moment.
//   run(steps, end)   steps: [{ at: selector, text }]   end(finished) is called once
import { $, el, btn } from './ui-core.js'; import { t } from './i18n.js'; import { sfx } from './audio.js';
let on = null; export const running = () => !!on;
export function run(steps, { last, end } = {}) {
  stop(); const list = steps.filter(s => seen(s.at)); if (!list.length) return false; const box = $('tour'); on = { list, i: 0, end, last }; box.hidden = false; draw(); follow(on); return true;
}
/** Leaves without a word, for example because the match begins */
export function stop() { if (!on) return; on = null; $('tour').hidden = true; }
const seen = q => { const e = document.querySelector(q); return e && e.getClientRects().length ? e : null; };
function done(all) { const o = on; stop(); o?.end?.(all); }
function draw() {
  const o = on, more = o.i < o.list.length - 1, go = btn('btn go', 'tourGo', () => { if (more) { sfx.click(); o.i++; draw(); } else { sfx.level(); done(true); } }, more ? t('tour_next') : o.last || t('got_it')), no = btn('btn alt', 'tourNo', () => { sfx.click(); done(false); }, more ? t('skip') : t('close'));
  $('tourC').replaceChildren(el('small', '', `${o.i + 1}/${o.list.length}`), el('p', '', o.list[o.i].text), el('div', 'row', no, go)); seen(o.list[o.i].at)?.scrollIntoView({ block: 'center' }); place(o); go.focus({ preventScroll: true });
}
// The light sits on the thing itself, the words where there is room: below, above or beside it.
function place(o) {
  const e = seen(o.list[o.i].at); if (!e) return; const r = e.getBoundingClientRect(), c = $('tourC'), W = innerWidth, H = innerHeight, g = 6, x0 = Math.max(4, r.left - g), y0 = Math.max(4, r.top - g), x1 = Math.min(W - 4, r.right + g), y1 = Math.min(H - 4, r.bottom + g), key = [x0, y0, x1, y1, W, H, o.i].map(Math.round).join(); if (key === o.key) return; o.key = key;
  Object.assign($('tourL').style, { left: x0 + 'px', top: y0 + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' }); const w = c.offsetWidth, h = c.offsetHeight, clamp = (v, m, M) => Math.max(m, Math.min(Math.max(m, M), v)), left = clamp((x0 + x1) / 2 - w / 2, 12, W - w - 12), top = clamp((y0 + y1) / 2 - h / 2, 12, H - h - 12);
  const [X, Y] = H - y1 >= h + 22 ? [left, y1 + 12] : y0 >= h + 22 ? [left, y0 - h - 12] : W - x1 >= w + 22 ? [x1 + 12, top] : x0 >= w + 22 ? [x0 - w - 12, top] : [left, H - h - 12]; c.style.left = X + 'px'; c.style.top = Y + 'px';
}
function follow(o) { if (on !== o) return; place(o); requestAnimationFrame(() => follow(o)); }                 // lists grow and phones turn while the tour is open
