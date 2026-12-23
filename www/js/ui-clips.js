// Match clips: the last seconds of a match, kept only in memory. The player turns this on in the settings; nothing leaves the phone unless they share it.
import { $, U, el, btn, fill, ico, toast } from './ui-core.js'; import { t } from './i18n.js'; import { sfx } from './audio.js';
let C = null, asked = null, on = false, last = null, url = '', turn = 0;
const native = () => !!window.Capacitor?.isNativePlatform?.();
/** Loads the recorder; answers whether this phone can record */
export const load = () => asked ||= import('./clips.js').then(m => { C = m.clips; return !!C?.available; }).catch(() => false);
export async function begin() { drop(); if (!U.S.clips) return; const n = ++turn; if (!await load() || n !== turn) return; try { on = C.start(); } catch (e) { console.warn(e); } }
/** The match is over: keep what was recorded, a moment later so the ending is in it */
export function finish() { turn++; if (!on) return; on = false; last = new Promise(r => setTimeout(r, 800)).then(() => C.save()).catch(e => { console.warn(e); return null; }).finally(() => C.stop()); }
export function stop() { turn++; if (on) { on = false; C.stop(); } drop(); }
function drop() { last = null; if (url) { URL.revokeObjectURL(url); url = ''; } const b = $('ovK'); if (b.firstChild) b.replaceChildren(); }
export async function panel() {
  const box = $('ovK'), mine = last; if (!mine) { box.replaceChildren(); return; } if (url) return; const c = await mine; if (mine !== last || !c?.blob?.size) return;
  url = URL.createObjectURL(c.blob); const v = el('video'); Object.assign(v, { src: url, muted: true, loop: true, playsInline: true, autoplay: true }); v.setAttribute('playsinline', ''); v.onclick = () => v.paused ? v.play().catch(() => { }) : v.pause();
  const share = async () => { sfx.click(); const r = await C.share(c); if (!r.ok && r.code !== 'cancelled') toast(t('clip_fail'), true); }, save = () => { sfx.click(); const a = el('a'); a.href = url; a.download = `ar-arena.${/webm/.test(c.type) ? 'webm' : 'mp4'}`; a.click(); };
  fill(box, el('div', 'clip', v, el('div', '', el('b', '', t('clip')), el('p', 'note', t('clip_people')), el('div', 'row', C.shareable && btn('btn', 'share', share, t('share')), !native() && btn('btn', 'save', save, t('save'))))));
}
/** Row for the settings box, or null where clips cannot be recorded */
export async function setting() { if (!await load()) return null; const S = U.S, v = el('b', '', t(S.clips ? 'on' : 'off')), b = btn('setr', 'clips', () => { S.clips = !S.clips; U.save(); sfx.toggle(S.clips); v.textContent = t(S.clips ? 'on' : 'off'); b.ariaPressed = S.clips; }, el('span', '', t('clips'), el('small', '', t('clips_d'))), v); b.ariaPressed = S.clips; return b; }
