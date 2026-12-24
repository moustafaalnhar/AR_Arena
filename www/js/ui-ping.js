// The delay between the phones, and whether they talk directly or through the relay. Measured by the connection itself, so it costs no extra messages.
import { $, el } from './ui-core.js'; import { t } from './i18n.js';
const WAY = { direct: '<path d="M2 8h16M6 4 2 8l4 4M14 4l4 4-4 4"/>', relay: '<path d="M2 13 10 4l8 9"/><circle cx="10" cy="4" r="2" fill="currentColor"/>' };
const svg = k => `<svg viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${WAY[k]}</svg>`;
/** Good, playable, or slow. The host decides every hit, so above a quarter of a second it is felt. */
export const grade = ms => ms <= 120 ? 'ok' : ms <= 250 ? 'mid' : 'bad';
/** One number for the match screen: the slowest phone decides how a match feels */
export const worst = list => list.reduce((a, b) => !a || b.ms > a.ms ? b : a, null);
let links = [];
function put(e, l, words) {
  const key = l ? `${l.ms}${l.relay}${words && t('net_relay')}` : ''; if (e.dataset.v === key) return; e.dataset.v = key; e.hidden = !l; if (!l) return;
  const way = t(l.relay ? 'net_relay' : 'net_direct'); e.classList.remove('ok', 'mid', 'bad'); e.classList.add(grade(l.ms)); e.innerHTML = svg(l.relay ? 'relay' : 'direct'); e.append(el('b', '', `${l.ms} ms`), words ? el('span', '', way) : ''); e.title = way; e.ariaLabel = `${l.ms} ms, ${way}`;
}
/** The label beside a name in the lobby. It is filled now and kept up to date by watch(). */
export function tag(id) { const e = el('span', 'png'); e.dataset.id = id; put(e, links.find(l => l.id === id), true); return e; }
export function watch(room) {
  let busy = false;
  setInterval(async () => {
    const r = room(); if (busy) return; busy = true; let got = []; try { got = await r?.links?.() || []; } catch (e) { console.warn(e); } busy = false; links = room() === r ? got : [];
    put($('net'), worst(links), false); for (const e of document.querySelectorAll('.png')) put(e, links.find(l => l.id === e.dataset.id), true);
  }, 1500);
}
