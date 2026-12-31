// Rooms: the lobby of a team battle with its two sides and settings, the tower marker, and the language and settings boxes.
import { OPTIONS, MODES } from './rules.js'; import { MARKS } from './ui-battle.js'; import { sfx } from './audio.js'; import { LANGS, t, num } from './i18n.js'; import * as Voice from './ui-voice.js'; import * as Ping from './ui-ping.js'; import * as Clips from './ui-clips.js';
import { $, U, el, btn, fill, ico, medal, ask, dismiss, toast } from './ui-core.js';
const click = f => () => { sfx.click(); f(); }, side = n => t(n ? 'teal' : 'red');

/* Team lobby. X: { st, room, hue(sig), scan(player), unscanned(player) } */
const step = (label, list, now, name, set) => { const i = Math.max(0, list.indexOf(now)), b = (d, sign, word) => { const x = btn('sq', label + d, click(() => set(list[i + d])), ico(sign)); x.disabled = i + d < 0 || i + d >= list.length; x.ariaLabel = `${t(label)}: ${t(word)}`; return x; }; return el('div', 'step', el('span', '', t(label)), b(-1, 'minus', 'less'), el('b', '', name(list[i])), b(1, 'plus', 'more')); };
const SIZES = Array.from({ length: OPTIONS.maxTeam + 1 }, (_, i) => i);
export function options(X) {
  const o = X.st.options; if (!o) return null; const T = !!MODES[X.st.mode].teams, siege = X.st.mode === 'siege', set = k => v => X.room.setOptions({ [k]: v }), size = v => v ? num(v) : t('no_limit'), goal = v => v ? num(v) : t('auto');
  if (X.room.isHost) return el('div', 'steps', T && step('team_size', SIZES, o.teamSize, size, set('teamSize')), T && !siege && step('kill_goal', OPTIONS.goal, o.goal, goal, set('goal')), T && !siege && step('minutes', OPTIONS.minutes, o.minutes, num, set('minutes')), siege && o.marker && step('marker_on', Object.keys(MARKS), o.marker, k => t('on_' + k), set('marker')), o.bands && !MODES[X.st.mode].squad && step('bands', ['off', 'on'], o.bands, t, set('bands')), bandCard(X));
  const card = bandCard(X), facts = [T && ['team_size', size(o.teamSize)], T && !siege && ['kill_goal', num(X.st.goal)], T && !siege && ['minutes', num(o.minutes)], siege && o.marker && ['marker_on', t('on_' + o.marker)]].filter(Boolean); if (!facts.length) return card;
  return el('div', 'steps', el('dl', 'facts', ...facts.map(([k, v]) => el('div', '', el('dt', '', t(k)), el('dd', '', v)))), card);
}
/* Armbands: a strip of colour on both upper arms, so that phones know people faster and from farther away */
export const BANDS = { red: '#ff3b2f', blue: '#2f8bff', green: '#2fbf5b', yellow: '#ffd23f', orange: '#ff8a1f', purple: '#c22bff' };
export const bandOf = (st, p) => st.options?.bands !== 'on' || !p || p.waiting ? null : Object.hasOwn(BANDS, p.band) ? p.band : MODES[st.mode].teams ? p.team ? 'blue' : 'red' : null;
export const bandDot = c => { if (!c) return null; const s = el('span', 'bd'); s.style.background = BANDS[c]; s.title = t('c_' + c); s.role = 'img'; s.ariaLabel = t('c_' + c); return s; };
const wearing = c => `<svg viewBox="0 0 120 104" aria-hidden="true"><g fill="#6b7276"><circle cx="60" cy="17" r="13"/><path d="M36 37c3-4 12-6 24-6s21 2 24 6l3 67H33z"/><path d="M36 37c-8 2-12 8-14 17L14 92l12 4 13-37zM84 37c8 2 12 8 14 17l8 38-12 4-13-37z"/></g><g fill="${BANDS[c]}" stroke="#fff" stroke-width="1.600"><path d="M20.500 58l17 5-4.500 12.500-15.800-4.200zM99.500 58l-17 5 4.500 12.500 15.800-4.200z"/></g></svg>`;
function bandCard(X) {
  const { st } = X, c = bandOf(st, st.players.find(p => p.id === st.me)); if (!c) return null; const pic = el('span', 'bp'); pic.innerHTML = wearing(c); const name = el('b', 'bn', bandDot(c), t('c_' + c)); return el('div', 'bcard', pic, el('div', '', el('small', '', t('band_you')), name, el('p', '', t('band_how'))));
}
export function sides(X) {
  const { st } = X, me = st.players.find(p => p.id === st.me), cap = st.options?.teamSize || 0;
  const row = p => { const v = Voice.state(p.id), need = X.unscanned(p), b = btn('pp' + (p.id === st.me ? ' me' : ''), 'p' + p.id, click(() => card(X, p.id)), p.sig && (() => { const s = el('span', 'sw'); s.style.background = X.hue(p.sig); return s; })(), bandDot(bandOf(st, p)), medal(p.medal), el('span', 'nm', p.name), Ping.tag(p.id), v.muted ? ico('micoff', 'dimmed') : v.talking ? ico('mic', 'live') : p.voice ? ico('mic', 'dimmed') : null); return el('div', 'ppr', b, need ? btn('chip', 's' + p.id, click(() => X.scan(p)), t('scan')) : p.id === st.me && X.mustMe ? el('span', 'miss', t('scan_need')) : null); };
  const col = n => { const list = st.players.filter(p => !p.waiting && p.team === n), full = cap && list.length >= cap, mine = me && !me.waiting && me.team === n; return el('div', 'camp t' + n, el('div', 'sh', el('b', '', side(n)), el('span', '', cap ? `${num(list.length)}/${num(cap)}` : num(list.length))), ...list.map(row), mine ? null : full ? el('div', 'state off', t('full')) : btn('btn', 'join' + n, click(() => X.room.send({ t: 'team', team: n })), t('join'))); };
  const wait = st.players.filter(p => p.waiting); return [el('div', 'camps', col(0), col(1)), wait.length ? el('div', 'camp', el('div', 'sh', el('b', '', t('watching'))), ...wait.map(row)) : null];
}
/** What can be done with one player */
function card(X, id) {
  const { st, room } = X, p = st.players.find(x => x.id === id); if (!p) return; const me = id === st.me, act = (k, label, f, cls = 'btn') => btn(cls, k, () => { sfx.click(); dismiss(); f(); }, label), other = p.waiting ? null : 1 - p.team, move = n => act('move' + n, t('move_to', side(n)), () => { if (!room.moveTeam(id, n)) toast(t('team_full'), true); });
  const b = [!me && act('scan', t(p.sig ? 'rescan' : 'scan'), () => X.scan(p)), room.isHost && (other === null ? [move(0), move(1)] : [move(other)]), !me && p.voice && act('mute', t(Voice.state(id).muted ? 'unmute' : 'mute'), () => Voice.mute(id)), room.isHost && !me && act('kick', t('kick'), () => room.kick(id))].flat().filter(Boolean); if (b.length) ask({ title: p.name, body: b, no: t('close') });
}
export const roomNote = X => { const { st } = X, me = st.players.find(p => p.id === st.me), n = [0, 1].map(i => st.players.filter(p => !p.waiting && p.team === i).length); if (me?.waiting) return t('both_full'); if (n[0] + n[1] < MODES[st.mode].min) return t('need', MODES[st.mode].min); if (!n[0] || !n[1]) return t('needTeams'); return st.uneven ? t('uneven', Math.max(...n), Math.min(...n)) : ''; };

