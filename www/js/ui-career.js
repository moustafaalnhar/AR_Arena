// Career (level track, missions, medals, lifetime numbers) and the rewards shown after a match.
import * as E from './economy.js'; import { WEAPONS } from './rules.js'; import { sfx } from './audio.js';
import { $, U, el, btn, fill, ico, lpTag, badge, medal, bar, pic, stage, ask, num, calm, purchase, wear, offerBtn, offer, ltr, emblem } from './ui-core.js';
const inLevel = xp => { const n = E.levelOf(xp), a = E.xpFor(n), z = E.xpFor(n + 1), top = n >= E.MAX_LEVEL; return { n, have: xp - a, need: z - a, part: top ? 1 : (xp - a) / (z - a), top }; };
const xpText = l => l.top ? U.t('top_level') : `${ltr(`${num(l.have)} / ${num(l.need)}`)} ${U.t('xp')}`;

/** Level, XP, medal and balance on the home screen */
export function playerBar() {
  const p = U.acct.profile, l = inLevel(p.xp); $('meCard').replaceChildren(medal(p.eq.medal, 's44') || badge(l.n), el('span', 'mx', el('b', '', U.t('lv', l.n), U.acct.link?.available ? el('i', 'who', U.acct.link.user || U.t('a_guest')) : null), bar(l.part), l.top ? '' : el('small', '', ltr(`${num(l.have)} / ${num(l.need)}`))));   // the number stands in the text, so a medal can take the badge's place $('meCard').ariaLabel = `${U.t('career')}. ${U.t('lv', l.n)}. ${xpText(l)}`;
  for (const id of ['meLp', 'barLp']) { $(id).replaceChildren(ico('lp'), el('b', '', num(p.lp)), ico('plus', 'plus')); $(id).ariaLabel = `${num(p.lp)} ${U.t('lp')}. ${U.t('store')}`; }
}
const todays = p => { const d = E.dayOf(Date.now()), fresh = p.daily.day !== d; return E.missionsOn(d).map(id => ({ id, goal: E.MISSIONS[id].goal, lp: E.MISSIONS[id].lp, n: fresh ? 0 : p.daily.prog[id] || 0, done: !fresh && p.daily.done.includes(id) })); };
const thisWeek = p => { const w = E.weekOf(E.dayOf(Date.now())), fresh = p.weekly?.week !== w; return E.weeklyOn(w).map(id => ({ id, goal: E.WEEKLY[id].goal, lp: E.WEEKLY[id].lp, n: fresh ? 0 : p.weekly.prog[id] || 0, done: !fresh && p.weekly.done.includes(id) })); };
const mission = id => E.MISSIONS[id] || E.WEEKLY[id], missionRow = m => el('div', 'mis' + (m.done ? ' done' : ''), el('div', '', el('b', '', U.t('mi_' + mission(m.id).stat, m.goal)), bar(m.n / m.goal)), el('span', 'c', ltr(`${num(m.n)} / ${num(m.goal)}`)), m.done ? ico('check') : lpTag(m.lp, true));
function season(p) {                                                    // free track of thirty tiers; the days left are only stated, once
  const t = U.t, day = E.dayOf(Date.now()), s = E.seasonOn(day), xp = p.season?.n === s.n ? p.season.xp : 0, pass = p.season?.n === s.n && !!p.season.pass, n = E.tierOf(xp), full = n >= E.SEASON_TIERS;
  const track = el('div', 'track', ...Array.from({ length: E.SEASON_TIERS }, (_, i) => { const k = i + 1, r = E.tierReward(s.n, k), sk = r.skins?.[0], got = k <= n; return el('div', 'tk tier' + (got ? ' won' : k === n + 1 ? ' next' : '') + (sk ? ' big' : ''), el('b', 'tn', num(k)), sk ? pic(p.eq.weapon, sk) : null, sk ? el('b', '', t('s_' + sk)) : null, got ? ico('check') : lpTag(r.lp, true), (() => { const q = E.passReward(s.n, k), z = el('span', 'pas' + (pass ? '' : ' off') + (pass && got ? ' in' : ''), q.skins ? pic(p.eq.weapon, q.skins[0]) : null, pass ? null : ico('lock'), lpTag(q.lp, true)); z.title = t('season_pass'); return z; })()); })); track.dataset.keep = 'season';
  return el('section', 'wide', el('div', 'lvrow', emblem(s.n, 's64'), el('span', 'mx', el('span', 'top', el('b', '', t('season_n', s.n)), el('small', '', t('season_left', s.ends - day))), bar(full ? 1 : xp % E.TIER_XP / E.TIER_XP), el('small', '', full ? t('season_full') : t('tier_next', E.TIER_XP - xp % E.TIER_XP, n + 1)))), track, el('p', 'note', t('season_free')), pass ? el('div', 'state', ico('check'), t('pass_on')) : btn('btn alt', 'pass', () => { sfx.click(); U.store(); }, t('season_pass')));
}
export function career() {
  const p = U.acct.profile, t = U.t, l = inLevel(p.xp);
  const track = el('div', 'track', ...Array.from({ length: Math.min(14, E.MAX_LEVEL - l.n) }, (_, i) => { const n = l.n + 1 + i, r = E.levelReward(n), wp = r.weapons?.[0], sk = r.skins?.[0]; return el('div', 'tk' + (i ? '' : ' next') + (wp || sk ? ' big' : ''), badge(n, 'sm'), wp ? pic(wp, 'black') : sk ? pic('rifle', sk) : null, wp || sk ? el('b', '', wp ? t(wp) : t('skin_n', t('s_' + sk))) : null, lpTag(r.lp, true)); }));
  const med = Object.entries(E.MEDALS).map(([id, m]) => {
    const has = p.medals.includes(id), n = m.earn ? Math.min(m.earn[1], p.stats[m.earn[0]]) : 0, o = !has && !m.earn && offer('medal', id), b = btn('md' + (has ? ' has' : '') + (p.eq.medal === id ? ' on' : ''), id, () => showMedal(id), medal(id), el('b', '', t('m_' + id)), has ? el('small', '', t(p.eq.medal === id ? 'equipped' : m.earn ? 'earned' : 'owned')) : m.earn ? el('small', '', ltr(`${num(n)} / ${num(m.earn[1])}`)) : o.state === 'level' ? el('small', '', t('lv', m.level)) : lpTag(m.lp), !has && m.earn ? bar(n / m.earn[1]) : null); return b;
  });
  const S = ['matches', 'wins', 'kills', 'heads', 'bosses', 'waves', 'gadgets', 'bestWave', 'bestScore'];
  const box = $('careerIn'), at = Object.fromEntries([...box.querySelectorAll('.track[data-shown]')].map(e => [e.dataset.keep, e.scrollLeft])); track.dataset.keep = 'level'; fill(box,
    el('section', 'wide', el('div', 'lvrow', badge(l.n), el('span', 'mx', el('b', '', t('lv', l.n)), bar(l.part), el('small', '', l.top ? xpText(l) : t('to_next', l.need - l.have, l.n + 1))))), season(p), track.childElementCount ? el('section', 'wide', el('h2', '', t('track')), track) : null,
    el('section', '', el('h2', '', t('missions')), el('p', 'note', t('missions_d')), ...todays(p).map(missionRow)), el('section', '', el('h2', '', t('weekly')), el('p', 'note', t('weekly_d')), ...thisWeek(p).map(missionRow)), el('section', 'tall', el('h2', '', t('medals')), el('div', 'medals', ...med)), el('section', '', el('h2', '', t('stats')), el('dl', 'life', ...S.map(k => el('div', '', el('dt', '', t('st_' + k)), el('dd', '', num(p.stats[k])))))));
  for (const e of box.querySelectorAll('.track')) { const k = e.dataset.keep, next = e.querySelector('.next'); if (!e.clientWidth) continue; e.dataset.shown = '1'; if (k in at) e.scrollLeft = at[k]; else if (next) { const a = e.getBoundingClientRect(), b = next.getBoundingClientRect(); e.scrollLeft += document.documentElement.dir === 'rtl' ? b.right - a.right : b.left - a.left; } }      // starts at the next tier
}
export function openCareer() { $('careerIn').replaceChildren(); U.go('career'); $('career').scrollTop = 0; }
async function showMedal(id) {
  sfx.click(); const p = U.acct.profile, t = U.t, m = E.MEDALS[id], has = p.medals.includes(id), on = p.eq.medal === id, text = m.earn ? t((m.earn[0] === 'bestWave' ? 'me_' : 'mi_') + m.earn[0], m.earn[1]) : t('me_buy'), art = medal(id, 's96' + (has || m.lp ? '' : ' dim')), body = [art, el('p', 'c', text)];
  if (has) { if (await ask({ title: t('m_' + id), body, yes: t(on ? 'take_off' : 'equip'), no: t('close') })) { await wear('medal', on ? null : id); career(); } return; }
  if (m.earn) { const n = Math.min(m.earn[1], p.stats[m.earn[0]]); body.push(bar(n / m.earn[1]), el('p', 'c note', ltr(`${num(n)} / ${num(m.earn[1])}`))); await ask({ title: t('m_' + id), body, no: t('close') }); return; }
  await purchase('medal', id, { art, after: () => U.acct.equip('medal', id) }); career();
}

