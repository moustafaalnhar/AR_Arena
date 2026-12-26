// The weapon as the player holds it: both hands, reloads, bolt and slide action, and recoil.
import * as T from '../lib/three.module.min.js';
import { gun } from './guns.js'; import { makeHand, setPose, setArm, mixPose, OPEN } from './hands.js'; import { GRIPS } from './grips.js'; import { like } from './rules.js';
const V = (x, y, z) => new T.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), seg = (t, a, b) => clamp((t - a) / (b - a)), ease = t => t * t * (3 - 2 * t), outQ = t => 1 - (1 - t) ** 3, inQ = t => t * t * t, bell = t => Math.sin(clamp(t) * Math.PI);
const frame = (dir, up, c, at) => { const z = V(...dir).negate().normalize(), x = V(...up).cross(z).normalize(), y = z.clone().cross(x), m = new T.Matrix4().makeBasis(x, y, z); return { p: V(...at).sub(V(...c).applyMatrix4(m)), q: new T.Quaternion().setFromRotationMatrix(m) }; };
const from = g => ({ p: V(...g.p), q: new T.Quaternion(...g.q), c: [...g.c, 0, 0, 0, 0] }), pad = c => c.length < 25 ? [...c, ...Array(25 - c.length).fill(0)] : c;
const FLAT = pad([6, 8, 5, 2, 4, 6, 4, 0, 6, 8, 5, -1, 10, 10, 6, -3, 10, -10, 0, 5, 5]), PINCH = pad([42, 52, 26, 2, 46, 56, 28, 0, 58, 72, 38, -1, 66, 78, 40, -2, 18, -12, 0, 26, 30]), LOOSE = pad(OPEN);
const mix = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), q: a.q.clone().slerp(b.q, t), c: mixPose(a.c, b.c, t) });
const shift = (a, x, y, z, c) => ({ p: a.p.clone().add(V(x, y, z)), q: a.q, c: c || a.c });

// [push back, muzzle flip, lift, twist, climb per shot]
const KICK = { pistol: [1.25, 4.4, .2, 1.3, .012], smg: [.75, .8, .05, .9, .005], rifle: [1.15, 1.25, .07, 1.2, .0075], lmg: [1.35, 1.35, .09, 1.5, .007], shotgun: [3, 4.6, .3, 2.2, .03], sniper: [3.4, 4.2, .28, 1.8, .03], sword: [0, 0, 0, 0, 0] };

