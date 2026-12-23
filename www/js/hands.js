// First-person hands and arms: a rigged 25-joint hand in a tactical glove, a bending wrist, forearm and sleeve on one skeleton.
// Joints follow the WebXR convention (-Z along the bone toward the fingertip, +Y out of the back of the hand), so every finger flexes
// about its own X axis. The scanned mesh is subdivided at load; glove panels, seams and stitches are painted into one atlas that is
// projected on the bind pose from above and below, so the join falls where a real glove has its side seam.
import * as T from '../lib/three.module.min.js';
import { mergeGeometries } from '../lib/geoutils.js';
import RIG from '../lib/handrig.js';
const D = Math.PI / 180, F = ['index', 'middle', 'ring', 'pinky'], SEG = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = T.MathUtils.smoothstep, rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
const bytes = (b, A) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new A(u.buffer); };
const parentOf = n => n === 'wrist' ? null : n.endsWith('metacarpal') ? 'wrist' : n.startsWith('thumb') ? { 'thumb-phalanx-proximal': 'thumb-metacarpal', 'thumb-phalanx-distal': 'thumb-phalanx-proximal', 'thumb-tip': 'thumb-phalanx-distal' }[n]
  : (f => ({ [f + '-finger-phalanx-proximal']: f + '-finger-metacarpal', [f + '-finger-phalanx-intermediate']: f + '-finger-phalanx-proximal', [f + '-finger-phalanx-distal']: f + '-finger-phalanx-intermediate', [f + '-finger-tip']: f + '-finger-phalanx-distal' })[n])(n.split('-')[0]);
export const FORE = .262;                                              // wrist to elbow
const ARM = 25, UPPER = 26, NB = 27;                                   // the two extra bones after the 25 hand joints

/* Mesh: weld, relax the skin weights, one Loop subdivision that carries the weights along */
function refine(R) {
  const P = bytes(R.pos, Float32Array), I = bytes(R.idx, Uint16Array), J = bytes(R.ji, Uint8Array), W8 = bytes(R.jw, Uint8Array), map = {}, id = [], v = [];
  for (let i = 0; i < P.length / 3; i++) { const k = [0, 1, 2].map(a => Math.round(P[i * 3 + a] * 2e4)).join(); if (map[k] === undefined) { map[k] = v.length; const w = new Float32Array(3 + NB); w.set(P.subarray(i * 3, i * 3 + 3)); let s = 0; for (let q = 0; q < 4; q++) s += W8[i * 4 + q]; for (let q = 0; q < 4; q++) w[3 + J[i * 4 + q]] += W8[i * 4 + q] / s; v.push(w); } id[i] = map[k]; }
  let tri = []; for (let i = 0; i < I.length; i += 3) { const t = [id[I[i]], id[I[i + 1]], id[I[i + 2]]]; if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tri.push(t); }
  const near = tris => { const n = v.map(() => new Set()); tris.forEach(([a, b, c]) => { n[a].add(b).add(c); n[b].add(a).add(c); n[c].add(a).add(b); }); return n; };
  let nb = near(tri);
  for (let it = 0; it < 3; it++) { const c = v.map(w => w.slice()); v.forEach((w, i) => { const n = [...nb[i]]; for (let k = 3; k < 3 + NB; k++) { let s = 0; for (const j of n) s += c[j][k]; w[k] = c[i][k] * .55 + s / n.length * .45; } }); }   // softer weights: knuckles and thumb web bend without a crease
  const E = new Map(), key = (a, b) => a < b ? a * 65536 + b : b * 65536 + a, out = [], nt = []; tri.forEach(t => { for (let q = 0; q < 3; q++) { const k = key(t[q], t[(q + 1) % 3]), o = t[(q + 2) % 3]; (E.get(k) || E.set(k, { a: t[q], b: t[(q + 1) % 3], o: [] }).get(k)).o.push(o); } });
  const mix = L => { const w = new Float32Array(3 + NB); for (const [i, k] of L) for (let q = 0; q < w.length; q++) w[q] += v[i][q] * k; return w; }, rim = v.map(() => []); E.forEach(e => { if (e.o.length === 1) { rim[e.a].push(e.b); rim[e.b].push(e.a); } });
  v.forEach((_, i) => { const n = [...nb[i]]; if (rim[i].length) out.push(mix([[i, .75], ...rim[i].map(j => [j, .25 / rim[i].length])])); else { const b = n.length === 3 ? 3 / 16 : 3 / (8 * n.length), k = b * .72; out.push(mix([[i, 1 - n.length * k], ...n.map(j => [j, k])])); } });   // slightly less than full Loop smoothing keeps fingertips full
  E.forEach(e => { e.i = out.length; out.push(mix(e.o.length === 2 ? [[e.a, .375], [e.b, .375], [e.o[0], .125], [e.o[1], .125]] : [[e.a, .5], [e.b, .5]])); });
  tri.forEach(([a, b, c]) => { const x = E.get(key(a, b)).i, y = E.get(key(b, c)).i, z = E.get(key(c, a)).i; nt.push(a, x, z, b, y, x, c, z, y, x, y, z); }); return { v: out, idx: nt };
}
const foreW = z => sm(z, -.014, .016);                                  // the carpal zone shares its motion between hand and forearm
function handGeometry(R, s) {
  const { v, idx } = refine(R), n = v.length, g = new T.BufferGeometry(), P = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); v.forEach((w, i) => P.set(w.subarray(0, 3), i * 3)); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal;
  const B = Object.fromEntries(R.names.map((k, i) => [k, V(R.bind[i][12], R.bind[i][13], R.bind[i][14])]));
  v.forEach((w, i) => {
    const f = foreW(P[i * 3 + 2]); for (let k = 3; k < 28; k++) w[k] *= 1 - f; w[3 + ARM] = f; const top = [...w.subarray(3)].map((x, k) => [x, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = top.reduce((a, b) => a + b[0], 0); top.forEach(([x, k], q) => { si[i * 4 + q] = k; sw[i * 4 + q] = x / t; });
    const c = V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), ny = N.getY(i); let puff = .0011 - .0062 * sm(c.z, -.009, .003); for (const f of F) for (const [j, k] of [['phalanx-intermediate', .0011], ['phalanx-proximal', .0013], ['phalanx-distal', .0004]]) { const b = B[`${f}-finger-${j}`]; puff += k * Math.exp(-((c.distanceTo(b) - .008) ** 2) / 2.2e-5) * Math.max(0, ny); }   // padding over each knuckle, so the back stays full when the finger bends
    for (let a = 0; a < 3; a++) P[i * 3 + a] += N.array[i * 3 + a] * puff;
  });
  g.computeVertexNormals(); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(n * 2), 2)); return g;
}

