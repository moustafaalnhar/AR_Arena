// Room-code multiplayer. The host phone judges; phones talk directly to each other (WebRTC).
import * as R from './rules.js'; import * as Near from './near.js'; import { RELAY } from './config.js';
const PREFIX = 'ar-arena-2-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let lib = null;
const loadLib = () => lib ||= window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).catch(e => { lib = null; throw e; });
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => ABC[b % ABC.length]).join('');
// The public PeerJS relays stay in the list, but nobody promises that they work; our own comes first.
const opts = () => window.SHUAA_PEER || (RELAY ? { config: { sdpSemantics: 'unified-plan', iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, RELAY, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] } } : {});
const validSig = s => Array.isArray(s) && s.length === 32 && s.every(v => typeof v === 'number' && v >= 0 && v <= 1);

// Voice: how many people may form a full mesh, and how many may speak at once where there are more. The host hands out the floor.
export const VOICE = { mesh: 10, speakers: 3, lingerMs: 10000 };
// What voice.js needs from either kind of room: the latest state, a hook for changes, and the ids to call. The host is 'host' in the game but has its room code as address.
const common = (peer, code) => { const subs = new Set(), o = { peer, state: null, addressOf: id => id === 'host' ? PREFIX + code : id, idOf: a => a === PREFIX + code ? 'host' : a, watch(f) { subs.add(f); return () => subs.delete(f); } }; return { o, seen(s) { o.state = s; subs.forEach(f => f(s)); } }; };
// A hold is repeated while it lasts. If this phone freezes, the repeats stop and the host lets go.
const holder = raw => { let t = 0; const stop = () => clearInterval(t); return { stop, send(d) { if (d?.t === 'hold') { stop(); if (d.on === true) { const until = performance.now() + 15000; t = setInterval(() => performance.now() < until || d.action === 'repair' ? raw(d) : stop(), 300); } } raw(d); } }; };

/* The number both phones show before a player is let in. It is made from the two encryption fingerprints of this very connection,
   so a stranger who sits in between, or who answers under someone's name, produces a different one. */
