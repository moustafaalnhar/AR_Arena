// Finding a room close by, without a server that knows where anyone is.
// Phones indoors are easily 50 m wrong, two on one table too, so the area is wide and the host still accepts each player by hand. A host listens under three names:
// the hash of its cell of about 600 m, of its cell of 3 km for phones that only know their mast, and of its internet address, which phones on one Wi-Fi share.
// A guest knocks at its own names and the cells its half of the cell touches; the host measures. Nothing is stored.
// All of it travels as short notes through the switchboard that also connects players, never over a direct line: phones on two mobile networks often cannot open one.
// The switchboard must not learn positions, so both sides agree on a key first and the position and the answer are sealed with it.
export const REACH = 100, CELL = .0054, WIDE = .027, SLOTS = 3, SAME_NET = 3000; const R = 6371000, rad = d => d * Math.PI / 180;
export function metres(a, b) { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.hypot(x, y) * R; }
const unsure = (a, b) => Math.min(100, a.acc || 0) + Math.min(100, b.acc || 0);
/** Near enough: what both phones admit to being wrong is allowed on top of the reach. On one Wi-Fi the position only has to be the same part of town: mobile networks share one address between thousands. */
export const close = (a, b, how = 'cell') => how === 'net' ? metres(a, b) <= SAME_NET : how === 'wide' ? metres(a, b) <= Math.min(1400, REACH + (a.acc || 0) + (b.acc || 0)) : metres(a, b) - unsure(a, b) <= REACH;
/** What the guest reads: 0 when the phones cannot tell the difference, otherwise tens of metres */
export const shown = (a, b) => { const m = metres(a, b); return m <= Math.max(20, unsure(a, b)) ? 0 : Math.round(m / 10) * 10; };
export const valid = p => !!p && [p.lat, p.lon, p.acc].every(Number.isFinite) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.acc >= 0;
const width = (y, C) => C / Math.max(.05, Math.cos(rad((y + .5) * C)));          // from the row, so that two phones in one row always agree
export function cellOf(p, C = CELL) { const y = Math.floor(p.lat / C); return [y, Math.floor(p.lon / width(y, C))]; }
/** Own cell and the three on the side of it where the phone stands: everything within half a cell */
export function around(p, C = CELL) { const f = p.lat / C, y = Math.floor(f), out = []; for (const r of [y, f - y < .5 ? y - 1 : y + 1]) { const g = p.lon / width(r, C), x = Math.floor(g); out.push([r, x], [r, g - x < .5 ? x - 1 : x + 1]); } return out; }
export async function nameOf(what, slot) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ar-arena|${[].concat(what).join('|')}|${slot}`)); return 'ar-arena-near-' + [...new Uint8Array(h)].slice(0, 13).map(b => b.toString(16).padStart(2, '0')).join(''); }
const watch = (exact, ms) => new Promise((ok, no) => {
  let best = null, over = false; const done = e => { if (over) return; over = true; navigator.geolocation.clearWatch(w); clearTimeout(end); best ? ok(best) : no(e || Error('location')); }, end = setTimeout(done, ms);
  const w = navigator.geolocation.watchPosition(p => { const c = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }; if (!best || c.acc < best.acc) best = c; if (best.acc <= 25) setTimeout(done, 0); }, e => { if (e.code === 1) { best = null; setTimeout(done, 0, Object.assign(Error('location'), { denied: true })); } }, { enableHighAccuracy: exact, maximumAge: 30000, timeout: ms });
});
/** The best position within a few seconds. Indoors satellites may give nothing at all, then Wi-Fi and mobile masts have to do. Throws when the player says no. */
export async function here() { if (!navigator.geolocation) throw Error('location'); try { return await watch(true, 6000); } catch (e) { if (e.denied) throw e; return watch(false, 8000); } }
/** The address this phone has on the internet, as a public STUN server sees it; null when nobody tells */
export function address(opts, ms = 3500) {
  if ('net' in (opts || {})) return Promise.resolve(opts.net); return new Promise(ok => { let pc; const end = v => { clearTimeout(to); try { pc?.close(); } catch { } ok(v); }, to = setTimeout(end, ms, null);
    try { pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }); pc.createDataChannel('a'); pc.onicecandidate = e => { const m = / (\d+\.\d+\.\d+\.\d+) \d+ typ srflx/.exec(e.candidate?.candidate || ''); if (m) end(m[1]); }; pc.createOffer().then(o => pc.setLocalDescription(o)).catch(() => end(null)); } catch { end(null); } });
}
/* Notes and seals */
const subtle = () => crypto.subtle, b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), raw = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const pair = async () => { const k = await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); return { own: k.privateKey, pub: b64(await subtle().exportKey('raw', k.publicKey)) }; };
const agree = async (own, pub) => subtle().deriveKey({ name: 'ECDH', public: await subtle().importKey('raw', raw(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, own, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const seal = async (key, o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(o)))); };
const unseal = async (key, t) => { const [iv, d] = String(t).slice(0, 2000).split('.'); return JSON.parse(new TextDecoder().decode(await subtle().decrypt({ name: 'AES-GCM', iv: raw(iv) }, key, raw(d)))); };
// A note is the greeting of a connection that is never opened: no address is gathered, so nothing but the note leaves the phone.
const quiet = opts => ({ ...opts, config: { iceServers: [], iceTransportPolicy: 'relay' } });
const note = (peer, to, metadata) => { if (peer.destroyed || peer.disconnected) return; const l = peer.connect(to, { metadata, reliable: true }); if (l) { l.on('error', () => { }); setTimeout(() => l.close(), 5000); } };
const onNote = (peer, f) => peer.on('connection', c => { c.on('error', () => { }); setTimeout(() => c.close(), 50); if (c.metadata && typeof c.metadata === 'object') f(c.peer, c.metadata).catch(e => console.warn('near', e?.message)); });
/** Host side. Peer: the PeerJS class, tell: () => what a close phone may know. Returns { on, stop }. */
export async function listen(Peer, opts, tell) {
  let [at, ip] = await Promise.all([here(), address(opts)]), stopped = false, busy = false; const me = await pair(), seen = new Map(), keys = new Map(), open = { cell: null, wide: null, net: null };       // open: { peer, key }
  const answer = (p, how) => async (from, d) => {
    const n = (seen.get(from) || 0) + 1; seen.set(from, n); if (n > 40 || stopped) return;
    if (d.t === 'near' && typeof d.k === 'string') { if (keys.size > 300) keys.clear(); keys.set(from, await agree(me.own, d.k)); note(p, from, { t: 'key', k: me.pub }); }
    if (d.t === 'at' && keys.has(from)) { const k = keys.get(from), pos = await unseal(k, d.e); if (valid(pos) && close(at, pos, how)) note(p, from, { t: 'here', e: await seal(k, { ...tell(), m: shown(at, pos) }) }); } };
  const take = async (kind, what) => { const key = String(what); if (open[kind]?.key === key && !open[kind].peer.destroyed) return; open[kind]?.peer.destroy(); open[kind] = null; if (what === null) return;
    for (let s = 0; s < SLOTS && !stopped; s++) { const p = new Peer(await nameOf(what, s), quiet(opts)), good = await new Promise(ok => { p.once('open', () => ok(true)); p.once('error', () => ok(false)); setTimeout(ok, 9000, false); }); if (!good || stopped) { p.destroy(); continue; } onNote(p, answer(p, kind)); p.on('error', () => { }); p.on('disconnected', () => { if (!p.destroyed && !stopped) p.reconnect(); }); open[kind] = { peer: p, key }; return; } };
  const all = async () => { if (busy || stopped) return; busy = true; try { await Promise.all([take('cell', cellOf(at)), take('wide', ['wide', ...cellOf(at, WIDE)]), take('net', ip ? ['net', ip] : null)]); } finally { busy = false; } };
  await all(); const again = setInterval(async () => { try { [at, ip] = await Promise.all([here(), address(opts)]); } catch { } all(); }, 30000), each = f => Object.values(open).forEach(o => o && f(o));
  return { get on() { let n = 0; each(() => n++); return n > 0; }, stop() { stopped = true; clearInterval(again); each(o => o.peer.destroy()); } };
}
/** Guest side: rooms close by, nearest first: [{ code, name, mode, n, m }]. Knocks again every few seconds, as a slow network or a host that has just opened needs more than one try. show: called with the list whenever it grows. */
export async function search(Peer, opts, show = () => { }, ms = 24000) {
  const [at, ip, me] = await Promise.all([here(), address(opts), pair()]), say = { lat: +at.lat.toFixed(4), lon: +at.lon.toFixed(4), acc: Math.min(1500, Math.round(at.acc) + 8) }, peer = new Peer(quiet(opts)), found = new Map(), keys = new Map(), names = Array.from({ length: SLOTS }, () => []); let first = 0;
  const list = () => [...found.values()].sort((a, b) => a.m - b.m);
  try {
    await new Promise((ok, no) => { peer.once('open', ok); peer.once('error', no); setTimeout(no, 12000, Error('timeout')); }); peer.on('error', () => { }); peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
    for (let s = 0; s < SLOTS; s++) for (const w of [...(ip ? [['net', ip]] : []), ...around(at), ...around(at, WIDE).map(c => ['wide', ...c])]) names[s].push(await nameOf(w, s)); const known = new Set(names.flat());
    onNote(peer, async (from, d) => {
      if (!known.has(from)) return; if (d.t === 'key' && typeof d.k === 'string') { const k = await agree(me.own, d.k); keys.set(from, k); note(peer, from, { t: 'at', e: await seal(k, say) }); }
      if (d.t !== 'here' || !keys.has(from)) return; const r = await unseal(keys.get(from), d.e); if (!/^[A-Z2-9]{6}$/.test(r?.code)) return; const m = Math.max(0, Math.min(9990, r.m | 0)), had = found.get(r.code); if (had && had.m <= m) return;
      found.set(r.code, { code: r.code, name: String(r.name || '').slice(0, 14), mode: String(r.mode || ''), n: r.n | 0, m }); first ||= performance.now(); show(list());
    });
    const t0 = performance.now(), knocks = [[0, 0], [900, 1], [1800, 2], [7000, 0], [8000, 1], [14000, 0], [15000, 1], [16000, 2]]; let i = 0;       // almost every host is under the first name; the others are asked a moment later
    while (performance.now() - t0 < ms && !(first && performance.now() - first > 3000)) { if (i < knocks.length && performance.now() - t0 >= knocks[i][0]) { for (const n of names[knocks[i++][1]]) if (!keys.has(n)) note(peer, n, { t: 'near', k: me.pub }); } await new Promise(r => setTimeout(r, 150)); }
    return list();
  } finally { peer.destroy(); }
}
