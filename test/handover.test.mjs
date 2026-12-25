// The match goes from one phone to another: nothing may be lost, and the clocks of two phones never agree.
import test from 'node:test'; import assert from 'node:assert/strict'; import * as R from '../www/js/rules.js';
const wire = x => JSON.parse(JSON.stringify(x)), same = (a, ta, b, tb) => { const f = (m, t) => { const s = wire(R.snapshot(m, t)); for (const p of s.players) delete p.floor; if (s.siege) delete s.siege.holds; return s; }; assert.deepEqual(f(b, tb), f(a, ta)); };
for (const mode of Object.keys(R.MODES)) test(`${mode}: a running match looks the same on the new host, and goes on`, () => {
  const m = R.createMatch(mode); for (const [i, n] of ['a', 'b', 'c', 'd'].entries()) R.addPlayer(m, n, 'P' + i, 'rifle', 'lion'); assert(R.start(m, 5e6, () => .3)); R.tick(m, 5e6 + 5001); let t = 5e6 + 5200; const ids = Object.keys(m.players), foe = ids.find(x => R.isFoe(m, m.players.a, m.players[x]));
  if (foe) for (let i = 0; i < 6; i++) { R.hit(m, 'a', foe, 'head', t); t += 300; } const other = ids.find(x => x !== 'a' && x !== foe && x !== 'c'); assert(R.gadget(m, other, 'shield', null, t)); if (m.coop) { R.tick(m, t); R.downedDrones(m, 'a', 3, false, t); R.fell(m, 'c', t); }
  const box = wire(R.pack(m, t)), t2 = 1234, x = R.unpack(box, t2); same(m, t, x, t2); for (const d of [500, 4000, 12000]) { R.tick(m, t + d); R.tick(x, t2 + d); same(m, t + d, x, t2 + d); }
  assert.equal(R.gadget(x, other, 'shield', null, t2 + 12000), null, 'gadgets keep their waiting time'); R.removePlayer(x, 'd', t2 + 12001); assert(!x.players.d);
});
test('nonsense is refused', () => { for (const x of [null, {}, { mode: 'dm', phase: 'x', at: 1, players: {} }, { mode: 'constructor', phase: 'play', at: 1, players: {} }, { mode: 'dm', phase: 'play', at: 'z', players: {} }]) assert.throws(() => R.unpack(x, 1)); });
