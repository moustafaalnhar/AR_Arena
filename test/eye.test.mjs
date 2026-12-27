// The test every phone's player detector has to pass before it is trusted
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs';
globalThis.document ??= { createElement: () => ({ getContext: () => ({}), style: {} }) };
const { passes, JOINTS, figure } = await import('../www/js/vision.js');
const right = () => { const k = Array.from({ length: 17 }, () => ({ x: .5, y: .5, s: .1 })); for (const [i, x, y] of JOINTS) k[i] = { x, y, s: .7 }; return k; };
test('a detector that finds the joints passes, one that is off, blind or broken does not', () => {
  assert.ok(passes(right())); assert.ok(!passes(right().map(p => ({ ...p, x: p.x + .1 })))); assert.ok(!passes(right().map(p => ({ ...p, s: .05 })))); assert.ok(!passes(right().map(() => ({ x: NaN, y: NaN, s: NaN })))); assert.ok(!passes([]));
});
test('the figure is the same picture every time, and the files of the second detector are there and offline', () => {
  const a = figure(), b = figure(); assert.equal(a.length, 192 * 192 * 4); assert.deepEqual(a, b); const sw = readFileSync(new URL('../www/sw.js', import.meta.url), 'utf8');
  for (const f of ['js/eye.js', 'lib/tf-wasm.min.js', 'lib/tf-wasm.wasm', 'lib/tf-wasm-simd.wasm']) { assert.ok(existsSync(new URL('../www/' + f, import.meta.url)), f); assert.ok(sw.includes(f.split('/')[1]), f); }
});
