// Highlight over a real person: 17 body keypoints in, a glowing silhouette out. The body is a smooth union of tapered capsules worked
// out in one fragment shader on one quad, so the processor only moves 17 points per frame. Colours stay readable in bright sun
// because the outline carries its own dark edge instead of relying on added light.
import * as T from './three.module.min.js';
const N = 16, V2 = T.Vector2, V3 = T.Vector3, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
// [from, to, radius at each end], in units of torso length; a letter pair means the middle of two points
const BONES = [[5, 11, .13, .12], [6, 12, .13, .12], [5, 6, .115, .115], [11, 12, .13, .13], ['s', 'h', .2, .17], [5, 7, .115, .09], [7, 9, .09, .062], [6, 8, .115, .09], [8, 10, .09, .062], [11, 13, .165, .118], [13, 15, .118, .075], [12, 14, .165, .118], [14, 16, .118, .075], ['s', 'n', .12, .1], ['n', 'c', .2, .165], ['s', 's', .16, .16]];
// Alive is a border and nothing else; out is a body filled with colour. Team battles use the person's own team colour, free for all white and violet.
const TEAMS = ['#ff3b2f', '#2f8bff'], colour = d => TEAMS[d.team] || (d.out ? '#c22bff' : '#ffffff');
const VERT = 'varying vec2 vP; uniform vec4 uBox; uniform vec2 uRes; uniform float uZ; void main() { vP = mix( uBox.xy, uBox.zw, uv ); gl_Position = vec4( vP.x / uRes.x * 2. - 1., 1. - vP.y / uRes.y * 2., uZ, 1. ); }';
const SDF = `varying vec2 vP; uniform vec4 uA[${N}]; uniform vec2 uR[${N}]; uniform float uK;
float shape() { float d = 1e5; for ( int i = 0; i < ${N}; i ++ ) { vec2 r = uR[ i ]; if ( r.x <= 0. ) continue; vec2 pa = vP - uA[ i ].xy, ba = uA[ i ].zw - uA[ i ].xy; float h = clamp( dot( pa, ba ) / max( dot( ba, ba ), 1e-3 ), 0., 1. ), q = length( pa - ba * h ) - mix( r.x, r.y, h ), m = max( uK - abs( d - q ), 0. ) / uK; d = min( d, q ) - m * m * uK * .25; } return d; }`;
/* The shape is smooth, so it is worked out on a small map and only looked up at full size: a person who fills the screen costs one look-up per pixel instead of sixteen capsules. */
const MW = 144, MH = 208, LOOK = 'varying vec2 vP; uniform vec4 uBox; uniform sampler2D uMap; uniform float uVis; float body() { return texture2D( uMap, ( vP - uBox.xy ) / ( uBox.zw - uBox.xy ) ).r; }\n';
const FRAG = LOOK + `uniform float uT, uLine, uOut, uBig, uGlow, uTop, uH; uniform vec3 uCol;
void main() {
  float d = body(), y = ( vP.y - uTop ) / uH, beat = .5 + .5 * sin( uT * 5.2 ), w = uLine * ( 1. + uOut * beat * .35 ), edge = abs( d - w * .55 ), line = 1. - smoothstep( w * .5, w * .5 + 1.2, edge ), dark = ( 1. - smoothstep( w * .5 + .6, w * .5 + 1. + 2.2 * uBig, edge ) ) * mix( step( 0., d ), 1., uBig ) * .7;
  float glow = d > 0. ? exp( - d / uGlow * 2.2 ) * ( .3 + uOut * ( .25 + .3 * beat ) ) : exp( d / uGlow * 3. ) * .18 * ( 1. - uOut ), pour = smoothstep( 1. - uOut * 1.15, 1.08 - uOut * 1.15, 1. - y ), inside = smoothstep( .8, - .8, d ) * max( pour, step( .995, uOut ) );
  float scan = smoothstep( .55, 1., sin( vP.y * 1.05 - uT * 9. ) * .5 + .5 ), sweep = exp( - pow( ( fract( y * .8 - uT * .38 ) - .5 ) * 9., 2. ) );
  /* a small far figure needs a denser fill and a thinner rim to read as filled */ vec3 c = mix( uCol * ( 1. - .16 * scan ), vec3( 1. ), sweep * .2 ); float a = inside * mix( .84, .67, uBig ); vec3 o = c * a; float g = glow * ( 1. - line ); o = o * ( 1. - g ) + uCol * g; a = a + g - a * g; o *= 1. - dark; a = a + dark - a * dark;
  o = o * ( 1. - line ) + mix( uCol, vec3( 1. ), .06 + uOut * uBig * ( .42 + .3 * beat ) ) * line; a = a + line - a * line; if ( a < .004 ) discard; gl_FragColor = vec4( o, a ) * uVis;
}`;
/* Badge over the head: ring with progress, own emblem per style, and the label */
const BFRAG = `varying vec2 vP; uniform vec4 uBox; uniform sampler2D uTex; uniform vec3 uCol; uniform float uVis, uProg, uT, uDown, uR0; uniform vec2 uC;
float box( vec2 p, vec2 b ) { vec2 q = abs( p ) - b; return length( max( q, 0. ) ) + min( max( q.x, q.y ), 0. ); }
void main() { vec2 q = ( vP - uBox.xy ) / ( uBox.zw - uBox.xy ); vec4 t = texture2D( uTex, vec2( q.x, 1. - q.y ) ); vec3 o = t.rgb; float a = t.a; vec2 p = ( vP - uC ) / uR0;
  if ( uDown > .5 ) { float r = length( p ), aa = 1.4 / uR0, disc = 1. - smoothstep( 1. - aa, 1. + aa, r ), ang = fract( atan( p.x, - p.y ) / 6.28318 + 1. ), ring = smoothstep( .76 - aa, .76 + aa, r ) * disc, on = uProg < 0. ? 1. : step( ang, uProg );
    vec2 s = p; float beat = .5 + .5 * sin( uT * 5.2 ); s.y -= .05 * beat; float ar = min( box( s - vec2( 0., - .2 ), vec2( .105, .24 ) ), max( abs( s.x ) + s.y - .36, .02 - s.y ) ), bar = box( p - vec2( 0., .47 ), vec2( .36, .055 ) ), ic = 1. - smoothstep( - aa, aa, min( ar, bar ) );
    vec3 c = mix( vec3( .06, .03, .05 ), mix( vec3( .25, .2, .23 ), uCol, on ), ring ); c = mix( c, vec3( 1. ), ic ); o = mix( o, c * disc * .96, disc ); a = max( a, disc * .96 ); }
  gl_FragColor = vec4( o, a ) * uVis; }`;
