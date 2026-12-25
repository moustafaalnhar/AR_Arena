import test from 'node:test'; import assert from 'node:assert/strict';
import { PERKS, deal, boosted } from '../www/js/perks.js';
test('cards: three different ones, never past their limit, companion cards only with a companion', () => {
  for (let i = 0; i < 300; i++) { const l = deal({ dmg: 4 }, false); assert.equal(new Set(l).size, 3); assert(!l.includes('dmg') && !l.includes('bond')); }
  const all = Object.fromEntries(Object.entries(PERKS).map(([k, p]) => [k, p.max])); assert.deepEqual(deal(all, true), []); assert(deal({ ...all, luck: 0 }, true).length === 1);
});
test('boosts change the weapon and leave the original alone', () => { const w = { dmg: 22, cd: 230, mag: 12, reload: 1200 }, b = boosted(w, { dmg: 2, mag: 1, quick: 1, rate: 1 }); assert.equal(w.dmg, 22); assert.equal(Math.round(b.dmg * 10), 308); assert.equal(b.mag, 16); assert.equal(b.reload, 960); assert(b.cd < 210); });
test('Solo starts calmly and every wave presses harder', async () => { const { pace } = await import('../www/js/perks.js'); assert(pace(1).gap >= 2500 && pace(10).gap < 700); for (let n = 1; n < 40; n++) { const a = pace(n), b = pace(n + 1); assert(b.gap <= a.gap && b.field >= a.field && b.size >= a.size && b.dmg >= a.dmg && b.hp >= a.hp && b.heal <= a.heal); } assert(pace(99).gap >= 300 && pace(99).field <= 10); });
