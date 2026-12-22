// Friends, clans and leaderboards. Only there when a server is connected. Names come from other people: always written as plain text, never as markup.
import * as E from './economy.js'; import { $, U, el, btn, fill, ico, medal, badge, ask, toast, num } from './ui-core.js'; import { t } from './i18n.js'; import { sfx } from './audio.js';
let tab = 'friends', kind = 'season', scope = 'world', busy = false, turn = 0; const got = { friends: null, clan: null, board: null }, S = () => U.acct.social;
const CODES = ['offline', 'wrong', 'limit', 'taken', 'rude', 'short', 'full', 'self'], said = r => t((['offline', 'wrong', 'limit'].includes(r?.code) ? 'acc_e_' : 'soc_e_') + (CODES.includes(r?.code) ? r.code : 'fail'));
export function open() { tab = 'friends'; for (const k in got) got[k] = null; U.go('social'); $('social').scrollTop = 0; load(); }
const refused = r => { sfx.deny(); toast(said(r), true); };
async function load(more = false) {
  const n = ++turn, k = tab; busy = false; let r; try { r = await (k === 'friends' ? S().friends() : k === 'clan' ? S().clan() : S().board(kind, scope, more ? got.board.page + 1 : 0)); } catch (e) { console.warn(e); r = { ok: false }; } if (n !== turn) return;
  if (k === 'board' && more) { if (r?.ok) got.board = { ...r, page: got.board.page + 1, rows: [...got.board.rows, ...r.rows] }; else refused(r); } else got[k] = r?.ok ? { ...r, page: 0 } : { ok: false, text: said(r) }; draw();
}
/** One change at a time, then the list again */
async function act(f, done) { if (busy) return false; busy = true; draw(); let r; try { r = await f(); } catch (e) { console.warn(e); r = { ok: false }; } busy = false; if (r?.ok) { sfx.unlock(); if (done) toast(t(done)); await load(); return true; } refused(r); draw(); return false; }
const inputs = {}; function field(id, label, max, code) { const e = inputs[id] ||= el('input'); e.id = id; e.maxLength = max; e.autocomplete = 'off'; e.spellcheck = false; e.placeholder = e.ariaLabel = t(label); if (code) { e.dir = 'ltr'; e.autocapitalize = 'characters'; } return e; }
const nameField = me => { const e = field('socMe', 'yourname', 14); if (document.activeElement !== e && !busy) e.value = me.name || U.S.name || ''; return e; };
const val = id => inputs[id].value.trim(), clear = id => { inputs[id].value = ''; };
const go = (k, label, f, cls = '') => { const b = btn('btn ' + cls, k, () => { sfx.click(); f(); }, t(label)); b.disabled = busy; return b; };
const name = p => { const n = el('span', 'nm', p.name); return p.tag ? el('span', 'nmt', el('b', 'tag', p.tag), n) : n; };
const person = (p, f, ...right) => { const b = btn('pp', 'p' + p.id, () => { sfx.click(); f(p); }, badge(p.level || 1, 'sm'), medal(p.medal), name(p), ...right); return b; };
const mine = (label, code) => el('div', 'mycode', el('div', '', el('small', '', t(label)), el('b', '', code)), btn('chip', 'share' + label, async () => { sfx.click(); try { if (navigator.share) await navigator.share({ text: code }); else { await navigator.clipboard.writeText(code); toast(t('copied')); } } catch { } }, t('share')));
async function sure(title, text, yes) { return ask({ title, body: [el('p', '', t(text))], yes: t(yes), no: t('cancel') }); }
/** What can be done about somebody. Reporting and blocking are always within reach. */
function card(p, own) {
  const row = (k, label, f, cls = '') => btn('btn ' + cls, k, async () => { sfx.click(); $('dlg').querySelector('[data-k=no]').click(); setTimeout(f, 0); }, t(label));
  ask({ title: p.name, body: [el('p', 'note', t('lv', p.level || 1)), ...own.map(x => row(...x)), row('report', 'report', async () => { if (await sure(t('report'), 'report_b', 'report')) act(() => S().report(p.id), 'report_done'); }), row('block', 'block', async () => { if (await sure(t('block'), 'block_b', 'block')) act(() => S().block(p.id), 'block_done'); })], no: t('close') });
}
const wait = x => x ? x.ok === false ? el('div', 'state off', x.text) : null : el('div', 'state off', t('loading'));
function friends() {
  const x = got.friends, me = S().me || {}, out = [el('section', '', el('div', 'row', nameField(me), go('name', 'save', () => val('socMe') ? act(() => S().setName(val('socMe'))) : inputs.socMe.focus())), me.code ? mine('friend_code', me.code) : null, el('div', 'row', field('socFriend', 'friend_add_code', 14, true), go('add', 'add', async () => { if (!val('socFriend')) return inputs.socFriend.focus(); if (await act(() => S().addFriend(val('socFriend')), 'friend_asked')) clear('socFriend'); })))]; const w = wait(x); if (w) return [...out, w];
  if (x.requests?.length) out.push(el('section', '', el('h2', '', t('friend_requests')), ...x.requests.map(p => el('div', 'req', person(p, () => card(p, [])), el('div', 'row', go('yes' + p.id, 'accept', () => act(() => S().answer(p.id, true)), 'go'), go('no' + p.id, 'decline', () => act(() => S().answer(p.id, false)), 'alt'))))));
  out.push(el('section', '', el('h2', '', t('soc_friends')), ...(x.friends?.length ? x.friends.map(p => person(p, () => card(p, [['unfriend', 'friend_remove', async () => { if (await sure(p.name, 'friend_remove_b', 'friend_remove')) act(() => S().removeFriend(p.id)); }]]))) : [el('p', '', t('friends_none'))]))); return out;
}
function clan() {
  const x = got.clan, w = wait(x); if (w) return [w]; const c = x.clan;
  if (!c) return [el('section', '', el('h2', '', t('clan_join')), el('div', 'row', field('socClan', 'clan_code', 14, true), go('cjoin', 'join', async () => { if (!val('socClan')) return inputs.socClan.focus(); if (await act(() => S().joinClan(val('socClan')))) clear('socClan'); }))), el('section', '', el('h2', '', t('clan_new')), el('p', 'note', t('clan_rules')), field('socName', 'clan_name', 20), field('socTag', 'clan_tag', 4, true), go('cnew', 'clan_new', async () => { const n = val('socName'), g = val('socTag'); if (!n) return inputs.socName.focus(); if (!g) return inputs.socTag.focus(); if (await act(() => S().createClan(n, g.toUpperCase()))) { clear('socName'); clear('socTag'); } }, 'go'))];
  const me = S().me?.id; return [el('section', '', el('div', 'clanh', el('b', 'tag', c.tag), el('h2', 'nm', c.name)), c.code ? mine('clan_code', c.code) : null), el('section', '', el('h2', '', t('clan_members', c.members.length)), ...c.members.map(p => person(p, () => p.id === me ? 0 : card(p, c.owner && !p.owner ? [['kick', 'clan_kick', async () => { if (await sure(p.name, 'clan_kick_b', 'clan_kick')) act(() => S().kick(p.id)); }]] : []), p.owner ? el('small', '', t('clan_leader')) : null))), go('cleave', 'clan_leave', async () => { if (await sure(c.name, 'clan_leave_b', 'clan_leave')) act(() => S().leaveClan()); }, 'alt')];
}
function board() {
  const seg = (list, cur, f) => el('div', 'pickrow', ...list.map(([k, label]) => { const b = btn('', 'b' + k, () => { sfx.click(); f(k); got.board = null; draw(); load(); }, t(label)); b.ariaPressed = k === cur; return b; })), head = el('section', '', seg([['season', 'bo_season'], ['kills', 'st_kills'], ['wave', 'st_bestWave']], kind, k => kind = k), seg([['world', 'bs_world'], ['friends', 'soc_friends'], ['clan', 'soc_clan']], scope, k => scope = k)), x = got.board, w = wait(x); if (w) return [head, w];
  const line = (r, own) => el('div', 'brow' + (r.me || own ? ' me' : '') + (r.rank <= 3 ? ' top' + r.rank : ''), el('b', 'rk', num(r.rank)), own && !r.name ? el('span', 'nm', S().me?.name || t('you')) : name(r), el('span', 'val', num(r.value)));
  const here = x.rows.some(r => r.me); return [head, el('section', '', ...(x.rows.length ? x.rows.map(r => line(r)) : [el('p', '', t('board_none'))]), !here && x.me ? el('div', 'gap') : null, !here && x.me ? line({ ...x.me }, true) : null, x.more ? go('more', 'show_more', () => load(true), 'alt') : null)];
}
export function draw() {
  if (!S()?.available) { fill($('socIn'), el('div', 'why', t('acc_e_offline'))); return; } const tabs = el('div', 'seg', ...['friends', 'clan', 'board'].map(k => { const b = btn('', 't' + k, () => { sfx.click(); tab = k; got[k] = null; draw(); load(); }, t('soc_' + k)); b.role = 'tab'; b.ariaSelected = k === tab; return b; })); tabs.role = 'tablist';
  fill($('socIn'), tabs, ...{ friends, clan, board }[tab]());
}
