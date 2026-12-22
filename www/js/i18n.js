// Every word on screen. One file per language in lang/, loaded when it is chosen; English is always there as the fallback for each key.
// Text format: {0} is the first value. {0|one:# round|other:# rounds} picks a form by that language's plural rules, # is the number, and
// {0|=0:none|other:#} can name exact numbers. Numbers are written with the language's own separators and the digits 0 to 9.
import en from './lang/en.js';
export const LANGS = [['en', 'English'], ['ar', 'العربية'], ['ckb', 'کوردی (سۆرانی)', 'ckb'], ['tr', 'Türkçe'], ['fa', 'فارسی'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português (Brasil)', 'pt-BR'], ['ru', 'Русский'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'], ['zh', '简体中文', 'zh-Hans'], ['ja', '日本語'], ['ko', '한국어']].map(([id, name, tag]) => ({ id, name, tag: tag || id }));
const RTL = ['ar', 'ckb', 'fa'], packs = { en }; let cur = 'en', plural, format, wanted = 'en';
export const rtl = (id = cur) => RTL.includes(id), lang = () => cur, tag = (id = cur) => LANGS.find(l => l.id === id).tag;
/** The first of the phone's languages that the game speaks */
export function detect(list = navigator.languages || [navigator.language]) {
  for (const l of list) { const [a, ...more] = String(l).toLowerCase().split(/[-_]/), id = a === 'in' ? 'id' : a === 'ku' && more.some(x => ['arab', 'iq', 'ir'].includes(x)) ? 'ckb' : a; if (LANGS.some(x => x.id === id)) return id; } return 'en';
}
function use(id) { cur = id; const T = tag(id); try { plural = new Intl.PluralRules(T); } catch { plural = new Intl.PluralRules('en'); } try { format = new Intl.NumberFormat(T, { numberingSystem: 'latn' }); } catch { format = new Intl.NumberFormat('en'); } }
use('en');
/** Resolves to false when the language could not be loaded; the old one stays */
export async function setLang(id) {
  if (!LANGS.some(l => l.id === id)) id = 'en'; wanted = id; try { packs[id] ||= (await import(`./lang/${id}.js`)).default; } catch (e) { console.warn(e); return false; } if (wanted !== id) return false; use(id); return true;
}
export const num = n => format.format(Math.round(n));
const show = v => typeof v === 'number' ? num(v) : String(v);
export function fill(text, args, rule = plural) {
  return text.replace(/\{(\d)(?:\|([^}]*))?\}/g, (_, i, forms) => {
    const v = args[i]; if (forms === undefined) return show(v ?? ''); const f = Object.fromEntries(forms.split('|').map(x => { const k = x.indexOf(':'); return [x.slice(0, k), x.slice(k + 1)]; })), n = Number(v);
    return (f['=' + n] ?? f[rule.select(n)] ?? f.other).replace('#', () => show(v));
  });
}
export const has = k => Object.hasOwn(en, k);
export const t = (k, ...args) => { const s = packs[cur][k] ?? en[k] ?? k; return s.includes('{') ? fill(s, args) : s; };
