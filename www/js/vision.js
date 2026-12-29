// Finds a person under the crosshair, on the phone itself. No picture ever leaves the device.
import { similarity, average, identify, createTracker, pose } from './who.js';
export { similarity, average, identify };
const SIZE = 192, SCALES = [1, 0.5, 0.25];
let model = null, ready = null;
const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
// Pictures stay on the graphics chip: copying them back makes the whole phone wait. Only when clothes have to be read is one copied, into its own canvas.
const cx = cv.getContext('2d', { willReadFrequently: false }), onChip = { willReadFrequently: false }, copyOf = (from, to, x) => { if (to.width !== from.width || to.height !== from.height) { to.width = from.width; to.height = from.height; } x.drawImage(from, 0, 0); return x; };
const rc = document.createElement('canvas'), rx = rc.getContext('2d', { willReadFrequently: true });
let stamp = () => null; /** f: gives the direction the phone looks in, for the picture shown right now. It is kept with every look, because the answer comes later. */ export const setStamp = f => { stamp = f; };
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('load ' + src)); document.head.append(s); });

/* Two ways to look: 'chip' (the graphics chip, best on newer phones) and 'thread' (eye.js on the processor, right on every phone).
   Many older graphics chips count too coarsely, are far too slow or lose the detector altogether, and then nobody is ever seen. So a drawn figure is
   shown to the chip first; if it does not find the joints where they are, or needs too long, the thread takes over. The choice is remembered. */
