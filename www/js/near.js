// Finding a room close by, without a server that knows where anyone is.
// Phones indoors are easily 50 m wrong, two on one table too, so the area is wide and the host still accepts each player by hand. A host listens under two names:
// one made from the hash of its cell of about 600 m, one from the hash of its internet address, which phones on one Wi-Fi share. A guest knocks at its own names and
// the cells its half of the cell touches, says roughly where it stands, and the host measures. Nothing is stored.
export const REACH = 100, CELL = .0054, SLOTS = 3, SAME_NET = 3000; const R = 6371000, rad = d => d * Math.PI / 180;
export function metres(a, b) { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.hypot(x, y) * R; }
const unsure = (a, b) => Math.min(100, a.acc || 0) + Math.min(100, b.acc || 0);
/** Near enough: what both phones admit to being wrong is allowed on top of the reach. On one Wi-Fi the position only has to be the same part of town: mobile networks share one address between thousands. */
export const close = (a, b, net = false) => net ? metres(a, b) <= SAME_NET : metres(a, b) - unsure(a, b) <= REACH;
/** What the guest reads: 0 when the phones cannot tell the difference, otherwise tens of metres */
export const shown = (a, b) => { const m = metres(a, b); return m <= Math.max(20, unsure(a, b)) ? 0 : Math.round(m / 10) * 10; };
export const valid = p => !!p && [p.lat, p.lon, p.acc].every(Number.isFinite) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.acc >= 0;
const wide = y => CELL / Math.max(.05, Math.cos(rad((y + .5) * CELL)));          // from the row, so that two phones in one row always agree
export function cellOf(p) { const y = Math.floor(p.lat / CELL); return [y, Math.floor(p.lon / wide(y))]; }
/** Own cell and the three on the side of it where the phone stands: everything within half a cell */
export function around(p) { const f = p.lat / CELL, y = Math.floor(f), out = []; for (const r of [y, f - y < .5 ? y - 1 : y + 1]) { const g = p.lon / wide(r), x = Math.floor(g); out.push([r, x], [r, g - x < .5 ? x - 1 : x + 1]); } return out; }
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
/** Host side. Peer: the PeerJS class, tell: () => what a close phone may know. Returns { on, stop }. */
export async function listen(Peer, opts, tell) {
  let [at, ip] = await Promise.all([here(), address(opts)]), stopped = false, busy = false; const seen = new Map(), open = { cell: null, net: null };       // open: { peer, key }
  const answer = net => c => { const t = setTimeout(() => c.close(), 8000); c.on('data', d => { const n = (seen.get(c.peer) || 0) + 1; seen.set(c.peer, n); if (n > 12 || d?.t !== 'near' || !valid(d.at)) return c.close(); clearTimeout(t); c.send(close(at, d.at, net) ? { t: 'here', ...tell(), m: shown(at, d.at) } : { t: 'far' }); setTimeout(() => c.close(), 1500); }); };
  const take = async (kind, what) => { const key = String(what); if (open[kind]?.key === key && !open[kind].peer.destroyed) return; open[kind]?.peer.destroy(); open[kind] = null; if (what === null) return;
    for (let s = 0; s < SLOTS && !stopped; s++) { const p = new Peer(await nameOf(what, s), opts), good = await new Promise(ok => { p.once('open', () => ok(true)); p.once('error', () => ok(false)); setTimeout(ok, 9000, false); }); if (!good || stopped) { p.destroy(); continue; } p.on('connection', answer(kind === 'net')); p.on('error', () => { }); p.on('disconnected', () => { if (!p.destroyed && !stopped) p.reconnect(); }); open[kind] = { peer: p, key }; return; } };
  const all = async () => { if (busy || stopped) return; busy = true; try { await Promise.all([take('cell', cellOf(at)), take('net', ip ? ['net', ip] : null)]); } finally { busy = false; } };
  await all(); const again = setInterval(async () => { try { [at, ip] = await Promise.all([here(), address(opts)]); } catch { } all(); }, 30000);
  return { get on() { return !!(open.cell || open.net); }, stop() { stopped = true; clearInterval(again); open.cell?.peer.destroy(); open.net?.peer.destroy(); } };
}
/** Guest side: rooms close by, nearest first: [{ code, name, mode, n, m }]. Knocks again every few seconds, as a slow network or a host that has just opened needs more than one try. show: called with the list whenever it grows. */
export async function search(Peer, opts, show = () => { }, ms = 22000) {
  const [at, ip] = await Promise.all([here(), address(opts)]), say = { lat: +at.lat.toFixed(4), lon: +at.lon.toFixed(4), acc: Math.min(500, Math.round(at.acc) + 8) }, peer = new Peer(opts), found = new Map(); let links = [], first = 0;
  try {
    await new Promise((ok, no) => { peer.once('open', ok); peer.once('error', no); setTimeout(no, 12000, Error('timeout')); }); peer.on('error', () => { }); const list = () => [...found.values()].sort((a, b) => a.m - b.m), names = [];
    for (let s = 0; s < SLOTS; s++) for (const w of [...(ip ? [['net', ip]] : []), ...around(at)]) names.push(await nameOf(w, s));
    const knock = () => { links.forEach(l => l.open || l.close()); links = names.map(n => { const l = peer.connect(n, { reliable: true }); if (!l) return null; l.on('error', () => { }); l.on('open', () => l.send({ t: 'near', at: say })); l.on('data', d => { if (d?.t !== 'here' || !/^[A-Z2-9]{6}$/.test(d.code)) return; const m = Math.max(0, Math.min(9990, d.m | 0)), had = found.get(d.code); if (had && had.m <= m) return; found.set(d.code, { code: d.code, name: String(d.name || '').slice(0, 14), mode: String(d.mode || ''), n: d.n | 0, m }); first ||= performance.now(); show(list()); }); return l; }).filter(Boolean); };
    const end = performance.now() + ms; let next = 0; while (performance.now() < end && !(first && performance.now() - first > 3000)) { if (performance.now() >= next && !first) { knock(); next = performance.now() + 7000; } await new Promise(r => setTimeout(r, 200)); }
    return list();
  } finally { peer.destroy(); }
}
