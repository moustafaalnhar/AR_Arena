// Talking to your team or to the whole room. Sound goes straight from phone to phone (WebRTC) and is never recorded or stored.
//
// Who hears whom is decided by who gets connected. Your microphone is only ever attached to a connection with someone who may hear you:
//   on 'all': everyone in the room who has voice on.  on 'team': your side only (in modes without teams everyone counts as one side).
// Both phones work out the same links from the same room state, so nobody has to ask:
//   small room: one two-way link where both may hear each other (the lower id calls), otherwise one one-way link from the speaker.
//   large room (someone would have more than 9 links): only people who hold the floor are connected, one way, to at most 24 listeners each,
//   teammates first. The host gives the floor to 3 speakers per group at a time (net.js). The first word then takes about a second to get through.
import { MODES } from './rules.js';
import { VOICE } from './net.js';
const LISTENERS = 24, LOUD = .012, RATE = 24000;
const teams = s => !!MODES[s.mode]?.teams;
/** May b hear a? Both need voice on. */
export const mayHear = (s, a, b) => !!a.voice && !!b.voice && a.id !== b.id && (a.voice === 'all' || !teams(s) || (a.team === b.team && !a.waiting === !b.waiting));     // someone who only watches is on nobody's team
/** Too many for everyone to be linked with everyone? */
export const crowded = s => { const on = s.players.filter(p => p.voice); return on.length > VOICE.mesh && on.some(a => on.reduce((n, b) => n + (mayHear(s, a, b) || mayHear(s, b, a)), 0) > VOICE.mesh - 1); };
/** Every link this player should have: Map key -> { id, kind: 'both'|'send'|'recv', call: do I start it }. Pure, so both ends agree. */
export function plan(s, me) {
  const on = s.players.filter(p => p.voice), my = on.find(p => p.id === me), out = new Map(); if (!my) return out;
  const audience = a => { const l = on.filter(b => mayHear(s, a, b)); return l.length <= LISTENERS ? l : l.sort((x, y) => (y.team === a.team) - (x.team === a.team) || (x.id < y.id ? -1 : 1)).slice(0, LISTENERS); };
  if (crowded(s)) { if (my.floor) for (const p of audience(my)) out.set('send:' + p.id, { id: p.id, kind: 'send', call: true }); for (const p of on) if (p.floor && p.id !== me && audience(p).some(x => x.id === me)) out.set('recv:' + p.id, { id: p.id, kind: 'recv', call: false }); return out; }
  for (const p of on) { const give = mayHear(s, my, p), get = mayHear(s, p, my); if (give && get) out.set('both:' + p.id, { id: p.id, kind: 'both', call: me < p.id }); else if (give) out.set('send:' + p.id, { id: p.id, kind: 'send', call: true }); else if (get) out.set('recv:' + p.id, { id: p.id, kind: 'recv', call: false }); }
  return out;
}
// Opus tuned for speech; dtx sends almost nothing during silence.
const tune = sdp => sdp.replace(/a=fmtp:(\d+) (minptime=[^\r\n]*)/g, (l, n, r) => /usedtx/.test(r) ? l : `a=fmtp:${n} ${r};usedtx=1;maxaveragebitrate=${RATE}`);

