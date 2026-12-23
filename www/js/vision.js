// Finds a person under the crosshair, on the phone itself. No picture ever leaves the device.
import { similarity, average, identify, createTracker } from './who.js';
export { similarity, average, identify };
const SIZE = 192, SCALES = [1, 0.5, 0.25];
let model = null, ready = null;
const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
// Pictures stay on the graphics chip: copying them back makes the whole phone wait. Only when clothes have to be read is one copied, into its own canvas.
const cx = cv.getContext('2d', { willReadFrequently: false }), onChip = { willReadFrequently: false }, copyOf = (from, to, x) => { if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; } x.drawImage(from, 0, 0); return x; };
const rc = document.createElement('canvas'), rx = rc.getContext('2d', { willReadFrequently: true });
let stamp = () => null; /** f: gives the direction the phone looks in, for the picture shown right now. It is kept with every look, because the answer comes later. */ export const setStamp = f => { stamp = f; };
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('load ' + src)); document.head.append(s); });

export function load() {
  return ready ||= (async () => {
    await script('lib/tf.min.js'); await script('lib/movenet.js');
    await tf.ready();
    model = await unpack(window.MOVENET); window.MOVENET = null;
    await infer();
  })().catch(e => { ready = null; throw e; });
}
function unpack({ json, bin }) {
  const raw = atob(bin), buf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return tf.loadGraphModel({ load: async () => ({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: buf.buffer, format: json.format, signature: json.signature }) });
}
// The two detectors share one graphics chip, so they take turns.
let turn = Promise.resolve(); const alone = f => { const r = turn.then(f, f); turn = r.catch(() => { }); return r; };
async function infer() {
  const out = tf.tidy(() => model.execute(tf.browser.fromPixels(cv).expandDims(0).toInt()));
  const d = await out.data(); out.dispose();
  return Array.from({ length: 17 }, (_, i) => ({ y: d[i * 3], x: d[i * 3 + 1], s: d[i * 3 + 2] }));
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function segDist(p, a, b) {
  const l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l));
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y));
}
export const LIMBS = [[5, 7], [7, 9], [6, 8], [8, 10], [11, 13], [13, 15], [12, 14], [14, 16]];
// Keypoints (0..1 inside the crop) -> where the crosshair is on this body.
export function classify(k) {
  const core = [5, 6, 11, 12].map(i => k[i]);
  if (core.filter(p => p.s > 0.3).length < 3 || core.reduce((s, p) => s + p.s, 0) / 4 < 0.35) return null;
  const sh = { x: (k[5].x + k[6].x) / 2, y: (k[5].y + k[6].y) / 2 }, hp = { x: (k[11].x + k[12].x) / 2, y: (k[11].y + k[12].y) / 2 };
  const len = dist(sh, hp), wid = Math.max(dist(k[5], k[6]), len * 0.45);
  if (len < 0.05 || len > 0.9 || wid > len * 2.2) return null;
  const c = { x: .5, y: .5 }, body = { k, len, zone: null };
  const face = [0, 1, 2, 3, 4].map(i => k[i]).filter(p => p.s > 0.3);
  const head = face.length ? { x: face.reduce((s, p) => s + p.x, 0) / face.length, y: face.reduce((s, p) => s + p.y, 0) / face.length } : { x: sh.x + (sh.x - hp.x) * .4, y: sh.y + (sh.y - hp.y) * .4 };
  if (dist(c, head) < len * 0.3) body.zone = 'head';
  else if (segDist(c, sh, hp) < wid * 0.62) body.zone = 'torso';
  else if (LIMBS.some(([a, b]) => k[a].s > .3 && k[b].s > .3 && segDist(c, k[a], k[b]) < len * 0.17)) body.zone = 'limb';
  return body;
}
// Colour of the clothes, shirt then trousers: 12 hue bins plus 4 grey-level bins each. This is how the game tells players apart.
// k: keypoints in 0..1 of the canvas c, which is W x H pixels.
export function signature(k, c = rx, W = SIZE, H = SIZE) {
  const top = patch(k[5], k[6], k[11], k[12], c, W, H); if (!top) return null;
  const legs = [13, 14].every(i => k[i].s > .3) ? patch(k[11], k[12], k[13], k[14], c, W, H) : null;
  return [...top, ...(legs || Array(16).fill(0))];
}
function patch(a, b, e, f, c, W, H) {
  const L = Math.min(a.x, b.x, e.x, f.x) * W, R = Math.max(a.x, b.x, e.x, f.x) * W, T = (a.y + b.y) / 2 * H, B = (e.y + f.y) / 2 * H;
  const w = Math.max(R - L, (B - T) * .4), mx = (L + R) / 2, px = (v, M) => Math.max(0, Math.min(M - 1, Math.round(v)));
  const x0 = px(mx - w * .32, W), x1 = px(mx + w * .32, W), y0 = px(T + (B - T) * .12, H), y1 = px(T + (B - T) * .85, H);
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const d = c.getImageData(x0, y0, x1 - x0, y1 - y0).data, h = Array(16).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m, sat = M ? c / M : 0;
    const colour = M > 35 ? Math.min(1, Math.max(0, (sat - .15) / .25)) : 0;
    if (colour) {
      const hue = c ? (M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4) * 2 : 0;
      const a = Math.floor(hue) % 12, f = hue - Math.floor(hue); h[a] += colour * (1 - f); h[(a + 1) % 12] += colour * f;
    }
    const v = M / 255 * 3, a = Math.min(2, Math.floor(v)); h[12 + a] += (1 - colour) * (1 - (v - a)); h[13 + a] += (1 - colour) * (v - a);
  }
  const s = h.reduce((a, b) => a + b, 0) || 1; return h.map(v => +(v / s).toFixed(3));
}
// Armband: a strongly coloured ring on the upper arm that differs from the sleeve or skin above or below it.
const DEG = [['red', 345, 372], ['orange', 14, 40], ['yellow', 42, 68], ['green', 85, 165], ['blue', 195, 250], ['purple', 262, 325]];
export function colourOf(r, g, b) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m; if (M < 60 || c / M < .5) return null; const h = 60 * (M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4);
  for (const [n, a, z] of DEG) if ((h >= a && h <= z) || h + 360 <= z) return n === 'orange' && (c / M < .72 || M < 150) ? null : n; return null;            // brown and skin are weak orange
}
function armband(k, c, W, H) {
  const seen = []; for (const [s, e] of [[5, 7], [6, 8]]) {
    if (!(k[s].s > .35 && k[e].s > .35)) continue; const x0 = k[s].x * W, y0 = k[s].y * H, dx = k[e].x * W - x0, dy = k[e].y * H - y0, len = Math.hypot(dx, dy); if (len < 12) continue;
    const R = Math.max(1, len * .11), ax = Math.max(0, Math.floor(Math.min(x0, x0 + dx) - R - 1)), ay = Math.max(0, Math.floor(Math.min(y0, y0 + dy) - R - 1)), aw = Math.min(W, Math.ceil(Math.max(x0, x0 + dx) + R + 2)) - ax, ah = Math.min(H, Math.ceil(Math.max(y0, y0 + dy) + R + 2)) - ay; if (aw < 3 || ah < 3) continue;
    const d = c.getImageData(ax, ay, aw, ah).data, N = 10, rows = []; for (let i = 0; i < N; i++) { const n = {}; for (let j = -2; j <= 2; j++) for (const q of [-.25, .25]) { const t = (i + .5 + q) / N * 1.04, X = Math.round(x0 + dx * t - dy / len * R * j / 2 - ax), Y = Math.round(y0 + dy * t + dx / len * R * j / 2 - ay); if (X < 0 || Y < 0 || X >= aw || Y >= ah) continue; const o = (Y * aw + X) * 4, name = colourOf(d[o], d[o + 1], d[o + 2]) || '-'; n[name] = (n[name] || 0) + 1; } const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; rows.push(top && top[1] >= 6 ? top[0] : '-'); }
    // The longest run of one colour. If it covers nearly the whole arm it is a sleeve, not a band.
    let best = null; for (let i = 0; i < N;) { let j = i; while (j < N && rows[j] === rows[i]) j++; if (rows[i] !== '-' && (!best || j - i > best.n)) best = { c: rows[i], n: j - i }; i = j; } if (best && best.n >= 2 && best.n <= 7) seen.push(best.c);
  } return seen.length === 1 || seen[0] === seen[1] ? seen[0] ?? null : null;
}

