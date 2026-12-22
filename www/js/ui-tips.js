// Friendly one-time hints: one at a time, only when nothing louder is on screen, never over the crosshair. Seen ones are remembered in S.tips.
import { $, U, ico } from './ui-core.js'; import { t } from './i18n.js';
const line = []; let now = null, timer = 0;
export function tip(id) { const S = U.S; if (!S || S.tips.includes(id) || now === id || line.includes(id)) return; line.push(id); next(); }
function next() {
  if (now || !line.length) return; now = line.shift(); if (!U.S.tips.includes(now)) { U.S.tips.push(now); U.save(); } const text = t('tip_' + now);
  $('tipT').textContent = text; $('tipX').replaceChildren(ico('close')); $('tipX').ariaLabel = t('got_it'); $('tip').hidden = false; clearTimeout(timer); timer = setTimeout(hide, 5000 + text.length * 45);
}
export function hide() { clearTimeout(timer); $('tip').hidden = true; now = null; setTimeout(next, 700); }
export function clear() { line.length = 0; clearTimeout(timer); $('tip').hidden = true; now = null; }
$('tipX').onclick = hide;
