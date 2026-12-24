// Guest or account: the first screen of a new player, registering, logging in, and a word to guests who have something to lose.
import * as E from './economy.js'; import { $, U, el, btn, fill, ico, ask, toast, badge, lpTag, pic, calm } from './ui-core.js'; import { t, num } from './i18n.js'; import { sfx } from './audio.js'; import { run, bring, newCode } from './ui-account.js';
const DAY = 864e5, L = () => U.acct.link || {}, guest = () => !L().user && !(L().linked || []).length;
const field = (id, type, fill, max) => { const e = el('input'); Object.assign(e, { id, type, autocomplete: fill, maxLength: max, spellcheck: false, name: id }); e.setAttribute('autocapitalize', 'off'); e.enterKeyHint = 'go'; return e; };
const user = field('sUser', 'text', 'username', 16), pass = field('sPass', 'password', 'current-password', 100), code = field('sCode', 'text', 'off', 40); code.dir = 'ltr';
let step = '', note = '', free = [], shown = false;

/** What belongs to this player, as a small card. ticks: every line gets its check mark, one after the other */
export function keepCard(ticks) {
  const p = U.acct.profile, line = (k, v) => el('li', '', ico('check'), el('span', '', k), v), l = el('ul', 'have' + (ticks ? ' ticks' : ''), line(t('lv', E.levelOf(p.xp)), badge(E.levelOf(p.xp))), line(t('lp'), el('b', '', num(p.lp))), line(t('armory'), el('b', '', num(p.weapons.length))), line(t('tab_skins'), el('b', '', num(p.skins.length))), line(t('medals'), el('b', '', num(p.medals.length)))); [...l.children].forEach((x, i) => x.style.setProperty('--i', i));
  return el('div', 'havec', pic(p.eq.weapon, E.skinOf(p, p.eq.weapon)), l);
}
const worth = () => { const p = U.acct.profile; return E.levelOf(p.xp) >= 3 || p.weapons.length >= 3 || p.skins.length >= 3; };
const go = s => { step = s; note = ''; free = []; pass.value = ''; draw(); };
export function open(s = 'start') { shown = true; $('welcome').hidden = false; document.body.classList.add('signing'); go(s); }
function close() { shown = false; pass.value = ''; $('welcome').hidden = true; document.body.classList.remove('signing'); U.S.met = true; U.save(); U.redraw?.(); }
const known = () => { if (L().user) { U.S.name = L().user; U.save(); } };