let si = 0, busy = false, readAt = 0;
export const vision = { last: null, at: 0, ms: 0, crowd: 'off', people: [] };       // crowd: how well everyone() keeps up on this phone: 'on' | 'slow' | 'off'
export async function look(src, zoom = 1) {
  if (!model || busy) return vision.last;                             // one look at a time; everyone() may still be finishing, then this waits its turn
  const W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height;
  if (!W) return null;
  busy = true;
  try { return await alone(async () => {
    const t0 = performance.now(), scale = SCALES[si], side = Math.min(W, H) * scale / zoom;
    const x = (W - side) / 2, y = (H - side) / 2; cx.drawImage(src, x, y, side, side, 0, 0, SIZE, SIZE); const q = stamp();
    const body = classify(await infer()), t = performance.now();
    vision.ms = t - t0;
    if (body) {
      body.side = side; body.t = t; body.at = t0; body.q = q; const old = vision.last, m = b => { const a = b.k[5], c = b.k[12]; return [(a.x + c.x) / 2 * b.side, (a.y + c.y) / 2 * b.side]; }, near = () => { const [ax, ay] = m(old), [bx, by] = m(body), L = body.len * side; return old.side === side && Math.hypot(ax - bx, ay - by) < L * .3 && Math.abs(old.len * old.side - L) < L * .25; };
      if (old?.sig && t - readAt < 320 && near()) { body.sig = old.sig; body.band = old.band; body.again = true; } else { copyOf(cv, rc, rx); body.sig = signature(body.k); body.band = armband(body.k, rx, SIZE, SIZE); readAt = t; }          // clothes do not change between two looks at the same person
      // Where the crop was, in 0..1 of the video: keypoint k is at box.x + k.x * box.w, box.y + k.y * box.h. side is box.w; box.h differs because videos are not square.
      body.box = { x: x / W, y: y / H, side: side / W, w: side / W, h: side / H };
      vision.last = body; vision.at = t;
      if (body.len < .14 && si < SCALES.length - 1) si++;            // small in frame: look closer next time
      else if (body.len > .55 && si > 0) si--;
    } else {
      si = (si + 1) % SCALES.length;                                 // nobody: try the next distance
      if (t - vision.at > 450) vision.last = null;
    }
    return body;
  }); } finally { busy = false; }
}

