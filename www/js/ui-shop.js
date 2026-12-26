// Armory (weapons, upgrades, skins, tacticals) and the real-money store.
import { open as signUp } from './ui-sign.js';
import * as E from './economy.js'; import { WEAPONS, MAINS, GADGETS } from './rules.js'; import { sfx } from './audio.js';
import { $, U, el, btn, fill, ico, lpTag, pic, stage, stageMate, ask, toast, purchase, wear, offer, offerBtn, refusal, num, ltr, seasonOf } from './ui-core.js';
const ALL = [...MAINS].sort((a, b) => E.WEAPON_SHOP[a].lp - E.WEAPON_SHOP[b].lp), SKIN_IDS = Object.keys(E.SKINS), TABS = ['weapon', 'upgrades', 'skins', 'tacticals', 'mate'];
let w = 'pistol', tab = 'weapon', look = null, tint = null, gadIcon = () => '';                                             // look = the skin being tried on, null = the one it wears
export const setGadIcon = f => gadIcon = f;
export function openArmory(weapon, at) { w = weapon || U.acct.profile.eq.weapon; if (at) tab = at; look = null; U.go('gear'); $('gearBody').scrollTop = 0; $('weapons').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
const owned = k => U.acct.profile.weapons.includes(k), worn = k => E.skinOf(U.acct.profile, k), pick = f => () => { sfx.click(); f(); armory(); };

export function armory() {
  const p = U.acct.profile, t = U.t, skin = look || worn(w), mine = owned(w), on = p.eq.weapon === w, mt = tab === 'mate'; mt ? stageMate(tint || p.mate.paint, p.mate.role) : stage(w, skin);
  $('tagN').textContent = t(w); $('tagD').textContent = t(w + '_d'); const st = $('tagS'); st.className = mine ? 'own' : ''; st.replaceChildren(ico(mine ? 'check' : 'lock'), mine ? t(on ? 'equipped' : 'owned') : t(E.levelOf(p.xp) < E.WEAPON_SHOP[w].level ? 'from_level' : 'not_owned', E.WEAPON_SHOP[w].level));
  if (mt) { $('tagN').textContent = t('tab_mate'); $('tagD').textContent = p.mate.lv ? t('role_' + p.mate.role) : ''; st.className = p.mate.lv ? 'own' : ''; st.replaceChildren(ico(p.mate.lv ? 'check' : 'lock'), t('lv', p.mate.lv || E.MATE.from)); }
  $('weapons').hidden = mt; fill($('weapons'), ...ALL.map(k => { const b = btn('wp', k, pick(() => { w = k; look = null; }), pic(k, worn(k)), el('span', '', owned(k) ? null : ico('lock'), t(k))); b.ariaPressed = k === w; b.classList.toggle('on', p.eq.weapon === k); return b; }));
  fill($('gearTabs'), ...TABS.map(k => { const b = btn('', k, pick(() => { tab = k; if (k !== 'skins') look = null; tint = null; $('gearBody').scrollTop = 0; }), t('tab_' + k)); b.role = 'tab'; b.ariaSelected = k === tab; return b; })); $('gearTabs').querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  fill($('gearBody'), ...{ weapon: stats, upgrades, skins, tacticals, mate }[tab]()); $('gearBody').dataset.tab = tab;
  const act = $('gearAct'); act.hidden = tab === 'tacticals'; fill(act, mt ? mateAct() : tab === 'skins' ? skinAct(skin) : weaponAct());
}
const state = text => el('div', 'state', ico('check'), text);
function weaponAct() {
  const p = U.acct.profile, t = U.t; if (p.eq.weapon === w) return state(owned(w) ? t('equipped_n', t(w)) : t('try_on'));
  if (owned(w) || E.trying(p, Date.now()) === w) return btn('btn go', 'equip', async () => { await wear('weapon', w); armory(); }, t('equip_n', t(w)));
  const id = w, buy = offerBtn('weapon', id, async () => { await purchase('weapon', id, { art: pic(id, worn(id), 'big'), after: () => U.acct.equip('weapon', id) }); armory(); }); if (!E.canTry(p, id, Date.now())) return buy;
  return el('div', 'duo', btn('btn alt', 'try', async () => { sfx.click(); if (!await ask({ title: t('try_q', t(id)), body: [pic(id, worn(id), 'big'), el('p', '', t('try_note'))], yes: t('try_b') })) return; const r = await U.acct.buy('trial', id); if (r.ok) sfx.equip(); else { sfx.deny(); toast(r.code === 'max' ? t('try_used') : refusal(r.code), true); } armory(); }, t('try_b')), buy);
}
function skinAct(id) {
  const t = U.t, k = w; if (E.SKINS[id].gift && !U.acct.profile.skins.includes(id)) return el('div', 'state off', ico('lock'), t('gift_earn')); if (E.SKINS[id].season && !U.acct.profile.skins.includes(id)) return el('div', 'state off', ico('lock'), E.SKINS[id].pass ? t('pass_earn', E.SKINS[id].season) : t('season_earn', seasonOf(id)));
  if (!U.acct.profile.skins.includes(id)) return offerBtn('skin', id, async () => { const mine = owned(k); if (await purchase('skin', id, { art: pic(k, id, 'big'), note: t('skin_all'), after: mine && (() => U.acct.equip('skin', id, k)) })) look = mine ? null : id; armory(); });
  if (!owned(k)) return el('div', 'state off', ico('lock'), t('need_weapon', t(k))); if (worn(k) === id) return state(t('equipped_n', t('s_' + id)));
  return btn('btn go', 'equip', async () => { if (await wear('skin', id, k)) look = null; armory(); }, t('equip_n', t('s_' + id)));
}
/* Bars: light = the stock weapon, orange = what upgrades added */
function stats() {
  const t = U.t, b = WEAPONS[w], u = E.tuned(U.acct.profile, w), S = x => 1 / (x.spread * (x.recoil ?? 1) + 3), rows = [
    ['dmg', b.dmg / 75, u.dmg / 75, u.dmg], ['rate', 75 / b.cd, 75 / u.cd, t('per_min', Math.round(60000 / u.cd))], ['magz', Math.sqrt(b.mag / 120), Math.sqrt(u.mag / 120), t('rounds', u.mag)],
    ['u_reload', 1100 / b.reload, 1100 / u.reload, t('secs', (u.reload / 1000).toFixed(2))], ['u_steady', S(b) * 3.4, S(u) * 3.4, u.recoil < 1 ? ltr('+' + Math.round((1 - u.recoil) * 100) + '%') : t('stock')]];
  return [el('div', 'stats', ...rows.flatMap(([k, a, z, v]) => { const i = el('i', 'bar two'), up = el('u'), base = el('b'); const c = x => Math.max(.04, Math.min(1, x)); up.style.transform = `scaleX(${c(z)})`; base.style.transform = `scaleX(${c(a)})`; i.append(up, base); return [el('span', '', t(k)), i, el('span', 'v' + (z > a + .001 ? ' up' : ''), String(v))]; }))];
}
export function effect(p, weapon, u) {                                  // what the next level does, in the player's units
  const l = p.up[weapon]?.[u] || 0, at = n => E.tuned({ ...p, up: { ...p.up, [weapon]: { ...p.up[weapon], [u]: n } } }, weapon), a = at(l), t = U.t, S = E.UPGRADES[u].step * 100, end = l >= E.UPGRADES[u].max;
  if (u === 'mag') { if (end) return t('rounds', a.mag); const b = at(l + 1); return b.mag > a.mag ? t('fx_mag', a.mag, b.mag) : t('fx_same', a.mag, at(Math.min(E.UPGRADES[u].max, l + 2)).mag); }
  if (u === 'reload') { const s = x => (x.reload / 1000).toFixed(2); return end ? t('secs', s(a)) : t('fx_reload', s(a), s(at(l + 1))); }
  return end ? t('fx_steady1', Math.round(l * S)) : l ? t('fx_steady', Math.round(l * S), Math.round((l + 1) * S)) : t('fx_steady1', Math.round(S));
}
function upgrades() {
  const p = U.acct.profile, t = U.t, mine = owned(w), k = w;
  const rows = Object.keys(E.UPGRADES).map(u => {
    const l = p.up[k]?.[u] || 0, id = `${k}.${u}`, o = offer('upgrade', id), pips = el('span', 'pips', ...Array.from({ length: E.UPGRADES[u].max }, (_, i) => el('i', i < l ? 'on' : ''))); pips.role = 'img'; pips.ariaLabel = t('lv_of', l, E.UPGRADES[u].max);
    const b = o.state === 'max' ? el('span', 'upmax', t('max')) : mine ? btn('chip buy' + (o.state === 'buy' ? '' : ' no'), id, async () => { await purchase('upgrade', id, { note: effect(p, k, u) }); armory(); }, lpTag(o.lp)) : null; if (b?.dataset.k) b.ariaLabel = `${t('buy')} ${t('u_' + u)}: ${num(o.lp)} ${t('lp')}`;
    return el('div', 'upg', ico(u), el('div', '', el('b', '', t('u_' + u)), pips, el('small', '', effect(p, k, u))), b);
  }); if (!mine) rows.push(el('p', 'note', t('up_own', t(k)))); return rows;
}
function skins() {
  const p = U.acct.profile, t = U.t, now = look || worn(w), lv = E.levelOf(p.xp);
  return [el('div', 'grid sk', ...SKIN_IDS.filter(id => !E.SKINS[id].gift || p.skins.includes(id) || E.holidayOn(E.dayOf(Date.now()))).map(id => {
    const s = E.SKINS[id], has = p.skins.includes(id), b = btn('skin r-' + s.rarity, id, pick(() => look = id === worn(w) ? null : id), pic(w, id), el('b', '', t('s_' + id)), el('small', '', t('r_' + s.rarity)), has ? el('span', 'pr' + (worn(w) === id ? ' on' : ''), ico('check')) : s.gift ? el('span', 'pr', t('a_gift')) : s.season ? el('span', 'pr', s.pass ? t('season_pass') : t('season_n', seasonOf(id))) : lv < s.level ? el('span', 'pr', ico('lock'), t('lv', s.level)) : el('span', 'pr', lpTag(s.lp))); b.ariaPressed = id === now; return b;
  }))];
}
function tacticals() {
  const S = U.S, t = U.t; return [el('p', 'note', t('pick2')), el('div', 'grid', ...Object.keys(GADGETS).map(g => { const i = el('span', 'gi'); i.innerHTML = gadIcon(g); const b = btn('opt', g, () => { sfx.equip(); if (!S.gads.includes(g)) { S.gads = [S.gads[1], g]; U.save(); } armory(); }, i, t(g), el('small', '', t(g + '_d'))); b.ariaPressed = S.gads.includes(g); return b; }))];
}

/* The companion: what it does, its level, its paint */
function mate() {
  const p = U.acct.profile, m = p.mate, t = U.t; if (!m.lv) return [el('p', 'note', t('mate_lock')), el('p', 'note', t('mate_when'))]; const o = offer('mate', 'level'), pips = el('span', 'pips', ...Array.from({ length: E.MATE.max }, (_, i) => el('i', i < m.lv ? 'on' : ''))); pips.role = 'img'; pips.ariaLabel = t('lv_of', m.lv, E.MATE.max);
  const up = o.state === 'max' ? el('span', 'upmax', t('max')) : btn('chip buy' + (o.state === 'buy' ? '' : ' no'), 'mate.level', async () => { await purchase('mate', 'level', { note: t('mate_fx') }); armory(); }, o.state === 'level' ? ico('lock') : null, o.state === 'level' ? t('lv', o.level) : lpTag(o.lp));
  return [el('p', 'note', t('mate_when')), el('div', 'upg', ico('mag'), el('div', '', el('b', '', t('lv', m.lv)), pips, el('small', '', t('mate_fx'))), up), el('div', 'grid three', ...E.MATE.roles.map(r => { const b = btn('opt', 'role.' + r, async () => { if (m.role !== r) await wear('role', r); armory(); }, t('role_' + r), el('small', '', t('role_' + r + '_d'))); b.ariaPressed = m.role === r; return b; })),
    el('div', 'grid five', ...Object.keys(E.MATE.paint).map(k => { const has = m.paints.includes(k), q = E.MATE.paint[k], s = el('span', 'dab p-' + k), b = btn('skin', 'paint.' + k, pick(() => tint = k === m.paint ? null : k), s, el('b', '', t('pa_' + k)), has ? el('span', 'pr' + (m.paint === k ? ' on' : ''), ico('check')) : E.levelOf(p.xp) < q.level ? el('span', 'pr', t('lv', q.level)) : el('span', 'pr', lpTag(q.lp))); b.ariaPressed = k === (tint || m.paint); return b; }))];
}
function mateAct() {
  const m = U.acct.profile.mate, t = U.t, k = tint || m.paint; if (!m.lv) return el('div', 'state off', ico('lock'), t('need_level', E.MATE.from)); if (k === m.paint) return state(t('equipped_n', t('pa_' + k)));
  if (m.paints.includes(k)) return btn('btn go', 'equip', async () => { if (await wear('paint', k)) tint = null; armory(); }, t('equip_n', t('pa_' + k)));
  return offerBtn('paint', k, async () => { if (await purchase('paint', k, { after: () => U.acct.equip('paint', k) })) tint = null; armory(); });
}

/* Store: a price is only ever the text the store sent */
let prices = null, asking = false, paying = '', ask4 = 0; const once = (p, id) => E.PRODUCTS[id].type === 'once' && p.bought.some(b => b.id === id);
export async function openStore() { U.go('store'); $('store').scrollTop = 0; ask4++; prices = null; asking = false; store(); }
async function load() { const s = U.acct.store, n = ++ask4; asking = true; let got = []; try { got = await s.products(); } catch (e) { console.warn(e); } if (n !== ask4) return; asking = false; prices = new Map(got.filter(x => x && Object.hasOwn(E.PRODUCTS, x.id) && (x.price || x.iqd)).map(x => [x.id, x.iqd ? U.t('iqd', x.iqd) : String(x.price)])); store(); }
export function store() {
  const t = U.t, p = U.acct.profile, s = U.acct.store, ids = Object.keys(E.PRODUCTS), packs = ids.filter(i => E.PRODUCTS[i].type === 'consumable' && !E.PRODUCTS[i].give.pass), sets = ids.filter(i => !packs.includes(i) && !E.PRODUCTS[i].old && !/^(gun|skin|set)_/.test(i));
  if (s.available && !prices && !asking) load();                          // the store can also open later, while this screen is showing
  const foot = (id, all) => {
    if (E.PRODUCTS[id].give.pass && p.season.pass && p.season.n === E.seasonOn(E.dayOf(Date.now())).n) return el('div', 'state', ico('check'), t('pass_on')); if (once(p, id) || all) return el('div', 'state', ico('check'), t(once(p, id) ? 'bought_once' : 'own_all')); if (!s.available) return null; if (!prices) return el('div', 'state off', t('loading')); const price = prices.get(id); if (!price) return el('div', 'state off', t('not_sold'));
    const b = btn('btn go', id, () => pay(id), paying === id ? t('paying') : price); b.disabled = !!paying; b.ariaLabel = `${t('buy')} ${titleOf(id)}: ${price}`; return b;
  };
  const set = id => { if (E.PRODUCTS[id].give.pass) { const n = E.seasonOn(E.dayOf(Date.now())).n, sk = E.passSkins(n), lp = Array.from({ length: E.SEASON_TIERS + 1 }, (_, i) => E.passReward(n, i).lp).reduce((a, b) => a + b, 0), li = x => el('li', '', ico('plus'), x); return el('article', 'set', el('div', 'art n2', ...sk.map(x => pic('rifle', x))), el('h3', '', `${t('season_pass')} ${num(n)}`), el('ul', '', ...sk.map(x => li(t('skin_n', t('s_' + x)))), li(t('pass_lp', lp)), li(t('pass_b'))), foot(id)); }
    const g = E.PRODUCTS[id].give, ws = g.weapons || [], sk = g.skins || [], all = ws.every(x => p.weapons.includes(x)) && sk.every(x => p.skins.includes(x)), it = (txt, has) => el('li', has ? 'has' : '', ico(has ? 'check' : 'plus'), txt, has ? el('small', '', t('owned')) : null);
    return el('article', 'set', el('div', 'art n' + (ws.length || sk.length), ...(ws.length ? ws.map(x => pic(x, sk[0] || 'black')) : sk.map(x => pic('rifle', x)))), el('h3', '', titleOf(id)), el('ul', '', ...ws.map(x => it(t(x) + t('comma') + t(x + '_d'), p.weapons.includes(x))), ...sk.map(x => it(t('skin_n', t('s_' + x)), p.skins.includes(x))), g.lp ? it(t('n_lp', g.lp)) : null), foot(id, all));
  };
  // One card for a weapon and its finish: the weapon, the finish, or both together
  const pair = w => { const [k] = E.PAIRS[w], hasW = p.weapons.includes(w), hasS = p.skins.includes(k), P = E.PRODUCTS, off = Math.round((1 - P['set_' + w].usd / (P['gun_' + w].usd + P['skin_' + k].usd)) * 100), col = (label, id, has, hot) => el('div', 'way' + (hot ? ' hot' : ''), el('span', '', label), has ? el('div', 'state', ico('check'), t('owned')) : foot(id));
    return el('article', 'set pair', el('div', 'art n1', pic(w, k)), el('h3', '', t(w), el('small', '', t(w + '_d'))), el('p', 'fin', t('skin_n', t('s_' + k)), P['gun_' + w].give.lp ? el('span', '', '+ ' + t('n_lp', P['gun_' + w].give.lp)) : null), el('div', 'ways', col(t('only_gun'), 'gun_' + w, hasW), col(t('only_skin'), 'skin_' + k, hasS), hasW || hasS ? null : col(t('both'), 'set_' + w, false, off > 0 && t('save_n', off))), hasW || hasS ? null : el('p', 'off', t('save_n', off))); };
  const why = !s.available && el('div', 'why', t('store_' + (['web', 'setup', 'offline'].includes(s.reason) ? s.reason : 'offline')));
  const how = s.available && s.way === 'wayl' && el('p', paying && paying !== 'restore' ? 'why' : 'note', t(paying && paying !== 'restore' ? 'pay_wait' : 'pay_note'));
  const debt = U.acct.debt > 0 && el('div', 'why', t('debt', U.acct.debt));
  fill($('storeIn'), why, how, debt, el('p', 'note', t('store_note')), el('h2', '', t('guns')), el('div', 'sets', ...Object.keys(E.PAIRS).map(pair)), el('h2', '', t('sets')), el('div', 'sets', ...sets.map(set)), el('h2', '', t('packs')), el('div', 'packs', ...packs.map(id => el('article', 'pack', ico('lp'), el('b', '', num(E.PRODUCTS[id].give.lp)), el('small', '', t('lp')), foot(id)))), s.available && (() => { const b = btn('btn alt', 'restore', restore, t('restore')); b.disabled = !!paying; return b; })());
}
let guestOk = false;
const titleOf = id => E.PRODUCTS[id].type === 'consumable' && !E.PRODUCTS[id].give.pass ? U.t('n_lp', E.PRODUCTS[id].give.lp) : id.startsWith('gun_') ? U.t(id.slice(4)) : id.startsWith('skin_') ? U.t('skin_n', U.t('s_' + id.slice(5))) : id.startsWith('set_') ? `${U.t(id.slice(4))} + ${U.t('skin_n', U.t('s_' + E.PAIRS[id.slice(4)][0]))}` : U.t(id);
async function pay(id) {
  if (paying) return; sfx.click(); const s = U.acct.store, l = U.acct.link || {};
  // The dialog comes first and its button leads on, because the browser only opens the payment page right after a tap.
  if (s.way === 'wayl' && !l.user && !(l.linked || []).length && !l.hasCode && !guestOk) { const a = await ask({ title: U.t('pay_guest_t'), body: [el('p', '', U.t('pay_guest_b'))], yes: U.t('w_new'), no: U.t('pay_guest_go') }); if (a) return signUp('new'); if (a === null) return; guestOk = true; }
  if (s.way === 'wayl') $('store').scrollTop = 0; paying = id; store(); let r; try { r = await U.acct.store.purchase(id); } catch (e) { console.warn(e); r = { ok: false, code: 'failed' }; } paying = ''; store();
  if (r.ok) { sfx.buy(); await ask({ title: U.t('bought', titleOf(id)), body: [E.PRODUCTS[id].give.weapons || E.PRODUCTS[id].give.skins || E.PRODUCTS[id].give.pass ? worn2() : null, el('p', '', U.t('thanks_b'))].filter(Boolean), no: U.t('done') }); return; }
  if (r.code === 'pending') { sfx.click(); await ask({ title: U.t('pay_pending'), body: [el('p', '', U.t('pay_pending_b'))], no: U.t('done') }); return; } if (r.code !== 'cancelled') sfx.deny(); toast(U.t({ cancelled: 'pay_cancelled', unavailable: 'pay_unavailable' }[r.code] || 'pay_failed'), r.code !== 'cancelled');
}
/** After a purchase: the weapon as it is now in the player's hands */
const worn2 = () => { const p = U.acct.profile, w = p.eq.weapon; return el('div', 'nowon', pic(w, E.skinOf(p, w)), el('b', '', ico('check'), U.t('equipped_n', U.t(w)))); };
async function restore() { if (paying) return; sfx.click(); paying = 'restore'; store(); let r; try { r = await U.acct.store.restore(); } catch { r = { ok: false }; } paying = ''; store(); toast(r.ok ? U.t('restored', r.count) : U.t('restore_fail'), !r.ok); }
