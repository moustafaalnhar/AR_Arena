import test from 'node:test'; import assert from 'node:assert/strict'; import * as R from '../www/js/rules.js'; import { applyMatch, newProfile } from '../www/js/economy.js';
function mk(n) { const m = R.createMatch('coop'); for (let i = 0; i < n; i++) R.addPlayer(m, 'p' + i, 'P' + i); assert(R.start(m, 0)); R.tick(m, 5000); R.tick(m, 5050); R.drain(m); return m; }
const clear = (m, t, ids) => { let i = 0; while (!m.coop.next && m.phase === 'play' && i < 5000) { const id = ids[i++ % ids.length]; R.downedDrones(m, id, 1, m.coop.bosses.has(id), t += 100); R.tick(m, t); } return t; };
test('one wave for all: everybody\'s kills count, then a pause, then a bigger one', () => {
  const m = mk(3); assert.equal(m.coop.wave, 1); assert.equal(m.coop.left, 30); let t = clear(m, 6000, ['p0', 'p2']); assert.equal(m.coop.left, 0); assert(m.coop.next > t); R.tick(m, m.coop.next); assert.equal(m.coop.wave, 2); assert.equal(m.coop.left, 36); assert.equal(m.players.p0.kills, 15);
});
test('players cannot hurt each other and nobody has to be scanned', () => { const m = mk(3); assert.equal(R.hit(m, 'p0', 'p1', 'head', 6000), null); assert.equal(R.gadget(m, 'p0', 'rocket', 'p1', 6000).r, 'rocket'); assert.equal(m.players.p1.hp, 100); assert(!R.mustScan(m)); });
test('back after 10 s; lost only when all are down together', () => {
  const m = mk(2); R.fell(m, 'p0', 7000); assert.equal(m.phase, 'play'); assert.equal(R.downedDrones(m, 'p0', 1, false, 7100), null); R.tick(m, 16999); assert(!m.players.p0.alive); R.tick(m, 17000); assert(m.players.p0.alive); assert(R.drain(m).some(e => e.to === 'p0' && e.msg.t === 'up'));
  R.fell(m, 'p0', 18000); R.fell(m, 'p1', 19000); assert.equal(m.phase, 'over'); assert.equal(m.winner.kind, 'drones'); assert.equal(R.won(m, 'p0'), false);
});
test('a boss each, a leaver takes theirs along, ten waves win', () => {
  const m = mk(3); let t = 6000; while (m.coop.wave < 5) { t = clear(m, t, ['p0', 'p1', 'p2']); t = m.coop.next; R.tick(m, t); } assert.equal(m.coop.bosses.size, 3); m.coop.left = 0; R.downedDrones(m, 'p0', 1, true, t + 1000); R.downedDrones(m, 'p1', 1, true, t + 1000); assert(!m.coop.next); R.removePlayer(m, 'p2', t + 1100); assert(m.coop.next);
  t = m.coop.next; R.tick(m, t); while (m.phase === 'play') { t = clear(m, t, ['p0', 'p1']); if (m.phase === 'play') R.tick(m, t = m.coop.next); } assert.equal(m.winner.kind, 'squad'); assert.equal(m.coop.wave, 10); assert(R.won(m, 'p1')); R.toLobby(m); assert.equal(m.coop, null);
});
test('a cheating phone cannot clear waves alone', () => { const m = mk(2); for (let i = 0; i < 500; i++) R.downedDrones(m, 'p0', 99, false, 6000 + i); assert(m.players.p0.kills <= 30); assert.equal(R.downedDrones(m, 'p0', -5, false, 9000), null); });
test('it pays, and Solo records stay Solo', () => { const r = applyMatch(newProfile(), { mode: 'coop', won: true, seconds: 500, score: 30000, wave: 10, kills: 120, heads: 5, bosses: 2, gadgets: 3 }, Date.now()); assert(r.xp > 0 && r.lp > 0); assert.equal(r.profile.stats.bestWave, 0); assert.equal(r.profile.stats.wins, 1); });