/* ---- everyone in view ---- */
// A second detector that finds up to six people at once. It is coarser than the one at the crosshair, and only used to show who is who.
const LONGS = [256, 320, 384], SHEET = 720; let multi = null, multiReady = null, level = 1, due = 0, given = false, costs = [], running = false;
const sheet = document.createElement('canvas'), gx = sheet.getContext('2d', onChip), read = document.createElement('canvas'), sx = read.getContext('2d', { willReadFrequently: true }), small = document.createElement('canvas'), mx = small.getContext('2d', onChip), tracker = createTracker(); let looks = 0, warm = new Set();
const fit = (vw, vh, l) => { const g = LONGS[l] / Math.max(vw, vh); return [Math.max(64, Math.round(vw * g / 32) * 32), Math.max(64, Math.round(vh * g / 32) * 32)]; };
/** 9 MB of weights. Call it in the lobby, so the short stall while they are unpacked does not fall into the match. everyone() does it otherwise. */
export function loadCrowd(src) { return multiReady ||= (async () => { await load(); await script('lib/multipose.js'); multi = await alone(() => unpack(window.MULTIPOSE)); window.MULTIPOSE = null; const W = src?.videoWidth || 1280, H = src?.videoHeight || 720, prep = async l => { [small.width, small.height] = fit(W, H, l); await alone(find); const t = performance.now(); await alone(find); warm.add(l); return performance.now() - t; };
  warm.clear(); level = 1; const c = await prep(1); if (c < 22) { await prep(2); level = 2; } else if (c > 45) { await prep(0); if (c > 60) level = 0; }       // every size is prepared here, in its real shape: the first use of a new one stops the picture for a moment
  vision.crowd = 'on'; given = false; costs = []; })().catch(e => { multiReady = null; vision.crowd = 'off'; throw e; }); }
