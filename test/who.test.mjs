// Following people from look to look, and giving them names only when it is clear.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createTracker, assign, sides, forget, similarity, identify, ignore, unignore, newcomers, passer, pose, behind, faces, stand, BANDS } from '../www/js/who.js'; import * as R from '../www/js/rules.js';
const wear = (top, legs) => { const s = Array(32).fill(0); s[top] = 1; if (legs !== undefined) s[16 + legs] = 1; return s; }, mix = (a, b, w) => a.map((v, i) => v * (1 - w) + b[i] * w), RED = wear(0, 8), BLUE = wear(8, 13), GREEN = wear(4, 13), YELL = wear(2, 14);
const at = (x, y, sig, band = null, h = .4) => ({ k: [], box: { x: x - .05, y: y - h / 2, w: .1, h }, sig, band }), person = (id, sig, band = null) => ({ id, sig, band }), player = (id, sig, o = {}) => ({ id, sig, team: 0, band: null, waiting: false, alive: true, ...o });
const looks = (people, players, n = 3) => { let m; for (let i = 0; i < n; i++) m = assign(people, players, 'me'); return m; };
test('the band colours are the same in the rules', () => assert.deepEqual(BANDS, R.BANDS));
test('ids stay while people walk, cross and the phone turns; someone new gets a new one', () => {
  const t = createTracker(); let ids; for (let i = 0; i < 20; i++) { const pan = .08 * Math.sin(i * .8), l = [at(.2 + i * .03 + pan, .5, RED), at(.8 - i * .03 + pan, .52, BLUE), at(.5 + pan, .3, null, null, .2)], r = t.step(i % 2 ? l.reverse() : l, i * 250).sort((a, b) => (a.sig?.[0] || 0) - (b.sig?.[0] || 0) || (a.sig ? 1 : 0) - (b.sig ? 1 : 0)).map(p => p.id); ids ||= r; assert.deepEqual(r, ids, 'look ' + i); }
  const r = t.step([at(.95, .8, GREEN)], 5000); assert(!ids.includes(r[0].id));
});
test('gone for a moment: the same id if the clothes match, a new one if not or after 2.5 s', () => { for (const [gap, sig, same] of [[1200, RED, true], [1200, GREEN, false], [2600, RED, false]]) { const t = createTracker(); t.step([at(.5, .5, RED)], 0); const a = t.step([at(.5, .5, RED)], 200)[0].id, b = t.step([at(.52, .5, sig)], 200 + gap)[0].id; assert.equal(a === b, same, `${gap} ${same}`); } });
test('an armband counts after two agreeing looks', () => { const t = createTracker(), see = b => t.step([at(.5, .5, RED, b)], T += 200)[0].band; let T = 0; assert.equal(see('red'), null); assert.equal(see('red'), 'red'); assert.equal(see('blue'), null); });
test('names: clear ones are given after three looks, one player to one person', () => {
  forget(); const P = [player('a', RED), player('b', BLUE), player('c', GREEN), player('me', YELL), player('w', YELL, { waiting: true })], Q = [person(1, mix(BLUE, RED, .1)), person(2, RED), person(3, YELL)]; assert.equal(looks(Q, P, 2).size, 0); assert.deepEqual([...assign(Q, P, 'me')].sort(), [[1, 'b'], [2, 'a']]);
  forget(); assert.equal(looks([person(1, RED), person(2, RED)], P).size, 0);                                       // two alike people: neither gets the name
  forget(); assert.equal(looks([person(1, mix(RED, BLUE, .5))], P).size, 0); forget(); assert.equal(looks([person(1, RED)], [player('a', RED), player('b', mix(RED, BLUE, .1))]).size, 0);          // two alike players
  assert.equal(looks([], P).size, 0); assert.equal(looks([person(9, null)], P).size, 0); assert.equal(looks([person(9, RED)], []).size, 0);
});
test('a band rules out the other side and can name someone without a scan', () => {
  forget(); const P = [player('a', RED, { band: 'red' }), player('b', RED, { band: 'blue', team: 1 })]; assert.deepEqual([...looks([person(1, RED, 'blue')], P)], [[1, 'b']]); forget(); assert.equal(looks([person(1, BLUE, 'red')], P).get(1), undefined);
  forget(); const N = [player('a', null, { band: 'red' }), player('b', null, { band: 'blue', team: 1 })]; assert.deepEqual([...looks([person(1, GREEN, 'red'), person(2, GREEN, 'blue')], N)].sort(), [[1, 'a'], [2, 'b']]); forget(); assert.equal(looks([person(1, GREEN)], N).size, 0); assert.equal(looks([person(5, GREEN)], [player('only', null)]).size, 0);
});
test('the side may be clear when the name is not', () => {
  forget(); const P = [player('a', RED), player('b', RED), player('c', BLUE, { team: 1, alive: false }), player('d', BLUE, { team: 1, alive: false }), player('e', GREEN, { team: 1 }), player('f', GREEN)], Q = [person(1, RED), person(2, BLUE), person(3, GREEN)]; assert.equal(looks(Q, P).size, 0); assert.deepEqual([...sides(Q, P, 'me')], [[1, { team: 0, out: false }], [2, { team: 1, out: true }]]); assert.equal(sides(Q, P, 'me', false).size, 0);
  P[0].alive = false; assert.equal(sides(Q, P, 'me').get(1).out, null);
});
test('six people and sixty players are matched fast', () => { forget(); let x = 3; const r = () => (x = x * 48271 % 2147483647) / 2147483647, rs = () => { const s = Array.from({ length: 32 }, () => r() ** 6); for (const o of [0, 16]) { const t = s.slice(o, o + 16).reduce((a, b) => a + b); for (let i = o; i < o + 16; i++) s[i] /= t; } return s; }, P = Array.from({ length: 60 }, (_, i) => player('p' + i, rs())), Q = Array.from({ length: 6 }, (_, i) => person(i, mix(P[i].sig, rs(), .1))), t = performance.now(); for (let i = 0; i < 20; i++) assign(Q, P, 'me'); assert((performance.now() - t) / 20 < 25); assert([...assign(Q, P, 'me')].every(([q, p]) => p === 'p' + q)); assert(similarity(null, RED) === 0); });
test('someone who only walks by is not taken for the one player left', () => {
  const me = [player('a', RED)], half = mix(RED, BLUE, .5); forget(); newcomers();
  assert.equal(identify(BLUE, me), null); assert.equal(identify(half, me), null); assert.equal(identify(BLUE, [player('a', null)]), null); assert.equal(identify(null, me), null); assert.equal(identify(mix(RED, BLUE, .2), me).id, 'a');
  assert.equal(looks([person(1, BLUE)], me).size, 0); assert.equal(sides([person(1, BLUE)], me, 'me').size, 0);
  const B = [player('a', null, { band: 'red' }), player('b', null, { band: 'blue', team: 1 })]; assert.equal(identify(GREEN, B, 'red').id, 'a'); assert.equal(identify(GREEN, B), null); assert.equal(identify(RED, [player('a', RED, { band: 'red' })], 'blue'), null);
});
test('someone marked as not playing stays out, the real player does not, and it can be undone', () => {
  const me = [player('a', RED)], like = mix(RED, BLUE, .2), real = mix(RED, GREEN, .05); newcomers(); forget(); assert.equal(identify(like, me).id, 'a'); assert.equal(looks([person(1, like)], me).get(1), 'a');
  ignore(like); assert(passer(like)); forget(); assert.equal(identify(like, me), null); assert.equal(looks([person(1, like), person(2, real)], me).get(1), undefined); assert.equal(sides([person(1, like)], me, 'me').size, 0); assert.equal(identify(real, me).id, 'a'); assert.equal(looks([person(1, like), person(2, real)], me).get(2), 'a');
  unignore(like); forget(); assert.equal(identify(like, me).id, 'a'); ignore(like); newcomers(); assert.equal(identify(like, me).id, 'a');
});
// Points as the detector gave them for the same man, in the open and behind a wall that hides all below the chin (scores as measured).
const man = (scores, torso, o = {}) => { const P = [[.5, .3], [.52, .28], [.48, .28], [.54, .29], [.46, .29], [.57, .4], [.43, .4], [.6, .42], [.4, .42], [.53, .33], [.47, .33], [.55, .4 + torso], [.45, .4 + torso], [.55, .8], [.45, .8], [.55, .95], [.45, .95]]; return P.map(([x, y], i) => ({ x: o.back ? 1 - x : x, y: o.hang && (i === 9 || i === 10) ? .4 + torso + .02 : y, s: scores[i] / 100 })); };
const OPEN = [48, 58, 56, 50, 46, 60, 51, 73, 56, 64, 49, 84, 76, 65, 39, 83, 42], WALL = [55, 47, 58, 51, 45, 34, 28, 35, 20, 39, 30, 43, 33, 25, 30, 22, 22], NONE = [22, 23, 23, 21, 23, 30, 33, 23, 20, 23, 26, 24, 23, 15, 14, 5, 5];
test('how someone stands: in the open, only a head behind a wall, from behind, hands down', () => {
  const a = pose(man(OPEN, .26)); assert.deepEqual([a.peek, a.face, a.phone], [false, 1, true]); const b = pose(man(WALL, .08)); assert.deepEqual([b.peek, b.face, b.phone], [true, 1, true]); assert(b.size > .15 && b.size < .35); assert.equal(pose(man(NONE, .08)).peek, false);
  const c = pose(man([5, 6, 4, 20, 22, 60, 62, 50, 50, 20, 20, 70, 70, 60, 60, 50, 50], .26, { back: true })); assert.deepEqual([c.peek, c.face, c.phone], [false, -1, null]); assert.equal(pose(man(OPEN, .26, { hang: true })).phone, false);
});
test('a head behind a wall gets the name of the one whose phone has us in its sight', () => {
  const q = { peek: true, face: 1, phone: true, sig: null }, P = o => [player('a', RED, { eye: null, to: null, ...o.a }), player('b', BLUE, { eye: null, to: null, ...o.b }), player('d', GREEN, { alive: false, eye: 'me', to: null })]; stand({ id: 'me', to: 0 }); const n = o => behind(q, P(o), 'me')?.id ?? null;
  assert.equal(n({}), null); assert.equal(n({ a: { eye: 'me' } }), 'a'); assert.equal(n({ a: { eye: 'me' }, b: { eye: 'me' } }), null); assert.equal(n({ a: { eye: 'me', to: 10 }, b: { eye: 'me', to: 170 } }), 'b'); assert.equal(n({ a: { eye: 'me', to: 0 } }), null);           // it points away from us: that head is somebody else
  assert.equal(n({ a: { eye: '?' } }), null); assert.equal(n({ a: { eye: '?', to: 180 } }), 'a'); assert.equal(n({ a: { eye: '?', to: 180 }, b: { eye: '?', to: 200 } }), null); assert.equal(n({ a: { eye: 'b', to: 180 } }), null);
  assert.equal(behind(q, [player('a', RED, { eye: '?' })], 'me').id, 'a'); assert.equal(behind(q, [player('a', RED)], 'me'), null); assert.equal(identify(null, P({ b: { eye: 'me' } }), null, q).id, 'b'); forget(); assert.equal(assign([{ id: 7, ...q }], P({ b: { eye: 'me' } }), 'me').get(7), 'b');
  assert.equal(faces({ face: 1 }, { to: 180 }), true); assert.equal(faces({ face: -1 }, { to: 180 }), false); assert.equal(faces({ face: 1 }, { to: 90 }), null); assert.equal(faces({ face: 0 }, { to: 90 }), null);
});
test('hands hanging down or a phone that points elsewhere: only really alike clothes count then', () => {
  const p = player('a', RED, { to: 0 }), near = mix(RED, BLUE, .3), good = mix(RED, BLUE, .1); stand({ id: 'me', to: 0 }); assert.equal(identify(near, [p], null, { phone: true, face: 0 }).id, 'a'); assert.equal(identify(near, [p], null, { phone: false, face: 0 }), null); assert.equal(identify(near, [p], null, { phone: true, face: 1 }), null); assert.equal(identify(good, [p], null, { phone: false, face: 1 }).id, 'a'); stand({ to: null }); assert.equal(identify(near, [p], null, { phone: true, face: 1 }).id, 'a');
});