/* Tower marker */
const PIC = {
  mk1: '<rect x="30" y="8" width="60" height="64" rx="5" fill="#0d0f10" stroke="#f1efe6" stroke-width="3"/><rect x="38" y="16" width="44" height="44" fill="#f1efe6"/><path d="M43 21h34v34H43zM49 27v10h10V27zM65 27v6h6v-6zM49 43v6h6v-6zM61 39v10h10V39z" fill="#15181a" fill-rule="evenodd"/>',
  mk2: '<path d="M8 74h104" stroke="#f1efe6" stroke-width="3"/><path d="M40 74V48h40v26" fill="#454b4f"/><rect x="47" y="20" width="26" height="28" fill="#f1efe6"/><path d="M51 24h18v18H51zM55 28v5h5v-5zM62 34v5h4v-5z" fill="#15181a" fill-rule="evenodd"/><g fill="none" stroke="#ff5a1f" stroke-width="3"><path d="M30 60H12m6-6l-6 6 6 6M90 60h18m-6-6l6 6-6 6"/></g>',
  mk3: '<rect x="6" y="20" width="56" height="34" rx="4" fill="#0d0f10" stroke="#f1efe6" stroke-width="3" transform="rotate(-6 34 37)"/><path d="M27 44l3-16h10l3 16zM29 24h12v5H29z" fill="#ff5a1f"/><path d="M66 38h16" stroke="#ff5a1f" stroke-width="3" stroke-dasharray="4 4"/><rect x="88" y="26" width="24" height="24" fill="#f1efe6"/><path d="M92 30h16v16H92zM95 33v5h5v-5zM102 39v4h3v-4z" fill="#15181a" fill-rule="evenodd"/>' };
