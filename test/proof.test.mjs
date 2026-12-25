// Weapons cannot be claimed in a match without owning them: the host asks the server.
import test from 'node:test'; import assert from 'node:assert/strict'; import { serve } from './helpers/backend.mjs';
const on = f => async () => { const s = await serve({}); try { await f(s); } finally { await s.close(); } }, prove = (s, a, room = 'ABC234') => s.call('/v1/proof', { room }, a), vouch = (s, h, proof, room = 'ABC234') => s.call('/v1/vouch', { room, proof }, h);
test('the host learns what a player owns, and nothing else about them', on(async s => {
  const h = await s.join(), a = await s.join(); await s.call('/v1/purchases', { store: 'google', product: 'bundle_sniper', token: s.g.sell('bundle_sniper') }, a); const { proof } = await prove(s, a), v = await vouch(s, h, proof);
  assert(v.valid); assert.deepEqual(v.weapons.sort(), ['pistol', 'sniper']); assert(!v.weapons.includes('minigun')); const { status, headers, ...body } = v; assert(!JSON.stringify(body).includes(a.id)); assert(!proof.includes(a.id)); assert.deepEqual(Object.keys(body).sort(), ['medals', 'ok', 'valid', 'weapons']);
}));
test('a weapon on trial counts in a match, until the match is over', on(async s => { const h = await s.join(), a = await s.join(); assert((await s.call('/v1/buy', { kind: 'trial', id: 'sniper' }, a)).ok); const { proof } = await prove(s, a); assert((await vouch(s, h, proof)).weapons.includes('sniper')); s.T.t += 1e5; await s.call('/v1/match/finish', { ticket: a.ticket, result: { mode: 'dm', kills: 3, seconds: 90 } }, a); assert(!(await vouch(s, h, proof)).weapons.includes('sniper')); assert.equal((await s.call('/v1/buy', { kind: 'trial', id: 'lmg' }, a)).code, 'max'); }));
test('made-up, borrowed for another room, old and orphaned proofs are worth nothing', on(async s => {
  const h = await s.join(), a = await s.join(), { proof } = await prove(s, a); assert.equal((await vouch(s, h, 'none')).valid, false); assert.equal((await vouch(s, h, proof, 'XYZ789')).valid, false); assert.equal((await vouch(s, null, proof)).status, 401); assert.equal((await prove(s, a, 'x y')).code, 'bad_request');
  assert((await vouch(s, h, proof)).valid); s.T.t += 6e5; assert.equal((await vouch(s, h, proof)).valid, false); const b = await prove(s, a); await s.call('/v1/account/delete', {}, a); assert.equal((await vouch(s, h, b.proof)).valid, false);
}));
