// Makes a copy of the game that can be filmed picture by picture: node tools/film/prepare.mjs <folder>. The game itself is not changed.
import { cpSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
const to = process.argv[2]; rmSync(to, { recursive: true, force: true }); cpSync(new URL('../../www', import.meta.url).pathname, to, { recursive: true });
const edit = (f, ...p) => { let s = readFileSync(`${to}/${f}`, 'utf8'); for (const [a, b] of p) { if (a && !s.includes(a)) throw Error(f + ': ' + a); s = a ? s.replace(a, () => b) : s + b; } writeFileSync(`${to}/${f}`, s); };
edit('js/vision.js', ['', `
if (window.FILM) {                                                    // who is in the picture comes from a list made beforehand
  load = async () => { vision.ms = 30; vision.by = 'chip'; }; loadCrowd = async () => { vision.crowd = 'on'; };
  everyone = async () => { const t = performance.now(); return vision.people = FILM.people().map(p => ({ ...p, t, q: stamp() })); };
  look = async () => { const t = performance.now(), W = 1280, H = 720; vision.ms = 30; let best = null, bd = 9;
    for (const p of FILM.people()) { const m = i => (p.k[5][i] + p.k[6][i] + p.k[11][i] + p.k[12][i]) / 4, d = Math.hypot((m('x') - .5) * W / H, m('y') - .5); if (d < bd) { bd = d; best = p; } }
    if (!best) return vision.last = null; const side = H * .9, x = (W - side) / 2, y = (H - side) / 2, body = classify(best.k.map(k => ({ x: (k.x * W - x) / side, y: (k.y * H - y) / side, s: k.s }))); if (!body) return vision.last = null;
    Object.assign(body, { side, t, at: t, q: stamp(), sig: { pid: best.pid }, box: { x: x / W, y: y / H, side: side / W, w: side / W, h: side / H } }); vision.at = t; return vision.last = body; };
}
`]);
edit('js/who.js', ['', `\nif (window.FILM) { assign = people => new Map(people.map(p => [p.id, p.pid])); sides = () => new Map(); const real = identify; identify = (sig, ps, ...a) => sig?.pid ? ps.find(p => p.id === sig.pid) || null : real(sig, ps, ...a); }\n`]);
{ const s = readFileSync(`${to}/js/who.js`, 'utf8'); writeFileSync(`${to}/js/who.js`, s.replace(/export const (assign|sides|identify) = /g, 'export let $1 = ')); }
edit('js/net.js', ['', `\nexport async function filmed(o) { const m = R.createMatch(o.mode, o.settings), nothing = () => { }, peer = new Proxy({ destroyed: false }, { get: (t, k) => k in t ? t[k] : nothing }); R.addPlayer(m, 'host', o.name, o.weapon, o.medal); window.FILM.m = m; window.FILM.R = R; const code = 'RK7D'; return run({ ...o, m, me: 'host', peer, code, room: { seen: nothing, o: { close: nothing, ping: nothing, peer } }, key: 'k' }); }\n`]);
edit('js/main.js', ['Net.host(o)', '(window.FILM ? Net.filmed(o) : Net.host(o))'], ['window.__shuaa = {', 'window.__shuaa = { onEvent,']);
edit('index.html', ['<video id="cam"', '<canvas id="bg"></canvas><video id="cam"'], ['</head>', '<style>#bg{position:fixed;inset:-14px;width:calc(100% + 28px);height:calc(100% + 28px);object-fit:cover}#cam{opacity:0!important}</style></head>']);
