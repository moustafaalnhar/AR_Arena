// Finds a person under the crosshair, on the phone itself. No picture ever leaves the device.
const SIZE = 192, SCALES = [1, 0.5, 0.25];
let model = null, ready = null;
const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
const cx = cv.getContext('2d', { willReadFrequently: true });
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('load ' + src)); document.head.append(s); });

export function load() {
  return ready ||= (async () => {
    await script('lib/tf.min.js'); await script('lib/movenet.js');
    await tf.ready();
    const { json, bin } = window.MOVENET, raw = atob(bin), buf = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i);
    model = await tf.loadGraphModel({ load: async () => ({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: buf.buffer, format: json.format, signature: json.signature }) });
    window.MOVENET = null;
    await infer();
  })().catch(e => { ready = null; throw e; });
}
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
export function signature(k) {
  const top = patch(k); if (!top) return null;
  const legs = [13, 14].every(i => k[i].s > .3) ? patch([0, 0, 0, 0, 0, k[11], k[12], 0, 0, 0, 0, k[13], k[14]]) : null;
  return [...top, ...(legs || Array(16).fill(0))];
}
function patch(k) {
  const L = Math.min(k[5].x, k[6].x, k[11].x, k[12].x), R = Math.max(k[5].x, k[6].x, k[11].x, k[12].x), T = (k[5].y + k[6].y) / 2, B = (k[11].y + k[12].y) / 2;
  const w = Math.max(R - L, (B - T) * .4), mx = (L + R) / 2, px = v => Math.max(0, Math.min(SIZE - 1, Math.round(v * SIZE)));
  const x0 = px(mx - w * .32), x1 = px(mx + w * .32), y0 = px(T + (B - T) * .12), y1 = px(T + (B - T) * .85);
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const d = cx.getImageData(x0, y0, x1 - x0, y1 - y0).data, h = Array(16).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m, sat = M ? c / M : 0;
    const colour = M > 35 ? Math.min(1, Math.max(0, (sat - .15) / .25)) : 0;
    if (colour) {
      let hue = c ? (M === r ? ((g - b) / c + 6) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4) * 2 : 0;
      const a = Math.floor(hue) % 12, f = hue - Math.floor(hue); h[a] += colour * (1 - f); h[(a + 1) % 12] += colour * f;
    }
    const v = M / 255 * 3, a = Math.min(2, Math.floor(v)); h[12 + a] += (1 - colour) * (1 - (v - a)); h[13 + a] += (1 - colour) * (v - a);
  }
  const s = h.reduce((a, b) => a + b, 0) || 1; return h.map(v => +(v / s).toFixed(3));
}
export function similarity(a, b) {
  if (!a || !b) return 0;
  const part = o => { let s = 0, x = 0, y = 0; for (let i = o; i < o + 16; i++) { s += Math.min(a[i], b[i]); x += a[i]; y += b[i]; } return x > .5 && y > .5 ? s : -1; };
  const top = part(0), legs = part(16); return legs < 0 ? top : top * .6 + legs * .4;
}
// Average several looks; trousers may be missing from some of them.
export function average(list) {
  const half = o => { const l = list.map(s => s.slice(o, o + 16)).filter(s => s.reduce((a, b) => a + b, 0) > .5); return Array.from({ length: 16 }, (_, i) => l.length ? +(l.reduce((a, s) => a + s[i], 0) / l.length).toFixed(3) : 0); };
  return [...half(0), ...half(16)];
}
// Which player was it? Compares clothes with everyone scanned in the lobby.
export function identify(sig, others) {
  if (others.length === 1) return others[0];
  const r = others.filter(p => p.sig).map(p => ({ p, s: similarity(sig, p.sig) })).sort((a, b) => b.s - a.s);
  return r[0] && r[0].s > 0.35 ? r[0].p : null;
}

let si = 0, busy = false;
export const vision = { last: null, at: 0, ms: 0 };
export async function look(src, zoom = 1) {
  if (!model || busy) return vision.last;
  const W = src.videoWidth || src.naturalWidth || src.width, H = src.videoHeight || src.naturalHeight || src.height;
  if (!W) return null;
  busy = true;
  try {
    const t0 = performance.now(), scale = SCALES[si], side = Math.min(W, H) * scale / zoom;
    const x = (W - side) / 2, y = (H - side) / 2; cx.drawImage(src, x, y, side, side, 0, 0, SIZE, SIZE);
    const body = classify(await infer()), t = performance.now();
    vision.ms = t - t0;
    if (body) {
      body.sig = signature(body.k); body.side = side; body.t = t;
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
  } finally { busy = false; }
}
export const _test = { reset() { si = 0; vision.last = null; }, scale: () => SCALES[si] };
