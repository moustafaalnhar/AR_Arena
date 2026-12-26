// Small pieces every menu screen shares: DOM helpers, lazy weapon pictures, the confirm box and the toast.
import * as E from './economy.js'; import * as Art from './medals.js'; import { sfx } from './audio.js'; import { t, num } from './i18n.js'; export { t, num };
export const $ = id => document.getElementById(id);
/** Filled in by main.js: acct, W (world.js), S (settings), save(), go(screen), awake(on) */
export const U = { acct: null, t, W: null, S: null, go() { }, save() { }, awake() { } };
export const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
/** Keeps a held button held when the thumb slides off it */
export const grip = (b, e) => { try { b.setPointerCapture(e.pointerId); } catch { } };
/** Keeps +5, 3 / 10 and 7% in that order inside Arabic text */
export const ltr = s => '\u2066' + s + '\u2069'; export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export function el(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return e; }
export function btn(cls, key, fn, ...kids) { const b = el('button', cls, ...kids); b.dataset.k = key; b.onclick = fn; return b; }
export function fill(box, ...kids) { const k = box.contains(document.activeElement) && document.activeElement.dataset.k; box.replaceChildren(...kids.filter(Boolean)); if (k) [...box.querySelectorAll('[data-k]')].find(b => b.dataset.k === k)?.focus({ preventScroll: true }); }   // redraw without losing keyboard focus

