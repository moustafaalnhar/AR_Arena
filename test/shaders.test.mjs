// A graphics program with a missing variable draws nothing and says so only in the console. So every one that people's outlines use is read here.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const ctx = new Proxy({}, { get: (_, k) => k === 'measureText' ? () => ({ width: 9 }) : () => ({ addColorStop() { } }), set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => ctx, style: {} }) };
const T = await import('../www/lib/three.module.min.js'), { BodyHighlights, Occluders } = await import('../www/lib/body.js');
const check = (m, name) => { for (const f of ['vertexShader', 'fragmentShader']) { const s = m[f].replace(/\/\*[^]*?\*\//g, ''), known = new Set([...s.matchAll(/uniform\s+\w+\s+([^;]+);/g)].flatMap(x => x[1].split(',').map(n => n.trim().replace(/\[.*/, '')))); for (const [u] of s.matchAll(/\bu[A-Z]\w*/g)) assert.ok(known.has(u), `${name}: ${u} is used but not declared`); for (const u of known) assert.ok(u in m.uniforms, `${name}: ${u} gets no value`); } };
test('outline, badge and cut-out programs declare everything they use', () => {
  const at = { points: Array.from({ length: 17 }, (_, i) => ({ x: 100 + i, y: 100 + i * 9, s: .9 })), id: 1, name: 'A', team: 0 }, scene = new T.Scene(), b = new BodyHighlights(scene), o = new Occluders(scene); b.show([at]); o.set([at]);
  assert.ok(b.all.length && o.all.length); for (const h of b.all) { check(h.m, 'outline'); check(h.b, 'badge'); check(h.shape.m, 'shape'); } for (const h of o.all) { check(h.m, 'cut-out'); check(h.shape.m, 'shape'); }
});

test('no shader takes a power of something that may be negative: many phones draw broken squares then', () => {
  for (const f of ['fx.js', 'tower.js', 'trooper.js', 'world.js']) { const s = readFileSync(new URL('../www/js/' + f, import.meta.url), 'utf8'); assert.doesNotMatch(s, /(?<!Math\.)pow\( ?\([^)]*-[^)]*\)\/|(?<!Math\.)pow\( ?1\. ?- ?(v\.y|vU\.y|abs)/, f); }
});
