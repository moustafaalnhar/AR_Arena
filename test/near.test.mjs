import test from 'node:test'; import assert from 'node:assert/strict'; import * as N from '../www/js/near.js';
const at = (lat, lon, dy, dx, acc = 10) => ({ lat: lat + dy / 111195, lon: lon + dx / 111195 / Math.cos(lat * Math.PI / 180), acc });
test('every phone that is close enough knocks at the host\'s cell, anywhere on earth', () => {
  let n = 0; for (let i = 0; i < 20000; i++) { const lat = (Math.random() - .5) * 140, lon = (Math.random() - .5) * 358, h = at(lat, lon, 0, 0, Math.random() * 120), a = Math.random() * 7, d = Math.random() * 295, g = at(lat, lon, Math.sin(a) * d, Math.cos(a) * d, Math.random() * 120); if (!N.close(h, g)) continue; n++; assert(N.around(g).some(c => String(c) === String(N.cellOf(h))), JSON.stringify([h, g])); } assert(n > 5000);
});
test('what counts as close', () => { const h = at(33.3152, 44.3661, 0, 0, 40); assert(N.close(h, at(33.3152, 44.3661, 90, 0, 60))); assert(!N.close(h, at(33.3152, 44.3661, 400, 0, 900))); assert(N.close(h, at(33.3152, 44.3661, 1500, 0, 900), true)); assert(!N.close(h, at(33.3152, 44.3661, 9000, 0), true)); });
test('two phones on one table read as close, not as metres', () => { assert.equal(N.shown(at(33, 44, 0, 0, 40), at(33, 44, 70, 0, 40)), 0); assert.equal(N.shown(at(33, 44, 0, 0, 5), at(33, 44, 92, 0, 5)), 90); });