const P = { eye: 'M12 5c5 0 9 4 10.500 7-1.500 3-5.500 7-10.500 7S3 15 1.500 12C3 9 7 5 12 5zm0 2.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zm0 2.300a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z', minus: 'M4 10.500h16v3H4z', close: 'M5 7l2-2 5 5 5-5 2 2-5 5 5 5-2 2-5-5-5 5-2-2 5-5z', globe: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM4.300 11h3.200a18 18 0 0 1 1-5.600A8 8 0 0 0 4.300 11zm0 2a8 8 0 0 0 4.200 5.600 18 18 0 0 1-1-5.600zM9.500 11h5c-.2-4-1.500-6.500-2.500-6.500S9.700 7 9.500 11zm0 2c.2 4 1.500 6.500 2.500 6.500s2.300-2.500 2.500-6.500zM19.700 11a8 8 0 0 0-4.200-5.600 18 18 0 0 1 1 5.600zm0 2h-3.200a18 18 0 0 1-1 5.600 8 8 0 0 0 4.200-5.600z', gear: 'M10 1.500h4l.5 3 2 .9 2.600-1.700 2.700 2.800-1.700 2.500.9 2.100 3 .5v4l-3 .5-.9 2 1.700 2.600-2.700 2.700-2.600-1.700-2 .9-.5 3h-4l-.5-3-2.100-.9-2.500 1.700-2.800-2.700 1.700-2.600-.8-2-3-.5v-4l3-.5.8-2.100L2.100 6.500l2.800-2.800 2.500 1.700 2.100-.9zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z', mic: 'M12 2a3.500 3.500 0 0 1 3.500 3.500v6a3.500 3.500 0 0 1-7 0v-6A3.500 3.500 0 0 1 12 2zM5 11h2.200a4.800 4.800 0 0 0 9.600 0H19a7 7 0 0 1-5.800 6.800V22h-2.400v-4.200A7 7 0 0 1 5 11z', micoff: 'M8.500 6.800V5.500a3.500 3.500 0 0 1 7 0v6l-.1.900zM5 11h2.200a4.800 4.800 0 0 0 6.900 4.300l1.700 1.700a7 7 0 0 1-2.600.8V22h-2.400v-4.200A7 7 0 0 1 5 11zM3.500 2l18 18-1.700 1.700-18-18zM17 11h2a7 7 0 0 1-1 3.600l-1.600-1.600z', charge: 'M6 8h3v13H6zM10.500 8h3v13h-3zM15 8h3v13h-3zM5 11h14v2.500H5zM11 7V4.500C11 3 13 2 15 3l3 1.500 1-2 1.500 2 2.500.5-2 1.500.5 2.500-2.200-1.300L17 9l.3-2.400-3-1.600c-.700-.300-1.300 0-1.300.5V7z', cut: 'M4 3l8.500 8.500L20 4l1 2-6.800 7.200 2 2a4 4 0 1 1-2 2L12 15l-2.200 2.200a4 4 0 1 1-2-2L10 13 3 5zM6.500 16.700a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600zm11.200 0a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z', wrench: 'M21.500 6.500l-4 4-3.500-.5-.5-3.500 4-4a6 6 0 0 0-7.500 7.800L2.500 17.800a2.600 2.600 0 0 0 3.700 3.700l7.500-7.500a6 6 0 0 0 7.800-7.500z',  lock: 'M7 11V8a5 5 0 0 1 10 0v3h2v10H5V11zm2.500 0h5V8a2.500 2.500 0 0 0-5 0z', check: 'M9.500 18.500L3.500 12.500l2.200-2.200 3.800 3.800 8.800-8.800 2.200 2.200z', lp: 'M12 1.500l9 5.200v10.600l-9 5.200-9-5.200V6.700zM12 6l-4.800 5.600h2.900V17h3.800v-5.400h2.900z', plus: 'M10.500 4h3v6.500H20v3h-6.500V20h-3v-6.500H4v-3h6.500z', back: 'M15.500 3.500L7 12l8.500 8.500 2.200-2.200L11.400 12l6.300-6.300z', mag: 'M8 2h8l-.6 8 1.600 11.500-6.600.5L8 11zM10 5v2h4V5zM10.200 9.500l.1 2h3.500l-.1-2z', reload: 'M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5v3.500L18 5.500 12 .5z', steady: 'M10.700 1h2.600v5h-2.600zM10.700 18h2.600v5h-2.600zM1 10.700h5v2.600H1zM18 10.700h5v2.600h-5zM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z', son: 'M3 9h4l6-5v16l-6-5H3zM15.500 8.200a5 5 0 0 1 0 7.600l1.500 1.700a7.300 7.300 0 0 0 0-11z', soff: 'M3 9h4l6-5v16l-6-5H3zM15 9.600L16.600 8l2.400 2.400L21.400 8 23 9.600 20.600 12l2.400 2.400-1.600 1.600-2.400-2.400-2.400 2.400-1.600-1.600 2.400-2.400z' };
export function ico(name, cls = '') { const s = el('span', 'ico ' + cls); s.ariaHidden = 'true'; s.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="${P[name]}"/></svg>`; return s; }
export const lpTag = (n, plus) => { const s = el('span', 'lpn', ico('lp'), el('b', '', ltr((plus ? '+' : '') + num(n)))); s.ariaLabel = `${plus ? '+' : ''}${num(n)} ${U.t('lp')}`; return s; };
export const badge = (n, cls = '') => { const s = el('span', 'lvl ' + cls, el('b', '', num(n))); s.ariaLabel = U.t('lv', n); return s; };
/** id may come from another phone: anything that is not a known medal draws nothing */
export function medal(id, cls = '') { if (!has(E.MEDALS, id)) return null; const s = el('span', 'medal ' + cls); s.innerHTML = Art.medalSvg(id); s.title = U.t('m_' + id); return s; }
/** Season emblem */
export function emblem(n, cls = '') { const s = el('span', 'medal ' + cls); if (Art.seasonSvg) s.innerHTML = Art.seasonSvg(n); else s.append(badge(n)); return s; }
/** The season that gives this skin: the one running now or the next one */
export function seasonOf(skin) { const a = E.seasonOn(E.dayOf(Date.now())); return a.skins.includes(skin) ? a.n : a.n + 1; }
export function bar(v, cls = '') { const i = el('i', 'bar ' + cls), b = el('b'); b.style.transform = `scaleX(${Math.max(0, Math.min(1, v))})`; i.append(b); return i; }

/* Weapon pictures are 3D renders. Each is made once, when it first scrolls into view, one per frame and never during a match. */
const made = new Map(), waiting = new Map(); let pumping = false;
const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); const k = e.target.dataset.pic; if (made.has(k)) { put(e.target, made.get(k)); continue; } if (!waiting.has(k)) waiting.set(k, new Set()); waiting.get(k).add(e.target); if (!pumping) { pumping = true; setTimeout(pump, 30); } } }, { rootMargin: '60px' });
const put = (img, src) => { img.src = src; img.classList.add('in'); };
function pump() {
  const first = waiting.entries().next().value; if (!first) { pumping = false; return; }
  if (!document.body.classList.contains('menu')) { setTimeout(pump, 500); return; }
  const [k, imgs] = first; waiting.delete(k); const live = [...imgs].filter(i => i.isConnected);
  if (live.length) try { const [w, s] = k.split('|'), src = U.W.thumb(w, s); made.set(k, src); live.forEach(i => put(i, src)); } catch (e) { console.warn(e); }
  setTimeout(pump, live.length ? 24 : 0);
}
export function pic(weapon, skin, cls = '') { const i = el('img', 'pic ' + cls), k = weapon + '|' + skin; i.alt = ''; i.dataset.pic = k; if (made.has(k)) { i.src = made.get(k); i.classList.add('in'); } else io.observe(i); return i; }

/* What stands on the turntable. Building a gun is not free, so only when it changes. */
let onStage = ''; export function stage(weapon, skin) { const k = weapon + '|' + skin; if (k !== onStage) { onStage = k; U.W.display(weapon, skin); } }

export function stageTrooper(weapon, skin) { const k = 'troop|' + weapon + skin; if (k !== onStage) { onStage = k; U.W.displayTrooper(weapon, skin); } }
export function stageMate(paint, role) { const k = 'mate|' + paint + role; if (k !== onStage) { onStage = k; U.W.displayMate(paint, role); } }

/* One confirm box and one toast for the whole app. The answer is true, false, or null when the box was only closed */
let close = null;
export function ask({ title, body = [], yes, no = U.t('cancel') }) {
  close?.(null); $('toast').classList.remove('on'); const from = document.activeElement, box = $('dlg'), rest = [...document.body.children].filter(e => e !== box && e !== $('toast') && !e.inert);
  sfx.open(); return new Promise(ok => {
    const h = el('h2', '', title); h.id = 'dlgT'; const end = v => { close = null; box.hidden = true; box.onclick = null; rest.forEach(e => e.inert = false); from?.isConnected && from.focus?.({ preventScroll: true }); ok(v); }; close = end;
    const y = yes && btn('btn go', 'yes', () => { sfx.click(); end(true); }, yes), n = btn('btn alt', 'no', () => { sfx.click(); end(false); }, no);
    box.replaceChildren(el('div', 'dbox', h, ...body, el('div', 'row', n, y))); box.hidden = false; rest.forEach(e => e.inert = true); box.onclick = e => { if (e.target === box) end(null); }; (y || n).focus({ preventScroll: true });
  });
}
export const dismiss = () => close?.(null);
addEventListener('keydown', e => { if (e.key === 'Escape') close?.(null); });
export function toast(text, bad) { const b = $('toast'); b.textContent = text; b.classList.toggle('bad', !!bad); b.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => b.classList.remove('on'), 2600); }

/* Buying with LP: always one confirmation that shows the balance afterwards */
const NAME = { weapon: id => U.t(id), skin: id => U.t('s_' + id), medal: id => U.t('m_' + id), upgrade: id => { const [w, u] = id.split('.'); return `${U.t(w)}: ${U.t('u_' + u)}`; }, mate: () => `${U.t('tab_mate')} ${U.t('lv', U.acct.profile.mate.lv + 1)}`, paint: id => U.t('pa_' + id) };
export const nameOf = (kind, id) => NAME[kind](id);
/** state: owned | max | locked | level | poor | buy */
export function offer(kind, id) { const p = U.acct.profile, c = E.priceOf(p, kind, id); if (!c.ok) return { state: c.code }; const state = E.levelOf(p.xp) < c.level ? 'level' : p.lp < c.lp ? 'poor' : 'buy'; return { state, lp: c.lp, level: c.level, short: c.lp - p.lp }; }
export const refusal = (code, o = {}) => code === 'level' ? U.t('need_level', o.level) : code === 'poor' ? U.t('need_lp', o.short) : U.t('buy_' + (['offline', 'owned', 'max', 'locked'].includes(code) ? code : 'fail'));
let busy = false;
export async function purchase(kind, id, { art, note, after } = {}) {
  if (busy) return false; const o = offer(kind, id); if (o.state !== 'buy') { sfx.deny(); toast(refusal(o.state, o), true); return false; }
  const p = U.acct.profile, line = (k, v, c = '') => el('div', 'ln ' + c, el('span', '', U.t(k)), lpTag(v)); sfx.click();
  if (!await ask({ title: U.t('buy_q', nameOf(kind, id)), yes: U.t(after ? 'buy_equip' : 'buy'), body: [art, note && el('p', 'note', note), el('div', 'sum', line('price', o.lp), line('bal_now', p.lp), line('bal_after', p.lp - o.lp, 'end'))] })) return false;
  busy = true; try { const r = await U.acct.buy(kind, id); if (!r.ok) { sfx.deny(); toast(refusal(r.code, offer(kind, id)), true); return false; } (kind === 'upgrade' || kind === 'mate' ? sfx.upgrade : sfx.buy)(); toast(U.t('bought', nameOf(kind, id))); await after?.(); return true; } catch (e) { console.warn(e); sfx.deny(); toast(refusal('fail'), true); return false; } finally { busy = false; }
}
export async function wear(slot, id, weapon) { const r = await U.acct.equip(slot, id, weapon).catch(() => ({ ok: false, code: 'fail' })); if (r.ok) sfx.equip(); else { sfx.deny(); toast(refusal(r.code), true); } return r.ok; }
/** The wide button at the bottom of a screen, for something with a price */
export function offerBtn(kind, id, run, key = 'offer') {
  const o = offer(kind, id), ok = o.state === 'buy', b = btn('btn ' + (ok ? 'go' : 'shut'), key, () => run(), ok ? null : ico('lock'), el('span', '', ok ? U.t('buy') : refusal(o.state, o)), o.lp === undefined ? null : lpTag(o.lp)); return b;
}