const PICK = 'arenaEye2', saved = () => { try { return localStorage[PICK]; } catch { return null; } }, keepPick = v => { try { localStorage[PICK] = v; } catch { } };
let worker = null, asks = new Map(), askId = 0;
/** The figure for the test, 192 x 192 RGBA, the same on every phone, and where its joints are: [index, x, y] */
export function figure() {
  const N = SIZE, d = new Uint8ClampedArray(N * N * 4), seg = (x, y, a, b, c, e) => { const l = (c - a) ** 2 + (e - b) ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (e - b)) / l)); return Math.hypot(x - a - t * (c - a), y - b - t * (e - b)); };
  const red = [178, 40, 44], sleeve = [160, 34, 38], skin = [206, 160, 132], blue = [38, 54, 92], P = [[96, 33, 96, 41, 11.5, [214, 168, 140]], [96, 29, 96, 31, 12, [52, 38, 30]], [96, 50, 96, 58, 5, [200, 152, 126]], [82, 68, 110, 68, 8, red], [86, 72, 86, 104, 11, red], [106, 72, 106, 104, 11, red], [96, 70, 96, 106, 12, red], [78, 69, 68, 94, 6.5, sleeve], [68, 94, 64, 116, 5, skin], [114, 69, 124, 94, 6.5, sleeve], [124, 94, 128, 116, 5, skin], [88, 110, 85, 140, 8.5, blue], [85, 140, 84, 172, 7, blue], [104, 110, 107, 140, 8.5, blue], [107, 140, 108, 172, 7, blue], [84, 176, 80, 178, 5, [30, 30, 30]], [108, 176, 112, 178, 5, [30, 30, 30]]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let c = y > 150 ? [122, 116, 104] : [186 - y * .2, 194 - y * .2, 200 - y * .18]; for (const [a, b, e, f, r, q] of P) { const s = seg(x, y, a, b, e, f); if (s < r) { const k = 1.12 - .5 * (s / r) ** 2 - (x > a ? .12 : 0); c = q.map(v => v * k); } } if (Math.abs(y - 45) < 1 && Math.abs(x - 96) < 4) c = [150, 70, 70]; d.set([c[0], c[1], c[2], 255], (y * N + x) * 4); }
  return d;
}
export const JOINTS = [[5, .408, .329], [6, .591, .34], [7, .361, .466], [8, .646, .484], [11, .448, .527], [12, .556, .527], [13, .441, .715], [14, .566, .714], [15, .437, .899], [16, .564, .891]];
/** Did the detector see the figure? */
export const passes = k => JOINTS.filter(([i, x, y]) => k[i]?.s > .25 && Math.abs(k[i].x - x) < .06 && Math.abs(k[i].y - y) < .06).length >= 8;
async function probe() { cx.putImageData(new ImageData(figure(), SIZE, SIZE), 0, 0); const k = await infer(); return passes(k); }
const limit = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('too slow')), ms))]);
async function useThread() {
  if (typeof Worker === 'undefined') throw Error('no worker'); const w = new Worker('js/eye.js'), fail = e => { for (const [, no] of asks.values()) no(e); asks.clear(); };
  w.onmessage = ({ data }) => { const a = asks.get(data.id); asks.delete(data.id); if (a) data.e ? a[1](Error('eye ' + data.e)) : a[0](data.d); }; w.onerror = e => { e.preventDefault?.(); fail(Error('eye ' + (e.message || 'failed'))); }; worker = w;
  try { if (!await limit(probe(), 45000)) throw Error('thread sees nothing'); const t = performance.now(); await probe(); vision.ms = performance.now() - t; } catch (e) { worker = null; w.terminate(); asks.clear(); throw e; }
  vision.by = 'thread'; const m = model; model = null; if (m) try { m.dispose(); } catch { }
}
async function useChip() {
  await script('lib/tf.min.js'); await script('lib/movenet.js'); let ok = false; try { ok = await tf.setBackend('webgl'); } catch { } await tf.ready(); if (!ok || tf.getBackend() !== 'webgl') throw Error('no graphics chip for the detector');
  try { model = await unpack(window.MOVENET); window.MOVENET = null; if (!await probe()) throw Error('the graphics chip counts wrongly'); let ms = 1e9; for (let i = 0; i < 3; i++) { const t = performance.now(); await probe(); ms = Math.min(ms, performance.now() - t); } vision.ms = ms; } catch (e) { model = null; throw e; }
  vision.by = 'chip'; try { tf.backend().gpgpu.gl.canvas.addEventListener('webglcontextlost', () => rescue('lost')); } catch { }
}
export function load() {
  return ready ||= (async () => {
    if (saved() === 'thread') try { await useThread(); return; } catch (e) { console.warn(e); }
    try { await useChip(); } catch (e) { console.warn(e); await useThread(); keepPick('thread'); return; }
    if (vision.ms > 160 && saved() !== 'chip') { const chip = vision.ms, m = model; model = null; try { await useThread(); if (vision.ms < chip * 1.3) { keepPick('thread'); m.dispose(); return; } worker.terminate(); worker = null; } catch (e) { console.warn(e); } model = m; vision.ms = chip; vision.by = 'chip'; }          // about as fast on the processor: then the graphics chip belongs to the game
  })().catch(e => { ready = null; throw e; });
}
let rescuing = false, dud = 0;
/** The graphics chip gave up in the middle of a match */
function rescue(why) { if (rescuing || worker) return; rescuing = true; console.warn('detector', why); const m = model; model = null; useThread().then(() => { unloadCrowd(); }, e => { console.warn(e); model = m; }).finally(() => { rescuing = false; }); }
function unpack({ json, bin }) {
  const raw = atob(bin), buf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
  return tf.loadGraphModel({ load: async () => ({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: buf.buffer, format: json.format, signature: json.signature }) });
}
// The two detectors share one graphics chip, so they take turns.
let turn = Promise.resolve(); const alone = f => { const r = turn.then(f, f); turn = r.catch(() => { }); return r; };
async function infer() {
  if (worker) { const px = copyOf(cv, rc, rx).getImageData(0, 0, SIZE, SIZE).data, id = ++askId, d = await limit(new Promise((ok, no) => { asks.set(id, [ok, no]); worker.postMessage({ id, px }, [px.buffer]); }), 45000); return Array.from({ length: 17 }, (_, i) => ({ y: d[i * 3], x: d[i * 3 + 1], s: d[i * 3 + 2] })); }
  const out = tf.tidy(() => model.execute(tf.browser.fromPixels(cv).expandDims(0).toInt()));
  const d = await out.data(); out.dispose(); if (d.every(v => !(v > 1e-6))) { if (++dud > 5) { dud = 0; rescue('answers nothing'); } } else dud = 0;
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
  const how = pose(k); if (how.peek) {                                  // behind a wall: the head, and the hands with the phone, are all there is to hit
    const c = { x: .5, y: .5 }, len = Math.min(.9, how.size), hand = [9, 10].map(i => k[i]).filter(p => p.s > .3 && Math.abs(p.y - how.nose.y) < len * .55 && Math.abs(p.x - how.nose.x) < len * .6); if (len < .05) return null;
    return { ...how, k: k.map((p, i) => i < 5 || hand.includes(p) || ((i === 5 || i === 6) && p.s > .45) ? p : { ...p, s: 0 }), len, zone: dist(c, how.nose) < len * .4 ? 'head' : hand.some(p => dist(c, p) < len * .22) ? 'limb' : null };
  }
  const core = [5, 6, 11, 12].map(i => k[i]);
  if (core.filter(p => p.s > 0.3).length < 3 || core.reduce((s, p) => s + p.s, 0) / 4 < 0.35) return null;
  const sh = { x: (k[5].x + k[6].x) / 2, y: (k[5].y + k[6].y) / 2 }, hp = { x: (k[11].x + k[12].x) / 2, y: (k[11].y + k[12].y) / 2 };
  const len = dist(sh, hp), wid = Math.max(dist(k[5], k[6]), len * 0.45);
  if (len < 0.05 || len > 0.9 || wid > len * 2.2) return null;
  const c = { x: .5, y: .5 }, body = { ...how, k, len, zone: null };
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

let si = 0, busy = false, readAt = 0, closer = 0;
// Somebody was found, but beside the crosshair: a passer-by must not keep a head behind a wall from being seen. So the next looks go closer to the crosshair, and back again if nobody is there.
const beside = b => { if (b.zone) return false; const n = b.peek ? pose(b.k).nose : { x: (b.k[5].x + b.k[6].x + b.k[11].x + b.k[12].x) / 4, y: (b.k[5].y + b.k[6].y + b.k[11].y + b.k[12].y) / 4 }; return Math.abs(n.x - .5) > b.len * .8 || Math.abs(n.y - .5) > b.len * 1.6; };
export const vision = { last: null, at: 0, ms: 0, by: null, get weak() { return !!worker || vision.ms > 140 && saved() !== 'chip'; }, crowd: 'off', people: [] };       // crowd: how well everyone() keeps up on this phone: 'on' | 'slow' | 'off'
export async function look(src, zoom = 1) {
  if (!(model || worker) || busy) return vision.last;                             // one look at a time; everyone() may still be finishing, then this waits its turn
  const W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height;
  if (!W) return null;
  busy = true;
  try { return await alone(async () => {
    const t0 = performance.now(), scale = SCALES[Math.min(SCALES.length - 1, si + closer)], side = Math.min(W, H) * scale / zoom;
    const x = (W - side) / 2, y = (H - side) / 2; cx.drawImage(src, x, y, side, side, 0, 0, SIZE, SIZE); const q = stamp();
    const body = classify(await infer()), t = performance.now();
    vision.ms = t - t0;
    if (body) {
      body.side = side; body.t = t; body.at = t0; body.q = q; const old = vision.last, m = b => { const a = b.k[b.peek ? 1 : 5], c = b.k[b.peek ? 2 : 12]; return [(a.x + c.x) / 2 * b.side, (a.y + c.y) / 2 * b.side]; }, near = () => { if (old.peek !== body.peek) return false; const [ax, ay] = m(old), [bx, by] = m(body), L = body.len * side; return old.side === side && Math.hypot(ax - bx, ay - by) < L * .3 && Math.abs(old.len * old.side - L) < L * .25; };
      if (old?.sig && t - readAt < 320 && near()) { body.sig = old.sig; body.band = old.band; body.again = true; } else { copyOf(cv, rc, rx); body.sig = body.peek ? null : signature(body.k); body.band = armband(body.k, rx, SIZE, SIZE); readAt = t; }          // clothes do not change between two looks at the same person
      // Where the crop was, in 0..1 of the video: keypoint k is at box.x + k.x * box.w, box.y + k.y * box.h. side is box.w; box.h differs because videos are not square.
      body.box = { x: x / W, y: y / H, side: side / W, w: side / W, h: side / H };
      const off = beside(body), further = si + closer < SCALES.length - 1; if (off) { closer = further ? closer + 1 : 0; if (old && !beside(old) && t - vision.at < Math.max(450, vision.ms * 2.4)) return old; } else if (closer) { si = Math.min(SCALES.length - 1, si + closer); closer = 0; }          // the one in the sight stays for a moment
      vision.last = body; vision.at = t; if (off) return body;
      if (body.len < .14 && si < SCALES.length - 1) si++;            // small in frame: look closer next time
      else if (body.len > .55 && si > 0) si--;
    } else if (closer) { closer = si + closer < SCALES.length - 1 ? closer + 1 : 0; if (t - vision.at > Math.max(450, vision.ms * 5)) vision.last = null; } else {
      si = (si + 1) % SCALES.length;                                 // nobody: try the next distance
      if (t - vision.at > Math.max(450, vision.ms * 2.4)) vision.last = null;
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
export function loadCrowd(src) { return multiReady ||= (async () => { await load(); if (vision.weak) throw Error('this phone looks at one player at a time'); await script('lib/multipose.js'); multi = await alone(() => unpack(window.MULTIPOSE)); window.MULTIPOSE = null; const W = src?.videoWidth || 1280, H = src?.videoHeight || 720, prep = async l => { [small.width, small.height] = fit(W, H, l); await alone(find); const t = performance.now(); await alone(find); warm.add(l); return performance.now() - t; };
  warm.clear(); level = 1; const c = await prep(1); if (c < 22) { await prep(2); level = 2; } else if (c > 45) { await prep(0); if (c > 60) level = 0; }       // every size is prepared here, in its real shape: the first use of a new one stops the picture for a moment
  vision.crowd = 'on'; given = false; costs = []; })().catch(e => { multiReady = null; vision.crowd = 'off'; throw e; }); }
/** Gives the memory back, for example when leaving a room. */
export function unloadCrowd() { const m = multi; multi = multiReady = null; vision.people = []; vision.crowd = 'off'; tracker.reset(); if (m) return alone(() => m.dispose()); }
async function find() { const out = tf.tidy(() => multi.execute(tf.browser.fromPixels(small).expandDims(0).toInt())); try { return await out.data(); } finally { out.dispose(); } }
let RATIO = 1.78; function decode(d) {
  const r = []; for (let p = 0; p < 6; p++) {
    const o = p * 56, k = Array.from({ length: 17 }, (_, i) => ({ y: d[o + i * 3], x: d[o + i * 3 + 1], s: d[o + i * 3 + 2] })); if (d[o + 55] < .15) continue; const how = pose(k, RATIO); if (!how.peek && [5, 6, 11, 12].filter(i => k[i].s > .25).length < 3) continue; if (how.peek) k.forEach((p, i) => { if (i > 4 && !((i === 9 || i === 10) && how.phone && p.s > .3) && !((i === 5 || i === 6) && p.s > .45)) p.s = 0; });
    const l = k.filter(q => q.s > .2), x0 = Math.min(...l.map(q => q.x)), x1 = Math.max(...l.map(q => q.x)), y0 = Math.min(...l.map(q => q.y)), y1 = Math.max(...l.map(q => q.y)); if (y1 - y0 < .04) continue; const b = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    if (r.some(q => { const w = Math.min(q.b.x + q.b.w, x1) - Math.max(q.b.x, x0), h = Math.min(q.b.y + q.b.h, y1) - Math.max(q.b.y, y0); return w > 0 && h > 0 && w * h > .6 * Math.min(q.b.w * q.b.h, b.w * b.h); })) continue; r.push({ k, b, how });
  } return r;
}
/** Everyone in view: [{ id, k: 17 points in 0..1 of the whole video picture, box: { x, y, w, h }, sig, band, t }]. Call it as often as you like; it decides itself when to look again and otherwise answers with what it saw last. */
export function everyone(src, zoom = 1) {
  const now = performance.now(), W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height; if (vision.people.length && now - vision.people[0].t > 1500) vision.people = [];
  if (given || !W) return Promise.resolve([]); if (!multi) { loadCrowd().catch(() => { given = true; }); return Promise.resolve([]); } if (running || now < due) return Promise.resolve(vision.people); running = true;
  return alone(async () => {
    const t0 = performance.now(); if (!multi) return []; const vw = W / zoom, vh = H / zoom, ox = (W - vw) / 2, oy = (H - vh) / 2, f = Math.min(1, SHEET / Math.max(vw, vh)), sw = Math.round(vw * f), sh = Math.round(vh * f), [iw, ih] = fit(vw, vh, level);
    if (sheet.width !== sw || sheet.height !== sh) { sheet.width = sw; sheet.height = sh; } if (small.width !== iw || small.height !== ih) { small.width = iw; small.height = ih; } gx.drawImage(src, ox, oy, vw, vh, 0, 0, sw, sh); mx.drawImage(sheet, 0, 0, iw, ih); const q = stamp();       // the video is read once, everything else comes from that copy
    RATIO = vw / vh; const raw = decode(await find()), close = raw.some((a, i) => raw.some((b, j) => j > i && Math.abs(a.b.x + a.b.w / 2 - b.b.x - b.b.w / 2) * sw < Math.max(a.b.h, b.b.h) * sh * .6)), eyes = raw.length && (looks++ % 3 === 0 || close || raw.length !== vision.people.length || vision.people.some(p => p.young || !p.sig)); if (eyes) copyOf(sheet, read, sx);       // clothes: every look at someone new or when people could be mixed up, otherwise every third
    const found = raw.map(({ k, b, how }) => ({ peek: how.peek, face: how.face, phone: how.phone, sig: eyes && !how.peek ? signature(k, sx, sw, sh) : null, band: eyes && !how.peek ? armband(k, sx, sw, sh) : undefined, k: k.map(p => ({ x: (ox + p.x * vw) / W, y: (oy + p.y * vh) / H, s: p.s })), box: { x: (ox + b.x * vw) / W, y: (oy + b.y * vh) / H, w: b.w * vw / W, h: b.h * vh / H } }));
    if (!multi) return []; vision.people = tracker.step(found, t0, W / H).map(p => ({ ...p, q })); pace(performance.now() - t0); return vision.people;
  }).catch(e => { console.warn('everyone', e); due = performance.now() + 3000; return []; }).finally(() => { running = false; });
}
// About a quarter of the time goes here, the rest is for the crosshair and the game. Too slow: a smaller picture first, then fewer looks, then none.
function pace(ms) {
  vision.crowdMs = ms; due = performance.now() + Math.max(180 - ms, ms * 3.5); costs.push(ms); if (costs.length < 6) return; const c = costs.sort((a, b) => a - b)[3]; costs = [];
  if (c > 60 && level > 0) level--; else if (c < 22 && warm.has(level + 1)) level++; const gap = Math.max(200, c * 5); vision.crowd = gap <= 450 ? 'on' : gap <= 2500 ? 'slow' : 'off'; if (vision.crowd === 'off') { given = true; vision.people = []; const m = multi; multi = null; alone(() => m?.dispose()); }
}
export const _test = {
  /** For measuring: the bare answers of both detectors for a picture. x, y, side: the square for the first one, in pixels */
  async raw(src, x, y, side) { cx.drawImage(src, x, y, side, side, 0, 0, SIZE, SIZE); return infer(); }, manyOf(d, r) { RATIO = r; return decode(d); }, async rawMany(src, l = 1) { const W = src.width, H = src.height; [small.width, small.height] = fit(W, H, l); mx.drawImage(src, 0, 0, small.width, small.height); return [...await find()]; }, rescue, probe, get by() { return vision.by; }, reset() { si = closer = 0; vision.last = null; }, scale: () => SCALES[si], hurry(l) { due = 0; costs = []; level = l; }, armband, tensors: () => tf.memory().numTensors };
