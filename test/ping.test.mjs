import test from 'node:test'; import assert from 'node:assert/strict';
globalThis.window ??= {}; const { readLink } = await import('../www/js/net.js');
const S = (o = {}, sel = true) => new Map(Object.entries({ T: { type: 'transport', ...(sel && { selectedCandidatePairId: 'P' }) }, Q: { type: 'candidate-pair', state: 'succeeded', currentRoundTripTime: 9, localCandidateId: 'L', remoteCandidateId: 'R' }, P: { type: 'candidate-pair', state: 'succeeded', nominated: true, currentRoundTripTime: .0484, localCandidateId: 'L', remoteCandidateId: 'R', ...o.P }, L: { type: 'local-candidate', candidateType: 'host', ...o.L }, R: { type: 'remote-candidate', candidateType: 'srflx', address: '5.6.7.8', port: 50001, ...o.R } }).map(([id, v]) => [id, { id, ...v }]));
test('delay and way of a connection', () => {
  assert.deepEqual(readLink(S()), { ms: 48, relay: false }); assert.deepEqual(readLink(S({}, false)), { ms: 48, relay: false });
  assert.equal(readLink(S({ L: { candidateType: 'relay' } })).relay, true); assert.equal(readLink(S({ R: { candidateType: 'relay' } })).relay, true);
  const sdp = 'v=0\r\na=candidate:1 1 udp 41 5.6.7.8 50001 typ relay raddr 0.0.0.0 rport 0\r\n'; assert.equal(readLink(S({ R: { candidateType: 'prflx' } }), sdp).relay, true); assert.equal(readLink(S({ R: { candidateType: 'prflx', port: 50002 } }), sdp).relay, false);
  assert.equal(readLink(S({ P: { currentRoundTripTime: undefined } })), null); assert.equal(readLink(new Map()), null); assert.equal(readLink(S({ P: { currentRoundTripTime: 0 } })).ms, 1);
});
