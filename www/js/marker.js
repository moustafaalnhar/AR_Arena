// Finds the siege marker in the camera picture, on the phone itself. Our own small detector for one fixed pattern, nothing else:
//   dark areas -> outlines -> four straight sides -> look through the perspective at 7 x 7 cells -> compare with the pattern in four turns.
// The marker is a black frame one cell wide around 5 x 5 cells. The pattern differs from its own turned copies in 16 of 25 cells, so
// up to 2 misread cells are safe. A find in the small picture is always confirmed in a sharp crop before it counts.
const CODE = ['...##', '.##.#', '###.#', '.#...', '.#.##'].map(r => [...r].map(c => +(c === '#')));       // # is a white cell
export const MARKER_ID = 7, CELLS = 7;
const turn = m => m.map((_, y) => m.map((_, x) => m[4 - x][y])), TURNS = [CODE]; for (let i = 0; i < 3; i++) TURNS.push(turn(TURNS[i]));      // what the camera sees when the marker is turned clockwise i times

/** The printable marker. The white rim belongs to it: do not cut it off. */
export function markerSvg() {
  let r = ''; CODE.forEach((l, y) => l.forEach((v, x) => { if (v) r += `M${x + 1} ${y + 1}h1v1h-1z`; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-.75 -.75 8.5 8.5" shape-rendering="crispEdges"><path fill="#fff" d="M-.75-.75h8.5v8.5h-8.5z"/><path fill="#000" d="M0 0h7v7H0z"/><path fill="#fff" d="${r}"/></svg>`;
}

/* ---- pure detector: grey bytes in, corners out ---- */
let sum = new Float64Array(0), bin = new Uint8Array(0), px = new Int16Array(4096), py = new Int16Array(4096);
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DY = [0, 1, 1, 1, 0, -1, -1, -1];
function threshold(g, w, h, fine) {                                            // dark compared with the neighbourhood, so shade and lamps do not matter
  const W = w + 1; if (sum.length < W * (h + 1)) { sum = new Float64Array(W * (h + 1)); } if (bin.length < w * h) bin = new Uint8Array(w * h);
  sum.fill(0, 0, W); for (let y = 0; y < h; y++) { let s = 0; sum[(y + 1) * W] = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + s; } }
  const r = fine ? Math.max(3, Math.round(Math.max(w, h) / 80)) : Math.max(6, Math.round(Math.max(w, h) / 26));
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), a = y0 * W, b = y1 * W; for (let x = 0; x < w; x++) { const x0 = x > r ? x - r : 0, x1 = x + r + 1 < w ? x + r + 1 : w, m = (sum[b + x1] - sum[b + x0] - sum[a + x1] + sum[a + x0]) / ((y1 - y0) * (x1 - x0)); bin[y * w + x] = x && y && x < w - 1 && y < h - 1 && g[y * w + x] < m * .95 - 3 ? 1 : 0; } }
}
function outline(w, x, y) {                                              // walks once around a dark area; 2 marks what was walked
  let n = 0, d = 6, cx = x, cy = y, first = -1, home = 0; const max = 12000;
  do {
    if (n === px.length) { const a = new Int16Array(n * 2), b = new Int16Array(n * 2); a.set(px); b.set(py); px = a; py = b; } px[n] = cx; py[n++] = cy; bin[cy * w + cx] = 2;
    let k = 0; d = (d + 6) & 7; while (k < 8 && !bin[(cy + DY[d]) * w + cx + DX[d]]) { d = (d + 1) & 7; k++; } if (k === 8) return n;
    if (cx === x && cy === y && (d === first || ++home > 3)) return n - 1; if (first < 0) first = d; cx += DX[d]; cy += DY[d];
  } while (n < max); return 0;
}
const cross = (ax, ay, bx, by) => ax * by - ay * bx;
function line(from, to, n) {                                             // straight line through a stretch of the outline, its ends left out
  let len = (to - from + n) % n; if (len < 5) return null; const cut = Math.floor(len * .14), a = from + cut; len -= 2 * cut; let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
  for (let i = 0; i <= len; i++) { const j = (a + i) % n, X = px[j], Y = py[j]; sx += X; sy += Y; xx += X * X; yy += Y * Y; xy += X * Y; }
  const c = len + 1; sx /= c; sy /= c; xx = xx / c - sx * sx; yy = yy / c - sy * sy; xy = xy / c - sx * sy; const t = .5 * Math.atan2(2 * xy, xx - yy), dx = Math.cos(t), dy = Math.sin(t);
  return xx * dy * dy + yy * dx * dx - 2 * xy * dx * dy > Math.max(.8, len * len * .0012) ? null : { x: sx, y: sy, dx, dy };
}
const meet = (a, b) => { const d = cross(a.dx, a.dy, b.dx, b.dy); if (Math.abs(d) < .15) return null; const t = cross(b.x - a.x, b.y - a.y, b.dx, b.dy) / d; return { x: a.x + a.dx * t, y: a.y + a.dy * t }; };
function quad(n, min) {
  const far = (ax, ay) => { let b = 0, m = -1; for (let i = 0; i < n; i++) { const d = (px[i] - ax) ** 2 + (py[i] - ay) ** 2; if (d > m) { m = d; b = i; } } return b; };
  const a = far(px[0], py[0]), b = far(px[a], py[a]), ux = px[b] - px[a], uy = py[b] - py[a], l = Math.hypot(ux, uy); if (l < min * 1.1) return null;
  let hi = 0, lo = 0, c = -1, d = -1; for (let i = 0; i < n; i++) { const s = cross(ux, uy, px[i] - px[a], py[i] - py[a]) / l; if (s > hi) { hi = s; c = i; } if (s < lo) { lo = s; d = i; } } if (hi < min * .3 || -lo < min * .3) return null;
  const ids = [a, b, c, d].sort((x, y) => x - y), L = ids.map((v, i) => line(v, ids[(i + 1) % 4], n)); if (L.some(x => !x)) return null;
  let q = L.map((x, i) => meet(L[(i + 3) % 4], x)); if (q.some(x => !x)) return null; const mx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, my = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
  q = q.map(p => { const e = Math.hypot(p.x - mx, p.y - my) || 1; return { x: p.x + (p.x - mx) / e * .7, y: p.y + (p.y - my) / e * .7 }; });              // the outline runs through the outermost dark pixels, the edge is half a pixel further
  return okShape(q, min) ? q : null;
}
function okShape(q, min) {
  let s = 0, short = 1e9, long = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4], z = cross(b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y), l = Math.hypot(b.x - a.x, b.y - a.y); if (!(z > 0) && !(z < 0)) return false; if (s && Math.sign(z) !== s) return false; s = Math.sign(z); short = Math.min(short, l); long = Math.max(long, l); }
  if (s < 0) { const t = q[1]; q[1] = q[3]; q[3] = t; } return short >= min * .45 && long >= min && long < short * 5;                                          // always clockwise on the screen
}
/** Unit square -> quad. */
function lens(q) {
  const [a, b, c, d] = q, sx = a.x - b.x + c.x - d.x, sy = a.y - b.y + c.y - d.y, x1 = b.x - c.x, y1 = b.y - c.y, x2 = d.x - c.x, y2 = d.y - c.y, k = cross(x1, y1, x2, y2), g = cross(sx, sy, x2, y2) / k, h = cross(x1, y1, sx, sy) / k;
  const A = b.x - a.x + g * b.x, B = d.x - a.x + h * d.x, D = b.y - a.y + g * b.y, E = d.y - a.y + h * d.y; return (u, v) => { const w = g * u + h * v + 1; return [(A * u + B * v + a.x) / w, (D * u + E * v + a.y) / w]; };
}
const at = (g, w, h, x, y) => { if (!(x >= 0 && y >= 0 && x < w - 1 && y < h - 1)) return -1; const X = x | 0, Y = y | 0, fx = x - X, fy = y - Y, i = Y * w + X; return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy; };
/** Brightness as a sloped plane, from the cells of a ring. */
function plane(p) { let n = 0, sx = 0, sy = 0, sv = 0, xx = 0, yy = 0, xy = 0, xv = 0, yv = 0; for (const [x, y, v] of p) { n++; sx += x; sy += y; sv += v; xx += x * x; yy += y * y; xy += x * y; xv += x * v; yv += y * v; } if (n < 8) return null; sx /= n; sy /= n; sv /= n; xx = xx / n - sx * sx; yy = yy / n - sy * sy; xy = xy / n - sx * sy; xv = xv / n - sx * sv; yv = yv / n - sy * sv; const d = xx * yy - xy * xy || 1, a = (xv * yy - yv * xy) / d, b = (yv * xx - xv * xy) / d; return (x, y) => sv + a * (x - sx) + b * (y - sy); }
function read(g, w, h, q) {
  const f = lens(q), cell = (x, y) => { let s = 0, n = 0; for (const [u, v] of [[0, 0], [.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) { const [X, Y] = f((x + .5 + u) / 7, (y + .5 + v) / 7), t = at(g, w, h, X, Y); if (t >= 0) { s += t; n++; } } return n ? s / n : -1; };
  const dark = [], light = []; for (let i = 0; i < 7; i++) for (const [x, y] of [[i, 0], [6, i], [6 - i, 6], [0, 6 - i]]) if (i < 6) dark.push([x, y, cell(x, y)]); for (let i = 0; i < 7; i++) for (const [x, y] of [[i, -1.05], [i, 7.05], [-1.05, i], [7.05, i]]) { const v = cell(x, y); if (v >= 0) light.push([x, y, v]); }
  if (light.length < 12) return null; const mean = l => l.reduce((s, c) => s + c[2], 0) / l.length, md = mean(dark), ml = mean(light); if (ml - md < 14) return null;
  const K = plane(dark), W = plane(light); if (!K || !W) return null; const n = (x, y, v) => { const k = K(x, y), d = W(x, y) - k; return d < 8 ? .5 : (v - k) / d; };
  if (dark.filter(([x, y, v]) => n(x, y, v) > .42).length > 2 || light.filter(([x, y, v]) => n(x, y, v) < .55).length > light.length * .22) return null;
  const bits = []; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) bits.push(n(x + 1, y + 1, cell(x + 1, y + 1)));
  let best = null; TURNS.forEach((m, t) => { let wrong = 0, soft = 0; for (let i = 0; i < 25; i++) { const e = m[i / 5 | 0][i % 5]; wrong += bits[i] > .5 !== !!e; soft += Math.min(1, Math.abs(bits[i] - e)); } soft /= 25; if (!best || soft < best.soft) best = { wrong, soft, turn: t }; }); return best.wrong <= 2 && best.soft < .33 ? best : null;
}
/** Slides every side to where the brightness changes fastest: corners to a fraction of a pixel. */
function sharpen(g, w, h, q) {
  const L = q.map((a, i) => { const b = q[(i + 1) % 4], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, R = Math.max(1.5, Math.min(5, l * .05)), pts = []; for (let k = 0; k < 14; k++) { const t = .1 + .8 * k / 13, X = a.x + dx * t, Y = a.y + dy * t; let sw = 0, sd = 0; for (let d = -R; d <= R; d += R / 5) { const u = at(g, w, h, X + nx * (d + .7), Y + ny * (d + .7)), v = at(g, w, h, X + nx * (d - .7), Y + ny * (d - .7)); if (u < 0 || v < 0) continue; const e = Math.max(0, u - v) ** 2; sw += e; sd += e * d; } if (sw > 30) pts.push([X + nx * sd / sw, Y + ny * sd / sw]); }
    if (pts.length < 6) return null; let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0; for (const [x, y] of pts) { sx += x; sy += y; } sx /= pts.length; sy /= pts.length; for (const [x, y] of pts) { xx += (x - sx) ** 2; yy += (y - sy) ** 2; xy += (x - sx) * (y - sy); } const t = .5 * Math.atan2(2 * xy, xx - yy); return { x: sx, y: sy, dx: Math.cos(t), dy: Math.sin(t) }; });
  if (L.some(x => !x)) return q; const r = L.map((x, i) => meet(L[(i + 3) % 4], x)), side = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y); return r.every((p, i) => p && Math.hypot(p.x - q[i].x, p.y - q[i].y) < Math.max(2, side * .12)) ? r : q;
}
/** g: w*h grey bytes. fine: compare with a smaller neighbourhood, which finds markers in hard shade that the normal pass misses. Returns { corners: top left, top right, bottom right, bottom left of the marker itself, wrong, soft } in pixels, or null. */
export function detect(g, w, h, min = 11, fine = false) {
  threshold(g, w, h, fine); let best = null;
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    if (bin[i] !== 1 || bin[i - 1]) continue; const n = outline(w, x, y); if (n < min * 3) continue; let q = quad(n, min); if (!q) continue; let r = read(g, w, h, q); const s = sharpen(g, w, h, q); if (s !== q && okShape(s, min)) { const z = read(g, w, h, s); if (z && (!r || z.soft <= r.soft + .02)) { r = z; q = s; } } if (!r) continue;
    // A thick frame has more than one outline just inside its edge, and all of them can be read. The outermost is the true one.
    const side = sideOf(q); if (!best || side > best.side * 1.02 || (side > best.side * .98 && r.soft < best.soft)) best = { ...r, side, corners: q.map((_, k) => q[(k + r.turn) % 4]) };
  }
  return best;
}
export const sideOf = q => q.reduce((s, p, i) => s + Math.hypot(p.x - q[(i + 1) % 4].x, p.y - q[(i + 1) % 4].y), 0) / 4;