async function pinOf(c) {
  const pc = c.peerConnection, f = d => (d?.sdp.match(/a=fingerprint:\S+ (\S+)/) || [])[1] || '', two = [f(pc.localDescription), f(pc.remoteDescription)].sort().join('|');
  const h = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(two))); return String(h.getUint32(0) % 10000).padStart(4, '0');
}
/** The delay of a connection in milliseconds and whether it runs through a relay; null while nothing is known */
export function readLink(stats, sdp = '') {
  const all = [...stats.values()], by = id => all.find(x => x.id === id), T = all.find(x => x.type === 'transport' && x.selectedCandidatePairId);
  const pair = T ? by(T.selectedCandidatePairId) : all.find(x => x.type === 'candidate-pair' && (x.selected || (x.nominated && x.state === 'succeeded'))); if (!Number.isFinite(pair?.currentRoundTripTime)) return null;
  // The other phone's relay address can arrive as an unknown one first; its offer says what it is.
  const l = by(pair.localCandidateId), r = by(pair.remoteCandidateId), named = r && sdp.split('\n').some(x => x.startsWith('a=candidate') && x.includes(` ${r.address ?? r.ip} ${r.port} typ relay`));
  return { ms: Math.max(1, Math.round(pair.currentRoundTripTime * 1000)), relay: l?.candidateType === 'relay' || r?.candidateType === 'relay' || !!named };
}
const linkOf = async (id, c) => { const pc = c?.open && c.peerConnection, l = pc && readLink(await pc.getStats(), pc.remoteDescription?.sdp); return l ? { id, ...l } : null; };
const plain = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
export async function host({ name, weapon, medal, mode, settings, onState, onEvent, onError, onAsk = async () => false, vouch = async () => null }) {
  await loadLib();
  const m = R.createMatch(mode, settings), conns = new Map(), now = () => performance.now();
  let beacon = null, peer, code, timer, dirty = true, lastSend = 0; const sent = new Map(), looks = new Map(), fresh = new Set();
  for (let i = 0; ; i++) {
    code = newCode();
    try { peer = await open(new Peer(PREFIX + code, opts())); break; } catch (e) { if (i > 2 || e.type !== 'unavailable-id') throw e; }
  }
  const me = 'host';
  R.addPlayer(m, me, name, weapon, medal);
  const send = (id, msg) => { if (id === me) onEvent(msg); else { const c = conns.get(id); if (c?.open) c.send(msg); } };
  const flush = () => R.drain(m).forEach(e => { dirty = true; if (e.to) send(e.to, e.msg); else Object.values(m.players).forEach(p => send(p.id, e.msg)); });
  const push = () => {
    const s = R.snapshot(m, now()), all = s.players.map(({ mags, ...p }) => p), mine = { ...s, me, code, host: true, won: R.won(s, me) };   // won: true or false once the match is over, null before
    room.seen(mine); onState(mine);
    // Only players whose state changed travel, so traffic stays small however many join. Newcomers get everyone once. Spare magazines are nobody else's business.
    const base = { ...s, code, host: false }, ids = new Set(all.map(p => p.id)), gone = [...sent.keys()].filter(id => !ids.has(id));
    const changed = all.filter(p => { const k = JSON.stringify({ ...p, respawnIn: 0, downIn: 0, shieldIn: Math.ceil((m.players[p.id].shieldUntil)), blindIn: 0 }); if (sent.get(p.id) === k) return false; sent.set(p.id, k); return true; });
    gone.forEach(id => { sent.delete(id); looks.delete(id); });
    // The clothes are 32 numbers and rarely change, so they travel only when they do.
    const light = changed.map(p => { if (looks.get(p.id) === p.sig) { const { sig, ...q } = p; return q; } looks.set(p.id, p.sig); return p; });
    conns.forEach((c, id) => { if (!c.open) return; const full = fresh.delete(id); c.send({ t: 'state', s: { ...base, me: id, mags: m.players[id]?.mags, won: R.won(s, id), full, gone, players: full ? all : light } }); });
    dirty = false; lastSend = now(); };
  const act = (id, d) => {
    if (!d || typeof d !== 'object') return;
    const t = now();
    if (d.t === 'hit') {
      const r = R.hit(m, id, d.to, d.zone, t, d.side); if (!r) return;
      send(id, { t: 'confirm', ...r, to: m.players[d.to]?.name, of: d.to }); send(d.to, { t: 'hurt', ...r, by: m.players[id].name });
    } else if (d.t === 'gadget') {
      const v = m.players[d.to], foe = v && v.alive && R.isFoe(m, m.players[id], v);
      const r = R.gadget(m, id, d.g, d.to, t); if (!r) return;
      if (foe && (d.g === 'rocket' || d.g === 'flash')) { send(d.to, { t: d.g === 'flash' ? 'flashed' : 'hurt', ...r, by: m.players[id].name }); if (d.g === 'rocket') send(id, { t: 'confirm', ...r, to: m.players[d.to].name, of: d.to }); }
    } else if (d.t === 'sig' && m.phase === 'lobby' && m.players[d.of] && validSig(d.sig)) m.players[d.of].sig = d.sig;
    else if (d.t === 'team') { if (!R.setTeam(m, id, d.team ? 1 : 0)) return; }
    else if (d.t === 'loot') { const r = R.loot(m, id, d.of, t, d.aim === true); if (r?.r === 'full') send(id, { t: 'loot', mags: 0, from: m.players[d.of].name }); }
    else if (d.t === 'down') { if (!R.downedDrones(m, id, Number.isInteger(d.n) ? d.n : 0, d.boss, t)) return; } else if (d.t === 'fell') { if (!R.fell(m, id, t)) return; }
    else if (d.t === 'towerhit') { const r = R.towerHit(m, id, t, d.side); if (!r) return; send(id, { t: 'confirm', ...r }); }
    else if (d.t === 'hold') { const on = !!m.siege?.holds[id]; R.hold(m, id, d.action, d.on === true, t); if (on === !!m.siege?.holds[id]) return; }
    else if (d.t === 'ammo') return R.ammo(m, id, d.f, d.mags);
    else if (d.t === 'voice') voice(m.players[id], d); else if (d.t === 'talk') floor(m.players[id], d.on === true, t); else return;
    flush(); dirty = true;
  };
  const voice = (p, d) => { p.voice = d.ch === 'team' || d.ch === 'all' ? d.ch : null; if (!p.voice) p.floor = 0; };
  // Large groups: only a few may speak at once. floor is when that right runs out; someone who has stopped makes room for the next.
  const crowd = p => p.voice === 'team' && R.MODES[m.mode].teams ? 'team' + p.team : 'all';
  function floor(p, on, t) {
    if (!p.voice) return; if (!on) { if (p.floor) p.floor = t + VOICE.lingerMs; return; } const others = Object.values(m.players).filter(o => o !== p && o.voice && o.floor && crowd(o) === crowd(p));
    if (!p.floor && others.length >= VOICE.speakers) { const idle = others.filter(o => o.floor !== Infinity).sort((a, b) => a.floor - b.floor)[0]; if (!idle) return send(p.id, { t: 'busy' }); idle.floor = 0; } p.floor = Infinity;
  }
  /* The door. Nobody gets in by code alone: the host sees the name and the number and decides. A phone that was in before may come back with its pass. */
  const passes = new Map(), door = new Set(), out = new Set(); let queue = Promise.resolve();
  /* Weapon and medal are only claims. The server says what this player really owns; without a good proof it is the free pistol and no medal.
     No answer at all (no server, no signal, an older server) means it cannot be checked, and then the claim stands. */
  const owned = async d => { let v = null; try { v = await Promise.race([vouch(d.proof, code), new Promise(r => setTimeout(r, 5000, null))]); } catch { } return !v ? d : { ...d, weapon: v.valid && v.weapons?.includes(d.weapon) ? d.weapon : R.SIDEARM, medal: v.valid && v.medals?.includes(d.medal) ? d.medal : null }; };
  const letIn = async (c, d, pass) => { d = await owned(d); if (!c.open) return; passes.set(pass, d.name); R.addPlayer(m, c.peer, d.name, d.weapon, d.medal); conns.set(c.peer, c); fresh.add(c.peer); c.send({ t: 'in', pass }); dirty = true; }, no = (c, why) => { if (c.open) c.send({ t: 'no', why }); setTimeout(() => c.close(), 400); };
  async function knock(c, d) {
    d = { name: plain(d.name, 14) || 'Player', weapon: d.weapon, medal: d.medal, pass: typeof d.pass === 'string' ? d.pass : '', proof: typeof d.proof === 'string' ? d.proof.slice(0, 64) : '' }; if (d.pass && passes.has(d.pass) && !out.has(d.pass)) return letIn(c, { ...d, name: passes.get(d.pass) }, d.pass);
    if (m.phase !== 'lobby') return no(c, 'locked'); if (door.size >= 6) return no(c, 'busy'); door.add(c); const pin = await pinOf(c), fresh2 = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); c.send({ t: 'wait' });
    queue = queue.then(async () => { const yes = c.open && (opts().admit === true || await onAsk({ name: d.name, pin, gone: () => !c.open }).catch(() => false)); door.delete(c); if (!c.open) return; if (!yes) return no(c, 'refused'); if (m.phase !== 'lobby') return no(c, 'locked'); await letIn(c, d, fresh2); });
  }
  peer.on('connection', c => {
    let said = false, tokens = 90, last = now(); const strange = setTimeout(() => { if (!said) c.close(); }, 10000);
    c.on('data', d => {
      /* No phone needs more than 45 messages a second. One that keeps flooding is cut off. */
      const t = now(); tokens = Math.min(90, tokens + (t - last) * .045); last = t; if (--tokens < 0) { if (tokens < -200) c.close(); return; }
      if (!d || typeof d !== 'object') return; if (conns.get(c.peer) === c) return act(c.peer, d); if (d.t !== 'join' || said) return; said = true; clearTimeout(strange); knock(c, d).catch(e => { console.warn(e); no(c, 'refused'); });
    });
    const bye = () => { door.delete(c); if (conns.get(c.peer) === c) { conns.delete(c.peer); R.removePlayer(m, c.peer, now()); dirty = true; } };
    c.on('close', bye); c.on('error', bye);
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') bye(); });
  });
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  peer.on('error', e => { if (e.type !== 'network' && e.type !== 'peer-unavailable') onError(e); });   // unavailable: a voice call to someone who just left
  const room = common(peer, code), h = holder(d => act(me, d));
  timer = setInterval(() => { const ph = m.phase, t = now(); R.tick(m, t); flush(); for (const p of Object.values(m.players)) if (p.floor && p.floor < t) { p.floor = 0; dirty = true; } if (m.siege && now() - lastSend > 200 && Object.keys(m.siege.holds).length) dirty = true; const gap = conns.size > 8 ? 100 : 40; if (ph !== m.phase || (dirty && now() - lastSend >= gap) || now() - lastSend > 500) push(); }, 50);
  push();
  return Object.assign(room.o, { code, isHost: true, send: h.send, setMode: x => room.o.setOptions({ mode: x }), setOptions(o) { const ok = R.setOptions(m, o); dirty ||= ok; return ok; }, moveTeam(id, team) { const ok = R.setTeam(m, id, team, true); dirty ||= ok; return ok; },
    start: () => { const ok = R.start(m, now()); dirty = true; return ok; }, lobby() { R.toLobby(m); dirty = true; },
    /** Shows a player the door for good */
    kick(id) { const c = conns.get(id); if (!c) return; const n = m.players[id]?.name; for (const [k, v] of passes) if (v === n) out.add(k); no(c, 'refused'); conns.delete(id); R.removePlayer(m, id, now()); dirty = true; },
    links: async () => (await Promise.all([...conns].map(([id, c]) => linkOf(id, c).catch(() => null)))).filter(Boolean),
    /** Lets phones within about ten metres find this room, or stops it */
    async near(on) { beacon?.stop(); beacon = null; if (on) beacon = await Near.listen(window.Peer, opts(), () => ({ code, name: m.players[me].name, mode: m.mode, n: Object.keys(m.players).length })); return !!beacon?.on; },
    leave() { beacon?.stop(); clearInterval(timer); h.stop(); conns.forEach(c => c.close()); peer.destroy(); } });
}
/** Rooms within about ten metres */
export async function nearby(show) { await loadLib(); return Near.search(window.Peer, opts(), show); }
const PASS = 'ararena.pass';
export async function join({ code, name, weapon, medal, onState, onEvent, onError, onPin, stop, prove = async () => null }) {
  await loadLib(); const word = await Promise.race([prove(code.toUpperCase().trim()).catch(() => null), new Promise(r => setTimeout(r, 5000, null))]);
  const peer = await open(new Peer(opts()));
  const c = peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
  let left = false, seen = performance.now(); const roster = new Map(), TIMES = ['respawnIn', 'downIn', 'shieldIn', 'blindIn'];
  const merge = s => { const t = performance.now(); if (s.full) roster.clear(); s.gone.forEach(id => roster.delete(id)); s.players.forEach(p => roster.set(p.id, { sig: roster.get(p.id)?.sig ?? null, ...p, medal: R.medalId(p.medal), got: t }));
    return { ...s, players: [...roster.values()].map(p => { const q = { ...p, mags: p.id === s.me ? s.mags : undefined }; TIMES.forEach(k => q[k] = Math.max(0, p[k] - (t - p.got))); return q; }) }; };
  await new Promise((ok, no) => {
    const to = setTimeout(() => no(Error('nolink')), 25000);
    c.on('open', () => { clearTimeout(to); ok(); }); peer.on('error', e => { clearTimeout(to); no(e); });
  }).catch(e => { peer.destroy(); throw e; });
  /* Wait to be let in */
  code = code.toUpperCase().trim(); await new Promise((ok, no) => { const to = setTimeout(() => no(Error('timeout')), 150000), end = f => x => { clearTimeout(to); f(x); }; let mine = ''; try { const o = JSON.parse(sessionStorage[PASS] || '{}'); if (o.code === code) mine = o.pass; } catch { } stop?.(end(() => no(Error('stopped'))));
    c.on('data', async d => { if (d?.t === 'wait') onPin?.(await pinOf(c)); if (d?.t === 'no') end(no)(Error(['locked', 'busy'].includes(d.why) ? d.why : 'refused')); if (d?.t === 'in') { try { sessionStorage[PASS] = JSON.stringify({ code, pass: d.pass }); } catch { } end(ok)(); } }); c.on('close', () => end(no)(Error('refused'))); c.send({ t: 'join', name, weapon, medal: R.medalId(medal), pass: mine, proof: word || '' });
  }).catch(e => { peer.destroy(); throw e; }); seen = performance.now();
  const lost = why => { if (!left) { left = true; clearInterval(w); h.stop(); peer.destroy(); onError(Error(why)); } };
  const w = setInterval(() => performance.now() - seen > 8000 && lost('lost'), 1000);
  const room = common(peer, code.toUpperCase().trim()), h = holder(d => c.open && c.send(d));
  c.on('data', d => { seen = performance.now(); if (d?.t === 'no') return lost('refused'); if (d?.t === 'state') { const s = merge(d.s); room.seen(s); onState(s); } else if (d && !['in', 'wait', 'no'].includes(d.t)) onEvent(d); });
  c.on('close', () => lost('lost'));
  peer.on('disconnected', () => { if (!left && !peer.destroyed) peer.reconnect(); });
  return Object.assign(room.o, { code, isHost: false, send: h.send, links: async () => [await linkOf(peer.id, c)].filter(Boolean), leave() { left = true; clearInterval(w); h.stop(); c.close(); peer.destroy(); } });
}
const open = p => new Promise((ok, no) => {
  const to = setTimeout(() => { p.destroy(); no(Error('timeout')); }, 12000);
  p.once('open', () => { clearTimeout(to); ok(p); }); p.once('error', e => { clearTimeout(to); p.destroy(); no(e); });
});