/* Surfaces */
const data = (w, h, A) => { const t = new T.DataTexture(A, w, h); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true; return t; };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
function tile() {                                                       // RG: leather grain, BA: woven cloth, both as slopes; repeats every 16 mm
  const n = 256, a = new Float32Array(n * n), b = new Float32Array(n * n), r = rng(17), out = new Uint8Array(n * n * 4), w = i => (i + n) % n, pts = Array.from({ length: 330 }, () => [r() * n, r() * n]), cell = {}, C = 16, G = n / C; pts.forEach(p => (cell[(p[0] / G | 0) + ',' + (p[1] / G | 0)] ||= []).push(p));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let d1 = 99, d2 = 99; const cx = x / G | 0, cy = y / G | 0; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) for (const p of cell[((cx + i + C) % C) + ',' + ((cy + j + C) % C)] || []) { let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    a[y * n + x] = Math.min(1, (d2 - d1) / 5) * 1.1 + (r() - .5) * .16; const u = x / 8, t = y / 8, over = ((u | 0) + (t | 0)) & 1, f = q => Math.sin((q % 1) * Math.PI); b[y * n + x] = (over ? f(u) * (.55 + .45 * f(t)) : f(t) * (.55 + .45 * f(u))) + (r() - .5) * .22;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; [[a, 62], [b, 60]].forEach(([h, k], q) => { out[o + q * 2] = clamp(128 + (h[y * n + w(x - 1)] - h[y * n + w(x + 1)]) * k, 0, 255); out[o + q * 2 + 1] = clamp(128 + (h[w(y - 1) * n + x] - h[w(y + 1) * n + x]) * k, 0, 255); }); }
  return data(n, n, out);
}
export const ATLAS = { size: 1024 };                                   // lowered before the first hand is made on weak phones
function atlas() {                                                     // left half: back of the left hand seen from above; right half: the palm
  const S = ATLAS.size, H = S / 2, R = RIG.left, B = Object.fromEntries(R.names.map((k, i) => [k, [R.bind[i][12], R.bind[i][14]]])), [cc, c] = canvas(S, S), [hc, h] = canvas(S, S), [rc, q] = canvas(S, S), r = rng(5), px = S / .22;      // px per metre along the hand
  for (const x of [c, h, q]) { x.lineCap = x.lineJoin = 'round'; }
  const all = (a, b, d) => { c.fillStyle = a; h.fillStyle = b; q.fillStyle = d; }, on = (half, f) => { for (const x of [c, h, q]) { x.save(); x.beginPath(); x.rect(half * H, 0, H, S); x.clip(); x.setTransform(H / .16, 0, 0, S / .22, half * H + .065 * H / .16, .195 * S / .22); } f(); for (const x of [c, h, q]) x.restore(); };
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], fing = f => f === 'thumb' ? ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'].map(n => B[n]) : ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(n => B[`${f}-finger-${n}`]);
  const curve = (x, P, close) => { x.beginPath(); x.moveTo(...P[0]); for (let i = 1; i < P.length - (close ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % P.length], m = i === P.length - 2 && !close ? b : lerp(a, b, .5); x.quadraticCurveTo(...a, ...m); } if (close) x.closePath(); };
  const seam = (P, close, thread = '#b7a682') => { h.setLineDash([]); c.setLineDash([]); for (const [w, g] of [[.0034, '#8a8a8a'], [.0011, '#3c3c3c']]) { h.strokeStyle = g; h.lineWidth = w; curve(h, P, close); h.stroke(); } c.strokeStyle = '#00000090'; c.lineWidth = .0009; curve(c, P, close); c.stroke(); };   // folded edge with a groove
  const stitch = (P, close, thread = '#8d7c5c') => { for (const [x, w, col] of [[h, .0009, '#c8c8c8'], [c, .0005, thread]]) { x.setLineDash([.0014, .0013]); x.strokeStyle = col; x.lineWidth = w; curve(x, P, close); x.stroke(); x.setLineDash([]); } };
  const panel = (P, col, rough, up = '#8f8f8f') => { all(col, up, rough); for (const x of [c, h, q]) { curve(x, P, true); x.fill(); } }, fat = (P, w, col, rough, up) => { [[c, col], [h, up], [q, rough]].forEach(([x, s]) => { x.strokeStyle = s; x.lineWidth = w; curve(x, P); x.stroke(); }); };
  const crease = (p, dir, w, n, depth = '55', gap = .0021) => { const [dx, dy] = dir, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * gap, a = [p[0] + ux * o - uy * w, p[1] + uy * o + ux * w], b = [p[0] + ux * o + uy * w, p[1] + uy * o - ux * w], m = [p[0] + ux * (o + (r() - .5) * .0016), p[1] + uy * (o + (r() - .5) * .0016)]; h.strokeStyle = '#000000' + depth; h.lineWidth = .0011; h.beginPath(); h.moveTo(...a); h.quadraticCurveTo(...m, ...b); h.stroke(); c.strokeStyle = '#0000002e'; c.lineWidth = .001; c.beginPath(); c.moveTo(...a); c.quadraticCurveTo(...m, ...b); c.stroke(); } };
  const off = (P, d) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [p[0] - y / l * d, p[1] + x / l * d]; }), cuts = P => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 4; k++) o.push(lerp(P[i], P[i + 1], k / 4)); o.push(P.at(-1)); return o; };
  const LEA = '#2c2723', LEAD = '#211d1a', FAB = '#5d5443', FABD = '#40392d', PALM = '#37312b', PAD = '#26221e';        // blue channel of q: 255 = cloth, 0 = leather; red: roughness
  on(0, () => {
    all(FABD, '#808080', 'rgb(238,0,255)'); for (const x of [c, h, q]) x.fillRect(-.1, -.2, .3, .3);
    panel([[-.036, -.07], [-.018, -.0835], [.002, -.09], [.024, -.086], [.031, -.07], [.034, -.045], [.030, -.012], [.024, .03], [-.024, .03], [-.031, -.01]], FAB, 'rgb(236,0,255)', '#8a8a8a');
    for (const f of [...F, 'thumb']) { const P = fing(f), w = f === 'pinky' ? .0098 : f === 'thumb' ? .0125 : .0112, k = f === 'thumb' ? P : [lerp(P[0], P[1], -.12), ...P.slice(1)], C = cuts(k); fat(C, w, FAB, 'rgb(236,0,255)', '#8a8a8a'); for (const s of [-1, 1]) { seam(off(C, s * w * .5)); stitch(off(C, s * w * .36)); }
      const a = lerp(P[2], P[3], f === 'thumb' ? -.12 : -.05), b = lerp(P[2], P[3], 2.6); fat([a, lerp(a, b, .5), b], w * 2.1, LEA, 'rgb(160,0,0)', '#a0a0a0'); const d = [P[3][0] - P[2][0], P[3][1] - P[2][1]], l = Math.hypot(...d), n = [-d[1] / l, d[0] / l], e = t => [a[0] - d[0] / l * .0055 + n[0] * t, a[1] - d[1] / l * .0055 + n[1] * t]; seam([e(-.011), [e(0)[0] - d[0] / l * .003, e(0)[1] - d[1] / l * .003], e(.011)]); stitch([e(-.011), e(0), e(.011)].map(p => [p[0] + d[0] / l * .0022, p[1] + d[1] / l * .0022]));
      if (f !== 'thumb') { crease(P[1], [P[2][0] - P[0][0], P[2][1] - P[0][1]], w * .42, 5); crease(P[2], [P[3][0] - P[1][0], P[3][1] - P[1][1]], w * .4, 3, '40'); } else crease(P[1], d, w * .5, 4, '48'); }
    const yoke = [[-.0355, -.052], [-.0185, -.060], [.002, -.0635], [.0215, -.0625], [.0345, -.052]]; seam(yoke); stitch(yoke.map(p => [p[0], p[1] + .0024])); for (const s of [-1, 1]) { const L = [[s * .020 + .001, -.056], [s * .0165 + .001, -.030], [s * .015 + .001, .0]]; seam(L); stitch(L.map(p => [p[0] - s * .002, p[1]])); }
    crease([.001, -.008], [0, 1], .02, 4, '30', .0045);
    c.fillStyle = '#211f1b'; h.fillStyle = '#a8a8a8'; q.fillStyle = 'rgb(200,0,120)'; for (const x of [c, h, q]) { x.beginPath(); x.roundRect(-.0075, -.0365, .017, .0105, .0018); x.fill(); } c.fillStyle = '#a3946f'; h.fillStyle = '#c4c4c4'; for (const x of [c, h]) for (const [dx, k] of [[0, 1], [-.0052, .5], [.0052, .5]]) { x.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, d = (i % 2 ? .0019 : .0035) * k; x.lineTo(.001 + dx + Math.cos(a) * d, -.03125 + Math.sin(a) * d); } x.fill(); }      // a woven star tab: the same on both hands, because the right one is a mirror image
  });
  on(1, () => {
    all(PALM, '#808080', 'rgb(196,0,0)'); for (const x of [c, h, q]) x.fillRect(-.1, -.2, .3, .3);
    const pad = [[-.034, -.064], [-.013, -.079], [.012, -.082], [.028, -.074], [.027, -.055], [.008, -.047], [-.012, -.044], [-.031, -.046]], heel = [[-.031, -.038], [-.012, -.036], [-.004, -.018], [-.009, .002], [-.026, .001], [-.033, -.018]], mount = [[.012, -.046], [.034, -.055], [.05, -.056], [.046, -.036], [.024, -.014], [.010, -.012], [.004, -.026]];
    for (const P of [pad, heel, mount]) { panel(P, PAD, 'rgb(172,0,0)', '#a6a6a6'); seam(P, true); const m = P.reduce((a, p) => [a[0] + p[0] / P.length, a[1] + p[1] / P.length], [0, 0]); stitch(P.map(p => lerp(p, m, .13)), true); }
    for (const f of [...F, 'thumb']) { const P = fing(f), a = lerp(P[2], P[3], -.3), b = lerp(P[2], P[3], 2.4), w = .024, d = [P[3][0] - P[2][0], P[3][1] - P[2][1]], l = Math.hypot(...d), n = [-d[1] / l, d[0] / l], e = t => [a[0] - d[0] / l * .009 + n[0] * t, a[1] - d[1] / l * .009 + n[1] * t]; fat([a, lerp(a, b, .5), b], w * .9, f === 'index' || f === 'thumb' ? '#443d34' : PAD, 'rgb(150,0,0)', '#9c9c9c'); seam([e(-.011), e(0), e(.011)]); stitch([e(-.011), e(0), e(.011)].map(p => [p[0] + d[0] / l * .0022, p[1] + d[1] / l * .0022]));
      if (f !== 'thumb') { crease(P[1], [P[2][0] - P[0][0], P[2][1] - P[0][1]], .007, 3, '70', .0026); crease(lerp(P[0], P[1], .42), [P[1][0] - P[0][0], P[1][1] - P[0][1]], .007, 2, '70', .003); } }
    h.strokeStyle = '#00000050'; h.lineWidth = .0018; for (const P of [[[.03, -.066], [.012, -.052], [-.006, -.05], [-.03, -.056]], [[.026, -.058], [.006, -.044], [-.001, -.02], [-.003, 0]]]) { curve(h, P); h.stroke(); } crease([0, -.002], [0, 1], .024, 4, '50', .004);
  });
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S, R0 = (6 + r() * 34) * S / 1024, g = c.createRadialGradient(x, y, 0, x, y, R0); g.addColorStop(0, r() > .55 ? '#a08f7014' : '#00000024'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.fillRect(x - R0, y - R0, R0 * 2, R0 * 2); }          // dust and wear
  const hd = h.getImageData(0, 0, S, S).data, qd = q.getImageData(0, 0, S, S).data, A = new Float32Array(S * S), out = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) A[i] = hd[i * 4]; const at = (x, y) => A[clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)], bl = (x, y) => (at(x, y) * 2 + at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1)) / 6;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; out[o] = clamp(128 + (bl(x - 1, y) - bl(x + 1, y)) * 1.25, 0, 255); out[o + 1] = clamp(128 + (bl(x, y - 1) - bl(x, y + 1)) * 1.25, 0, 255); out[o + 2] = qd[o]; out[o + 3] = qd[o + 2]; }
  const col = new T.CanvasTexture(cc); col.flipY = false; col.colorSpace = T.SRGBColorSpace; col.anisotropy = 4; const nor = data(S, S, out); return { col, nor };
}
function foldMap(folds) {                                               // fine wrinkles, seams, stitches and ripstop of the sleeve: slope around, slope along, shade
  const w = 512, h = 1024, H = new Float32Array(w * h), C = new Float32Array(w * h).fill(1), out = new Uint8Array(w * h * 4), r = rng(41), L = folds.map(f => ({ ...f, k: .5 })); const more = (n, z0, z1, l, wd, a, sl) => { for (let i = 0; i < n; i++) L.push({ a: r() * 6.283, z: z0 + (z1 - z0) * r(), l: l * (.5 + r()), w: wd * (.6 + r() * .8), h: a * (.5 + r()), s: (r() - .5) * sl, k: 1 }); };
  more(34, .05, .13, .5, .0026, .0011, .04); more(26, .13, .24, .42, .003, .0009, .12); more(36, .2, .34, .55, .0028, .0014, .05); more(16, .05, .45, .8, .0022, .0009, .16);
  for (const f of L) { const y0 = Math.max(0, Math.floor((f.z - Math.abs(f.s) * f.l - f.w * 3) * 2 * h)), y1 = Math.min(h - 1, Math.ceil((f.z + Math.abs(f.s) * f.l + f.w * 3) * 2 * h)), n = Math.min(w / 2 - 1, Math.ceil(f.l / 6.283 * w)); for (let i = -n; i <= n; i++) { const da = i / w * 6.283, x = (Math.round(f.a / 6.283 * w) + i + w * 2) % w, t = Math.cos(Math.min(1, Math.abs(da) / f.l) * 1.5708) ** 2 * f.h * f.k; for (let y = y0; y <= y1; y++) { const d = (y / h / 2 - f.z - f.s * da - .002 * Math.sin(da * 5 + f.z * 90)) / f.w; H[y * w + x] += t * (Math.exp(-(Math.abs(d) ** 1.5)) - .45 * Math.exp(-((d - 1.5) ** 2) * 1.6)); } } }
  const line = (x, y, d, hh, c) => { for (let j = -d; j <= d; j++) { const k = ((y | 0) + h) % h * w + ((x | 0) + j + w) % w; H[k] += hh; C[k] *= c; } };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x, a = x / w * 6.283, z = y / h / 2; if (x % 13 === 0 || y % 13 === 0) { H[k] += .00012; C[k] *= .94; } C[k] *= clamp(1 + H[k] * 150, .72, 1.12); const e = Math.hypot(Math.max(0, Math.abs(a - 4.712) - .75) * .048, Math.max(0, Math.abs(z - .265) - .045)); if (e < .018) { C[k] *= .8; H[k] += .0006; if (Math.abs(e - .0145) < .0006 && (x + y >> 2) & 1) { C[k] *= 1.35; H[k] += .0003; } } }
  for (let y = 0; y < h; y++) { line(w * .79, y, 1, -.0006, .62); if ((y >> 2) & 1) for (const d of [-7, 7]) line(w * .79 + d, y, 0, .0003, 1.3); }
  const at = (x, y) => H[clamp(y, 0, h - 1) * w + (x + w) % w]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; out[o] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) / .001 * 100, 0, 255); out[o + 1] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) / .001 * 100, 0, 255); out[o + 2] = clamp(C[y * w + x] * 170, 0, 255); out[o + 3] = 255; } return data(w, h, out);
}
let shared; const surf = () => shared ||= { grain: { value: tile() }, ...(({ col, nor }) => ({ aCol: { value: col }, aNor: { value: nor } }))(atlas()) };
// One shader for glove, armour and sleeve. The surface detail lives in bind space and rides the skinning matrix, so it never swims, stretches or shows a seam.
function skinMat(glove, o) {
  const m = new T.MeshStandardMaterial({ color: '#fff', metalness: 0, vertexColors: true, roughness: .9, ...o.m }); const S = surf();
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, S, { uK: { value: o.k ?? 1 }, uCloth: { value: o.cloth ?? 0 }, uRep: { value: o.rep ?? 62 }, uFlip: { value: o.flip || 1 }, uFold: { value: o.fold || null } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBp, vBn; varying vec2 vSu; varying mat3 vBm;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\nvBp = position; vBn = normal; vSu = uv;\n#ifdef USE_SKINNING\nvBm = normalMatrix * mat3( skinMatrix );\n#else\nvBm = normalMatrix;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBp, vBn; varying vec2 vSu; varying mat3 vBm; uniform sampler2D grain, aCol, aNor, uFold; uniform float uK, uCloth, uRep, uFlip; vec4 gA; float gCloth; vec3 gN;`)
      .replace('#include <map_fragment>', `vec3 bn = normalize( vBn ); gCloth = uCloth; gA = vec4( .5, .5, roughness, 0. );
${glove ? `vec2 auv = vec2( ( vBp.x * uFlip + .065 ) / .32, ( vBp.z + .195 ) / .22 ); auv.x = clamp( auv.x, .004, .496 ); float up = smoothstep( -.09, .05, bn.y );
vec4 cT = texture2D( aCol, auv ), cB = texture2D( aCol, auv + vec2( .5, 0. ) ), nT = texture2D( aNor, auv ), nB = texture2D( aNor, auv + vec2( .5, 0. ) );
diffuseColor.rgb *= mix( cB, cT, up ).rgb * ( .72 + .28 * smoothstep( .02, .22, abs( bn.y + .02 ) ) ); gA = mix( nB, nT, up ); gCloth = gA.a;` : ''}
vec3 tw = pow( abs( bn ), vec3( 4. ) ); tw /= tw.x + tw.y + tw.z; vec3 gp = vBp * uRep;
vec4 gx = texture2D( grain, gp.zy ) - .5, gy = texture2D( grain, gp.xz ) - .5, gz = texture2D( grain, gp.xy ) - .5; vec2 tx = mix( gx.xy, gx.zw, gCloth ), ty = mix( gy.xy, gy.zw, gCloth ), tz = mix( gz.xy, gz.zw, gCloth );
gN = ( vec3( 0., tx.y, tx.x ) * tw.x + vec3( ty.x, 0., ty.y ) * tw.y + vec3( tz.x, tz.y, 0. ) * tw.z ) * uK * mix( .85, 1.1, gCloth ); diffuseColor.rgb *= 1. - .55 * min( 1., length( gN ) );
${o.fold ? 'vec4 fo = texture2D( uFold, vSu ); gN -= ( normalize( vec3( 1e-4 - bn.y, bn.x, 0. ) ) * ( fo.x - .502 ) + vec3( 0., 0., fo.y - .502 ) ) * 2.4; diffuseColor.rgb *= fo.z * 1.5;' : ''}
${glove ? 'gN += vec3( ( gA.x - .502 ) * uFlip, 0., gA.y - .502 ) * 2.3 * smoothstep( .1, .6, abs( bn.y ) );' : ''}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = ${glove ? 'gA.b' : 'roughness'};`).replace('#include <normal_fragment_maps>', 'normal = normalize( vBm * normalize( bn + gN ) ) * ( gl_FrontFacing ? 1. : -1. );');
  }; m.customProgramCacheKey = () => 'hand' + !!glove + !!o.fold; return m;
}

