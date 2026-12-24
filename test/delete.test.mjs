// The web page that deletes an account without the game
import test from 'node:test'; import assert from 'node:assert/strict'; import { serve } from './helpers/backend.mjs'; import { deleteAccount } from '../site/delete/delete.js';
const PW = 'blue river 77', count = s => s.db.get('SELECT count(*) n FROM accounts').n, on = async f => { const s = await serve({}); try { await f(s, { server: s.url, fetch }); } finally { await s.close(); } };
test('name and password delete the account; a mistake deletes nothing and leaves nothing behind', () => on(async (s, o) => {
  const a = await s.join(), other = await s.join(), g = {}; assert((await s.call('/v1/links/register', { user: 'Mustafa', pass: PW }, a)).ok); assert.equal(count(s), 2);
  assert.equal(await deleteAccount({ user: 'Mustafa', pass: 'wrong wrong' }, g, o), 'wrong'); assert.equal(await deleteAccount({ user: 'Nobody', pass: PW }, g, o), 'wrong'); assert.equal(count(s), 3); assert((await s.call('/v1/profile', undefined, a)).ok);
  assert.equal(await deleteAccount({ user: 'mustafa', pass: PW }, g, o), 'done'); assert.equal(count(s), 1); assert.equal((await s.call('/v1/profile', undefined, a)).status, 401); assert((await s.call('/v1/profile', undefined, other)).ok); assert.equal(await deleteAccount({ user: 'Mustafa', pass: PW }, {}, o), 'wrong');
}));
test('a guest deletes with the recovery code', () => on(async (s, o) => { const a = await s.join(), { code } = await s.call('/v1/links/code', {}, a); assert.equal(await deleteAccount({ code: 'AAAA' }, {}, o), 'wrong'); assert.equal(await deleteAccount({ code }, {}, o), 'done'); assert.equal((await s.call('/v1/profile', undefined, a)).status, 401); }));
test('no server: says so', async () => assert.equal(await deleteAccount({ user: 'a', pass: 'b' }, {}, { server: 'http://127.0.0.1:1', fetch }), 'offline'));
