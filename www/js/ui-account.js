// Keeping the account: recovery code, sign in where it is set up, a plain text backup where there is no server, and deleting everything.
import { $, U, el, btn, fill, ico, ask, toast } from './ui-core.js'; import { t } from './i18n.js'; import { sfx } from './audio.js'; import * as Sign from './ui-sign.js';
let busy = false; export function open() { U.go('account'); $('account').scrollTop = 0; }
const METHOD = { google: 'with_google', apple: 'with_apple' }, CODES = ['offline', 'wrong', 'limit'];
const said = r => t('acc_e_' + (CODES.includes(r?.code) ? r.code : 'fail'));
/** Runs one request at a time and says what went wrong */
export async function run(f, done, quiet = []) { if (busy) return null; busy = true; document.body.classList.add('asking'); draw(); let r; try { r = await f(); } catch (e) { console.warn(e); r = { ok: false, code: 'fail' }; } busy = false; document.body.classList.remove('asking'); draw(); if (r?.ok) { if (done) sfx.unlock(); if (done) toast(t(done)); } else if (!['conflict', 'cancelled', ...quiet].includes(r?.code)) { sfx.deny(); toast(said(r), true); } return r; }
/** Two accounts, one phone: the player decides, nothing is mixed */
export async function bring(f, quiet) {
  const r = await run(() => f(), '', quiet); if (r?.ok) { toast(t('acc_back')); return true; } if (r?.code !== 'conflict') return false; const card = (k, x) => el('div', 'ln', el('span', '', t(k)), el('b', '', x ? `${t('lv', x.level || 1)}${t('comma')}${t('n_lp', x.lp || 0)}` : ''));
  let keep = ''; const pick = (k, label, cls) => btn('btn ' + cls, k, () => { keep = k; $('dlg').querySelector('[data-k=no]').click(); }, t(label)); await ask({ title: t('acc_two'), body: [el('p', '', t('acc_two_b')), el('div', 'sum', card('acc_there', r.there), card('acc_here', r.here)), pick('there', 'acc_keep_there', 'go'), pick('here', 'acc_keep_here', '')], no: t('cancel') });
  return keep ? !!(await run(() => f(keep), 'acc_back'))?.ok : false;
}
async function copy(text) { sfx.click(); try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch { toast(t('acc_mark'), true); } }
async function share(text) { sfx.click(); try { if (navigator.share) await navigator.share({ text }); else await copy(text); } catch (e) { if (e?.name !== 'AbortError') copy(text); } }
export async function newCode() {
  const L = U.acct.link; sfx.click(); if (L.hasCode && !await ask({ title: t('code_new'), body: [el('p', '', t('code_new_b'))], yes: t('code_new'), no: t('cancel') })) return;
  const r = await run(() => L.createCode()); if (!r?.ok) return; const box = el('div', 'codebox', r.code); await ask({ title: t('code_yours'), body: [box, el('p', '', t('code_once')), btn('btn', 'copy', () => copy(r.code), t('copy'))], no: t('code_kept') });
}
async function remove() {
  sfx.click(); if (!await ask({ title: t('del_q'), body: [el('p', '', t('del_b')), el('p', 'note', t('del_money'))], yes: t('go_on'), no: t('cancel') })) return;
  if (!await ask({ title: t('del_sure'), body: [el('p', '', t('del_undo'))], yes: t('del_yes'), no: t('del_no') })) return; const r = await run(() => U.acct.remove(), 'del_done'); if (r?.ok) U.go('home');
}
/** Text fields are kept between redraws so that typing is never lost */
const field = (tag, id, max) => { const e = el(tag); e.id = id; e.maxLength = max; e.autocomplete = 'off'; e.autocapitalize = 'characters'; e.spellcheck = false; e.dir = 'ltr'; return e; }; const code = field('input', 'accCode', 40), text = field('textarea', 'accText', 20000);
export function draw() {
  const a = U.acct, L = a.link, box = $('accIn'), b = (cls, k, f, label) => { const x = btn('btn ' + cls, k, f, t(label)); x.disabled = busy; return x; }; code.placeholder = code.ariaLabel = t('code_here'); text.placeholder = text.ariaLabel = t('bak_here'); const parts = [];
  if (L?.available) {
    if (a.moved) parts.push(el('div', 'why', t('acc_moved'))); else parts.push(Sign.section());
    const linked = L.linked || [], rest = (L.methods || []).filter(m => METHOD[m] && !linked.includes(m));
    if (!a.moved) parts.push(el('section', '', el('h2', '', t('acc_keep')), el('p', '', t('acc_keep_b')), ...linked.filter(m => METHOD[m]).map(m => el('div', 'state', ico('check'), t(m === 'google' ? 'is_google' : 'is_apple'))), b(rest.length ? '' : 'go', 'newcode', newCode, L.hasCode ? 'code_new' : 'code_make'), ...rest.map(m => b('', m, () => { sfx.click(); bring(k => L.signIn(m, k)); }, METHOD[m])), linked.length ? b('alt', 'out', () => { sfx.click(); run(() => L.signOut(), 'acc_out_done'); }, 'acc_out') : null));
    parts.push(el('section', '', el('h2', '', t('acc_move')), el('p', '', t('acc_move_b')), code, b('', 'use', () => { sfx.click(); const v = code.value.trim(); if (!v) { code.focus(); return; } bring(k => L.useCode(v, k)).then(() => { code.value = ''; }); }, 'code_use')));
  } else {
    parts.push(el('section', '', el('div', 'why', t('acc_local')), a.backup ? el('p', '', t('bak_b')) : null, a.backup ? b('go', 'backup', async () => { sfx.click(); let s = ''; try { s = await a.backup(); } catch (e) { console.warn(e); } if (!s) { toast(t('acc_e_fail'), true); return; } text.value = s; share(s); }, 'bak_make') : null));
    if (a.restore) parts.push(el('section', '', el('h2', '', t('bak_put')), el('p', '', t('bak_put_b')), text, b('', 'restore', async () => { sfx.click(); const v = text.value.trim(); if (!v) { text.focus(); return; } if (!await ask({ title: t('bak_put'), body: [el('p', '', t('bak_over'))], yes: t('bak_put'), no: t('cancel') })) return; const r = await run(async () => await a.restore(v), 'acc_back'); if (r?.ok) text.value = ''; }, 'bak_put')));
  }
  if (typeof a.remove === 'function' && !a.moved) parts.push(el('section', '', el('h2', '', t('del')), b('bad', 'remove', remove, 'del'))); fill(box, ...parts);
}
