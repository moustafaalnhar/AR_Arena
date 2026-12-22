// First-person hands: a rigged 25-joint hand in tactical gloves, with forearm. Joints follow the WebXR convention
// (-Z along the bone toward the fingertip, +Y out of the back of the hand), so every finger flexes about its own X axis.
import * as T from '../lib/three.module.min.js';
import RIG from '../lib/handrig.js';
const D = Math.PI / 180, F = ['index', 'middle', 'ring', 'pinky'], SEG = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal'];
const bytes = (b, A) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new A(u.buffer); };
const parentOf = n => n === 'wrist' ? null : n.endsWith('metacarpal') ? 'wrist' : n.startsWith('thumb') ? { 'thumb-phalanx-proximal': 'thumb-metacarpal', 'thumb-phalanx-distal': 'thumb-phalanx-proximal', 'thumb-tip': 'thumb-phalanx-distal' }[n]
  : (f => ({ [f + '-finger-phalanx-proximal']: f + '-finger-metacarpal', [f + '-finger-phalanx-intermediate']: f + '-finger-phalanx-proximal', [f + '-finger-phalanx-distal']: f + '-finger-phalanx-intermediate', [f + '-finger-tip']: f + '-finger-phalanx-distal' })[n])(n.split('-')[0]);
const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
function weave(kind) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rng(kind ? 7 : 3); const d = x.createImageData(256, 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const k = (j * 256 + i) * 4; let v = kind ? 128 + 60 * Math.sin(i * .785) * (((j >> 2) + (i >> 3)) & 1 ? 1 : -1) * .7 + (r() - .5) * 70 : 130 + (r() - .5) * 90; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }
const cloth = weave(1), hide = weave(0);
const glove = new T.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: .92, metalness: 0, bumpMap: cloth, bumpScale: .5 });
const plate = new T.MeshStandardMaterial({ color: '#1c1d1d', roughness: .48, metalness: .05, bumpMap: hide, bumpScale: .15 }), strap = new T.MeshStandardMaterial({ color: '#232423', roughness: .95 }), sleeveM = new T.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, bumpMap: cloth, bumpScale: .8 });