/* Rewards: XP rolls through the levels, LP counts up, then what was unlocked. A tap finishes it at once. */
let run = null; export const skipRewards = () => run?.(true);
export function stopRewards() { run?.(false); run = null; $('lvUp').hidden = true; }
export function rewards(before, r) {
  stopRewards(); const t = U.t, box = $('ovW'), p = r.profile, gain = p.lp - before.lp, xp = p.xp - before.xp, bd = badge(E.levelOf(before.xp)), num1 = bd.firstChild, line = bar(0, 'fat'), fillB = line.firstChild, txt = el('small', ''), lpv = el('b', '', ltr('+0'));
  const item = (art, title, sub, right) => el('div', 'got', art || '', el('div', '', el('b', '', title), sub ? el('small', '', sub) : null), right || '');
  const items = [...r.got.weapons.map(w => item(pic(w, 'black'), t(w), t('new_weapon'))), ...r.got.skins.map(s => item(pic(p.eq.weapon, s), t('s_' + s), t(E.SKINS[s]?.season ? 'season_skin' : 'new_skin'))), ...(r.got.mate ? [item(ico('check', 'tick'), t('tab_mate'), t('mate_new'))] : []), ...r.got.medals.map(m => item(medal(m, 's44'), t('m_' + m), t('new_medal'))),
    ...r.missions.map(m => item(ico('check', 'tick'), t('mi_' + mission(m).stat, mission(m).goal), t(E.WEEKLY[m] ? 'weekly_done' : 'mission_done'), lpTag(mission(m).lp, true))), ...(r.tiers || []).map(n => item(emblem(p.season.n, 's44'), t('tier_n', n), t('season_n', p.season.n), lpTag(E.tierReward(p.season.n, n).lp + (p.season.pass ? E.passReward(p.season.n, n).lp : 0), true))), ...r.levels.map(n => item(badge(n, 'sm'), t('lv', n), t('level_bonus'), lpTag(E.levelReward(n).lp, true)))];
  const list = el('div', 'gots', ...items), capped = E.DAILY_XP_CAP && p.daily.xp >= E.DAILY_XP_CAP ? 'cap_xp' : r.xp > 0 && r.lp === 0 && p.daily.lp >= E.DAILY_LP_CAP ? 'cap' : '';
  box.replaceChildren(el('div', 'xprow', bd, el('span', 'mx', el('span', 'top', el('b', '', `${ltr('+' + num(xp))} ${t('xp')}`), txt), line), el('span', 'lpn hot', ico('lp'), lpv)), capped ? el('p', 'note', t(capped)) : '', list);
  let at = E.levelOf(before.xp), shown = 0, raf = 0, t0 = 0, tick = 0, hold = 0; const set = v => { const l = inLevel(v); fillB.style.transform = `scaleX(${l.part})`; txt.textContent = xpText(l); return l.n; };
  const level = n => { at = n; num1.textContent = num(n); $('lvN').replaceChildren(badge(n, 'xl')); $('lvT').textContent = t('lv', n); const g = E.levelReward(n), w = g.weapons?.[0], s = g.skins?.[0]; if (w && r.got.weapons.includes(w)) stage(w, 'black'); else if (s && r.got.skins.includes(s)) stage(p.eq.weapon, s); $('lvUp').hidden = false; if (!calm()) $('lvUp').animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,1.2,.4,1)' }); bd.animate?.([{ transform: 'scale(1.35)' }, { transform: 'none' }], 240); };
  const reveal = n => { while (shown < n && shown < items.length) items[shown++].classList.add('in'); };
  const end = (finish) => { cancelAnimationFrame(raf); run = null; if (!finish) return; const n = set(p.xp); if (n > at) { level(n); sfx.level(); } lpv.textContent = ltr('+' + num(gain)); reveal(99); };
  run = end; set(before.xp); if (calm() || (!xp && !gain)) { end(true); return; }
  const T = Math.min(1700, 700 + xp * .7); let clock = -350, prev = 0;                                  // short pause so the eye arrives first
  const step = ts => {
    const dt = prev ? Math.min(60, ts - prev) : 0; prev = ts; if (hold > 0) hold -= dt; else clock += dt; const k = Math.max(0, Math.min(1, clock / T)), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
    if (clock > 0 && k < 1 && ts - tick > 70) { tick = ts; sfx.count(k); } const n = set(before.xp + xp * e); lpv.textContent = ltr('+' + num(gain * e)); if (n > at) { level(n); sfx.level(); hold = 420; }
    if (k >= 1) { const m = Math.floor((clock - T) / 170) + 1; if (m > shown && shown < items.length) { reveal(m); sfx.unlock(); } if (shown >= items.length) { end(true); return; } } raf = requestAnimationFrame(step);
  }; raf = requestAnimationFrame(step);
}