/* ---- with the camera ---- */
const LONG = 480; let cv = null, cx = null, grey = new Uint8ClampedArray(0), last = null, step = 0; export const stats = { ms: 0, tracking: false, rest: 8 };        // rest: while searching, stay idle 8 times as long as the last look took, so a slow phone keeps its frame rate
let ended = -1e9;
function grab(src, x, y, w, h, W, H) {                                   // a piece of the camera picture, scaled, as grey
  if (!cv) { cv = document.createElement('canvas'); cx = cv.getContext('2d', { willReadFrequently: true }); } if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  cx.drawImage(src, x, y, w, h, 0, 0, W, H); const d = new Uint32Array(cx.getImageData(0, 0, W, H).data.buffer), n = W * H; if (grey.length < n) grey = new Uint8ClampedArray(n); for (let i = 0; i < n; i++) { const v = d[i]; grey[i] = ((v & 255) * 77 + (v >> 8 & 255) * 151 + (v >> 16 & 255) * 28) >> 8; } return grey;
}
function seek(src, V, H, x, y, w, h, scale, fine, both) { x = Math.max(0, Math.min(V - w, x)); y = Math.max(0, Math.min(H - h, y)); const W = Math.max(16, Math.round(w * scale)), K = Math.max(16, Math.round(h * scale)), g = grab(src, x, y, w, h, W, K), r = detect(g, W, K, 11, fine) || (both ? detect(g, W, K, 11, !fine) : null); return r && { ...r, corners: r.corners.map(p => ({ x: x + (p.x + .5) / W * w, y: y + (p.y + .5) / K * h })) }; }
function closer(src, V, H, q, room) {                                    // sharp crop around a place, sized so that the marker is at most about 110 pixels
  const s = sideOf(q), mx = q.reduce((a, p) => a + p.x, 0) / 4, my = q.reduce((a, p) => a + p.y, 0) / 4, d = Math.max(...q.map(p => Math.max(Math.abs(p.x - mx), Math.abs(p.y - my)))), z = d * 3.2 + room, w = Math.min(V, z), h = Math.min(H, z); return seek(src, V, H, mx - w / 2, my - h / 2, w, h, Math.min(1, 110 / s), true, true);
}
/** Call a few times per second, more often while it returns something. zoom: only the middle 1/zoom of the picture is on the screen. */
export function findMarker(video, zoom = 1) {
  const V = video.videoWidth || video.naturalWidth || video.width, H = video.videoHeight || video.naturalHeight || video.height; if (!V || !H) return null; const t = performance.now(); let r = null; if (!last && t - ended < stats.ms * stats.rest) return null;
  if (last && t - last.t < 1200) r = closer(video, V, H, last.q, 120 + Math.min(300, (t - last.t) * .6));
  stats.tracking = !!r;
  if (!r) {                                                              // nothing where it was. In turns: the whole view, then parts of it sharper (the middle more often), and once with the wide threshold for a marker that fills the view
    const vw = V / zoom, vh = H / zoom, full = Math.min(1, LONG / Math.max(vw, vh)), i = step++ % 6, scale = Math.min(1, full * [1, 2, 2, 1, 4, 2][i]), w = Math.min(vw, vw * full / scale), h = Math.min(vh, vh * full / scale); r = seek(video, V, H, (V - w) / 2 + (i === 2 ? w - vw : i === 5 ? vw - w : 0) / 2, (H - h) / 2, w, h, scale, i !== 3);
    if (r && (scale < 1 || r.wrong || r.soft > .2)) r = closer(video, V, H, r.corners, 40);
  }
  ended = performance.now(); stats.ms = ended - t; if (!r) { if (last && t - last.t >= 1200) last = null; return null; } last = { q: r.corners, t }; return { corners: r.corners.map(p => ({ x: p.x / V, y: p.y / H })), size: sideOf(r.corners) / Math.min(V, H), t };
}
export const _reset = () => { last = null; step = 0; ended = -1e9; };
