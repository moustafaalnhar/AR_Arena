// Voice chat controls in the lobby and in the match. Off until the player turns it on; then hold to talk, unless they choose an open mic.
import { $, el, btn, fill, ico, toast, grip } from './ui-core.js'; import { t } from './i18n.js'; import { sfx, music } from './audio.js'; import { tip } from './ui-tips.js';
let X = null, v = null, mode = 'off', ch = 'team', who = {}, why = '', opening = false, run = 0, talking = false; export const setup = x => X = x;
export const state = id => who[id] || {}, on = () => mode !== 'off';
const changed = () => { paint(); X.redraw(); };
/** off, ptt or open. The microphone is only asked for here, when the player turns it on. */
export async function setMode(m) {
  if (opening) return; why = ''; if (m === 'off') { talk(false); mode = 'off'; v?.setMode('off'); changed(); return; }
  if (!v) { opening = true; const n = run; changed(); try { const r = await (await import('./voice.js')).openVoice(X.room); if (n !== run) { r?.close(); return; } v = r; v.setChannel(ch); v.onChange(x => { who = x || {}; if (mode !== 'off' && v?.mode === 'off') mode = 'off'; changed(); }); } catch (e) { console.warn(e); why = 'none'; } finally { opening = false; } }
  const n = run; opening = true; changed(); let ok = false; try { ok = v && await v.setMode(m) !== false && v.available; } catch (e) { console.warn(e); } if (n !== run) return; opening = false;
  if (!ok) { mode = 'off'; why = ['denied', 'none', 'preview'].includes(v?.reason) ? v.reason : why || 'none'; changed(); toast(t('mic_' + why), true); return; } mode = m; changed(); if (m === 'ptt') tip('ptt');
}
export function setChannel(c) { ch = c; v?.setChannel(c); changed(); }
export function talk(x) { if (mode !== 'ptt' || talking === x) return; talking = x; v?.talk(x); if (x) sfx.click(); paint(); }
export function mute(id) { v?.mute(id, !state(id).muted); who = { ...who, [id]: { ...state(id), muted: !state(id).muted } }; changed(); }
export function close() { run++; talking = false; mode = 'off'; ch = 'team'; who = {}; why = ''; try { v?.close(); } catch (e) { console.warn(e); } v = null; opening = false; paint(); }
export const busy = () => { talk(false); sfx.deny(); toast(t('talk_busy'), true); };
function hold(b) { b.onpointerdown = e => { e.preventDefault(); if (mode === 'off') return; if (mode === 'open') return; grip(b, e); talk(true); }; b.onpointerup = b.onpointercancel = () => talk(false); b.onclick = () => { if (mode === 'off') setMode('ptt'); else if (mode === 'open') setMode('off'); }; return b; }
const teams = () => X.teams(), chan = () => teams() ? ch : 'all';
/** The match buttons */
let key = ''; function paint() {
  music.talk(mode !== 'off');
  const names = Object.keys(who).filter(id => who[id].talking && !who[id].muted).map(id => X.name(id)).filter(Boolean).slice(0, 3), k = [mode, chan(), talking, names, teams(), opening, t('ch_all')].join(); if (k === key) return; key = k;
  const m = $('mic'); m.replaceChildren(ico(mode === 'off' ? 'micoff' : 'mic')); m.className = 'rb ' + (mode === 'off' ? 'off' : talking || mode === 'open' ? 'live' : ''); m.ariaLabel = t(mode === 'off' ? 'mic_on' : mode === 'open' ? 'open_mic' : 'ptt'); m.disabled = opening;
  $('chan').hidden = mode === 'off' || !teams(); $('chan').textContent = t(chan() === 'team' ? 'ch_team' : 'ch_all'); $('says').replaceChildren(...names.map(n => el('span', '', ico('mic'), n)));
}
hold($('mic')); $('chan').onclick = () => { sfx.click(); setChannel(ch === 'team' ? 'all' : 'team'); };
/** The lobby panel. Kept as one element so that a redraw never interrupts a held button. */
let bigTalk = null, was = ''; export function panel(box) {
  paint();  bigTalk?.classList.toggle('go', talking); const k = [mode, ch, teams(), why, opening, t('voice')].join(); if (k === was && box.firstChild) return; was = k;                 // room news comes many times a second: only redraw for real changes
  const seg = (list, cur, f) => el('div', 'pickrow', ...list.map(([k, label]) => { const b = btn('', 'v' + k, () => { sfx.click(); f(k); }, label); b.ariaPressed = k === cur; b.disabled = opening; return b; })); bigTalk ||= hold(btn('btn', 'talk', null)); bigTalk.textContent = t('ptt');
  fill(box, el('div', 'vh', ico(mode === 'off' ? 'micoff' : 'mic'), el('b', '', t('voice'))), seg([['off', t('mic_off')], ['ptt', t('ptt')], ['open', t('open_mic')]], mode, setMode), mode !== 'off' && teams() && seg([['team', t('ch_team')], ['all', t('ch_all')]], ch, setChannel), mode === 'ptt' && bigTalk, why ? el('p', 'note bad', t('mic_' + why)) : mode !== 'off' && el('p', 'note', t('earphones')));
}