/* Rigid parts and the sleeve share the skeleton: tag() gives a geometry its bone and colour */
function tag(g, bone, color, wf) { g = g.index ? g : g; const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), P = g.attributes.position; const c = new T.Color(color), col = g.attributes.color ? g.attributes.color.array : new Float32Array(n * 3); for (let i = 0; i < n; i++) { if (!g.attributes.color) c.toArray(col, i * 3); if (wf) wf(V().fromBufferAttribute(P, i)).forEach(([b, w], q) => { si[i * 4 + q] = b; sw[i * 4 + q] = w; }); else { si[i * 4] = bone; sw[i * 4] = 1; } } g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4)); return g; }
const wristW = p => { const f = foreW(p.z); return [[0, 1 - f], [ARM, f]]; };
function pad(w, h, l, { rib = 0, taper = .82, sink = .003 } = {}) {      // moulded guard: chamfered plan, domed top, rolled edge, optional ribs
  const nu = 12, pos = [], idx = [], plan = a => { const e = 3.4, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e); return [c * k, s * k]; };
  const ring = [[1.02, -sink / h], [1.0, .3], [.965, .62], [.88, .82], [.74, .92], [.5, .97], [.25, 1], [0, 1]]; ring.forEach(([r, y]) => { for (let i = 0; i < nu * 2; i++) { const [x, z] = plan(i / (nu * 2) * 6.28318), zz = z * r, t = 1 - (1 - taper) * (zz * .5 + .5), xx = x * r * t; pos.push(xx * w, (y - xx * xx * .22 - (rib && r < .8 ? .16 * Math.max(0, Math.cos(zz * rib)) ** 6 : 0)) * h, zz * l); } });
  const m = nu * 2; for (let j = 0; j < ring.length - 1; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m, c = a + m, d = b + m; idx.push(a, c, b, b, c, d); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); if (g.attributes.normal.getY(m * 6) < 0) { g.setIndex(idx.map((v, i) => i % 3 === 1 ? idx[i + 1] : i % 3 === 2 ? idx[i - 1] : v)); g.computeVertexNormals(); } return g;
}
// Closed tube through sections given as r(angle, row) -> [x, y, z]; angle 0 is +x, a quarter turn is the back of the hand
function tube(rows, seg, f, { colour, arc } = {}) {                    // arc: [from, to] gives an open patch whose side edges are tucked under
  const pos = [], idx = [], col = [], uv = [], m = arc ? seg + 2 : seg; for (let j = 0; j <= rows; j++) for (let i = 0; i <= m; i++) { const k = arc ? clamp((i - 1) / seg) : i / seg, a = arc ? arc[0] + (arc[1] - arc[0]) * k : k * Math.PI * 2, p = f(a, j / rows, j, arc && (i === 0 || i === m)); pos.push(p[0], p[1], p[2]); uv.push(a / 6.283185, p[2] * 2); if (colour) { const c = colour(a, j / rows, p); col.push(c.r, c.g, c.b); } }
  for (let j = 0; j < rows; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (colour) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (!arc) { const N = g.attributes.normal; for (let j = 0; j <= rows; j++) { const a = j * (m + 1), b = a + m, n = V().fromBufferAttribute(N, a).add(V().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); } } return g;
}
// Cross profile of a band [across, height]; repeated rows make a crisp edge
const BAND = [[0, -.4], [0, .55], [0, .55], [.07, 1], [.07, 1], [.5, 1.05], [.93, 1], [.93, 1], [1, .55], [1, .55], [1, -.4]];
// Forearm outline [half width, half depth, centre x, centre y] at a distance z behind the wrist: flat and narrow at the wrist, muscular below the elbow
const FA = [[-.012, .0315, .0215, .003, -.001], [.01, .0292, .0208, .001, -.002], [.045, .0305, .0238, 0, -.002], [.09, .0365, .0305, 0, -.002], [.14, .0425, .0375, .001, -.002], [.19, .0455, .0415, .001, -.001], [.235, .0445, .0425, 0, 0], [.27, .0435, .0435, 0, 0], [.34, .0475, .049, 0, 0], [.5, .054, .057, 0, 0]];
const fa = z => { let i = 0; while (i < FA.length - 2 && z > FA[i + 1][0]) i++; const a = FA[i], b = FA[i + 1], t = clamp((z - a[0]) / (b[0] - a[0])), k = t * t * (3 - 2 * t); return [1, 2, 3, 4].map(q => a[q] + (b[q] - a[q]) * k); };
function sleeve(s) {
  const r = rng(77), folds = []; const add = (z0, z1, n, la, w, amp, sl, a0, sp = 3.2) => { for (let i = 0; i < n; i++) folds.push({ a: a0 === undefined ? r() * 6.283 : a0 + (r() - .5) * sp, z: z0 + (z1 - z0) * ((i + r()) / n), l: la * (.7 + r() * .6), w: w * (.7 + r() * .6), h: amp * (.6 + r() * .7), s: (r() - .5) * sl }); };
  add(.052, .125, 13, 1.15, .0062, .0042, .022); add(.12, .21, 7, 1.0, .0085, .003, .075); add(.215, .315, 13, 1.25, .0085, .0042, .03); add(.23, .29, 5, .9, .0082, .0045, .02, -1.57, 1.2); add(.33, .48, 6, 1.1, .011, .004, .06);
  const bump = (a, z) => { let h = 0; for (const f of folds) { const da = ((a - f.a + 15.708) % 6.2832) - 3.1416; if (Math.abs(da) > f.l) continue; const t = Math.cos(da / f.l * 1.5708) ** 2, d = z - f.z - f.s * da - .003 * Math.sin(da * 3 + f.z * 90); h += f.h * t * (Math.exp(-((d / f.w) ** 2)) - .62 * Math.exp(-(((d - f.w * 1.75) / (f.w * .8)) ** 2)) - .3 * Math.exp(-(((d + f.w * 2) / f.w) ** 2))); } return h * sm(z, .044, .06); };
  const at = (a, z, e) => { const [w, d, x, y] = fa(z), c = Math.cos(a), q = Math.sin(a), gather = .0036 + .0040 * Math.exp(-(((z - .085) / .035) ** 2)) + .005 * Math.exp(-(((z - .262) / .05) ** 2)), k = gather + e; return [x * s + Math.sign(c) * Math.abs(c) ** .94 * (w + k), y + Math.sign(q) * Math.abs(q) ** .94 * (d + k), z]; };
  const base = new T.Color(ATLAS.festive ? '#8d1518' : '#5a5b45'), c = new T.Color(), Z = t => .024 + .456 * t ** 1.12, body = tube(68, 48, (a, t) => at(a, Z(t), bump(a, Z(t))), { colour: (a, t, p) => c.copy(base).multiplyScalar(clamp(.92 + bump(a, p[2]) * 55, .5, 1.12)) });
  const cuffA = (z0, z1, h, arc) => tube(BAND.length - 1, arc ? 14 : 48, (a, t, j, edge) => at(a, z0 + (z1 - z0) * BAND[j][0], .0006 + h * (edge ? -.4 : BAND[j][1])), { arc });
  const parts = [tag(body, ARM, 0, p => { const u = sm(p.z, FORE - .045, FORE + .045), w = 1 - sm(p.z, .012, .05); return u > 0 ? [[ARM, 1 - u], [UPPER, u]] : [[ARM, 1 - w * .25], [0, w * .25]]; })];
  const wr = p => { const w = 1 - sm(p.z, .012, .05); return [[ARM, 1 - w * .25], [0, w * .25]]; };
  parts.push(...(ATLAS.festive ? [tag(cuffA(.021, .058, .0085), ARM, '#efece4', wr)] : [tag(cuffA(.0225, .046, .0016), ARM, '#525340', wr), tag(cuffA(.0275, .0415, .0034, [1.0, 2.7]), ARM, '#3f4032', wr)]));   // hemmed cuff and its closing tab
  parts.push(tag(tube(2, 48, (a, t) => { const p = at(a, .0228 + t * .02, -.0012 - t * .001); return p; }), ARM, '#15150f', wr)); const inner = parts.at(-1), ix = [...inner.index.array]; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; inner.setIndex(ix); inner.attributes.normal.array.forEach((v, i, A) => A[i] = -v);
  return { g: mergeGeometries(parts), folds };
}
// Wrist strap and knuckle armour, laid on the real surface of the hand
function gear(R, hand) {
  const s = R === RIG.left ? 1 : -1, W = Object.fromEntries(R.names.map((n, i) => [n, [new T.Matrix4().fromArray(R.bind[i]), i]])), P = hand.attributes.position, parts = [], put = (bone, g, col, x, y, z, rx = 0, rz = 0) => { g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, 0, rz)), V(1, 1, 1))).applyMatrix4(W[bone][0]); parts.push(tag(g, W[bone][1], col)); };
  const prof = z0 => { const R = new Float32Array(48); for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) - z0) < .0055) { const x = P.getX(i) - .002 * s, y = P.getY(i) + .002, a = (Math.atan2(y, x) + 6.2832) % 6.2832, k = Math.round(a / 6.2832 * 48) % 48; R[k] = Math.max(R[k], Math.hypot(x, y)); } for (let n = 0; n < 6; n++) for (let k = 0; k < 48; k++) if (!R[k]) R[k] = Math.max(R[(k + 1) % 48], R[(k + 47) % 48]); return a => { const u = ((a % 6.2832 + 6.2832) % 6.2832) / 6.2832 * 48, i = Math.floor(u) % 48, t = u - Math.floor(u); let S = 0; for (let q = -1; q < 3; q++) S += R[(i + q + 48) % 48] * [.5 - t / 2, .5, .5 * 1, t / 2 - .0][q + 1]; return S / 1.5; }; };
  const zs = [-.019, -.012, -.005, .002, .009, .016], pr = zs.map(prof), rad = (a, z) => { const u = clamp((z - zs[0]) / .007, 0, 4.999), i = Math.floor(u); return pr[i](a) + (pr[i + 1](a) - pr[i](a)) * (u - i); };
  const band = (z0, z1, h, arc, lift = 0) => tube(BAND.length - 1, arc ? 14 : 48, (a, t, j, edge) => { const z = z0 + (z1 - z0) * BAND[j][0], k = rad(a, z) + lift + h * (edge ? -.6 : BAND[j][1]); return [Math.cos(a) * k + .002 * s, Math.sin(a) * k - .002, z]; }, { arc }), side = (a, b) => s > 0 ? [a, b] : [Math.PI - b, Math.PI - a];
  parts.push(tag(band(-.0165, .0065, .0019), 0, '#1f1e1b', wristW), tag(band(-.0145, .0045, .0016, side(.35, 2.3), .0019), 0, '#2f2c27', wristW), tag(band(-.0118, .0018, .0014, side(.42, .98), .0036), 0, '#62583f', wristW));                    // strap, hook-and-loop flap, pull tab
  { const l = new T.TorusGeometry(1, .13, 6, 4, Math.PI * 2); l.rotateZ(Math.PI / 4); l.scale(.0052, .0155, .009); l.rotateX(Math.PI / 2); const a = side(2.36, 2.36)[0], k = rad(a, -.005) + .0036; l.rotateZ(a - Math.PI / 2); l.translate(Math.cos(a) * k + .002 * s, Math.sin(a) * k - .002, -.005); parts.push(tag(l, 0, '#6d6a62', wristW)); }                        // buckle the strap runs through
  parts.push(tag(tube(5, 40, (a, t) => { const z = .006 + t * .034, k = rad(a, z) * (1 - t * .04) + .0004 + .0007 * Math.abs(Math.sin(t * 15.7)), [w, d] = fa(z), e = 1 / Math.hypot(Math.cos(a) / (w + .0016), Math.sin(a) / (d + .0016)), q = k + (e - k) * sm(t, .2, .8); return [Math.cos(a) * q + .002 * s, Math.sin(a) * q - .002, z]; }), 0, '#2b2822', wristW));                    // knit cuff that disappears into the sleeve
  F.forEach((f, i) => { const k = [1, 1.02, .97, .86][i], up = [.0092, .0098, .0092, .0082][i]; put(f + '-finger-phalanx-proximal', pad(.0092 * k, .0052, .0118 * k, { taper: .8, sink: .004 }), '#1b1b1a', 0, up - .0006, .0035, .16); put(f + '-finger-phalanx-proximal', pad(.0064 * k, .0026, .0088 * k, { rib: 9.4, taper: .9 }), '#24231f', 0, [.0088, .0092, .0088, .0078][i], -.0235 * k, .05); if (i < 3) put(f + '-finger-phalanx-intermediate', pad(.0054 * k, .0021, .0058 * k, { rib: 9.4, taper: .9 }), '#24231f', 0, [.0078, .0082, .0078][i], -.0135 * k, .05); });
  put('thumb-phalanx-proximal', pad(.0066, .0026, .009, { rib: 9.4 }), '#24231f', 0, .0104, -.015); return mergeGeometries(parts);
}

