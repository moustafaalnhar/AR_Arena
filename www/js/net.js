// Room-code multiplayer. The host phone judges; phones talk directly to each other (WebRTC).
import * as R from './rules.js';
const PREFIX = 'ar-arena-1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
let lib = null;
const loadLib = () => lib ||= window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }).catch(e => { lib = null; throw e; });
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => ABC[b % ABC.length]).join('');
const opts = () => window.SHUAA_PEER || {};
const validSig = s => Array.isArray(s) && s.length === 32 && s.every(v => typeof v === 'number' && v >= 0 && v <= 1);

export async function host({ name, weapon, mode, onState, onEvent, onError }) {
  await loadLib();
  const m = R.createMatch(mode), conns = new Map(), now = () => performance.now();
  let peer, code, timer, dirty = true, lastSend = 0; const sent = new Map(), fresh = new Set();
  for (let i = 0; ; i++) {
    code = newCode();
    try { peer = await open(new Peer(PREFIX + code, opts())); break; } catch (e) { if (i > 2 || e.type !== 'unavailable-id') throw e; }
  }
  const me = 'host';
  R.addPlayer(m, me, name, weapon);
  const send = (id, msg) => { if (id === me) onEvent(msg); else { const c = conns.get(id); if (c?.open) c.send(msg); } };
  const push = () => { const s = R.snapshot(m, now()); onState({ ...s, me, code, host: true }); 
    // Only players whose state changed travel, so traffic stays small however many join. Newcomers get everyone once.
    const all = s.players, base = { ...s, code, host: false }, ids = new Set(all.map(p => p.id)), gone = [...sent.keys()].filter(id => !ids.has(id));
    const changed = all.filter(p => { const k = JSON.stringify({ ...p, respawnIn: 0, shieldIn: Math.ceil((m.players[p.id].shieldUntil)), blindIn: 0 }); if (sent.get(p.id) === k) return false; sent.set(p.id, k); return true; });
    gone.forEach(id => sent.delete(id));
    conns.forEach((c, id) => { if (!c.open) return; const full = fresh.delete(id); c.send({ t: 'state', s: { ...base, me: id, full, gone, players: full ? all : changed } }); });
    dirty = false; lastSend = now(); };
  const act = (id, d) => {
    if (!d || typeof d !== 'object') return;
    const t = now();
    if (d.t === 'hit') {
      const r = R.hit(m, id, d.to, d.zone, t, d.side); if (!r) return;
      send(id, { t: 'confirm', ...r, to: m.players[d.to]?.name }); send(d.to, { t: 'hurt', ...r, by: m.players[id].name });
    } else if (d.t === 'gadget') {
      const v = m.players[d.to], foe = v && v.alive && R.isFoe(m, m.players[id], v);
      const r = R.gadget(m, id, d.g, d.to, t); if (!r) return;
      if (foe && (d.g === 'rocket' || d.g === 'flash')) { send(d.to, { t: d.g === 'flash' ? 'flashed' : 'hurt', ...r, by: m.players[id].name }); if (d.g === 'rocket') send(id, { t: 'confirm', ...r, to: m.players[d.to].name }); }
    } else if (d.t === 'sig' && m.phase === 'lobby' && m.players[d.of] && validSig(d.sig)) m.players[d.of].sig = d.sig;
    else if (d.t === 'team' && m.phase === 'lobby') m.players[id].team = d.team ? 1 : 0;
    dirty = true;
  };
  peer.on('connection', c => {
    c.on('data', d => {
      if (!conns.has(c.peer)) {
        if (d?.t !== 'join') return;
        R.addPlayer(m, c.peer, d.name, d.weapon); conns.set(c.peer, c); fresh.add(c.peer); dirty = true;
      } else act(c.peer, d);
    });
    const bye = () => { if (conns.get(c.peer) === c) { conns.delete(c.peer); R.removePlayer(m, c.peer, now()); dirty = true; } };
    c.on('close', bye); c.on('error', bye);
    c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') bye(); });
  });
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  peer.on('error', e => { if (e.type !== 'network') onError(e); });
  timer = setInterval(() => { const ph = m.phase; R.tick(m, now()); const gap = conns.size > 8 ? 100 : 40; if (ph !== m.phase || (dirty && now() - lastSend >= gap) || now() - lastSend > 500) push(); }, 50);
  push();
  return { code, isHost: true, send: d => act(me, d), setMode(x) { if (m.phase === 'lobby' && R.MODES[x]) { m.mode = x; dirty = true; } },
    start: () => { const ok = R.start(m, now()); dirty = true; return ok; }, lobby() { m.phase = 'lobby'; m.winner = null; Object.values(m.players).forEach(p => p.waiting = false); dirty = true; },
    leave() { clearInterval(timer); conns.forEach(c => c.close()); peer.destroy(); } };
}
export async function join({ code, name, weapon, onState, onEvent, onError }) {
  await loadLib();
  const peer = await open(new Peer(opts()));
  const c = peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
  let left = false, seen = performance.now(); const roster = new Map(), TIMES = ['respawnIn', 'shieldIn', 'blindIn'];
  const merge = s => { const t = performance.now(); if (s.full) roster.clear(); s.gone.forEach(id => roster.delete(id)); s.players.forEach(p => roster.set(p.id, { ...p, got: t }));
    return { ...s, players: [...roster.values()].map(p => { const q = { ...p }; TIMES.forEach(k => q[k] = Math.max(0, p[k] - (t - p.got))); return q; }) }; };
  await new Promise((ok, no) => {
    const to = setTimeout(() => no(Error('timeout')), 15000);
    c.on('open', () => { clearTimeout(to); ok(); }); peer.on('error', e => { clearTimeout(to); no(e); });
  }).catch(e => { peer.destroy(); throw e; });
  const lost = why => { if (!left) { left = true; clearInterval(w); peer.destroy(); onError(Error(why)); } };
  const w = setInterval(() => performance.now() - seen > 8000 && lost('lost'), 1000);
  c.on('data', d => { seen = performance.now(); if (d.t === 'state') onState(merge(d.s)); else onEvent(d); });
  c.on('close', () => lost('lost'));
  peer.on('disconnected', () => { if (!left && !peer.destroyed) peer.reconnect(); });
  c.send({ t: 'join', name, weapon });
  return { code, isHost: false, send: d => c.open && c.send(d), leave() { left = true; clearInterval(w); c.close(); peer.destroy(); } };
}
const open = p => new Promise((ok, no) => {
  const to = setTimeout(() => { p.destroy(); no(Error('timeout')); }, 12000);
  p.once('open', () => { clearTimeout(to); ok(p); }); p.once('error', e => { clearTimeout(to); p.destroy(); no(e); });
});