async function register() {
  if (![...user.value.trim()].length) return user.focus(); if ([...pass.value].length < 8) { note = t('u_weak'); draw(); return pass.focus(); }
  const r = await run(() => L().register(user.value.trim(), pass.value), '', ['taken', 'weak', 'rude', 'short']); if (!r) return;
  if (r.ok) { pass.value = ''; known(); step = 'done'; note = ''; draw(r.gift); return; } free = r.free || []; note = { taken: t('u_taken'), weak: t('u_weak'), rude: t('soc_e_rude'), short: t('soc_e_short') }[r.code] || ''; draw(); (r.code === 'weak' ? pass : user).focus();
}
async function logIn() {
  const u = user.value.trim(), p = pass.value; if (!u) return user.focus(); if (!p) return pass.focus(); let bad = false; const ok = await bring(async k => { const r = await L().logIn(u, p, k); bad = r.code === 'wrong'; return r; }, ['wrong']);
  if (ok) { known(); close(); } else if (bad) { note = t('u_bad'); pass.value = ''; draw(); pass.focus(); }
}
async function forgot() {
  const c = code.value.trim(), p = pass.value; if (!c) return code.focus(); if ([...p].length < 8) { note = t('u_weak'); draw(); return pass.focus(); } if (!await bring(k => L().useCode(c, k))) return;
  if (L().user) { const r = await run(() => L().setPassword(p, { code: c }), 'u_changed', ['weak']); if (r?.code === 'weak') { note = t('u_weak'); draw(); return; } } code.value = ''; known(); close();
}
const DO = { new: register, in: logIn, forgot };
export function draw(gift = 0) {
  if (!shown) return; const box = $('welIn'), head = (k, back) => el('header', '', back ? btn('sq', 'back', () => { sfx.click(); go(back); }, ico('back')) : null, el('h2', '', t(k))), b = (cls, k, f, label) => btn('btn ' + cls, k, () => { sfx.click(); f(); }, t(label)), mine = E.levelOf(U.acct.profile.xp) > 1 || U.acct.profile.lp > 0;
  if (step === 'start') { const can = L().available; return fill(box, head('w_title'), mine ? keepCard() : null, can ? b('go', 'new', () => go('new'), 'w_new') : null, can ? b('', 'in', () => go('in'), 'w_in') : null, b(can ? 'alt' : 'go', 'guest', close, 'w_guest'), el('p', 'note', t(can ? 'w_guest_b' : 'w_soon'))); }
  if (step === 'done') {
    sfx.unlock(); const g = el('div', 'gift', el('span', '', t('u_gift')), lpTag(gift, true)); fill(box, head('u_done'), keepCard(!calm()), gift ? g : null, L().hasCode ? null : el('p', 'note', t('u_code_b')), L().hasCode ? null : btn('btn go', 'code', async () => { await newCode(); if (L().hasCode) close(); }, t('code_make')), b(L().hasCode ? 'go' : 'alt', 'on', close, 'go_on')); return;
  }
  user.placeholder = user.ariaLabel = t('u_name'); pass.placeholder = pass.ariaLabel = t(step === 'forgot' ? 'u_newp' : 'u_pass'); code.placeholder = code.ariaLabel = t('code_here'); pass.autocomplete = step === 'in' ? 'current-password' : 'new-password'; if (step === 'new' && !user.value && U.S.name) user.value = U.S.name.slice(0, 16);
  const see = btn('eye', 'eye', () => { pass.type = pass.type === 'password' ? 'text' : 'password'; see.ariaPressed = pass.type === 'text'; }, ico('eye')); see.type = 'button'; see.ariaLabel = t('u_show'); see.ariaPressed = pass.type === 'text';
  const send = el('button', 'btn go', t({ new: 'w_new', in: 'w_in', forgot: 'u_change' }[step])); send.type = 'submit'; send.dataset.k = 'send';
  const f = el('form', '', step === 'forgot' ? el('p', '', t('u_forgot_b')) : null, step === 'forgot' ? code : user, free.length ? el('div', 'free', ...free.map(n => { const x = btn('chip', 'f' + n, () => { sfx.click(); user.value = n; free = []; note = ''; draw(); pass.focus(); }, n); x.type = 'button'; return x; })) : null, el('div', 'pwd', pass, see), step === 'in' ? null : el('p', 'note', t('u_hint')), send); if (note) { const e = el('p', 'why', note); e.role = 'alert'; f.prepend(e); }
  f.onsubmit = e => { e.preventDefault(); sfx.click(); DO[step](); };
  fill(box, head({ new: 'w_new', in: 'w_in', forgot: 'u_forgot' }[step], step === 'forgot' ? 'in' : 'start'), step === 'new' && mine ? el('div', '', el('p', 'note', t('u_keep')), keepCard()) : null, f, step === 'in' ? btn('link', 'forgot', () => { sfx.click(); go('forgot'); }, t('u_forgot')) : null);
}
/** On the home screen: new players choose once; guests hear about it again only when there is something to lose, and less and less often. */
export function meet() {
  const S = U.S; if (shown || $('home').hidden) return; if (!S.met) return open(); if (!L().available || !L().server || U.acct.moved || !guest() || !worth() || Date.now() < S.nagAt) return; S.nagAt = Date.now() + 3 * DAY * 2 ** Math.min(4, S.nagN++); U.save();
  setTimeout(async () => { if ($('home').hidden || shown) return; if (await ask({ title: t('nag_t'), body: [keepCard(), el('p', '', t('nag_b'))], yes: t('w_new'), no: t('later') })) open('new'); }, 900);
}
/** The top of the account page */
export function section() {
  const l = L(), b = (cls, k, f, label) => btn('btn ' + cls, k, () => { sfx.click(); f(); }, t(label)); if (guest()) return el('section', '', el('h2', '', t('a_guest')), keepCard(), el('p', '', t('w_guest_b')), b('go', 'new', () => open('new'), 'w_new'), b('', 'in', () => open('in'), 'w_in'));
  if (!l.user) return null; return el('section', '', el('h2', '', l.user), el('div', 'state', ico('check'), t('u_as', l.user)), keepCard(), b('', 'pw', change, 'u_change'), b('alt', 'logout', leave, 'u_out'));
}
async function leave() { if (!await ask({ title: t('u_out'), body: [el('p', '', t('u_out_b'))], yes: t('u_out'), no: t('cancel') })) return; const r = await run(() => L().logOut(), 'acc_out_done'); if (r?.ok) U.go('home'); }
async function change() {
  const a = field('pOld', 'password', 'current-password', 100), n = field('pNew', 'password', 'new-password', 100); a.placeholder = a.ariaLabel = t('u_old'); n.placeholder = n.ariaLabel = t('u_newp'); if (!await ask({ title: t('u_change'), body: [a, n, el('p', 'note', t('u_hint'))], yes: t('u_change'), no: t('cancel') })) return; const old = a.value.trim(), isCode = /^([2-9A-HJ-NP-Z]{4}[\s-]?){6}$/i.test(old);
  const r = await run(() => L().setPassword(n.value, isCode ? { code: old } : { old: a.value }), 'u_changed', ['weak', 'wrong']); if (r && !r.ok && ['weak', 'wrong'].includes(r.code)) toast(t(r.code === 'weak' ? 'u_weak' : 'u_bad'), true);
}