function geometry(side) {
  const R = RIG[side], g = new T.BufferGeometry(), P = bytes(R.pos, Float32Array), N = Float32Array.from(bytes(R.nor, Int8Array), v => v / 127), I = bytes(R.idx, Uint16Array), J = bytes(R.ji, Uint8Array), w8 = bytes(R.jw, Uint8Array), Wt = Float32Array.from(w8, v => v / 255);
  const n = P.length / 3, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), Pp = Float32Array.from(P), B = R.bind.map(b => new T.Vector3(b[12], b[13], b[14])), back = new T.Color('#4b483b'), palm = new T.Color('#23221f'), seam = new T.Color('#171716'), c = new T.Color(), v = new T.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromArray(P, i * 3); let best = 0; for (let k = 1; k < 4; k++) if (w8[i * 4 + k] > w8[i * 4 + best]) best = k; const name = R.names[J[i * 4 + best]], ny = N[i * 3 + 1], tip = /tip|distal/.test(name) && !/thumb-phalanx-proximal/.test(name);
    c.copy(back).lerp(palm, tip ? .9 : T.MathUtils.smoothstep(-ny, -.15, .25)); if (/thumb/.test(name)) c.lerp(palm, .55);
    const e = R.names.reduce((m, q, k) => /intermediate|distal/.test(q) ? Math.min(m, Math.abs(v.distanceTo(B[k]) - .0085)) : m, 1); if (e < .0012 && !tip) c.lerp(seam, .7);
    if (v.z > -.012) c.lerp(palm, .85); c.multiplyScalar(.88 + .12 * Math.sin(i * 12.9)); c.toArray(col, i * 3); uv[i * 2] = v.x * 22; uv[i * 2 + 1] = v.z * 22;
    const puff = .0011 * (1 - .4 * Math.abs(ny)); for (let a = 0; a < 3; a++) Pp[i * 3 + a] += N[i * 3 + a] * puff;                // glove thickness
  }
  for (const [k, a, s] of [['position', Pp, 3], ['normal', N, 3], ['color', col, 3], ['uv', uv, 2]]) g.setAttribute(k, new T.BufferAttribute(a, s));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(Uint16Array.from(J), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(Wt, 4)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
}
function pad(w, h, l, r = .45) {                                       // domed armour pad, back of the hand side up
  const g = new T.SphereGeometry(1, 20, 12, 0, 6.2832, 0, 1.45), p = g.attributes.position, q = (v, e) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) p.setXYZ(i, q(p.getX(i), r + .15) * w, Math.max(0, p.getY(i)) ** .6 * h, q(p.getZ(i), r + .15) * l); g.computeVertexNormals(); return g;
}
function forearm() {
  const rows = 34, seg = 30, pos = [], idx = [], col = [], uv = [], r = rng(21), c = new T.Color(), A = new T.Color('#5d5b45'), B = new T.Color('#3b3b2d'), C = new T.Color('#77735a'), blobs = Array.from({ length: 46 }, () => [r() * 6.283, r() * .4, .25 + r() * .7, .012 + r() * .03, r()]);
  for (let i = 0; i <= rows; i++) { const t = i / rows, z = .004 + t * .4, cuff = i < 3 ? .0025 : 0; for (let j = 0; j <= seg; j++) { const a = j / seg * 6.2832, fold = i < 4 ? 0 : (Math.sin(z * 210 + Math.sin(a * 2 + 1) * 1.8) * .0017 + Math.sin(z * 95 + a * 3) * .0016) * (1 - t * .5), R = .0318 + cuff + t ** .8 * .02 + fold, ex = 1.12 - t * .1; pos.push(Math.cos(a) * R * ex, Math.sin(a) * R * .86 - .004, z); c.copy(A); for (const [ba, bz, bw, bh, k] of blobs) { const da = Math.abs(((a - ba + 9.42) % 6.283) - 3.14), dz = Math.abs(z - .004 - bz); if (da / bw + dz / bh < 1) c.copy(k > .5 ? B : C); } if (i < 3) c.multiplyScalar(.8); c.multiplyScalar(.92 + fold * 55); col.push(c.r, c.g, c.b); uv.push(a * 3.4, z * 20); } }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const geo = {};
export function makeHand(side) {
  const R = RIG[side], s = side === 'left' ? 1 : -1, bones = {}, W = {}, root = new T.Group(); R.names.forEach((n, i) => { W[n] = new T.Matrix4().fromArray(R.bind[i]); const b = new T.Bone(); b.name = n; bones[n] = b; });
  R.names.forEach(n => { const p = parentOf(n), m = p ? W[p].clone().invert().multiply(W[n]) : W[n].clone(); m.decompose(bones[n].position, bones[n].quaternion, bones[n].scale); bones[n].scale.set(1, 1, 1); bones[n].userData.rest = bones[n].quaternion.clone(); if (p) bones[p].add(bones[n]); });
  const mesh = new T.SkinnedMesh(geo[side] ||= geometry(side), glove); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; root.add(bones.wrist, mesh); root.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(R.names.map(n => bones[n]), R.names.map(n => W[n].clone().invert())), new T.Matrix4());
  const stick = (bone, g, m, x, y, z, rx = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; bones[bone].add(o); };
  F.forEach((f, i) => { stick(f + '-finger-metacarpal', pad(.0098 - i * .0005, .0062, .0135), plate, 0, [.0062, .0072, .0064, .0052][i], [-.058, -.061, -.056, -.051][i], .1); stick(f + '-finger-phalanx-proximal', pad(.0066 - i * .0003, .0032, .0115), plate, 0, .0068 - i * .0004, -.021); if (i < 3) stick(f + '-finger-phalanx-intermediate', pad(.0058, .0026, .0066), plate, 0, .0062 - i * .0002, -.0125); });
   stick('thumb-phalanx-proximal', pad(.0064, .0028, .009), plate, 0, .0088, -.015);
  const cuff = new T.TorusGeometry(1, .1, 10, 36); cuff.scale(.0335, .0262, .07); stick('wrist', cuff, strap, 0, -.0035, .004); const sl = new T.Mesh(geo.arm ||= forearm(), sleeveM); sl.castShadow = sl.receiveShadow = true; sl.name = 'sleeve'; bones.wrist.add(sl);
  root.userData = { bones, side, s, mesh }; return root;
}
// A pose is 25 numbers: 4 fingers x (knuckle, middle, tip, spread) in degrees, then the thumb: swing, lift, roll, knuckle, tip; then 4 spare.
const q = new T.Quaternion(), e = new T.Euler();
export function setPose(hand, p) {
  const { bones, s } = hand.userData; F.forEach((f, i) => { const o = i * 4; SEG.forEach((g, j) => { const b = bones[`${f}-finger-${g}`]; b.quaternion.copy(b.userData.rest).multiply(q.setFromEuler(e.set(-p[o + j] * D, j ? 0 : s * -p[o + 3] * D, 0, 'YXZ'))); }); });
  const m = bones['thumb-metacarpal']; m.quaternion.setFromEuler(e.set(p[17] * D, s * p[16] * D, s * p[18] * D, 'YXZ')).multiply(m.userData.rest); for (const [n, k] of [['thumb-phalanx-proximal', 19], ['thumb-phalanx-distal', 20]]) { const b = bones[n]; b.quaternion.copy(b.userData.rest).multiply(q.setFromEuler(e.set(-p[k] * D, 0, 0))); }
}
export const mixPose = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const OPEN = [18, 14, 8, 4, 14, 14, 8, 0, 18, 16, 8, -4, 24, 18, 8, -9, 0, 0, 0, 10, 10], FIST = [70, 85, 45, 0, 75, 90, 50, 0, 78, 90, 50, 0, 80, 85, 50, 0, 20, -10, 0, 35, 40];