export function marker(box) {
  fill(box, el('p', '', t('marker_why')), el('ol', 'pics', ...Object.keys(PIC).map((k, i) => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 120 80" aria-hidden="true">${PIC[k]}</svg>`; return el('li', '', s, el('b', '', num(i + 1)), el('span', '', t(k))); })), btn('btn go', 'show', click(big), t('mk_show')), btn('btn', 'save', click(save), t('mk_save')));
}
const art = async () => { const m = await import('./marker.js'); return m.markerSvg(); };
async function big() { let svg; try { svg = await art(); } catch (e) { console.warn(e); return; } const b = $('bigMark'), s = el('div', 'mkbox'); s.innerHTML = svg; b.replaceChildren(s, el('span', '', t('mk_close'))); b.hidden = false; U.awake(true); try { await b.requestFullscreen?.({ navigationUI: 'hide' }); } catch { } b.onclick = () => { b.hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); U.awake(false); }; }
async function save() {                                               // a picture to print or send; where the phone allows neither, the player is told how to get one
  try {
    const W = 1654, H = 2339, svg = (await import('./tower.js')).markerPoster(await art(), { title: t('name'), line: t('mk3') }).replace('<svg', `<svg width="${W}" height="${H}"`), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H); URL.revokeObjectURL(url);
    const blob = await new Promise(r => c.toBlob(r, 'image/png')), file = new File([blob], 'ar-arena-tower.png', { type: 'image/png' }); if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    if (window.Capacitor?.isNativePlatform?.()) { toast(t('mk_shot')); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) { if (e?.name !== 'AbortError') { console.warn(e); toast(t('mk_shot')); } }
}

/* Language and settings */
export function languages(cur, pick) { const b = LANGS.map(l => { const x = btn('lg', 'l' + l.id, () => { sfx.click(); dismiss(); pick(l.id); }, l.name); x.lang = l.tag; x.dir = 'auto'; x.ariaPressed = l.id === cur; return x; }); ask({ title: t('language'), body: [el('div', 'langs', ...b)], no: t('close') }); }
export async function settings({ lang, sound, setSound, tune, setTune, more = [], info = '', train, tour, pickLang, account }) {
  const clips = await Clips.setting();
  const snd = btn('setr', 'snd', () => { sound = !sound; setSound(sound); sfx.toggle(sound); s.textContent = t(sound ? 'on' : 'off'); }, el('span', '', t('sound'))), s = el('b', '', t(sound ? 'on' : 'off')); snd.append(s);
  const mv = el('b', '', t(tune ? 'on' : 'off')), mus = btn('setr', 'music', () => { tune = !tune; setTune(tune); sfx.toggle(tune); mv.textContent = t(tune ? 'on' : 'off'); }, el('span', '', t('music')), mv);
  ask({ title: t('settings'), body: [btn('setr', 'lang', () => { sfx.click(); languages(lang, pickLang); }, el('span', '', t('language')), el('b', '', LANGS.find(l => l.id === lang).name)), snd, mus, ...more.map(([k, list, get, set]) => { const say = n => /%$/.test(n) ? n : t(n), v = el('b', '', say(get())); return btn('setr', k, () => { const n = list[(list.indexOf(get()) + 1) % list.length]; set(n); n === 'off' || n === 'on' ? sfx.toggle(n === 'on') : sfx.click(); v.textContent = say(n); }, el('span', '', t(k)), v); }), clips, btn('setr', 'train', () => { sfx.click(); dismiss(); train(); }, el('span', '', t('train'))), btn('setr', 'tour', () => { sfx.click(); dismiss(); tour(); }, el('span', '', t('tour'))), btn('setr', 'account', () => { sfx.click(); dismiss(); account(); }, el('span', '', t('account'))), btn('setr', 'tips', () => { sfx.click(); U.S.tips = []; U.save(); toast(t('tips_reset')); }, el('span', '', t('tips_again'))), el('p', 'info', info)], no: t('done') });
}
