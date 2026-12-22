// The web build must open without internet, so the offline list has to name every module the game loads.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync, existsSync } from 'node:fs';
const www = new URL('../www/', import.meta.url), list = d => existsSync(new URL(d, www)) ? readdirSync(new URL(d, www)).filter(f => /\.(js|woff2)$/.test(f)).map(f => d + f) : [];
test('sw.js lists every module, and nothing that is missing', () => {
  const src = readFileSync(new URL('sw.js', www), 'utf8'), F = new Function('self', src.replace(/self\.addEventListener[\s\S]*/, 'return F;'))({}); for (const f of [...list('js/'), ...list('js/lang/'), ...list('lib/').filter(f => f !== 'lib/multipose.js')]) assert(F.includes(f), `add ${f} to www/sw.js and bump its cache name`); for (const f of F) assert(existsSync(new URL(f, www)), `${f} is in www/sw.js but does not exist`);
});