/** Gives the memory back, for example when leaving a room. */
export function unloadCrowd() { const m = multi; multi = multiReady = null; vision.people = []; vision.crowd = 'off'; tracker.reset(); if (m) return alone(() => m.dispose()); }
async function find() { const out = tf.tidy(() => multi.execute(tf.browser.fromPixels(small).expandDims(0).toInt())); try { return await out.data(); } finally { out.dispose(); } }
function decode(d) {
  const r = []; for (let p = 0; p < 6; p++) {
    const o = p * 56, k = Array.from({ length: 17 }, (_, i) => ({ y: d[o + i * 3], x: d[o + i * 3 + 1], s: d[o + i * 3 + 2] })); if (d[o + 55] < .15 || [5, 6, 11, 12].filter(i => k[i].s > .25).length < 3) continue;
    const l = k.filter(q => q.s > .2), x0 = Math.min(...l.map(q => q.x)), x1 = Math.max(...l.map(q => q.x)), y0 = Math.min(...l.map(q => q.y)), y1 = Math.max(...l.map(q => q.y)); if (y1 - y0 < .04) continue; const b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    if (r.some(q => { const w = Math.min(q.b.x + q.b.w, x1) - Math.max(q.b.x, x0), h = Math.min(q.b.y + q.b.h, y1) - Math.max(q.b.y, y0); return w > 0 && h > 0 && w * h > .6 * Math.min(q.b.w * q.b.h, b.w * b.h); })) continue; r.push({ k, b });
  } return r;
}
/** Everyone in view: [{ id, k: 17 points in 0..1 of the whole video picture, box: { x, y, w, h }, sig, band, t }]. Call it as often as you like; it decides itself when to look again and otherwise answers with what it saw last. */
export function everyone(src, zoom = 1) {
  const now = performance.now(), W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height; if (vision.people.length && now - vision.people[0].t > 1500) vision.people = [];
  if (given || !W) return Promise.resolve([]); if (!multi) { loadCrowd().catch(() => { given = true; }); return Promise.resolve([]); } if (running || now < due) return Promise.resolve(vision.people); running = true;
  return alone(async () => {
    const t0 = performance.now(); if (!multi) return []; const vw = W / zoom, vh = H / zoom, ox = (W - vw) / 2, oy = (H - vh) / 2, f = Math.min(1, SHEET / Math.max(vw, vh)), sw = Math.round(vw * f), sh = Math.round(vh * f), [iw, ih] = fit(vw, vh, level);
    if (sheet.width !== sw || sheet.height !== sh) { sheet.width = sw; sheet.height = sh; } if (small.width !== iw || small.height !== ih) { small.width = iw; small.height = ih; } gx.drawImage(src, ox, oy, vw, vh, 0, 0, sw, sh); mx.drawImage(sheet, 0, 0, iw, ih); const q = stamp();       // the video is read once, everything else comes from that copy
    const raw = decode(await find()), close = raw.some((a, i) => raw.some((b, j) => j > i && Math.abs(a.b.x + a.b.w / 2 - b.b.x - b.b.w / 2) * sw < Math.max(a.b.h, b.b.h) * sh * .6)), eyes = raw.length && (looks++ % 3 === 0 || close || raw.length !== vision.people.length || vision.people.some(p => p.young || !p.sig)); if (eyes) copyOf(sheet, read, sx);       // clothes: every look at someone new or when people could be mixed up, otherwise every third
    const found = raw.map(({ k, b }) => ({ sig: eyes ? signature(k, sx, sw, sh) : null, band: eyes ? armband(k, sx, sw, sh) : undefined, k: k.map(p => ({ x: (ox + p.x * vw) / W, y: (oy + p.y * vh) / H, s: p.s })), box: { x: (ox + b.x * vw) / W, y: (oy + b.y * vh) / H, w: b.w * vw / W, h: b.h * vh / H } }));
    if (!multi) return []; vision.people = tracker.step(found, t0, W / H).map(p => ({ ...p, q })); pace(performance.now() - t0); return vision.people;
  }).catch(e => { console.warn('everyone', e); due = performance.now() + 3000; return []; }).finally(() => { running = false; });
}
// About a quarter of the time goes here, the rest is for the crosshair and the game. Too slow: a smaller picture first, then fewer looks, then none.
function pace(ms) {
  vision.crowdMs = ms; due = performance.now() + Math.max(180 - ms, ms * 3.5); costs.push(ms); if (costs.length < 6) return; const c = costs.sort((a, b) => a - b)[3]; costs = [];
  if (c > 60 && level > 0) level--; else if (c < 22 && warm.has(level + 1)) level++; const gap = Math.max(200, c * 5); vision.crowd = gap <= 450 ? 'on' : gap <= 2500 ? 'slow' : 'off'; if (vision.crowd === 'off') { given = true; vision.people = []; const m = multi; multi = null; alone(() => m?.dispose()); }
}
export const _test = { reset() { si = 0; vision.last = null; }, scale: () => SCALES[si], hurry(l) { due = 0; costs = []; level = l; }, armband, tensors: () => tf.memory().numTensors };