/* One person: 17 smoothed points and the capsules made from them. Points are kept as directions, so turning the phone between detections moves them correctly. */
class Person {
  constructor() { this.p = Array.from({ length: 17 }, () => ({ v: new V3(), to: new V3(), was: new V3(), d: new V3(), on: 0, live: false })); this.xy = this.p.map(() => new V2()); this.A = Array.from({ length: N }, () => new T.Vector4()); this.R = Array.from({ length: N }, () => new V2()); this.vis = 0; this.reset(); }
  reset() { this.age = this.since = 9; this.gap = .1; this.late = 0; this.seen = 0; this.unit = 0; this.sig = ''; this.data = null; this.p.forEach(p => { p.on = 0; p.live = false; }); }
  feed(d) { this.data = d; if (d) this.age = 0; }
  step(dt, view, spread, fade) {                                         // returns false when there is nothing to draw
    const d = this.data; this.age += dt; this.since += dt; const want = d && this.age < clamp(this.gap * 1.9, .5, 1.5) ? 1 : 0; this.vis = clamp(this.vis + (want ? dt : -dt) / fade); if (d) {
      const sig = d.points.map(p => (p?.x | 0) + ',' + (p?.y | 0)).join(); if (sig !== this.sig || this.frame !== view.key) { const fresh = this.vis <= .15 || this.frame !== view.key, timed = d.t && this.seen && d.t > this.seen, gap = clamp(timed ? (d.t - this.seen) / 1000 : this.since, .03, 1); if (d.t) { this.seen = d.t; this.late = clamp((performance.now() - d.t) / 1000, 0, .4); } if (!fresh) this.gap += (gap - this.gap) * .3; this.since = 0; this.sig = sig; this.frame = view.key; d.points.forEach((q, i) => { const p = this.p[i]; if (!q || !p) return; p.live = q.s > (p.live ? .18 : .3); if (!p.live) return; p.was.copy(p.to); view.toWorld(q.x, q.y, p.to, d.q); if (fresh || p.on < .05 || p.v.distanceTo(p.to) > .4) { p.v.copy(p.to); p.d.set(0, 0, 0); } else p.d.lerp(p.was.sub(p.to).multiplyScalar(-1 / gap), .5); }); }
    }
    if (this.vis <= 0) return false; const P = this.xy, k = 1 - Math.exp(-dt * clamp(3 / this.gap, 16, 26)), ahead = Math.min(this.since + this.late, this.gap + this.late, .45) * .9;          // where the person is by now: the picture was already `late` old when the answer came
    this.p.forEach((p, i) => { p.on = clamp(p.on + (p.live ? dt : -dt) / .16); TO.copy(p.to).addScaledVector(p.d, ahead); const e = p.v.distanceTo(TO); p.v.lerp(TO, Math.min(1, k * (1 + e * 6))); view.toScreen(p.v, P[i]); });
    const on = i => this.p[i].on, mid = (a, c) => [(P[a].x + P[c].x) / 2, (P[a].y + P[c].y) / 2, Math.min(on(a), on(c))], sho = on(5) && on(6) ? mid(5, 6) : on(5) ? [P[5].x, P[5].y, on(5)] : [P[6].x, P[6].y, on(6)], hip = mid(11, 12), sw = P[5].distanceTo(P[6]), torso = Math.hypot(sho[0] - hip[0], sho[1] - hip[1]), ears = [0, 1, 2, 3, 4].filter(i => on(i) > .3);
    let u = Math.max(hip[2] > .3 && sho[2] > .3 ? torso : 0, on(5) > .3 && on(6) > .3 ? sw * 1.25 : 0, on(11) && on(12) ? P[11].distanceTo(P[12]) * 1.6 : 0); if (!u && on(3) > .3 && on(4) > .3) u = P[3].distanceTo(P[4]) * 3; if (!u) u = this.unit || 60; this.unit = this.unit && this.vis > .2 ? this.unit + (u - this.unit) * Math.min(1, dt * 8) : u; u = this.unit;
    let head = null; if (ears.length) { head = [0, 0, 1]; ears.forEach(i => { head[0] += P[i].x / ears.length; head[1] += P[i].y / ears.length; }); } else if (sho[2] > .3) { const l = Math.max(1, torso), dx = hip[2] > .3 ? (sho[0] - hip[0]) / l : 0, dy = hip[2] > .3 ? (sho[1] - hip[1]) / l : -1; head = [sho[0] + dx * u * .5, sho[1] + dy * u * .5, .9]; }
    const up = head && sho[2] ? [head[0] - sho[0], head[1] - sho[1]] : [0, -1], ul = Math.hypot(...up) || 1, crown = this.crown = head && [head[0] + up[0] / ul * u * .1, head[1] + up[1] / ul * u * .1, head[2]], at = i => i === 's' ? sho : i === 'h' ? hip : i === 'n' ? head : i === 'c' ? crown : [P[i].x, P[i].y, on(i)];
    let x0 = 1e5, y0 = 1e5, x1 = -1e5, y1 = -1e5, any = false; BONES.forEach(([a, c, r0, r1], i) => { const A = at(a), C = at(c), R = this.R[i], w = A && C ? Math.min(A[2], C[2]) : 0; if (w < .05) { R.set(0, 0); return; } any = true; let [bx, by] = C; const long = (c === 9 || c === 10) && a > 6 ? .17 : c === 15 || c === 16 ? .1 : 0; if (long) { const l = Math.hypot(C[0] - A[0], C[1] - A[1]) || 1; bx += (C[0] - A[0]) / l * u * long; by += (C[1] - A[1]) / l * u * long; } this.A[i].set(A[0], A[1], bx, by); R.set(r0 * u * w, r1 * u * w); const q = r0 * u + spread; x0 = Math.min(x0, A[0] - q, bx - q); x1 = Math.max(x1, A[0] + q, bx + q); y0 = Math.min(y0, A[1] - q, by - q); y1 = Math.max(y1, A[1] + q, by + q); });
    this.box = [Math.max(x0, 0), Math.max(y0, 0), Math.min(x1, view.w), Math.min(y1, view.h)]; this.top = y0; this.tall = Math.max(1, y1 - y0); return any && this.box[2] > this.box[0] && this.box[3] > this.box[1];
  }
}
const TO = new V3(), BW = 220, BH = 69, GEO = (() => { const g = new T.PlaneGeometry(1, 1); g.attributes.uv.array.forEach((v, i, A) => { if (i & 1) A[i] = 1 - v; }); return g; })();
const pane = (scene, m, order) => { const o = new T.Mesh(GEO, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; scene.add(o); return o; };
const mat = (f, u, o = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: f, uniforms: { uBox: { value: new T.Vector4() }, uRes: { value: new V2(1, 1) }, uZ: { value: .9995 }, uVis: { value: 0 }, ...u }, transparent: true, depthWrite: false, side: T.DoubleSide, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, toneMapped: false, ...o });
const stage = new T.Scene(), eye = new T.Camera(), sheet = new T.Mesh(GEO); sheet.frustumCulled = false; stage.add(sheet);
const mapOf = (p, m) => { const rt = new T.WebGLRenderTarget(MW, MH, { type: T.HalfFloatType, format: T.RGBAFormat, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); m.uniforms.uMap.value = rt.texture; return { rt, box: m.uniforms.uBox, m: new T.ShaderMaterial({ vertexShader: 'varying vec2 vP; uniform vec4 uBox; void main() { vP = mix( uBox.xy, uBox.zw, uv ); gl_Position = vec4( uv * 2. - 1., 0., 1. ); }', fragmentShader: SDF + 'void main() { gl_FragColor = vec4( shape(), 0., 0., 1. ); }', uniforms: { uBox: m.uniforms.uBox, uA: { value: p.A }, uR: { value: p.R }, uK: { value: 10 } }, depthTest: false, depthWrite: false, side: T.DoubleSide, toneMapped: false }) }; };
/** Draws the small maps. Call it before the scene is drawn. */
function bake(renderer, list) { let n = 0; const was = renderer.getRenderTarget(); for (const h of list) { if (!(h.o[0] || h.o).visible) continue; sheet.material = h.shape.m; h.shape.m.uniforms.uK.value = h.unit * .16 + 1; renderer.setRenderTarget(h.shape.rt); renderer.render(stage, eye); n++; } if (n) renderer.setRenderTarget(was); }
class Highlight extends Person {
  constructor(scene) {
    super(); const col = this.col = new T.Color(); this.m = mat(FRAG, { uMap: { value: null }, uT: { value: 0 }, uCol: { value: col }, uLine: { value: 2 }, uOut: { value: 0 }, uBig: { value: 1 }, uGlow: { value: 10 }, uTop: { value: 0 }, uH: { value: 100 } });
    this.cv = document.createElement('canvas'); this.cv.width = 512; this.cv.height = 160; this.tex = new T.CanvasTexture(this.cv); this.tex.premultiplyAlpha = true; this.b = mat(BFRAG, { uTex: { value: this.tex }, uT: { value: 0 }, uCol: { value: col }, uProg: { value: -1 }, uDown: { value: 0 }, uR0: { value: 20 }, uC: { value: new V2() } }); this.shape = mapOf(this, this.m); this.o = [pane(scene, this.m, 5), pane(scene, this.b, 6)]; this.lift = 0; this.t = 0; this.fill = 0;
  }
  draw(dt, view) {
    const d = this.data; if (d) { this.out = !!d.out; this.hex = colour(d); if (this.vis <= 0) this.fill = +this.out; } const ok = this.step(dt, view, this.out ? 38 : 22, .14); this.o[0].visible = this.o[1].visible = !!ok; this.tag = null; if (!ok) { if (this.vis <= 0) this.lift = 0; return; }
    this.fill = clamp(this.fill + (this.out ? dt : -dt) / .3); const m = this.m.uniforms, b = this.b.uniforms, u = this.unit, t = this.t += dt, px = clamp(u / 80, .52, 2); m.uBig.value = clamp((u - 24) / 46); m.uBox.value.set(...this.box); m.uRes.value.set(view.w, view.h); m.uVis.value = this.vis; m.uT.value = t; this.col.set(this.hex).convertLinearToSRGB(); m.uLine.value = Math.max(1.3, (this.hex === '#ffffff' ? 1.7 : 2.8) * px); m.uOut.value = this.fill; m.uGlow.value = (this.out ? 15 : 8) * px; m.uTop.value = this.top; m.uH.value = this.tall;
    if (d) { this.badge(d, this.hex); b.uProg.value = d.progress === undefined || d.progress === null ? -1 : clamp(d.progress); } const c = this.crown, w = Math.max(this.out ? 44 : 0, this.label ? this.lw * BW / 512 : 0); if (!w) { this.o[1].visible = false; return; }
    this.tag = { x: clamp(c ? c[0] : (this.box[0] + this.box[2]) / 2, w / 2 + 18, view.w - w / 2 - 18), y: (c ? c[1] - u * .2 : this.top) - 8, w: w + 8, h: this.out ? (this.label ? 68 : 46) : 26 };   // y is the lower edge
  }
  pin(dt, view, y) {                                                      // y: where the lower edge of the tag may sit once the neighbours have been cleared
    const g = this.tag, b = this.b.uniforms, want = y - g.y; this.lift = this.vis < .2 ? want : this.lift + (want - this.lift) * Math.min(1, dt * 14); const top = g.y + this.lift - (this.out ? 68 : 62); b.uBox.value.set(g.x - BW / 2, top, g.x + BW / 2, top + BH); b.uRes.value.set(view.w, view.h); b.uVis.value = this.vis; b.uT.value = this.t; b.uDown.value = this.out ? 1 : 0; b.uC.value.set(g.x, top + 46);
  }
  badge(d, col) {                                                         // label text is redrawn only when it changes; the canvas shapes Arabic and other scripts
    const key = (d.label || '') + d.out + col; if (key === this.lk) return; this.lk = key; this.label = d.label || ''; const x = this.cv.getContext('2d'); x.clearRect(0, 0, 512, 160); if (this.label) { x.font = '600 40px Changa, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = this.lw = Math.min(490, x.measureText(this.label).width + 36), y = d.out ? 26 : 118; x.fillStyle = 'rgba(8,9,12,.78)'; x.fillRect(256 - w / 2, y - 25, w, 50); x.fillStyle = col; x.fillRect(256 - w / 2, y + 22, w, 5); x.fillStyle = '#fff'; x.fillText(this.label, 256, y + 1, 456); } this.tex.needsUpdate = true;
  }
}
/** Up to `max` people at once, each keyed by id with its own smoothing and fade */
export class BodyHighlights {
  constructor(scene, max = 6) { this.scene = scene; this.max = max; this.all = []; }
  bake(renderer) { bake(renderer, this.all); }
  show(list) {
    const L = (list || []).filter(d => d?.points).slice(0, this.max), key = d => d.id ?? 'one'; for (const h of this.all) if (h.data && !L.some(d => key(d) === h.id)) h.feed(null);
    for (const d of L) { const id = key(d); let h = this.all.find(h => h.id === id && (h.data || h.vis > 0)); if (!h) { h = this.all.find(h => !h.data && h.vis <= 0) || (this.all.length < this.max + 3 ? (this.all.push(new Highlight(this.scene)), this.all.at(-1)) : null); if (!h) continue; h.reset(); h.id = id; } h.feed(d); }   // three spare ones let someone fade out while another person appears
  }
  step(dt, view) {
    const tags = []; for (const h of this.all) { h.draw(dt, view); if (h.tag) tags.push(h); } tags.sort((a, b) => b.out - a.out); const put = [];
    for (const h of tags) {                                               // each tag climbs over the ones already placed; with no room above, it goes below them
      const g = h.tag, hit = y => put.find(q => Math.abs(q.x - g.x) < (q.w + g.w) / 2 && y > q.y - q.h - 3 && y - g.h < q.y + 3), floor = g.h + 16, home = clamp(g.y, floor, view.h - 16); let y = home, q; for (let i = 0; i < 9 && (q = hit(y)); i++) y = q.y - q.h - 4; if (y < floor) { y = home; for (let i = 0; i < 9 && (q = hit(y)); i++) y = q.y + g.h + 4; } put.push({ ...g, y }); h.pin(dt, view, y);
    }
  }
}
/** People as cut-outs: whatever the 3D layer has drawn farther away than the person is wiped from the picture, with a soft edge. The depth test keeps nearer solid
 *  things (weapon, hands, near drones), and the usual back-to-front order of see-through things does the same for smoke and flashes. */
export class Occluders {
  constructor(scene, max = 6) { this.scene = scene; this.max = max; this.all = []; this.near = Infinity; }
  bake(renderer) { bake(renderer, this.all); }
  set(list) {
    const L = (list || []).filter(d => d?.points).slice(0, this.max), free = new Set(this.all);
    for (const d of L) { const c = centre(d.points); let h = d.id !== undefined ? [...free].find(h => h.id === d.id && h.vis > 0) : [...free].filter(h => h.vis > 0 && h.id === undefined && h.data && far(h, c) < 140).sort((a, b) => far(a, c) - far(b, c))[0];       // without ids the nearest one is taken as the same person
      if (!h) { h = [...free].find(h => h.vis <= 0) || (this.all.length < this.max + 2 ? (this.all.push(this.make()), this.all.at(-1)) : [...free][0]); if (!h) continue; h.reset(); h.vis = 0; h.z = 0; h.id = d.id; } free.delete(h); h.feed(d); } free.forEach(h => h.feed(null));
  }
  make() { const h = new Person(); h.m = mat(LOOK + 'uniform float uSoft; void main() { float a = 1. - smoothstep( - uSoft * .35, uSoft, body() ); if ( a < .004 ) discard; gl_FragColor = vec4( 0., 0., 0., a * uVis ); }', { uMap: { value: null }, uSoft: { value: 4 } }, { blendSrc: T.ZeroFactor }); h.shape = mapOf(h, h.m); h.o = pane(this.scene, h.m, 0); return h; }
  step(dt, view) {
    this.near = Infinity; for (const h of this.all) { const ok = h.step(dt, view, h.unit * .06 + 4, .12); h.o.visible = !!ok; if (!ok) continue; const m = h.m.uniforms, u = h.unit, want = h.data ? clamp(+h.data.distance || view.metres(h), .8, 60) : h.z; h.z = h.z ? h.z + (want - h.z) * Math.min(1, dt * 6) : want; this.near = Math.min(this.near, h.z);
      m.uBox.value.set(...h.box); m.uRes.value.set(view.w, view.h); m.uVis.value = h.vis; m.uSoft.value = Math.max(2, u * .055); m.uZ.value = view.depth(h.z); view.at((h.box[0] + h.box[2]) / 2, (h.box[1] + h.box[3]) / 2, h.z, h.o.position); }
  }
}
const centre = P => { let x = 0, y = 0, n = 0; for (const p of P) if (p?.s > .3) { x += p.x; y += p.y; n++; } return [x / (n || 1), y / (n || 1)]; }, far = (h, c) => { const q = centre(h.data.points); return Math.hypot(q[0] - c[0], q[1] - c[1]); };
