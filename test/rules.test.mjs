import test from 'node:test'; import assert from 'node:assert/strict'; import * as R from '../www/js/rules.js';
const mk = (mode, n, w = 'sniper') => { const m = R.createMatch(mode); for (let i = 0; i < n; i++) R.addPlayer(m, 'p' + i, 'P' + i, w); assert(R.start(m, 0, () => 0)); R.tick(m, R.COUNTDOWN); assert.equal(m.phase, 'play'); return m; };
const kill = (m, a, b, t) => { for (let i = 0; i < 4 && m.players[b].alive; i++) R.hit(m, a, b, 'torso', t + i * 2000); };
test('zones, cooldown and shield', () => { const m = mk('dm', 2); m.players.p0.score = 9; assert.equal(R.hit(m, 'p0', 'p1', 'limb', 6000).dmg, 45); assert.equal(R.hit(m, 'p0', 'p1', 'torso', 6100), null);
  R.gadget(m, 'p1', 'shield', null, 7900); assert.equal(R.hit(m, 'p0', 'p1', 'head', 8000).r, 'shield'); assert.equal(R.hit(m, 'p0', 'p1', 'head', 12000).r, 'kill'); assert.deepEqual(m.winner, { kind: 'player', id: 'p0' }); });
test('dead players cannot shoot', () => { const m = mk('dm', 2); kill(m, 'p0', 'p1', 6000); assert.equal(R.hit(m, 'p1', 'p0', 'head', 8100), null); });
test('deathmatch respawn and goal', () => { const m = mk('dm', 2); let t = 6000; for (let i = 0; i < 10; i++) { kill(m, 'p0', 'p1', t); t += 10000; R.tick(m, t); if (i < 9) assert(m.players.p1.alive); t += 2000; } assert.equal(m.phase, 'over'); assert.equal(m.winner.id, 'p0'); });
test('no friendly fire, team score', () => { const m = mk('team', 4); assert.equal(m.mode, 'tdm'); assert.equal(m.players.p0.team, m.players.p2.team); assert.equal(R.hit(m, 'p0', 'p2', 'torso', 6000), null); kill(m, 'p0', 'p1', 6000); assert.deepEqual(m.teamScore, [1, 0]); });
test('infection spreads and ends', () => { const m = mk('infect', 3); assert(m.players.p0.infected); kill(m, 'p0', 'p1', 6000); assert(m.players.p1.infected); assert.equal(m.phase, 'play'); kill(m, 'p0', 'p2', 16000); assert.equal(m.winner.kind, 'infected'); });
test('survivor tag does not cure or convert', () => { const m = mk('infect', 3); kill(m, 'p1', 'p0', 6000); assert(m.players.p0.infected && !m.players.p0.alive); R.tick(m, 20000); assert(m.players.p0.alive); R.tick(m, 999999); assert.equal(m.winner.kind, 'survivors'); });
test('leaver ends a duel; gadget cooldown; one team cannot start', () => { const m = mk('dm', 2); assert(R.gadget(m, 'p0', 'medkit', null, 6000)); assert.equal(R.gadget(m, 'p0', 'medkit', null, 7000), null); R.removePlayer(m, 'p1', 8000); assert.equal(m.winner.id, 'p0');
  const t = R.createMatch('team'); R.addPlayer(t, 'a'); R.addPlayer(t, 'b'); t.players.b.team = 0; assert.equal(R.start(t, 0), false); });
test('late joiner waits, then plays; bad input ignored', () => { const m = mk('dm', 2); assert(R.addPlayer(m, 'x', 'x')); assert(m.players.x.waiting); assert.equal(R.hit(m, 'p0', 'x', 'head', 6000), null); assert.equal(R.hit(m, 'x', 'p0', 'head', 6000), null); assert.equal(R.hit(m, 'p0', 'p1', 'evil', 6000), null); assert.equal(R.gadget(m, 'p0', 'nuke', 'p1', 6000), null);
  m.players.p0.score = 9; kill(m, 'p0', 'p1', 6000); assert.equal(m.winner.id, 'p0'); m.phase = 'lobby'; assert(R.start(m, 50000)); assert(!m.players.x.waiting && m.players.x.alive); });
test('200 players: balanced teams, scaled goal, several infected', () => { const m = mk('team', 200); assert.equal(Object.values(m.players).filter(p => p.team === 0).length, 100); assert.equal(R.goalOf(m), 600); const i = mk('infect', 200); assert.equal(Object.values(i.players).filter(p => p.infected).length, 25); });
test('sidearm uses its own damage; the pistol can be the only weapon', () => { const m = mk('dm', 2); assert.equal(R.hit(m, 'p0', 'p1', 'torso', 6000, true).dmg, 22); const n = R.createMatch('dm'); R.addPlayer(n, 'a', 'a', 'pistol'); assert.equal(n.players.a.weapon, 'pistol'); R.addPlayer(n, 'b', 'b', 'bazooka'); assert.equal(n.players.b.weapon, 'pistol'); });

test('the sword: strong from afar, one cut close up, and "close" helps no other weapon', () => {
  const m = mk('dm', 3), W = R.WEAPONS; m.players.p0.weapon = 'sword'; m.players.p1.weapon = 'rifle';
  assert.deepEqual([R.hit(m, 'p0', 'p1', 'torso', 6000, false, false).dmg, m.players.p1.hp], [60, 40]);
  assert.equal(R.hit(m, 'p1', 'p2', 'torso', 6000, false, true).dmg, W.rifle.dmg); assert.equal(R.hit(m, 'p0', 'p2', 'limb', 6200, false, true), null);
  assert.equal(R.hit(m, 'p0', 'p2', 'limb', 7000, true, true).dmg, Math.round(W.pistol.dmg * .6)); assert.equal(R.hit(m, 'p0', 'p2', 'limb', 9000, false, 'yes').r, 'hit');
  m.players.p2.hp = 100; assert.equal(R.hit(m, 'p0', 'p2', 'limb', 11000, false, true).r, 'kill');
});
test('every weapon has its own name, shape, sound and place in the hand', async () => {
  const [guns, audio, world] = await Promise.all(['../www/js/guns.js', '../www/js/audio.js', '../www/js/world.js'].map(f => import('node:fs').then(x => x.readFileSync(new URL(f, import.meta.url), 'utf8'))));
  for (const w of R.MAINS) { assert.match(guns, new RegExp(`\\b${w}\\(\\)`), w); assert.match(audio, new RegExp(`\\b${w}\\(\\) \\{`), w); assert.match(world, new RegExp(`${R.like(w)}: \\[`), w); }
});

test('the host is told who is still to be scanned: himself too, but nobody who only watches', () => {
  const m = R.createMatch('tdm'); for (const id of ['a', 'b', 'c']) R.addPlayer(m, id, id); const S = () => R.unscanned(R.snapshot(m, 0)).map(p => p.id).join(); assert.equal(S(), 'a,b,c'); m.players.b.sig = m.players.c.sig = Array(32).fill(0); assert.equal(S(), 'a'); m.players.a.sig = m.players.b.sig; assert.equal(S(), ''); assert(R.start(m, 0));
  const n = R.createMatch('tdm'); for (const id of ['a', 'b', 'c']) R.addPlayer(n, id, id); assert(R.setOptions(n, { teamSize: 1 })); assert.equal(n.players.c.waiting, true); n.players.a.sig = n.players.b.sig = Array(32).fill(0); assert.equal(R.unscanned(R.snapshot(n, 0)).length, 0); assert(R.start(n, 0));
});