export async function openVoice(room) {
  const links = new Map(), waiting = new Map(), retry = new Map(), muted = new Set(), subs = new Set(), md = navigator.mediaDevices;
  let raw = null, mic = null, mode = 'off', channel = 'team', pressed = false, closed = false, asking = null, meter = null, ctx = null, loud = 0, quiet = 0, floorAsked = false, busyUntil = 0, reason = null, shown = '';
  const allowed = (document.permissionsPolicy || document.featurePolicy)?.allowsFeature?.('microphone');
  if (allowed === false) reason = 'preview'; else if (!md?.getUserMedia || typeof RTCPeerConnection === 'undefined') reason = window.top !== window ? 'preview' : 'none';
  const state = () => room.state, mine = () => state()?.players.find(p => p.id === state().me), big = () => !!state() && crowded(state());

  /* ---- links ---- */
  function drop(key) { const l = links.get(key); if (!l) return; links.delete(key); clearTimeout(l.timer); l.call.close(); if (l.audio) { l.audio.pause(); l.audio.srcObject = null; } }
  // All links share one track. `live` is the one switch: with it off, only silence leaves the phone.
  const live = () => mode === 'open' || (mode === 'ptt' && pressed), gate = () => { if (mic) mic.getAudioTracks().forEach(t => t.enabled = live()); };
  function wire(key, w, call) {
    const l = { ...w, call, audio: null, up: false, talking: 0 }; links.set(key, l); l.timer = setTimeout(() => { if (!l.up) fail(); }, 12000);
    const fail = () => { if (links.get(key) !== l) return; drop(key); if (closed) return; const n = (retry.get(key)?.n || 0) + 1, at = performance.now() + Math.min(15000, 1000 * 2 ** n); retry.set(key, { n, at }); };
    call.on('close', fail); call.on('error', fail); call.on('iceStateChanged', s => { if (s === 'connected' || s === 'completed') { l.up = true; retry.delete(key); } else if (s === 'failed' || s === 'closed') fail(); else if (s === 'disconnected') l.up = false; show(); });
    if (w.kind !== 'send') call.on('stream', stream => { if (l.audio) { if (l.audio.srcObject !== stream) l.audio.srcObject = stream; return; } const a = l.audio = new Audio(); a.autoplay = true; a.playsInline = true; a.muted = muted.has(w.id); a.srcObject = stream; play(a); });
  }
  // A phone may refuse sound until the screen is touched. Then the next touch starts it.
  const play = a => a.play().catch(() => { const go = () => { if (a.srcObject) a.play().catch(() => { }); }; addEventListener('pointerdown', go, { once: true, capture: true }); });
  const sync = () => {
    const s = state(); if (closed || !s) return; const want = mode === 'off' || !mic ? new Map() : plan(s, s.me);
    // My own choice counts at once, before the host has confirmed it: after switching to the team channel the other side is cut off now, not in 100 ms.
    const my = mine(); if (my) for (const [k, w] of want) { const p = s.players.find(x => x.id === w.id); if (w.kind !== 'recv' && (!p || !mayHear(s, { ...my, voice: channel }, p))) want.delete(k); }
    for (const k of [...links.keys()]) if (!want.has(k)) drop(k); for (const k of [...retry.keys()]) if (!want.has(k)) retry.delete(k);
    for (const [k, w] of want) { if (links.has(k)) continue; if (w.call) { if ((retry.get(k)?.at || 0) > performance.now()) continue; const c = room.peer.call(room.addressOf(w.id), mic, { metadata: { v: w.kind }, sdpTransform: tune }); if (c) wire(k, w, c); } }
    for (const [c, w] of waiting) if (answer(c, w)) waiting.delete(c); else if (w.until < performance.now()) { waiting.delete(c); c.close(); }
    show();
  };
  // Only someone from the room, and only a link that this phone expects too. A call can overtake the news it belongs to, so it may wait a moment.
  function answer(call, w) {
    const kind = w.kind === 'both' ? 'both' : 'recv', key = kind + ':' + w.id, s = state(), want = mic && mode !== 'off' && s ? plan(s, s.me).get(key) : null; if (!want || want.call || (kind === 'both' && !mayHear(s, { ...mine(), voice: channel }, s.players.find(p => p.id === w.id)))) return false;
    drop(key); wire(key, want, call); call.answer(kind === 'both' ? mic : undefined, { sdpTransform: tune }); return true;
  }
  const onCall = call => { const id = room.idOf(call.peer), kind = call.metadata?.v; if (closed || !state()?.players.some(p => p.id === id) || (kind !== 'both' && kind !== 'send') || waiting.size > 40) return call.close(); const w = { id, kind, until: performance.now() + 3000 }; if (!answer(call, w)) waiting.set(call, w); };
  room.peer.on('call', onCall); const unwatch = room.watch(sync);

  /* ---- who is speaking ---- */
  // Loudness of received sound comes with the sound packets themselves, so listening costs nothing extra.
  function levels() {
    const now = performance.now(), wall = performance.timeOrigin + now; let again = false;
    for (const l of links.values()) { if (l.kind === 'send') continue; const r = l.call.peerConnection?.getReceivers?.()[0], q = r?.getSynchronizationSources?.()[0]; if (q && q.audioLevel > LOUD && Math.min(Math.abs(wall - q.timestamp), Math.abs(now - q.timestamp)) < 400) l.talking = now + 350; }
    if (mic && mode === 'open' && meter) { const b = meter.b; meter.a.getFloatTimeDomainData(b); let e = 0; for (const v of b) e += v * v; loud = Math.sqrt(e / b.length); if (loud > LOUD) quiet = now + 600; }
    if (big()) { const need = mode === 'ptt' ? pressed : mode === 'open' && quiet > now; if (need !== floorAsked || (need && !mine()?.floor && busyUntil < now)) { floorAsked = need; busyUntil = now + 1000; room.send({ t: 'talk', on: need }); } } else floorAsked = false;
    for (const [k, r] of retry) if (r.at < now && !links.has(k)) again = true; if (again || waiting.size) sync(); else show();
  }
  let clock = 0;
  function people() {
    const s = state(), now = performance.now(), o = {}; if (!s) return o;
    for (const p of s.players) if (p.voice || p.id === s.me) { const l = [...links.values()].filter(l => l.id === p.id); o[p.id] = p.id === s.me ? { talking: mode === 'ptt' ? pressed : mode === 'open' && quiet > now, muted: mode === 'off', connected: !!mic } : { talking: l.some(x => x.talking > now), muted: muted.has(p.id), connected: l.some(x => x.up) }; }
    return o;
  }
  function show() { const o = people(), k = JSON.stringify(o); if (k !== shown) { shown = k; subs.forEach(f => f(o)); } }

  /* ---- microphone ---- */
  async function listen() {
    if (mic) return true; if (reason === 'none' || reason === 'preview') return false;
    return asking ||= (async () => {
      try {
        const got = await md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }); if (closed) { got.getTracks().forEach(t => t.stop()); return false; }
        raw = got; mic = new MediaStream(raw.getAudioTracks().map(t => t.clone())); reason = null; gate(); raw.getAudioTracks()[0].onended = () => { quit(); reason = 'none'; show(); };
        try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { }          // iPhone: ask for the loudspeaker route of a call
        return true;
      } catch (e) { reason = e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'none'; return false; } finally { asking = null; }
    })();
  }
  function measure() { if (meter || !raw) return; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); const a = ctx.createAnalyser(); a.fftSize = 512; ctx.createMediaStreamSource(raw).connect(a); meter = { a, b: new Float32Array(512) }; } catch { } }
  function quit() {
    mode = 'off'; pressed = false; clearInterval(clock); clock = 0; for (const k of [...links.keys()]) drop(k); for (const c of waiting.keys()) c.close(); waiting.clear(); retry.clear(); room.send({ t: 'voice', ch: null });
    for (const x of [raw, mic]) x?.getTracks().forEach(t => { t.onended = null; t.stop(); }); raw = mic = meter = null; ctx?.close?.().catch?.(() => { }); ctx = null; floorAsked = false; try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { }
  }
  return {
    get available() { return reason === null; }, get reason() { return reason ?? undefined; }, get mode() { return mode; }, get channel() { return channel; },
    /** 'ptt' and 'open' ask for the microphone the first time. Answers whether it worked; if not, see reason. */
    async setMode(x) {
      if (closed || !['ptt', 'open', 'off'].includes(x)) return false; if (x === 'off') { if (mode !== 'off') quit(); show(); return true; }
      if (!await listen()) { show(); return false; } if (closed) return false; const was = mode; mode = x; pressed = false; gate(); if (x === 'open') measure(); if (was === 'off') { room.send({ t: 'voice', ch: channel }); clock = setInterval(levels, 120); } sync(); return true;
    },
    setChannel(x) { if (x !== 'team' && x !== 'all') return false; channel = x; if (mode !== 'off') { sync(); room.send({ t: 'voice', ch: x }); } return true; },
    talk(on) { pressed = !!on && mode === 'ptt'; gate(); if (mode !== 'off') levels(); },
    mute(id, on = true) { on ? muted.add(id) : muted.delete(id); for (const l of links.values()) if (l.id === id && l.audio) l.audio.muted = !!on; show(); },
    onChange(f) { subs.add(f); f(people()); return () => subs.delete(f); },
    close() { if (closed) return; if (mode !== 'off') quit(); closed = true; unwatch(); room.peer.off('call', onCall); subs.clear(); },
    _links: links,
  };
}