export class ViewModel {
  constructor(id, camo) {
    const g = this.g = gun(id, camo), u = this.u = g.userData, G = GRIPS[like(id)] || GRIPS.pistol; id = this.id = like(id); this.t = 0; this.rel = null; this.cyc = 9; this.empty = false; this.fx = { z: 0, vz: 0, r: 0, vr: 0, y: 0, vy: 0, w: 0, vw: 0 }; this.jolts = [];
    this.R = makeHand('right'); this.L = makeHand('left'); g.add(this.R, this.L); this.a = { R: from(G.R), L: from(G.L), M: from(G.M) };
    const a = this.a, B = { rifle: [-.0205, .023, -.036], smg: [-.04, .069, -.15], lmg: [.045, .022, -.1]}[id];
    if (id === 'rifle') a.X = { ...frame([.12, .18, -1], [-1, .1, -.12], [.0, -.022, -.11], B), c: FLAT };                 // slap the bolt catch
    if (id === 'smg') a.X = { ...frame([.45, .25, -.85], [-.45, .85, -.1], [.018, -.03, -.13], B), c: PINCH };              // pull the cocking handle
    if (id === 'lmg') a.X = { ...frame([.93, .3, -.22], [-.3, .95, .06], [0, -.022, -.135], [-.012, .098, .062]), c: FLAT };       // open and close the feed cover
    if (id === 'sniper') a.K = { ...frame([-.32, .2, -.92], [.62, .76, .16], [-.018, -.036, -.125], [.078, .036, .103]), c: PINCH };
    if (id === 'sword') { a.L = a.M = shift(a.L, -.4, -.9, .3, LOOSE); a.R = { ...a.R, c: a.R.c.map((v, i) => [20, 78, 52, 0][i] ?? v) }; this.dir = -1; }     // the whole hand closes on the handle, the other one stays free
    this.hands(a.R, a.L);
  }
  put(h, a) { h.position.copy(a.p); h.quaternion.copy(a.q); setPose(h, a.c); }
  // Elbows hang below and outside the hands; anchor() is the matrix that takes this weapon into the player's view
  arms(anchor) { const m = anchor.clone().invert(), s = (h, x, y, z, px) => setArm(h, V(x, y, z).applyMatrix4(m), V(px, -1, .1).transformDirection(m)); s(this.R, .2, -.34, .06, .7); s(this.L, -.24, -.34, -.02, -.7); }
  hands(r, l) { this.put(this.R, r); this.put(this.L, l); }
  jolt(y, r, w = 0, z = 0) { const f = this.fx; f.vy += y; f.vr += r; f.vw += w; f.vz += z; }
  // A shot: the slide or bolt goes back, the weapon pushes into the shoulder, the muzzle flips, and long bursts climb and wander until the hands bring it back
  fire(heavy, last) { const [back, flip, lift, side, climb] = KICK[this.id], q = this.recoil ?? 1, s = Math.random() - .5; this.jolt(lift * q, flip * q, s * side * q, back * q); this.climb = Math.min(climb * 5, (this.climb || 0) + climb * q); this.drift = Math.max(-.03, Math.min(.03, (this.drift || 0) + (Math.random() - .42) * climb * .9 * q)); this.cyc = 0; this.empty = last; if (this.id === 'sword') this.dir *= -1; }
  reload(sec, need) { this.rel = { t: 0, len: sec, empty: this.empty, need: Math.max(1, Math.min(4, need)), done: {} }; }
  once(k, f) { const d = this.rel.done; if (!d[k]) { d[k] = 1; f(); } }
  step(dt) {
    dt = Math.min(dt, .04); this.t += dt; this.cyc += dt; const f = this.fx, a = this.a, u = this.u;
    for (let i = 0; i < 2; i++) { const h = dt / 2; for (const [x, v, k, c] of [['z', 'vz', 420, 26], ['r', 'vr', 300, 22], ['y', 'vy', 300, 24], ['w', 'vw', 260, 20]]) { f[v] += (-k * f[x] - c * f[v]) * h; f[x] += f[v] * h; } }
    let R = a.R, L = a.L, pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, back = clamp(1 - this.cyc / .085) * (this.cyc < .02 ? this.cyc / .02 : 1), lock = this.empty && !['shotgun', 'sniper', 'lmg'].includes(this.id) ? 1 : 0;
    const pull = this.trig = Math.max(0, (this.trig || 0) - dt * 9); R = { ...R, c: R.c.map((v, i) => i === 1 ? v + pull * 12 : i === 2 ? v + pull * 7 : v) }; if (u.trigger) u.trigger.position.z = pull * .004;
    if (this.id === 'shotgun' && !this.rel) { const t = this.cyc, p = bell(seg(t, .2, .62)) ** .8; if (t < .7) { this.pump(p); L = shift(a.L, 0, 0, p * .078); pose.rx = p * .05; pose.rz = -p * .07; pose.y = -p * .008; back = p; } }
    if (this.id === 'sniper' && !this.rel) { const t = this.cyc; if (t < 1.25) { const r = this.bolt(t); R = r.R; Object.assign(pose, r.pose); back = 0; } }
    if (this.id === 'sword' && !this.rel) { lock = back = 0; pose = this.cut(this.cyc); }
    if (this.rel) { const r = this.rel; r.t += dt / r.len; const o = this[this.id === 'shotgun' ? 'shells' : this.id === 'sword' ? 'charge' : 'mag'](clamp(r.t), r); L = o.L; if (o.R) R = o.R; pose = o.pose; if (o.lock !== undefined) lock = o.lock; if (r.t >= 1) { this.rel = null; this.empty = false; this.rest(); } }
    const tr = Math.max(back, lock * .86); if (u.slide) u.slide.position.z = tr * .036; else if (u.bolt && this.id !== 'sniper') u.bolt.position.z = tr * (this.id === 'shotgun' ? .06 : .045); if (this.id === 'smg' && u.charge && !this.rel) u.charge.position.z = lock * .06;
    if (u.spin) { this.turn = Math.max(0, Math.min(1, (this.turn || 0) + (this.cyc < .12 ? dt * 6 : -dt * 1.1))); this.ang = (this.ang || 0) + this.turn * dt * 26; const P = V(0, .045, 0), q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), this.ang); u.spin.quaternion.copy(q); u.spin.position.copy(P).sub(P.applyQuaternion(q)); }
    if (u.arrow) u.arrow.visible = !this.empty && (this.rel ? this.rel.t > .74 : this.cyc > .75);
    [R, L] = this.life(R, L, dt); this.hands(R, L); const back1 = Math.exp(-dt * (this.cyc < .16 ? 1.2 : 7)); this.climb = (this.climb || 0) * back1; this.drift = (this.drift || 0) * back1; return { ...pose, z: pose.z + f.z, rx: pose.rx + f.r + this.climb, ry: pose.ry + this.drift + f.w * .35, x: pose.x - f.w * .01, y: pose.y + f.y, rz: pose.rz + f.w };
  }
  // Small life on top of every pose: breathing fingers, a squeeze and a jolt on each shot, the trigger finger laid along the frame while reloading
  life(R, L, dt) {
    const t = this.t, sq = this.cyc < .32 ? bell(this.cyc / .32) * (1 - this.cyc * 2) : 0, r = this.rel ? this.rel.t : 0, off = this.id === 'pistol' ? .8 : .42, busy = this.rel ? ease(seg(r, .02, .12)) * (1 - ease(seg(r, .88, .98))) : 0; this.off = (this.off || 0) + (busy - (this.off || 0)) * Math.min(1, dt * 14); const o = this.off * off, c = R.c.slice(), l = L.c.slice(), ripple = i => { const x = (t * .16 + i * .012) % 1; return x < .07 ? -bell(x / .07) * 7 : 0; };
    const z = this.slack || 0; [14, 26, 10, 9].forEach((v, i) => { c[i] += (v - c[i]) * Math.max(o, z * (this.id === 'pistol' ? .8 : .5)); }); for (let i = 1; i < 4; i++) { c[i * 4] += sq * 3 + Math.sin(t * 1.5 + i) * .5 - o * 3 * Math.sin(r * 9); c[i * 4 + 1] += sq * 5 - o * 4 * bell(seg(r, .05, .4)); } c[17] += sq * 4 + Math.sin(t * .8) * 1.1 - o * 5; c[19] += sq * 5 - o * 5 * bell(seg(r, .02, .3));
    for (let i = 0; i < 4; i++) { l[i * 4] += sq * 4 + Math.sin(t * 1.5 + i * .7) * .6 + (this.rel ? 0 : ripple(i) * .5); l[i * 4 + 1] += sq * 6 + (this.rel ? 0 : ripple(i)); } l[19] += sq * 5 + Math.sin(t * .7) * 1.2; const f = this.fx, k = this.id === 'pistol' ? 0 : .12; if (z > .001) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const q = i * 4 + j, e = z * (.16 + .05 * i + .03 * Math.sin(t * .9 + i)); if (i) c[q] *= 1 - e; l[q] *= 1 - e * .8; } return [{ ...R, c }, { ...L, p: L.p.clone().add(V(f.w * .02, -f.r * .012, -f.z * k)), c: l }];
  }
  rest() { const u = this.u; for (const k of ['mag', 'lid', 'bolt', 'charge', 'pump']) if (u[k]) { u[k].position.set(0, 0, 0); u[k].rotation.set(0, 0, 0); } if (u.mag) u.mag.visible = this.id !== 'shotgun'; }
  // A swing: a short draw to the shoulder, through in a tenth of a second, and back up. Every other one comes from the other side.
  cut(t) {
    const s = this.dir, w = ease(seg(t, 0, .05)) * (1 - ease(seg(t, .05, .1))), c = outQ(seg(t, .05, .17)) * (1 - ease(seg(t, .27, .62))), idle = Math.sin(this.t * 1.3) * .012, r = 1 - Math.max(w, ease(seg(t, .03, .09)) * (1 - ease(seg(t, .34, .7))));     // r: at rest the flat of the blade is turned to the player
    return { x: (s > 0 ? -.2 : .05) * c + (s > 0 ? .05 : -.13) * w, y: -.02 * c + .05 * w, z: -.15 * c, rx: -.95 * c + .4 * w + idle - .12 * r, ry: s * .3 * c + 1.15 * r, rz: s * (1.25 * c - .55 * w) + idle * .6 + .1 * r };
  }
  // Out of cuts: the blade is held upright and gathers itself again
  charge(t) { const k = ease(seg(t, 0, .22)) * (1 - ease(seg(t, .82, 1))), n = Math.sin(this.t * 34) * .004 * k * seg(t, .3, .8); if (t > .8) this.once('in', () => this.jolt(.05, -.5, .3)); return { L: this.a.L, pose: { x: -.075 * k + n, y: .06 * k, z: -.03 * k, rx: .1 * k - .12, ry: 1.15 + .25 * k, rz: .1 - .04 * k + n * 3 } }; }
  pump(p) { if (this.u.pump) this.u.pump.position.z = p * .078; }
  // Magazine position along its path: seated (0) -> clear of the well (1) -> out of view (2)
  magAt(s) { const w = this.id === 'pistol' ? V(0, -.115, .03) : this.id === 'lmg' ? V(-.03, -.13, .01) : V(0, -.085, .012), o = V(-.1, -.42, .2), a = clamp(s), b = ease(clamp(s - 1)); return { p: w.multiplyScalar(a).add(o.multiplyScalar(b)), rx: -.12 * a - .5 * b, rz: .06 * a + .45 * b }; }
  mag(t, r) {
    const a = this.a, u = this.u, id = this.id, slow = id === 'lmg', K = slow ? [.2, .3, .33, .47, .5, .66, .72] : r.empty ? [.03, .13, .16, .32, .38, .56, .62] : [.03, .16, .2, .39, .46, .7, .76];
    const [g0, g1, o0, o1, i0, i1, i2] = K; let s = 0; if (t > o0 && t < o1) s = 2 * (seg(t, o0, o1) ** 1.35); else if (t >= o1 && t <= i0) s = 2; else if (t > i0 && t < i1) s = 1 + (1 - ease(seg(t, i0, i1))); else if (t >= i1 && t < i2) s = 1 - inQ(seg(t, i1, i2));
    const tug = bell(seg(t, g1, o0)) * .5, m = this.magAt(s), M = u.mag; M.position.copy(m.p); M.position.y -= tug * .006; M.rotation.set(m.rx, 0, m.rz); M.visible = true;
    const mm = new T.Matrix4().compose(M.position, M.quaternion.setFromEuler(M.rotation), V(1, 1, 1)), on = { p: a.M.p.clone().applyMatrix4(mm), q: M.quaternion.clone().multiply(a.M.q), c: a.M.c };
    const go = (A, B, x) => { const e = ease(x), k = mix(A, B, e); k.c = mixPose(mixPose(A.c, LOOSE, clamp(x * 3)), B.c, clamp(x * 2.2 - 1.1)); k.p.x -= bell(x) * .03; k.p.y -= bell(x) * .025; return k; };
    let L = a.L, lock = r.empty && id !== 'lmg' ? 1 : 0, pose; const act = r.empty || slow;
    if (slow) { const c0 = seg(t, 0, .07), up = ease(seg(t, .08, .17)), dn = inQ(seg(t, .76, .81)), ang = up * (1 - dn); this.lid(ang); const X = this.lidHand(ang); if (t < .08) L = go(a.L, X, c0); else if (t < .17) L = X; else if (t < g1) L = go(X, on, seg(t, .17, g1)); else if (t < i2) L = on; else if (t < .76) L = go(on, this.lidHand(1), seg(t, i2, .76)); else if (t < .83) L = X; else L = go(X, a.L, seg(t, .83, .95)); if (t > .81) this.once('lid', () => this.jolt(-.12, -.55, .1)); }
    else if (t < g1) L = go(a.L, on, seg(t, g0, g1)); else if (t < i2) L = on;
    else if (id === 'pistol') { L = go(on, a.L, seg(t, i2 + .02, .9)); if (r.empty) { lock = 1 - outQ(seg(t, .8, .83)); if (t > .8) this.once('slap', () => this.jolt(0, -.45, .1, -.8)); } }                          // right thumb drops the slide
    else if (act && a.X) {
      const p0 = i2 + .02, p1 = id === 'rifle' ? .74 : .72, p2 = id === 'rifle' ? .79 : .8, p3 = p2 + .03, X = a.X;
      if (id === 'rifle') { const hit = shift(X, 0, 0, 0), wind = shift(X, -.035, .01, .01); L = t < p1 ? go(on, wind, seg(t, p0, p1)) : t < p2 ? mix(wind, hit, inQ(seg(t, p1, p2))) : go(hit, a.L, seg(t, p3, .97)); if (u.catch) u.catch.position.x = bell(seg(t, p2 - .01, p2 + .05)) * .002; if (t > p2) { lock = 0; this.once('slap', () => this.jolt(.04, -.35, .8, -.2)); } }
      else if (id === 'smg') { const z = ease(seg(t, p1, p2)) * .062 * (1 - outQ(seg(t, p2, p2 + .025))), start = r.empty ? .06 : 0; if (u.charge) u.charge.position.z = t < p1 ? start : Math.max(z, 0); L = t < p1 ? go(on, shift(X, 0, 0, start), seg(t, p0, p1)) : t < p2 ? shift(X, 0, 0, Math.max(start, z)) : go(shift(X, -.02, .01, .07), a.L, seg(t, p2, .97)); if (t > p2) { lock = 0; this.once('slap', () => this.jolt(0, -.35, .2, -.5)); } else if (t > p1) lock = Math.max(lock, z / .05); }
    } else L = go(on, a.L, seg(t, i2 + .04, .95));
    if (t > o0) this.once('out', () => this.jolt(-.08, -.4, .3)); if (t > i2) this.once('in', () => this.jolt(.17, .75, -.3));
    let Rr; if (id === 'sniper') { const k = this.bolt(seg(t, .78, 1) * 1.02 + .2); if (t > .78) Rr = k.R; }
    const k = ease(seg(t, 0, .13)) * (1 - ease(seg(t, .86, 1))), n = Math.sin(this.t * 2.1) * .004, look = ease(seg(t, i0 - .04, i1)) * (1 - ease(seg(t, i2, i2 + .12))), T1 = id === 'pistol' ? { x: -.03, y: .085, z: .035, rx: .26, ry: .3, rz: -.34 } : slow ? { x: -.045, y: .045, z: -.05, rx: .12, ry: .2, rz: -.2 } : { x: -.055, y: .088, z: -.035, rx: .17, ry: .26, rz: -.4 };
    pose = {}; for (const q in T1) pose[q] = T1[q] * k; pose.rz += (-.14 * look + n) * k; pose.rx += (.07 * look + n) * k; pose.y += look * .012 * k; return { L, R: Rr, pose, lock };
  }
  lid(a) { const l = this.u.lid, P = V(0, .062, -.148), q = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -a * .8); if (!l) return; l.quaternion.copy(q); l.position.copy(P).sub(P.clone().applyQuaternion(q)); }
  lidHand(a) { const l = this.u.lid, X = this.a.X; return { p: X.p.clone().applyQuaternion(l.quaternion).add(l.position), q: l.quaternion.clone().multiply(X.q), c: X.c }; }
  bolt(t) {                                                               // right hand leaves the grip, lifts, draws, closes and locks the bolt
    const a = this.a, b = this.u.bolt, up = outQ(seg(t, .38, .5)) * (1 - inQ(seg(t, .84, .95))), z = ease(seg(t, .5, .64)) * (1 - ease(seg(t, .7, .84))), ang = up * .82, q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), ang), P = V(0, .068, 0); b.quaternion.copy(q); b.position.copy(P).sub(P.clone().applyQuaternion(q)); b.position.z = z * .085;
    const K = { p: a.K.p.clone().applyQuaternion(q).add(b.position), q: new T.Quaternion().setFromAxisAngle(V(0, 0, 1), ang * .3).multiply(a.K.q), c: a.K.c }; let R = a.R; if (t > .2 && t < .38) R = mix(a.R, K, ease(seg(t, .2, .38))); else if (t >= .38 && t < .97) R = K; else if (t >= .97) R = mix(K, a.R, ease(seg(t, .97, 1.2)));
    const w = ease(seg(t, .22, .4)) * (1 - ease(seg(t, .9, 1.2))); return { R, pose: { x: -.055 * w, y: .035 * w, z: -.1 * w + z * .012, rx: .04 * w + z * .04, ry: -.06 * w, rz: .42 * w - up * .07 } };
  }
  shells(t, r) {                                                          // one shell at a time into the loading port, then rack if it was empty
    const a = this.a, m = this.u.mag, n = r.need, e0 = .1, e1 = r.empty ? .8 : .88, w = (e1 - e0) / n, i = Math.min(n - 1, Math.floor((t - e0) / w)), x = t < e0 ? 0 : clamp((t - e0 - i * w) / w), low = V(-.09, -.3, .12), port = V(0, -.035, -.045), seat = V(0, .012, -.095); let p, L; m.rotation.set(0, 0, 0);
    if (x < .5) p = low.clone().lerp(port, ease(x / .5)); else if (x < .78) p = port.clone().lerp(seat, inQ((x - .5) / .28) * .6 + (x - .5) / .28 * .4); else p = seat.clone(); m.position.copy(p); m.rotation.x = .35 * (1 - ease(seg(x, .1, .55))); m.visible = t >= e0 && t < e1 && x < .78;
    const h = v => ({ p: a.M.p.clone().add(v), q: a.M.q, c: a.M.c }); if (x > .7 && t < e1) this.once('s' + i, () => this.jolt(.05, .3, -.12, -.12));
    if (t < e0) L = mix(a.L, h(low), ease(t / e0)); else if (t < e1) L = x < .78 ? h(p) : h(seat.clone().lerp(i < n - 1 ? low : V(-.05, -.09, 0), ease((x - .78) / .22))); else L = mix(h(V(-.05, -.09, 0)), a.L, ease(seg(t, e1, e1 + .06)));
    let rk = 0; if (r.empty) { rk = bell(seg(t, e1 + .07, .985)); if (t > e1 + .07) L = shift(a.L, 0, 0, rk * .078); this.pump(rk); this.u.bolt.position.z = rk * .06; }
    const k = ease(seg(t, 0, .1)) * (1 - ease(seg(t, .9, 1))); return { L, pose: { x: -.05 * k, y: .1 * k, z: -.05 * k + rk * .012, rx: .2 * k, ry: .3 * k, rz: -.5 * k }, lock: rk };
  }
}
