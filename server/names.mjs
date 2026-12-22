// Names other players see. No real names are asked for: a new player gets one made of two harmless words and a number.
// The word list is deliberately small. It stops the obvious, not everything: reports do the rest (see social.mjs).
import { randomInt } from 'node:crypto';
const A = ['Swift', 'Brave', 'Silent', 'Golden', 'Lucky', 'Desert', 'Silver', 'Rapid', 'Clever', 'Mighty', 'Northern', 'Hidden'], B = ['Falcon', 'Lion', 'Comet', 'Wolf', 'Palm', 'Eagle', 'Tiger', 'River', 'Storm', 'Hawk', 'Fox', 'Star'];
/** Always one that checkName accepts, so a player can save it unchanged. */
export const madeUp = () => { for (; ;) { const n = `${A[randomInt(A.length)]} ${B[randomInt(B.length)]} ${randomInt(100, 1000)}`; if (checkName(n).ok) return n; } };

// Letters of other alphabets and digits that pass for Latin ones.
const LOOK = { 'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e', 'ё': 'e', 'н': 'h', 'і': 'i', 'ї': 'i', 'ј': 'j', 'к': 'k', 'м': 'm', 'о': 'o', 'р': 'p', 'ѕ': 's', 'т': 't', 'у': 'y', 'х': 'x', 'α': 'a', 'β': 'b', 'ε': 'e', 'η': 'n', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ı': 'i', 'ł': 'l', 'ø': 'o', 'ß': 'ss', 'æ': 'ae', '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '$': 's', '@': 'a', '!': 'i' };
const bare = s => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(), look = s => [...bare(s)].map(c => LOOK[c] ?? c).join('');
/** Two names with the same key would be mistaken for each other. */
export const nameKey = s => look(s).replace(/[^\p{L}\p{N}]/gu, '').replace(/l/g, 'i').replace(/rn/g, 'm');
// Anywhere in a name, also with letters repeated or separated.
const INSIDE = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'pussy', 'asshole', 'whore', 'slut', 'penis', 'vagina', 'hitler', 'rapist', 'dildo', 'mierda', 'cabron', 'pendejo', 'putain', 'salope', 'connard', 'encule', 'scheisse', 'fotze', 'hurensohn', 'arschloch', 'orospu', 'siktir', 'amcik', 'yarrak', 'caralho', 'buceta', 'viado', 'blyat', 'pizda', 'kontol', 'memek', 'ngentot', 'chutiya', 'madarchod', 'bhosdi', 'sharmuta', 'kosomak', 'porno'];
// Harmless words and places that contain one of those.
const FINE = /scunthorpe|shii?take|therapist|penistone|pussycat/g;
const NATIVE = ['شرموط', 'كسم', 'قحبة', 'منيوك', 'عاهرة', 'كلب ابن', 'خول', 'جنده', 'کیر', 'کونی', 'قەحبە', 'хуй', 'хуе', 'пизд', 'бляд', 'блят', 'сука', 'ебат', 'ебан', 'пидор', 'चूतिया', 'मादरचोद', 'भोसड़ी', 'रंडी', '傻逼', '操你', '妈的', '婊子', '死ね', 'ちんこ', 'まんこ', '씨발', '시발', '개새끼', '병신'];
const WORD = ['nazi', 'porn', 'wank', 'puta', 'verga', 'suka', 'randi', 'ayri', 'ass', 'arse', 'cock', 'dick', 'cum', 'tit', 'tits', 'fag', 'sex', 'rape', 'kkk', 'isis', 'daesh', 'puto', 'coño', 'sik', 'göt', 'kos', 'kir', 'zeb', 'zebi'], OURS = ['admin', 'moderator', 'ararena', 'official', 'support', 'support team'];
/** Answers { ok, name } or { ok: false, code: 'short' | 'rude' }. min and max count visible characters. */
export function checkName(raw, min = 3, max = 16) {
  const name = typeof raw === 'string' ? raw.normalize('NFC').replace(/\s+/g, ' ').trim() : '', count = [...new Intl.Segmenter().segment(name)].length, no = { ok: false, code: 'rude' }; if (Math.max(count, (name.match(/[\p{L}\p{N}]/gu) || []).length) < min) return { ok: false, code: 'short' }; if (count > max || name.length > max * 4) return no;
  if (!/^[\p{L}\p{M}\p{N} ._\-\u200c]+$/u.test(name) || /\p{M}{4}/u.test(name) || !/\p{L}/u.test(name)) return no;
  if ((name.match(/\p{N}/gu) || []).length > 4 || /\.\s*(com|net|org|gg|io|me|tv)\b/i.test(name) || /www/i.test(name)) return no;                                       // no phone numbers and no addresses
  if (/\p{Script=Latin}/u.test(name) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(name)) return no;                                                                      // mixed only to look like someone else
  const l = look(name), tight = l.replace(/[^\p{L}\p{N}]/gu, '').replace(FINE, ''), once = tight.replace(/(.)\1+/gu, '$1'), own = bare(name).replace(/[\s._\-\u200c]/gu, ''), words = bare(name).split(/[^\p{L}\p{N}$@!]+/u).filter(w => !/^\d+$/.test(w)).map(look);   // a plain number is a number: 455 is not a word
  if (INSIDE.some(w => tight.includes(w) || once.includes(w.replace(/(.)\1+/g, '$1')) && w.length > 3) || NATIVE.some(w => own.includes(bare(w).replace(/\s/g, ''))) || WORD.some(w => words.includes(bare(w)) || tight === bare(w)) || OURS.some(w => tight === w || (w.length > 6 && tight.includes(w)))) return no;
  return { ok: true, name };
}
