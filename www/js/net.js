// Room-code multiplayer. The host phone judges; phones talk directly to each other (WebRTC).
import * as R from './rules.js'; import * as Near from './near.js'; import { RELAY, APP, OLDEST } from './config.js';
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
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''), secret = () => hex(crypto.getRandomValues(new Uint8Array(16))), sha = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))), now = () => performance.now(), sleep = ms => new Promise(r => setTimeout(r, ms));
/* Proof that a phone belongs to this room: it knows the room's key, which only travels over encrypted connections, and the proof fits this one connection only.
   So nobody in between, and nobody who takes an address, can pose as the new host or as a player who comes back. */
const tie = (c, key, who) => { const pc = c.peerConnection, f = d => (d?.sdp.match(/a=fingerprint:\S+ (\S+)/) || [])[1] || ''; return sha([key, who, ...[f(pc.localDescription), f(pc.remoteDescription)].sort()].join('|')); };
const DEPUTIES = 2, AWAY = 12000, TAKEN = 30000, SILENT = 6000, PATIENT = 25000;      // ms: a player may be gone, and wait for a new host; no word from the host in a match, and in the lobby
export async function host(o) {
  await loadLib(); const m = R.createMatch(o.mode, o.settings); let peer, code;
  for (let i = 0; ; i++) {
    code = newCode();
    try { peer = await open(new Peer(PREFIX + code, opts())); break; } catch (e) { if (i > 2 || e.type !== 'unavailable-id') throw e; }
  }
  R.addPlayer(m, 'host', o.name, o.weapon, o.medal); return run({ ...o, m, me: 'host', peer, code, room: common(peer, code), key: secret() });
}
/* The host's work. taken: this phone was a guest and carries on after the host has gone; then `away` holds the players who still have to find it. */
function run({ m, me, peer, code, room, key, onState, onEvent, onError, onAsk = async () => false, vouch = async () => null, passes = new Map(), out = new Set(), away = new Map(), taken = false }) {
  const conns = new Map(), able = new Set(), waited = away.size; let beacon = null, timer, dirty = true, lastSend = 0, lastSave = 0, lastTick = now(), done = false, extra = null, met = !waited; const sent = new Map(), looks = new Map(), fresh = new Set();
  const send = (id, msg) => { if (id === me) onEvent(msg); else { const c = conns.get(id); if (c?.open) c.send(msg); } };
  const flush = () => R.drain(m).forEach(e => { dirty = true; if (e.to) send(e.to, e.msg); else Object.values(m.players).forEach(p => send(p.id, e.msg)); });
  const push = () => {
    const s = R.snapshot(m, now()), all = s.players.map(({ mags, ...p }) => p), mine = { ...s, me, code, host: true, won: R.won(s, me) };   // won: true or false once the match is over, null before
    room.seen(mine); onState(mine);
    // Only players whose state changed travel, so traffic stays small however many join. Newcomers get everyone once. Spare magazines are nobody else's business.
    const heirs = [...able].slice(0, DEPUTIES), base = { ...s, code, host: false, heirs }, ids = new Set(all.map(p => p.id)), gone = [...sent.keys()].filter(id => !ids.has(id));
    const changed = all.filter(p => { const k = JSON.stringify({ ...p, respawnIn: 0, downIn: 0, shieldIn: Math.ceil((m.players[p.id].shieldUntil)), blindIn: 0 }); if (sent.get(p.id) === k) return false; sent.set(p.id, k); return true; });
    gone.forEach(id => { sent.delete(id); looks.delete(id); });
    // The clothes are 32 numbers and rarely change, so they travel only when they do.
    const light = changed.map(p => { if (looks.get(p.id) === p.sig) { const { sig, ...q } = p; return q; } looks.set(p.id, p.sig); return p; });
    conns.forEach((c, id) => { if (!c.open) return; const full = fresh.delete(id); c.send({ t: 'state', s: { ...base, me: id, mags: m.players[id]?.mags, won: R.won(s, id), full, gone, players: full ? all : light } }); });
    dirty = false; lastSend = now(); };
  const save = () => { lastSave = now(); if (!able.size) return; const d = { t: 'save', m: R.pack(m, now()), passes: [...passes], out: [...out], key, me }; [...able].slice(0, DEPUTIES).forEach(id => send(id, d)); };
  const act = (id, d) => {
    if (!d || typeof d !== 'object') return;
    const t = now();
    if (d.t === 'hit') {
      const r = R.hit(m, id, d.to, d.zone, t, d.side, d.near); if (!r) return;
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
    else if (d.t === 'signs') { if (R.signs(m, id, d.to, d.eye)) dirty = true; return; }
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
  // Passes are kept as fingerprints: a deputy gets the list, and must not be able to come in as someone else.
  const door = new Set(); let queue = Promise.resolve();
  /* Weapon and medal are only claims. The server says what this player really owns; without a good proof it is the free pistol and no medal.
     No answer at all (no server, no signal, an older server) means it cannot be checked, and then the claim stands. */
  const owned = async d => { let v = null; try { v = await Promise.race([vouch(d.proof, code), new Promise(r => setTimeout(r, 5000, null))]); } catch { } return !v ? d : { ...d, weapon: v.valid && v.weapons?.includes(d.weapon) ? d.weapon : R.SIDEARM, medal: v.valid && v.medals?.includes(d.medal) ? d.medal : null }; };
  const letIn = async (c, d, pass, mark) => {
    const back = !!m.players[c.peer]; if (!back) d = await owned(d); const mine = await tie(c, key, 'host'); if (!c.open || done) return; passes.set(mark, { name: d.name, id: c.peer }); R.addPlayer(m, c.peer, d.name, d.weapon, d.medal); m.players[c.peer].old = !(d.v >= OLDEST); away.delete(c.peer); met = true;
    const before = conns.get(c.peer); conns.set(c.peer, c); if (before && before !== c) before.close(); if (d.heir) able.add(c.peer); else able.delete(c.peer); fresh.add(c.peer); c.send({ t: 'in', pass, key, tie: mine, v: APP }); dirty = true; lastSave = 0; }, no = (c, why) => { if (c.open) c.send({ t: 'no', why }); setTimeout(() => c.close(), 400); };
  async function knock(c, d, direct) {
    d = { v: Number.isInteger(d.v) ? d.v : 0, heir: d.heir === true, tie: d.tie, name: plain(d.name, 14) || 'Player', weapon: d.weapon, medal: d.medal, pass: typeof d.pass === 'string' ? d.pass : '', proof: typeof d.proof === 'string' ? d.proof.slice(0, 64) : '' }; const mark = d.pass ? await sha(d.pass) : '', known = !out.has(mark) && passes.get(mark);
    if (known) return direct && (d.tie !== await tie(c, key, 'guest')) ? no(c, 'refused') : letIn(c, { ...d, name: known.name }, d.pass, mark); if (direct) return no(c, 'refused');
    if (m.phase !== 'lobby') return no(c, 'locked'); if (door.size >= 6) return no(c, 'busy'); door.add(c); const pin = await pinOf(c), fresh2 = secret(); c.send({ t: 'wait' });
    queue = queue.then(async () => { const yes = c.open && (opts().admit === true || await onAsk({ name: d.name, pin, gone: () => !c.open }).catch(() => false)); door.delete(c); if (!c.open) return; if (!yes) return no(c, 'refused'); if (m.phase !== 'lobby') return no(c, 'locked'); await letIn(c, d, fresh2, await sha(fresh2)); });
  }
  const visit = direct => c => {
    let said = false, tokens = 90, last = now(); const strange = setTimeout(() => { if (!said) c.close(); }, 10000);
    c.on('data', d => {
      /* No phone needs more than 45 messages a second. One that keeps flooding is cut off. */
      const t = now(); tokens = Math.min(90, tokens + (t - last) * .045); last = t; if (--tokens < 0) { if (tokens < -200) c.close(); return; }
      if (!d || typeof d !== 'object') return; if (conns.get(c.peer) === c) return d.t === 'bye' ? bye(true) : act(c.peer, d); if (d.t !== 'join' || said) return; said = true; clearTimeout(strange); knock(c, d, direct).catch(e => { console.warn(e); no(c, 'refused'); });
    });
    // Someone who only loses the signal in a match keeps their place and score for a moment, and may come back.
    const bye = said => { door.delete(c); if (conns.get(c.peer) !== c || done) return; conns.delete(c.peer); able.delete(c.peer); if (said === true || (m.phase !== 'play' && m.phase !== 'count')) R.removePlayer(m, c.peer, now()); else away.set(c.peer, now() + AWAY); dirty = true; };
    c.on('close', () => bye()); c.on('error', () => bye());
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') bye(); });
  };
  peer.on('connection', visit(taken));
  // The room code still belongs to the phone that left, until the exchange forgets it. Then it leads here, so that friends can join again.
  if (taken) (async () => { for (let i = 0; i < 40 && !done; i++) { try { const p = await open(new Peer(PREFIX + code, opts())); if (done) return p.destroy(); extra = p; p.on('connection', visit(false)); p.on('disconnected', () => { if (!p.destroyed) p.reconnect(); }); p.on('error', () => { }); return; } catch { await sleep(8000); } } })();
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  peer.on('error', e => { if (e.type !== 'network' && e.type !== 'peer-unavailable') onError(e); });   // unavailable: a voice call to someone who just left
  const h = holder(d => act(me, d)), end = () => { done = true; beacon?.stop(); clearInterval(timer); h.stop(); extra?.destroy(); }, drop = () => { end(); conns.forEach(c => c.close()); peer.destroy(); onError(Error('lost')); };
  timer = setInterval(() => { const ph = m.phase, t = now(), slept = t - lastTick, live = ph === 'play' || ph === 'count'; lastTick = t;
    if ((conns.size || away.size) && slept > (live ? 11000 : 32000)) return drop();                      // this phone was asleep for so long that the others have moved on without it
    for (const [id, till] of away) if (t > till) { away.delete(id); if (waited && !met && !away.size) return drop(); R.removePlayer(m, id, t); dirty = true; }      // nobody found this phone: it is the one that is cut off
    if (t - lastSave > 1000) save(); R.tick(m, t); flush(); for (const p of Object.values(m.players)) if (p.floor && p.floor < t) { p.floor = 0; dirty = true; } if (m.siege && now() - lastSend > 200 && Object.keys(m.siege.holds).length) dirty = true; const gap = conns.size > 8 ? 100 : 40; if (ph !== m.phase || (dirty && now() - lastSend >= gap) || now() - lastSend > 500) push(); }, 50);
  push(); save();
  return Object.assign(room.o, { code, isHost: true, send: h.send, setMode: x => room.o.setOptions({ mode: x }), setOptions(o) { const ok = R.setOptions(m, o); dirty ||= ok; return ok; }, moveTeam(id, team) { const ok = R.setTeam(m, id, team, true); dirty ||= ok; return ok; },
    start: () => { const ok = R.start(m, now()); dirty = true; return ok; }, lobby() { R.toLobby(m); dirty = true; },
    /** Shows a player the door for good */
    kick(id) { const c = conns.get(id); if (!c) return; for (const [k, v] of passes) if (v.id === id) out.add(k); no(c, 'refused'); conns.delete(id); able.delete(id); key = secret(); conns.forEach(o => o.open && o.send({ t: 'key', key })); R.removePlayer(m, id, now()); dirty = true; save(); },
    links: async () => (await Promise.all([...conns].map(([id, c]) => linkOf(id, c).catch(() => null)))).filter(Boolean),
    /** Lets phones within about ten metres find this room, or stops it */
    async near(on) { beacon?.stop(); beacon = null; if (on) beacon = await Near.listen(window.Peer, opts(), () => ({ code, name: m.players[me].name, mode: m.mode, n: Object.keys(m.players).length })); return !!beacon?.on; },
    /** Goes, and leaves the match to a deputy */
    leave() { save(); end(); conns.forEach(c => { if (c.open) c.send({ t: 'bye' }); }); setTimeout(() => { conns.forEach(c => c.close()); peer.destroy(); }, conns.size ? 400 : 0); } });
}
/** Rooms within about ten metres */
export async function nearby(show) { await loadLib(); return Near.search(window.Peer, opts(), show); }
const PASS = 'ararena.pass';
export async function join(o) {
  const { name, weapon, medal, onState, onEvent, onError, onPin, stop, prove = async () => null } = o, code = o.code.toUpperCase().trim(), HOME = PREFIX + code;
  await loadLib(); const word = await Promise.race([prove(code).catch(() => null), sleep(5000).then(() => null)]);
  const peer = await open(new Peer(opts())), first = peer.connect(HOME, { reliable: true });
  let left = false, moving = false, cur = null, h, watch, seen = now(), checked = now(), pass = '', key = '', saved = null, heirs = [], to = HOME, phase = 'lobby', hosting = null, theirs = 0; const roster = new Map(), TIMES = ['respawnIn', 'downIn', 'shieldIn', 'blindIn'];
  const merge = s => { const t = now(); if (s.full) roster.clear(); s.gone.forEach(id => roster.delete(id)); s.players.forEach(p => roster.set(p.id, { sig: roster.get(p.id)?.sig ?? null, ...p, medal: R.medalId(p.medal), got: t }));
    return { ...s, players: [...roster.values()].map(p => { const q = { ...p, mags: p.id === s.me ? s.mags : undefined }; TIMES.forEach(k => q[k] = Math.max(0, p[k] - (t - p.got))); return q; }) }; };
  const hello = { t: 'join', name, weapon, medal: R.medalId(medal), proof: word || '', v: APP, heir: true };
  await new Promise((ok, no) => {
    const tm = setTimeout(() => no(Error('nolink')), 25000);
    first.on('open', () => { clearTimeout(tm); ok(); }); peer.on('error', e => { clearTimeout(tm); no(e); });
  }).catch(e => { peer.destroy(); throw e; });
  /* Wait to be let in. What arrives between the welcome and the first look at it is kept. */
  let early = []; await new Promise((ok, no) => { const tm = setTimeout(() => no(Error('timeout')), 150000), end = f => x => { clearTimeout(tm); f(x); }; try { const x = JSON.parse(sessionStorage[PASS] || '{}'); if (x.code === code) pass = x.pass; } catch { } stop?.(end(() => no(Error('stopped'))));
    first.on('data', async d => { if (cur) return; if (d?.t === 'wait') onPin?.(await pinOf(first)); else if (d?.t === 'no') end(no)(Error(['locked', 'busy'].includes(d.why) ? d.why : 'refused')); else if (d?.t === 'in') { pass = d.pass; key = d.key || ''; theirs = d.v || 0; try { sessionStorage[PASS] = JSON.stringify({ code, pass }); } catch { } end(ok)(); } else early.push(d); }); first.on('close', () => end(no)(Error('refused'))); first.send({ ...hello, pass });
  }).catch(e => { peer.destroy(); throw e; });
  const lost = why => { if (!left) { left = true; clearInterval(watch); h.stop(); peer.destroy(); onError(Error(why)); } };
  const hear = d => {
    seen = now(); if (!d || typeof d !== 'object') return; if (d.t === 'no') return lost('refused');
    if (d.t === 'state') { heirs = Array.isArray(d.s.heirs) ? d.s.heirs.slice(0, 4) : []; phase = d.s.phase; const s = merge(d.s); room.seen(s); onState(s); }
    else if (d.t === 'save') saved = d; else if (d.t === 'key') key = String(d.key); else if (d.t === 'bye') follow(true); else if (!['in', 'wait', 'moving', 'moved'].includes(d.t)) onEvent(d);
  };
  const adopt = (c, at) => { cur = c; to = at; seen = checked = now(); c.on('data', d => { if (cur === c) hear(d); }); c.on('close', () => { if (cur === c) follow(false); }); };
  /** Connects to a phone. Error 'gone': the exchange does not know it, so it has really left. 'slow': no answer. */
  const dial = async (at, ms) => {
    const till = now() + ms; if (peer.disconnected && !peer.destroyed) peer.reconnect(); while (!peer.open && now() < till) await sleep(100); if (!peer.open) throw Error('slow');
    const c = peer.connect(at, { reliable: true }); let bad; try { return await new Promise((ok, no) => { bad = e => { if (e.type === 'peer-unavailable' && String(e.message).includes(at)) no(Error('gone')); }; peer.on('error', bad); setTimeout(() => no(Error('slow')), Math.max(500, till - now())); c.on('open', () => ok(c)); }); } catch (e) { c.close(); throw e; } finally { peer.off('error', bad); }
  };
  async function enter(at, ms) {
    const c = await dial(at, ms), kept = []; let got = null; try {
      const d = await new Promise((ok, no) => { setTimeout(() => no(Error('slow')), ms); c.on('data', d => { if (got) kept.push(d); else if (d?.t === 'in' || d?.t === 'no') { got = d; ok(d); } }); c.on('close', () => no(Error('slow'))); tie(c, key, 'guest').then(x => c.send({ ...hello, pass, tie: x })); });
      if (d.t === 'no') throw Error(d.why); if (!key || d.tie !== await tie(c, key, 'host')) throw Error('false'); if (left) throw Error('left');
      theirs = d.v || 0; key = d.key || key; const n = kept.length; adopt(c, at); kept.slice(0, n).forEach(hear);
    } catch (e) { setTimeout(() => c.close(), 100); throw e; }
  }
  /* The host is gone, or only this phone's way to it. First try the host again, then its deputies in order. If this phone is the next deputy, it takes over. */
  async function follow(said) {
    if (left || moving) return; moving = true; const old = cur; cur = null; old?.close(); onEvent({ t: 'moving' }); let gone = said; const end = now() + 40000, list = heirs;
    const again = async (ms = 3500) => { if (gone || left) return false; try { await enter(to, ms); return true; } catch (e) { if (e.message === 'gone') gone = true; if (e.message === 'refused') lost('refused'); return false; } };
    const back = () => { moving = false; if (!left) onEvent({ t: 'moved' }); };
    if (await again()) return back();
    for (const id of list) {
      if (left) return; if (id === peer.id) { if (!gone && Object.keys(saved?.m?.players || {}).length <= 2 && await again(7000)) return back(); return left || take(gone); }      // with nobody else to ask, wait until the exchange says for sure whether the host is gone
      for (let miss = 0; miss < 2 && now() < end && !left;) try { await enter(id, miss ? 10000 : 7000); return back(); } catch (e) { if (e.message === 'soon') { if (await again()) return back(); await sleep(600); } else if (e.message === 'gone') break; else miss++; }
    }
    if (await again()) return back(); lost('lost');
  }
  function take(gone) {
    let m; try { m = R.unpack(saved?.m, now()); } catch { return lost('lost'); } const others = Object.keys(m.players).filter(id => id !== peer.id && id !== saved.me);
    if (!m.players[peer.id] || (!others.length && !gone)) return lost('lost');                             // alone, and no sign that the host really left: more likely this phone is cut off
    clearInterval(watch); h.stop(); moving = false; R.removePlayer(m, saved.me, now()); const t = now();
    run({ ...o, m, me: peer.id, peer, code, room, key, passes: new Map(saved.passes), out: new Set(saved.out), away: new Map(others.map(id => [id, t + TAKEN])), taken: true }); hosting = true; onEvent({ t: 'moved', me: true });
  }
  const room = common(peer, code); h = holder(d => cur?.open && cur.send(d));
  // Before this phone takes over, others who look for it are told to wait
  peer.on('connection', c => { if (!hosting) c.on('open', () => { c.send({ t: 'no', why: 'soon' }); setTimeout(() => c.close(), 400); }); });
  peer.on('disconnected', () => { if (!left && !peer.destroyed) peer.reconnect(); });
  watch = setInterval(() => { const t = now(), limit = phase === 'play' || phase === 'count' ? SILENT : PATIENT; if (t - checked > 3000) seen = Math.max(seen, t - limit + 3000); checked = t; if (cur && t - seen > limit) follow(false); }, 1000);
  adopt(first, HOME); early.splice(0).forEach(hear);
  return Object.assign(room.o, { code, isHost: false, get dated() { return theirs < OLDEST; }, send: h.send, links: async () => [await linkOf(peer.id, cur)].filter(Boolean),
    leave() { left = true; clearInterval(watch); h.stop(); if (cur?.open) cur.send({ t: 'bye' }); setTimeout(() => { cur?.close(); peer.destroy(); }, 300); } });
}
const open = p => new Promise((ok, no) => {
  // These listeners must go once the connection stands: left behind, the first harmless error later would shut it down.
  const end = f => x => { clearTimeout(to); p.off('open', yes); p.off('error', bad); f(x); }, yes = end(() => ok(p)), bad = end(e => { p.destroy(); no(e); }), to = setTimeout(() => bad(Error('timeout')), 12000);
  p.on('open', yes); p.on('error', bad);
});
