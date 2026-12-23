// Finding a room that is a few steps away, without a server that knows where anyone is.
// The world is cut into cells of about 33 m. A host listens under a name made from the hash of its cell; a guest knocks at its own cell and the eight around it
// and tells whoever answers where it stands. The host measures the distance and answers only when it is about ten metres or less. Nothing is stored.
export const REACH = 10, CELL = .0003, SLOTS = 2; const R = 6371000, rad = d => d * Math.PI / 180;
export function metres(a, b) { const x = rad(b.lon - a.lon) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat); return Math.hypot(x, y) * R; }
/** Phones are often 5 to 20 m wrong, so part of what both admit to is allowed on top of the ten metres */
export const close = (a, b) => metres(a, b) - (Math.min(20, a.acc || 0) + Math.min(20, b.acc || 0)) * .5 <= REACH;
export const valid = p => !!p && [p.lat, p.lon, p.acc].every(Number.isFinite) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && p.acc >= 0;
export function cellOf(p) { const w = CELL / Math.max(.05, Math.cos(rad(Math.round(p.lat * 10) / 10))); return [Math.floor(p.lat / CELL), Math.floor(p.lon / w)]; }
export const around = ([y, x]) => [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [y + a, x + b]);
export async function nameOf([y, x], slot) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ar-arena|${y}|${x}|${slot}`)); return 'ar-arena-near-' + [...new Uint8Array(h)].slice(0, 13).map(b => b.toString(16).padStart(2, '0')).join(''); }
/** The best position the phone finds within a few seconds. Throws when the player says no. */
export function here(ms = 7000) {
  return new Promise((ok, no) => { if (!navigator.geolocation) return no(Error('location')); let best = null, end = 0; const done = () => { navigator.geolocation.clearWatch(w); clearTimeout(end); best ? ok(best) : no(Error('location')); }, w = navigator.geolocation.watchPosition(p => { const c = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }; if (!best || c.acc < best.acc) best = c; if (best.acc <= 8) done(); }, e => { if (e.code === 1 || !best) { best = null; done(); } }, { enableHighAccuracy: true, maximumAge: 10000, timeout: ms }); end = setTimeout(done, ms); });
}
/** Host side. Peer: the PeerJS class, tell: () => what a close phone may know. Returns { stop }. */
export async function listen(Peer, opts, tell) {
  let at = await here(), peer = null, stopped = false; const seen = new Map();
  const answer = c => { const t = setTimeout(() => c.close(), 8000); c.on('data', d => { const n = (seen.get(c.peer) || 0) + 1; seen.set(c.peer, n); if (n > 5 || d?.t !== 'near' || !valid(d.at)) return c.close(); clearTimeout(t); c.send(close(at, d.at) ? { t: 'here', ...tell(), m: Math.round(metres(at, d.at)) } : { t: 'far' }); setTimeout(() => c.close(), 1500); }); };
  const open = async () => { const cell = cellOf(at); for (let s = 0; s < SLOTS && !stopped; s++) { const p = new Peer(await nameOf(cell, s), opts); const good = await new Promise(ok => { p.once('open', () => ok(true)); p.once('error', () => ok(false)); }); if (good) { p.on('connection', answer); p.on('error', () => { }); p.on('disconnected', () => { if (!p.destroyed && !stopped) p.reconnect(); }); peer = p; return cell; } p.destroy(); } return null; };
  let cell = await open(); const again = setInterval(async () => { try { at = await here(); } catch { return; } const c = cellOf(at); if (stopped || (cell && c[0] === cell[0] && c[1] === cell[1])) return; peer?.destroy(); cell = await open(); }, 45000);
  return { get on() { return !!peer; }, stop() { stopped = true; clearInterval(again); peer?.destroy(); } };
}
/** Guest side: rooms close by, nearest first: [{ code, name, mode, n, m }] */
export async function search(Peer, opts, ms = 6000) {
  const at = await here(), peer = new Peer(opts), found = new Map(); await new Promise((ok, no) => { peer.once('open', ok); peer.once('error', no); }); peer.on('error', () => { });
  try { for (const c of around(cellOf(at))) for (let s = 0; s < SLOTS; s++) { const l = peer.connect(await nameOf(c, s), { reliable: true }); if (!l) continue; l.on('open', () => l.send({ t: 'near', at })); l.on('data', d => { if (d?.t === 'here' && /^[A-Z2-9]{6}$/.test(d.code)) found.set(d.code, { code: d.code, name: String(d.name || '').slice(0, 14), mode: String(d.mode || ''), n: d.n | 0, m: Math.max(0, Math.min(99, d.m | 0)) }); }); }
    const end = performance.now() + ms; while (performance.now() < end) { await new Promise(r => setTimeout(r, 200)); if (found.size && performance.now() > end - ms + 2500) break; } } finally { peer.destroy(); }
  return [...found.values()].sort((a, b) => a.m - b.m);
}
