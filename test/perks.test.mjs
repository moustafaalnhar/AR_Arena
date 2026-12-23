import test from 'node:test'; import assert from 'node:assert/strict';
import { PERKS, deal, boosted } from '../www/js/perks.js';
test('cards: three different ones, never past their limit, companion cards only with a companion', () => {
  for (let i = 0; i < 300; i++) { const l = deal({ dmg: 4 }, false); assert.equal(new Set(l).size, 3); assert(!l.includes('dmg') && !l.includes('bond')); }
  const all = Object.fromEntries(Object.entries(PERKS).map(([k, p]) => [k, p.max])); assert.deepEqual(deal(all, true), []); assert(deal({ ...all, luck: 0 }, true).length === 1);
});
test('boosts change the weapon and leave the original alone', () => { const w = { dmg: 22, cd: 230, mag: 12, reload: 1200 }, b = boosted(w, { dmg: 2, mag: 1, quick: 1, rate: 1 }); assert.equal(w.dmg, 22); assert.equal(Math.round(b.dmg * 10), 308); assert.equal(b.mag, 16); assert.equal(b.reload, 960); assert(b.cd < 210); });
