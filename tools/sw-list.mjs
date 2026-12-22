// Writes every module, language and library into the offline list of www/sw.js and bumps the cache name: node tools/sw-list.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const www = new URL('../www/', import.meta.url), ls = (d, re) => readdirSync(new URL(d, www)).filter(f => re.test(f)).sort(), q = l => l.map(f => `'${f}'`).join(', '), f = new URL('sw.js', www), s = readFileSync(f, 'utf8');
const list = `['./', 'index.html', 'manifest.json', 'icon.png', ...[${q([...ls('js/', /\.js$/), ...ls('js/lang/', /\.js$/).map(x => 'lang/' + x)])}].map(f => 'js/' + f), ...[${q(ls('lib/', /\.(js|woff2)$/))}].map(f => 'lib/' + f)]`, now = /const C = 'ar-arena-(\d+)', F = (.*);/.exec(s);
if (now[2] !== list) { writeFileSync(f, s.replace(now[0], () => `const C = 'ar-arena-${+now[1] + 1}', F = ${list};`)); console.log('updated to', +now[1] + 1); } else console.log('already up to date');
