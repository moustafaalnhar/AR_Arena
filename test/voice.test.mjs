// Who may hear whom, and that both ends of every link come to the same plan.
import test from 'node:test'; import assert from 'node:assert/strict'; import { plan, mayHear, crowded } from '../www/js/voice.js';
const room = (mode, ps) => ({ mode, players: ps.map(([id, team, voice, floor = false, waiting = false]) => ({ id, team, voice, floor, waiting })) });
/** Checks every pair of the room and returns the largest number of links one phone has. */
function check(s) {
  let most = 0; for (const a of s.players) { const mine = plan(s, a.id); most = Math.max(most, mine.size); if (!a.voice) assert.equal(mine.size, 0);
    for (const w of mine.values()) { const b = s.players.find(p => p.id === w.id), back = plan(s, b.id).get({ both: 'both', send: 'recv', recv: 'send' }[w.kind] + ':' + a.id); assert(back, `${a.id} ${w.kind} ${b.id}`); assert.notEqual(back.call, w.call); if (w.kind !== 'recv') assert(mayHear(s, a, b), `${a.id} must not reach ${b.id}`); if (w.kind !== 'send') assert(mayHear(s, b, a)); } } return most;
}
test('team talk never reaches the other side, whatever they have chosen', () => { const s = room('tdm', [['a', 0, 'team'], ['b', 0, 'team'], ['c', 1, 'team'], ['d', 1, 'all'], ['e', 0, null]]); check(s); assert.deepEqual([...plan(s, 'a').keys()].sort(), ['both:b', 'recv:d']); assert.deepEqual([...plan(s, 'd').keys()].sort(), ['both:c', 'send:a', 'send:b']); });
test('no teams: the team channel is the whole room; watchers are on no team', () => { assert.equal(plan(room('dm', [['a', 0, 'team'], ['b', 1, 'team']]), 'a').size, 1); const s = room('siege', [['a', 0, 'team'], ['w', 0, 'team', false, true]]); assert.equal(plan(s, 'a').size, 0); assert.equal(plan(s, 'w').size, 0); });
test('ten are fully linked; above that only speakers are, with at most 24 listeners', () => {
  const ten = room('dm', Array.from({ length: 10 }, (_, i) => ['p' + i, i % 2, 'all'])); assert(!crowded(ten)); assert.equal(check(ten), 9); const two = room('tdm', Array.from({ length: 20 }, (_, i) => ['p' + i, i % 2, 'team'])); assert(!crowded(two)); assert.equal(check(two), 9);
  const many = f => room('tdm', Array.from({ length: 60 }, (_, i) => ['p' + i, i % 2, 'all', f && i < 3])); assert(crowded(many(false))); assert.equal(check(many(false)), 0); const s = many(true); assert.equal(check(s), 25); const out = [...plan(s, 'p0').values()].filter(w => w.kind === 'send'); assert.equal(out.length, 24); assert(out.every(w => s.players.find(p => p.id === w.id).team === 0));
});
test('random rooms: both ends always agree', () => { let x = 7; const r = n => (x = x * 48271 % 2147483647) % n; for (let i = 0; i < 300; i++) check(room(['dm', 'tdm', 'siege'][r(3)], Array.from({ length: 2 + r(22) }, (_, k) => ['p' + k, r(2), [null, 'team', 'all'][r(3)], r(5) === 0, r(6) === 0]))); });
