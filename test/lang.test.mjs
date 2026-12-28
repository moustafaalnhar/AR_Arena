import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { LANGS, fill, detect, setLang, t, tag, num } from '../www/js/i18n.js';
const dir = new URL('../www/js/lang/', import.meta.url), load = async id => (await import(new URL(id + '.js', dir))).default, en = await load('en'), keys = Object.keys(en), HOLE = /\{(\d)(?:\|([^}]*))?\}/g;
const args = s => [...new Set([...s.matchAll(HOLE)].map(m => m[1]))].sort().join(), forms = s => [...s.matchAll(HOLE)].filter(m => m[2] !== undefined).map(m => m[2].split('|').map(f => f.slice(0, f.indexOf(':'))));
// The same on purpose: names, abbreviations, and words that both languages share.
const LATIN = ['fr', 'es', 'de', 'pt', 'tr', 'id'], ANY = ['katana', 'cobra', 'viper', 'avalanche', 'ghost', 'eclipse', 'owl', 'sandstorm', 's_oasis', 's_sultan', 'magnum', 'dmr', 'frost', 'launcher', 'rail', 's_sadu', 's_leopard', 's_koi', 's_arcade', 's_mecha', 'iqd', 'near_m', 'name', 'xp', 'lp', 'n_lp', 'comma', 'multi', 'lv', 'level', 'rifle', 'smg', 'lmg', 'shotgun', 'sniper', 'pistol', 'blaster', 'zap', 'crossbow', 'minigun', 'cancel'];
const SHARED = { fr: ['vol', 's_dunes', 's_glacier', 'c_orange', 'soc_clan', 'medkit', 'tab_skins', 's_babil', 's_circuit', 'menu', 'score', 'minutes', 'pause', 'solo', 'max', 'infect', 'r_rare', 'per_min', 'secs', 'down_s', 'st_kills', 'm_lion', 'm_champion', 'auto', 'm_headhunter', 'cap'], es: ['soc_clan', 'solo', 's_digital', 's_babil', 'per_min', 'secs', 'down_s', 'auto'], de: ['train', 'vib', 'c_orange', 'soc_clan', 'solo', 'store', 'career', 'over', 's_digital', 's_carbon', 's_tiger', 's_babil', 's_gold', 'teams', 'ch_team', 'auto', 'per_min', 'secs', 'down_s', 'tab_upgrades', 'tab_skins', 'm_champion', 'm_veteran', 'st_matches', 'medkit', 'skin_n', 'name'], pt: ['vol', 'menu', 'solo', 'auto', 's_digital', 's_babil', 'per_min', 'secs', 'down_s', 'tab_skins'], tr: ['s_noel', 's_babil', 'tdm'], id: ['vol', 'menu', 'solo', 's_digital', 's_babil', 'pistol_d', 'shotgun_d', 'tags', 'st_kills', 'tab_skins', 'm_veteran'] };
test('fifteen languages, each with a file and its own name', () => { assert.equal(LANGS.length, 15); assert.deepEqual(fs.readdirSync(dir).sort(), LANGS.map(l => l.id + '.js').sort()); assert.equal(new Set(LANGS.map(l => l.name)).size, 15); });
for (const { id } of LANGS) test(`${id}: every text is there, with the same values and the plural forms it needs`, async () => {
  const L = await load(id), need = new Intl.PluralRules(tag(id)).resolvedOptions().pluralCategories;  assert.deepEqual(Object.keys(L), keys); assert.equal(L.name, 'AR Arenas', 'AR is Augmented Reality: a name, never translated');
  for (const k of keys) {
    const s = L[k]; assert.equal(typeof s, 'string', k); assert.ok(s.trim() && s === s.replace(/ {2}/g, ' '), `${id}.${k} is empty or has double spaces`); assert.equal(args(s), args(en[k]), `${id}.${k} uses other values than English`); assert.ok(!/[—–]/.test(s), `${id}.${k} has a long dash`);
    assert.ok(!/[{}|~]/.test(s.replace(HOLE, '')), `${id}.${k} has a broken placeholder`); for (const f of forms(s)) { assert.ok(f.includes('other'), `${id}.${k} needs "other"`); if (id === 'ru' && !f.some(x => x[0] === '=')) for (const c of need) assert.ok(f.includes(c), `${id}.${k} lacks ${c}`); if (id === 'ar' && /\{0\|/.test(s) && !f.some(x => x[0] === '=')) assert.ok(f.includes('few'), `${id}.${k} lacks few`); }
    for (const n of [0, 1, 2, 3, 5, 11, 21, 100, 1200]) assert.ok(!/undefined|NaN|[{}]/.test(fill(s, [n, n])), `${id}.${k} with ${n}`);
  }
});
for (const { id } of LANGS) if (id !== 'en') test(`${id}: no English left over`, async () => {
  const L = await load(id), ok = [...ANY, ...(SHARED[id] || [])]; const same = keys.filter(k => L[k] === en[k] && !ok.includes(k)); assert.deepEqual(same, []);
  if (!LATIN.includes(id)) { const latin = keys.filter(k => { const w = L[k].replace(HOLE, (_, i, f) => f ? f.replace(/(^|\|)[=\w]+:/g, ' ') : '').replace(/AR Arenas|Android|iPhone|Claude|Google|Apple|Chrome|Safari|Web|Wayl|\b(LP|XP)\b/g, ''); return /[A-Za-z]{2,}/.test(w); }); assert.deepEqual(latin, []); }
  else { const words = / (the|your|you|with|and|to) /i; assert.deepEqual(keys.filter(k => words.test(' ' + L[k] + ' ')), []); }
});
test('the phone decides the first language', () => { for (const [list, want] of [[['ar-IQ'], 'ar'], [['ckb-IQ'], 'ckb'], [['ku-Arab-IQ'], 'ckb'], [['ku-TR', 'tr-TR'], 'tr'], [['pt-PT'], 'pt'], [['zh-CN'], 'zh'], [['in-ID'], 'id'], [['sv-SE', 'de-DE'], 'de'], [['xx'], 'en'], [['en-AR'], 'en'], [['es-AR'], 'es'], [['en-US', 'ar'], 'en']]) assert.equal(detect(list), want); });
test('changing language, plurals and numbers', async () => {
  await setLang('ru'); assert.equal(t('rounds', 1), '1 патрон'); assert.equal(t('rounds', 3), '3 патрона'); assert.equal(t('rounds', 30), '30 патронов'); await setLang('de'); assert.equal(num(12345), '12.345'); await setLang('fa'); assert.match(num(7), /7/); await setLang('nope'); assert.equal(t('done'), 'Done'); assert.equal(t('restored', 0), en.restored.match(/=0:([^|]*)/)[1]);
});
test('every word the page and the code ask for exists', () => {
  const js = fs.readdirSync(new URL('..', dir)).filter(f => /^(main|ui-.*)\.js$/.test(f)).map(f => fs.readFileSync(new URL('../' + f, dir), 'utf8')).join('\n'), html = fs.readFileSync(new URL('../../index.html', dir), 'utf8');
  const asked = [...[...html.matchAll(/data-t="([^"]+)"/g)].map(m => m[1]), ...[...js.matchAll(/\bt\('([a-zA-Z0-9_]+)'[,)]/g)].map(m => m[1])]; assert.ok(asked.length > 100); assert.deepEqual([...new Set(asked)].filter(k => !Object.hasOwn(en, k)), []);
});