const geo = {}, mats = {};
export function makeHand(side) {
  surf();
  const R = RIG[side], s = side === 'left' ? 1 : -1, bones = {}, W = {}, root = new T.Group(); R.names.forEach((n, i) => { W[n] = new T.Matrix4().fromArray(R.bind[i]); const b = new T.Bone(); b.name = n; bones[n] = b; });
  R.names.forEach(n => { const p = parentOf(n), m = p ? W[p].clone().invert().multiply(W[n]) : W[n].clone(); m.decompose(bones[n].position, bones[n].quaternion, bones[n].scale); bones[n].scale.set(1, 1, 1); bones[n].userData.rest = bones[n].quaternion.clone(); if (p) bones[p].add(bones[n]); });
  const fore = new T.Bone(), upper = new T.Bone(); upper.position.z = FORE; fore.add(upper); bones.wrist.add(fore); root.add(bones.wrist); root.updateMatrixWorld(true);
  const G = geo[side] ||= (h => ({ h, g: gear(R, h), ...(({ g, folds }) => ({ s: g, fold: shared.fold ||= foldMap(folds) }))(sleeve(s)) }))(handGeometry(R, s)), M = mats[side] ||= { h: skinMat(true, { flip: s, k: 1.7, rep: 55 }), g: skinMat(false, { k: 1, rep: 60, cloth: .8, m: { roughness: .62 } }), s: skinMat(false, { k: .9, cloth: 1, rep: 48, fold: G.fold, m: { roughness: .96 } }) };
  const all = [...R.names.map(n => bones[n]), fore, upper], sk = new T.Skeleton(all, all.map(b => b.matrixWorld.clone().invert())), mk = (g, m, name) => { const o = new T.SkinnedMesh(g, m); o.name = name; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.bind(sk, new T.Matrix4()); root.add(o); return o; };
  const mesh = mk(G.h, M.h, 'glove'); mk(G.g, M.g, 'gear'); mk(G.s, M.s, 'sleeve'); root.userData = { bones, side, s, mesh, fore, upper }; return root;
}
// Points the forearm at the elbow and the upper arm at the shoulder. shoulder is given in the space the hand is placed in.
const X = { a: V(), b: V(), c: V(), q: new T.Quaternion(), z: V(0, 0, 1) }, UP = .3;
export function setArm(hand, shoulder, pole) {
  const { fore, upper } = hand.userData, iq = X.q.copy(hand.quaternion).invert(), S = X.a.copy(shoulder).sub(hand.position).applyQuaternion(iq), p = X.b.copy(pole).applyQuaternion(iq), d = Math.max(.12, S.length()), dir = S.clone().divideScalar(S.length()), reach = Math.min(d, FORE + UP - .01), cos = clamp((FORE * FORE + reach * reach - UP * UP) / (2 * FORE * reach), -1, 1); p.addScaledVector(dir, -p.dot(dir)).normalize();
  const e = dir.clone().multiplyScalar(cos).addScaledVector(p, Math.sqrt(1 - cos * cos)), ang = e.angleTo(X.z), lim = 50 * D; if (ang > lim) { const ax = X.c.copy(X.z).cross(e).normalize(); e.copy(X.z).applyAxisAngle(ax, lim + (ang - lim) * .25); }   // a wrist does not fold further than this
  fore.quaternion.setFromUnitVectors(X.z, e); const el = e.clone().multiplyScalar(FORE), u = S.clone().sub(el).normalize().applyQuaternion(fore.quaternion.clone().invert()); if (u.z < -.2) { u.z = -.2; u.normalize(); } upper.quaternion.setFromUnitVectors(X.z, u);
}
// A pose is 25 numbers: 4 fingers x (knuckle, middle, tip, spread) in degrees, then the thumb: swing, lift, roll, knuckle, tip; then 4 spare.
const q = new T.Quaternion(), e = new T.Euler();
export function setPose(hand, p) {
  const { bones, s } = hand.userData; F.forEach((f, i) => { const o = i * 4; SEG.forEach((g, j) => { const b = bones[`${f}-finger-${g}`]; b.quaternion.copy(b.userData.rest).multiply(q.setFromEuler(e.set(-p[o + j] * D, j ? 0 : s * -p[o + 3] * D, 0, 'YXZ'))); }); });
  const m = bones['thumb-metacarpal']; m.quaternion.setFromEuler(e.set(p[17] * D, s * p[16] * D, s * p[18] * D, 'YXZ')).multiply(m.userData.rest); for (const [n, k] of [['thumb-phalanx-proximal', 19], ['thumb-phalanx-distal', 20]]) { const b = bones[n]; b.quaternion.copy(b.userData.rest).multiply(q.setFromEuler(e.set(-p[k] * D, 0, 0))); }
}
export const mixPose = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const OPEN = [18, 14, 8, 4, 14, 14, 8, 0, 18, 16, 8, -4, 24, 18, 8, -9, 0, 0, 0, 10, 10], FIST = [70, 85, 45, 0, 75, 90, 50, 0, 78, 90, 50, 0, 80, 85, 50, 0, 20, -10, 0, 35, 40];
