// 3D layer drawn over the live camera: drones, shots, effects and the weapon in your hands. The real world is always the scene.
import * as T from '../lib/three.module.min.js';
import { gun, tickSkins } from './guns.js'; import { ViewModel } from './viewmodel.js'; import { ATLAS } from './hands.js'; import { SIZE, release, skinId } from '../lib/skins.js'; import { BodyHighlights, Occluders } from '../lib/body.js'; import { Tower, solvePose, MARKER } from './tower.js'; import * as Dr from './drones.js'; import * as Fx from './fx.js'; import { like } from './rules.js'; import { Trooper } from './trooper.js';
const V = T.Vector3, rand = (a, b) => a + Math.random() * (b - a), D = Math.PI / 180;
export const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .03, 200);
export let renderer;
const field = new T.Group(), rig = new T.Group(); scene.add(field, camera, Fx.group); camera.add(rig);
const hemi = new T.HemisphereLight('#dfe9f5', '#8d7a66', 1.6), sun = new T.DirectionalLight('#fff0d8', 2.9); sun.position.set(3, 8, 4); scene.add(hemi, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -.55, right: .55, top: .55, bottom: -.55, near: .1, far: 3 }); sun.shadow.bias = -.0003; sun.shadow.normalBias = .0016; const sunDir = new V(-.42, .86, .5).normalize();
const flashLight = new T.PointLight('#ffb45a', 0, 4); camera.add(flashLight);        // always in the scene, so no shader is rebuilt when it fires; in the menu it is the rim light
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .5, metalness: .55, ...o });
const glow = c => new T.MeshBasicMaterial({ color: c });
const M = { dark: mat('#23272a') };
const G = { ball: new T.SphereGeometry(1, 28, 18), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 28), ring: new T.TorusGeometry(1, .09, 10, 40), cone: new T.ConeGeometry(1, 1, 20), disc: new T.CircleGeometry(1, 28) };
const add = (p, g, m, s, at = [0, 0, 0], r) => { const o = new T.Mesh(g, m); o.scale.set(...(Array.isArray(s) ? s : [s, s, s])); o.position.set(...at); if (r) o.rotation.set(...r); p.add(o); return o; };

/* Holidays: call before initRenderer. Snow drifts through the real place around the player; hats and lights go on the drones. */
let snow = null; export function festive() {
  Dr.FEST.on = ATLAS.festive = true; const n = 420, p = new Float32Array(n * 3), v = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p[i * 3] = rand(-7, 7); p[i * 3 + 1] = rand(-3, 6); p[i * 3 + 2] = rand(-7, 7); v[i * 2] = rand(.35, .85); v[i * 2 + 1] = rand(0, 6.28); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); snow = new T.Points(g, new T.PointsMaterial({ map: Dr.haloTex(), color: '#ffffff', size: .12, transparent: true, opacity: .95, depthWrite: false, sizeAttenuation: true })); snow.frustumCulled = false; snow.userData.v = v; scene.add(snow);
}
function snowStep(dt) { if (!snow) return; const a = snow.geometry.attributes.position, p = a.array, v = snow.userData.v, t = performance.now() / 1000; for (let i = 0; i < v.length / 2; i++) { const s = v[i * 2]; p[i * 3 + 1] -= s * dt * pace; p[i * 3] += Math.sin(t * .8 + v[i * 2 + 1]) * dt * .22; p[i * 3 + 2] += Math.cos(t * .6 + v[i * 2 + 1] * 2) * dt * .16; if (p[i * 3 + 1] < -3) { p[i * 3 + 1] = 6; p[i * 3] = rand(-7, 7); p[i * 3 + 2] = rand(-7, 7); } if (Math.hypot(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]) < .7) p[i * 3 + 1] = -3; } a.needsUpdate = true; }

/* Quality: 0 best .. 4 lightest. 'auto' starts where this phone ended last time and tries to climb again, 'smooth' stays at 3 or below, 'high' stays at 0.
   The numbers are drawn pixels per point of the screen: under about 1.1 the weapon in the hand shows its pixels, so only a phone that is really struggling gets there. */
const RES = [2.25, 1.7, 1.35, 1.1, .85]; const tried = new Set(); let until = 0, rest = 3e4; let good = 0, level = 0, mode = 'auto', win = [], locked = false, before = 0, fps = 0;
export function setGfx(m, start = 0) { mode = m; level = m === 'high' ? 0 : m === 'smooth' ? Math.max(3, start) : Math.min(4, start); locked = m === 'high'; win = []; good = 0; tried.clear(); if (renderer) setLevel(level); }
function setLevel(n) { level = n; Fx.lite(n > 1); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, RES[n])); const on = n < 1; sun.shadow.intensity = on ? 1 : 0; renderer.shadowMap.autoUpdate = on; resize(); }      // the shadow is faded, not removed: removing it would rebuild every shader
export function initRenderer(canvas) {
  if (navigator.deviceMemory <= 3) { ATLAS.size = 512; SIZE.n = 256; Dr.small(); sun.shadow.mapSize.set(512, 512); }             // small phones get smaller textures
  renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const studio = () => {                                             // soft studio reflections, so metal looks like metal
    const e = new T.Scene(), put = (c, x, y, z, w, h, k) => { const o = new T.Mesh(G.box, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); o.position.set(x, y, z); o.scale.set(w, h, .2); o.lookAt(0, 0, 0); e.add(o); }; e.background = new T.Color('#565b60'); put('#ffffff', 0, 6, 0, 7, 7, 3.2); put('#ffe2bd', 6, 2, 2, 4, 6, 2.4); put('#bcd3e6', -6, 1, 1, 4, 6, 1.8); put('#fff4e6', -1.5, 2.2, 6, 5, 2.2, 1.7); put('#dbe6ee', 1, 1.5, -6, 8, 1.6, 1.3); put('#4a443c', 0, -5, 0, 12, 12, 1);
    const g = new T.PMREMGenerator(renderer); scene.environment = g.fromScene(e, .03).texture; scene.environmentIntensity = .75; g.dispose();
  }; studio();
  canvas.addEventListener('webglcontextrestored', () => { kept = 0; studio(); setLevel(Math.min(4, Math.max(2, level))); console.warn('3D view restored'); });          // a phone short of memory may take the 3D view away; three.js loads everything again, only the reflections are ours. Lighter from then on
  if (level > 0) { sun.castShadow = false; } setLevel(level); Fx.warm(renderer, scene, camera);
  resize(); addEventListener('resize', resize);
}
export function resize() { const w = innerWidth + 28, h = innerHeight + 28; renderer.setSize(w, h, false); camera.aspect = w / h; setZoom(zoom); }
/* The field of view must be the one the camera picture really shows, or drones slide with the phone instead of staying in the room.
   Phones film about 66 degrees along the long side; the picture is cropped to fill the screen, which is worked out here. */
const lens = { w: 0, h: 0 }; export function setLens(w, h) { if (w && h && (w !== lens.w || h !== lens.h)) { lens.w = w; lens.h = h; setZoom(zoom); } }
function realFov() { const w = innerWidth + 28, h = innerHeight + 28; if (!lens.w) return innerWidth > innerHeight ? 46 : 62; const f = Math.max(lens.w, lens.h) / 2 / Math.tan(33 * D) * Math.max(w / lens.w, h / lens.h); return 2 * Math.atan(h / 2 / f) / D; }
let zoom = 1; export function setZoom(z) { zoom = z; const base = realFov(), s = Math.tan(base * D / 2) / Math.tan((innerWidth > innerHeight ? 46 : 62) * D / 2); rig.scale.set(s, s, 1);                 // the weapon keeps its size on screen
  camera.fov = 2 * Math.atan(Math.tan(base * D / 2) / z) / D; camera.updateProjectionMatrix(); }

/* Light the 3D objects like the real place: brightness and tint come from the camera picture */
const lc = document.createElement('canvas'); lc.width = lc.height = 8; const lx = lc.getContext('2d', { willReadFrequently: true });
export function matchLight(video) {
  try { lx.drawImage(video, 0, 0, 8, 8); } catch { return; }
  const d = lx.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } r /= 16320; g /= 16320; b /= 16320;
  const l = (r + g + b) / 3 || .01, k = Math.min(1.45, .45 + l * 1.5), mix = v => 1 + (v / l - 1) * .5, q = (a, z) => a + (z - a) * .35;
  hemi.intensity = q(hemi.intensity, 1.7 * k); sun.intensity = q(sun.intensity, 2.6 * k); scene.environmentIntensity = q(scene.environmentIntensity, .75 * k); hemi.color.lerp(new T.Color(mix(r), mix(g), mix(b)), .35);
}

/* Weapon in hand */
let vm = null, cfg = { id: 'rifle', camo: 0 }; const hand = new T.Group(); rig.add(hand); let ads = 0, adsOn = false, swapT = 0, sway = 0; const prev = new T.Quaternion(), lag = { x: 0, y: 0 };
const flashTex = [0, 1, 2, 3].map(n => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); let s = 11 + n * 97; const r = () => (s = s * 16807 % 2147483647) / 2147483647; r(); x.fillRect(0, 0, 128, 128); x.translate(64, 64); x.globalCompositeOperation = 'lighter'; const arms = 3 + n % 3;
  for (let i = 0; i < arms * 7; i++) { const arm = i % arms, a = arm / arms * 6.283 + (r() - .5) * .42 + n, l = (26 + r() * 34) * (arm % 2 ? .72 : 1), w = 4 + r() * 8, g = x.createRadialGradient(l * .3, 0, 0, l * .3, 0, l * .7); g.addColorStop(0, '#ffe9b85e'); g.addColorStop(.35, '#ffab4838'); g.addColorStop(.75, '#e2521014'); g.addColorStop(1, '#80200000'); x.save(); x.rotate(a); x.scale(1, w / 34); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); x.restore(); }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 34); g.addColorStop(0, '#fffdf2'); g.addColorStop(.28, '#ffe3a0d0'); g.addColorStop(.6, '#ff9a3c50'); g.addColorStop(1, '#ff700000'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; });
const flash = new T.Sprite(new T.SpriteMaterial({ map: flashTex[0], blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, depthWrite: false, toneMapped: false })); flash.visible = false; rig.add(flash); let flashT = 0, flashS = .2;
const GLOW = { blaster: '#5cf2ff', zap: '#a9c8ff', crossbow: '#ffd27a', frost: '#c4efff', launcher: '#ff8a3a', rail: '#b98aff', sword: '#7fe9ff', katana: '#ff8fb4' };
const POP = { blaster: .2, zap: .2, minigun: .27, crossbow: .001, magnum: .34, dmr: .3, frost: .16, launcher: .4, rail: .3, sandstorm: .32, cobra: .2, viper: .22, avalanche: .31, ghost: .07, eclipse: .5, owl: .34, pistol: .21, smg: .19, rifle: .25, lmg: .29, shotgun: .4, sniper: .42 };
export function equip(id, camo, quick) { cfg = { id, camo }; hand.clear(); vm = new ViewModel(id, camo); hand.add(vm.g); swapT = quick ? 0 : 1; }
export const setAds = v => adsOn = v, startReload = (ms, need) => vm.reload(ms / 1000, need), reloadPose = () => !!vm.rel;
export const showBlaster = v => rig.visible = v;
const muzzlePos = () => vm.u.muzzle.getWorldPosition(new V());
let hideG = false; export const hideGun = v => hideG = v;
const Z4 = [0, 0, 0, 0], HIP = { rifle: [.098, -.15, -.33], smg: [.095, -.146, -.35], shotgun: [.1, -.15, -.33], sniper: [.1, -.165, -.33], lmg: [.106, -.162, -.34], sword: [.12, -.21, -.46], pistol: [.055, -.14, -.42] }, ADSZ = { rifle: -.3, smg: -.31, shotgun: -.3, sniper: -.3, lmg: -.3, sword: -.4, pistol: -.42 };
// Landscape [x, y, z, roll, yaw, pitch] on top of HIP while the weapon rests: turned a little, so the trigger hand is in view
const WIDE = { rifle: [.05, .03, -.15, .09, .085, -.012], smg: [.05, .03, -.15, .09, .085, -.012], shotgun: [.05, .032, -.15, .1, .085, -.01], sniper: [.042, .034, -.14, .09, .08, -.02], lmg: [.042, .032, -.14, .09, .08, -.016], sword: [.05, .01, -.1, 0, 0, 0], pistol: [.012, .026, -.08, .03, .045, 0] };
// Firing without aiming: the weapon comes up into the shoulder and the barrel points at the crosshair, where the bullets really go. [x, below the sight line, z, roll]
const READY = { rifle: [.052, .034, -.31, .05], smg: [.05, .034, -.32, .05], shotgun: [.052, .036, -.31, .06], sniper: [.05, .04, -.31, .04], lmg: [.056, .042, -.32, .05], sword: [.1, .25, -.5, 0], pistol: [.016, .03, -.4, .02] }, FAR = 9; let up = 0, upHold = 0;
let downOn = false, low = 0; /** The player is out: weapon lowered, hands relaxed, no aiming; false raises it again */
export function setDown(v) { v = !!v; if (v === downOn) return; downOn = v; if (v && vm?.rel) { vm.rel = null; vm.rest(); } }
function handStep(dt) {
  if (!vm) return; const u = vm.u, k = vm.step(dt); low += ((downOn ? 1 : 0) - low) * (1 - Math.exp(-dt * (downOn ? 5 : 7))); vm.slack = low; ads += ((adsOn && !vm.rel && !downOn ? 1 : 0) - ads) * Math.min(1, dt * 13); swapT = Math.max(0, swapT - dt * 2.6); sway += dt;
  const dq = prev.clone().invert().multiply(camera.quaternion); prev.copy(camera.quaternion); lag.x += (Math.max(-.06, Math.min(.06, dq.y * 1.3)) - lag.x) * Math.min(1, dt * 8); lag.y += (Math.max(-.06, Math.min(.06, dq.x * 1.3)) - lag.y) * Math.min(1, dt * 8);
  upHold -= dt; const want = upHold > 0 && !vm.rel && !downOn ? 1 : 0; up += (want - up) * (1 - Math.exp(-dt * (want ? 24 : 3.2))); const wide = camera.aspect > 1, rd = READY[like(cfg.id)], h = HIP[like(cfg.id)], m = (a, b) => a + (b - a) * ads, calm = 1 - ads * .9, rc = 1 - ads * .7, wd = wide ? WIDE[like(cfg.id)] : Z4, narrow = Math.min(1, camera.aspect * .5 + .6), br = Math.sin(sway * 1.5), e = swapT * swapT * (3 - 2 * swapT), dn = low * low * (3 - 2 * low), bh = Math.sin(sway * .9) * dn, two = like(cfg.id) === 'pistol' ? .6 : 1;
  const H = (a, b) => a + (b - a) * up, tall = wide ? 1 : 1.25, hx = H(h[0] * narrow + wd[0], rd[0] * (wide ? 1.15 : .72)), hy = H(h[1] + wd[1], -u.sight - rd[1] * tall), hz = H(h[2] + wd[2], rd[2] - (wide ? .06 : 0));
  hand.position.set(m(hx, 0) + lag.x * calm + k.x * calm + Math.cos(sway * .75) * .0012 * calm, m(hy, -u.sight) + br * .0019 * calm - lag.y * calm + k.y * rc - e * .24 - dn * (wide ? .075 : .05) * two + bh * .004, m(hz, ADSZ[like(cfg.id)]) + k.z * (1 - ads * .35) + e * .05);
  hand.rotation.set(m(H(wd[5] || 0, Math.atan((-hy - u.muzzle.position.y) / FAR)), 0) + k.rx * rc + br * .003 * calm - lag.y * .5 * calm - e * .75 - dn * .5 * two + bh * .012, m(H(.04 + (wd[4] || 0), Math.atan(hx / FAR)), 0) + k.ry * rc + lag.x * .8 * calm + e * .35 + dn * .3, m(H(-wd[3], -rd[3]), 0) + k.rz * rc + lag.x * 1.4 * calm - e * .25 - dn * .16);
  hand.updateMatrix(); vm.arms(hand.matrix); hand.visible = !hideG; flashT -= dt; flash.visible = flashT > 0 && !hideG; if (flashT > 0) { flash.scale.setScalar(flashS * (.7 + .5 * Math.min(1, flashT / .05))); flashLight.color.set('#ffb45a'); } flashLight.intensity = flashT > 0 ? 4 : 0; const fl = Fx.light(); if (fl && flashT <= 0) { flashLight.color.set('#ff9440'); flashLight.position.copy(fl.p); if (flashLight.position.length() > 3) flashLight.position.setLength(3); camera.worldToLocal(flashLight.position); flashLight.intensity = fl.i * .35; }
  const c = aim().clone().multiplyScalar(.36).add(camera.position); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 1.4);
}
let rt = null; const thumbs = {}, laid = (id, camo) => { const w = new T.Group(), g = gun(id, camo); g.rotation.x = g.userData.lie || 0; w.add(g); return w; };     // a sword lies flat in pictures
export function thumb(id, camo) {                                        // side-view picture for the menus and the ammo card, in the same light as the game
  const key = id + camo; if (thumbs[key]) return thumbs[key]; const W = 460, H = 190; rt ||= new T.WebGLRenderTarget(W, H, { samples: 4, type: T.UnsignedByteType });
  const s = new T.Scene(), g = laid(id, camo); g.rotation.y = -Math.PI / 2; s.environment = scene.environment; s.environmentIntensity = 1.5; const d = new T.DirectionalLight('#fff', 5); d.position.set(-.5, 1, 1.5); s.add(g, d, new T.HemisphereLight('#fff', '#999', 2.4));
  const b = new T.Box3().setFromObject(g), c = b.getCenter(new V()), z = b.getSize(new V()), k = Math.max(z.x / W, z.y / H) * 1.06, cam = new T.OrthographicCamera(-W / 2 * k, W / 2 * k, H / 2 * k, -H / 2 * k, .1, 10); cam.position.set(c.x, c.y, 3); s.updateMatrixWorld(true);
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = ((H - 1 - j) * W + i) * 4, q = (j * W + i) * 4, al = px[o + 3]; for (let n = 0; n < 3; n++) { const v = px[o + n] / (al || 1) * 1.35; im.data[q + n] = al ? 255 * Math.min(1, v / (1 + v * .42)) ** .4545 : 0; } im.data[q + 3] = al; } x.putImageData(im, 0, 0); { const k = skinId(camo); if (k !== skinId(cfg.camo) && k !== stand.children[0]?.userData.skin) release(k); } return thumbs[key] = cv.toDataURL();
}
/* Weapon on display in the menu */
const stand = new T.Group(); stand.visible = false; camera.add(stand); let turn = 0, came = 0;
export function display(id, camo) { troop?.dispose(); troop = null; stand.clear(); const g = laid(id, camo), b = new T.Box3().setFromObject(g), c = b.getCenter(new V()), z = b.getSize(new V()); g.position.copy(c).negate(); const w = new T.Group(); w.add(g); Object.assign(w.userData, { len: z.z, tall: z.y, skin: skinId(camo) }); stand.add(w); came = 0; }
export function displayMate(paint, role) { troop?.dispose(); troop = null; stand.clear(); const g = Dr.build('scout', paint, Dr.ROLE[role]), w = new T.Group(); w.add(g); Object.assign(w.userData, { len: 1.05, tall: .62, skin: 'black', drone: g, face: -1.05 }); stand.add(w); came = 0; }
/** The lobby figure carries the player's own weapon */
let troop = null; export function displayTrooper(id, camo) { troop?.dispose(); stand.clear(); troop = new Trooper(id, camo); const w = new T.Group(); w.add(troop.g); Object.assign(w.userData, { skin: skinId(camo), troop }); stand.add(w); came = 0; }
export const trooperFire = n => troop?.fire(n), trooperShot = () => { const s = troop?.shot; if (s) troop.shot = false; return s; };
/** How far the phone has just turned, in radians, easing back to nothing: the lobby shifts against it, so it seems to hang in the room */
const lean = { x: 0, y: 0, yaw: null, pitch: 0 }; export function drift(dt) { const f = aim(), yaw = Math.atan2(f.x, -f.z), pitch = Math.asin(Math.max(-1, Math.min(1, f.y))); if (lean.yaw === null) { lean.yaw = yaw; lean.pitch = pitch; } const d = Math.atan2(Math.sin(yaw - lean.yaw), Math.cos(yaw - lean.yaw)), k = 1 - Math.exp(-dt * (Math.abs(d) > .5 ? 5 : 1.1)); lean.yaw += d * k; lean.pitch += (pitch - lean.pitch) * k; lean.x = Math.max(-.4, Math.min(.4, d)); lean.y = Math.max(-.25, Math.min(.25, pitch - lean.pitch)); return lean; }
/** A finger spins what is on the stand */
let twist = 0; export const spinStand = a => { twist += a; };
export const showDisplay = v => { if (v && !stand.visible) came = 0; stand.visible = v; if (!v) flashLight.intensity = 0; scene.environmentIntensity = v ? 1.4 : .75; };
// A slow show of both sides: it rests in three-quarter view, sweeps past the muzzle, and lingers on the detail. A new weapon swings in.
function standStep(dt) {
  if (!stand.visible || !stand.children[0]) return; const c = aim().clone().multiplyScalar(1.2).add(camera.position); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 1.6); turn += dt; came = Math.min(1, came + dt * 1.7);
  const w = stand.children[0], wide = camera.aspect > 1, half = Math.tan(camera.fov * D / 2) * 1.2, hw = half * camera.aspect, q = 1 - (1 - came) ** 3, a = Math.sin(turn * .42), sweep = Math.sign(a) * Math.abs(a) ** .7; w.rotation.set(.05 + Math.sin(turn * .31) * .035, Math.PI / 2 - .12 + (w.userData.face || 0) + sweep * .44 + (1 - q) * 1.1, 0, 'XYZ');
  twist *= Math.exp(-dt * .8); if (w.userData.troop) {
    troop.step(dt); const L = document.body.classList.contains('lobby'), fit = half * 2 * (wide ? .69 : .4) / 1.95; w.rotation.set(.05, -.45 + twist + Math.sin(turn * .22) * .1 + (1 - q) * 1.6, 0, 'XYZ'); stand.scale.setScalar(fit * (.7 + .3 * q)); stand.position.set((wide ? (L && !document.body.classList.contains('side') ? 0 : -hw * .5) : 0) - Math.tan(lean.x) * 1.2, (wide ? -half * .74 : -half * .24) - Math.tan(lean.y) * 1.2, -1.2); flashLight.position.set(stand.position.x + .5, stand.position.y + .9, -1.75); flashLight.color.set('#6fe9ff'); flashLight.intensity = 3; return;
  }
  w.rotation.y += twist;
  w.userData.drone?.userData.rotors.forEach((r, i) => r.rotateY((i % 2 ? 1 : -1) * dt * 40));
  const fit = Math.min(hw * 2 * (wide ? .31 : .84) / w.userData.len, half * 2 * (wide ? .4 : .185) / w.userData.tall); stand.scale.setScalar(fit * (.9 + .1 * q)); stand.position.set(wide ? -hw * .57 : 0, (wide ? .02 : half * .4) + Math.sin(turn * .9) * .004 - (1 - q) * .05, -1.2);
  flashLight.position.set(stand.position.x + .5, stand.position.y + .42, -1.75); flashLight.color.set('#ffb070'); flashLight.intensity = 9;                    // cool light from behind draws the outline
}

/* Drones: drones.js draws them, this flies them */
export const KINDS = Dr.KINDS;
export const drones = [], bolts = []; const fx = [];
const polar = (yaw, pitch, d) => new V(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, -Math.cos(yaw) * Math.cos(pitch) * d);
/** Set for a run: crit = centre hits, hp = enemy health, bolt = speed of enemy fire */
export const rules = { crit: 1.5, hp: 1, bolt: 1 };
/** mk 1..4: how far this one has evolved. power: what a courier carries. */
export function spawn(kind, wave, yaw, mk = 1, power = null) {
  const K = KINDS[kind], o = Dr.build(kind, power ? 'aid' : mk), hp = K.hp * (power ? 1 : rules.hp) * (1 + wave * .04) * (1 + (mk - 1) * .45) * (power ? 1 / (1 + wave * .04) : 1), low = kind === 'stomper' || !!K.boss;
  const pitch = low ? rand(-.02, .1) : kind === 'guardian' ? rand(0, .16) : rand(.05, .36), d = { kind, mk, power, o, hp, max: hp, yaw, base: yaw, pitch, py: pitch, dist: K.boss ? 20 : rand(14, 18), near: { boss: 10.5, carrier: 12, stomper: 9.5, guardian: 7.5, striker: 11, courier: 7 }[kind] || rand(6, 9.5), t: rand(0, 9), next: rand(1.5, K.fire + 1), wind: 0, stun: 0, flash: 0, orbs: [], wave, vy: 0, vp: 0, vd: 0, gy: yaw, gp: pitch, think: rand(.2, 1), burst: 0, gap: 0, bank: 0, nose: 0, open: 0, seen: 1, smoke: 0, life: 14, bay: 5 };
  if (kind === 'boss') for (let i = 0; i < 3; i++) { const e = Dr.emitter(); e.scale.setScalar(1.35); field.add(e); d.orbs.push({ o: e, hp: 14 + wave * 4, a: i * 2.09 }); }
  if (power) { const c = Dr.POWERS[power], q = d.sign = Dr.sign(power); q.position.y = .56; o.add(q); o.userData.own.push(...q.userData.own); o.userData.cell.forEach(m => { m.color.set(c); m.emissive?.set(c); }); }
  o.scale.setScalar(.01); field.add(o); drones.push(d); return d;
}
/** Friendly drone at the player's side. Several can fly together. */
export const allies = [];
/** The player's own companion: { paint, role, lv }, or null to send it home. bond makes it stronger for a run. */
export function setMate(m) { const i = allies.findIndex(a => a.mate); if (i >= 0) { Dr.dispose(allies[i].o); drop(allies, allies[i]); } if (!m) return; const o = Dr.build('scout', m.paint, Dr.ROLE[m.role]); o.position.set(3, 2, -4).applyQuaternion(camera.quaternion); field.add(o); const at = m.role === 'attack'; allies.push({ o, left: Infinity, side: 1, mate: m, power: (3 + m.lv * 1.5) / 7 * (at ? 1.25 : .7), rest: (at ? .95 : 1.5) - m.lv * .07, bond: 1, t: rand(0, 9), next: 1.5, v: new V(), aim: new V(0, 0, -1), ring: 0 }); }
/** A pulse from the companion, in its colour, when it heals or shields */
export function matePulse() { const a = allies.find(x => x.mate); if (a) { puff(a.o.position.clone(), Dr.ROLE[a.mate.role], 1, .5, new V(), true); a.o.userData.halo.scale.setScalar(1.6); } }
export function addAlly(sec, power = 1) { const o = Dr.build('scout', 'pal'), side = allies.filter(a => !a.mate).length % 2 ? 1 : -1; o.position.set(side * 3, 2, -4).applyQuaternion(camera.quaternion); field.add(o); allies.push({ o, left: sec, side, power, t: rand(0, 9), next: .8, v: new V(), aim: new V(0, 0, -1), ring: 0 }); }
/** Everything drone-like runs at this pace: 1 = normal, less = slow motion */
let pace = 1; export const setPace = v => pace = v;
export function clearField() { pace = 1; drones.forEach(d => { d.orbs.forEach(b => b.o.removeFromParent()); Dr.dispose(d.o); }); for (const a of [drones, bolts, fx, allies]) { a.forEach(d => d.o.removeFromParent()); a.length = 0; } Fx.clear(); }

const fwd = new V(), tmp = new V();
export const aim = () => camera.getWorldDirection(fwd);
const off = (p, r) => { const l = p.length(); return p.angleTo(fwd) - Math.atan(r / l); };   // <0 means the crosshair is on it
// Shot from the crosshair. Returns what it struck.
/** area: metres around the hit that suffer too; -1 = everything in the line of fire */
/** reach: anything nearer than this many metres falls at once; the big ones take three times as much */
export function shoot(dmg0, assist, area = 0, reach = 0) {
  aim(); let best = null, out = [];
  const seen = (ref, type, p, r) => { const o = off(p, r); if (o < assist * D) { const c = { ref, type, o, d: p.length(), p: p.clone() }; out.push(c); if (!best || c.d < best.d) best = c; } };
  bolts.forEach(b => seen(b, 'bolt', b.o.position, .32));
  drones.forEach(d => { if (d.dead) return; d.orbs.forEach(s => seen({ d, s }, 'orb', s.o.position, .34)); seen(d, 'drone', d.o.position, KINDS[d.kind].r); });
  if (!best) return null;
  const take = area < 0 ? out.sort((a, b) => a.d - b.d) : area ? [...new Set([best, ...out, ...drones.filter(d => !d.dead && d.o.position.distanceTo(best.p) < area).map(d => ({ ref: d, type: 'drone', p: d.o.position.clone() }))])] : [best];
  const done = new Set(), res = { point: best.p, kills: [], hits: 0, bolts: 0, blocked: false };
  for (const h of take) {
    if (done.has(h.ref)) continue; done.add(h.ref); const q = h.type === 'orb' ? h.ref.d : h.ref, dmg = reach && h.type !== 'bolt' && h.p.length() < reach ? KINDS[q.kind].boss ? dmg0 * 3 : 1e6 : dmg0;
    if (h.type === 'bolt') { drop(bolts, h.ref); burst(h.p, '#ffb38a', 6, .5); res.bolts++; }
    else if (h.type === 'orb') { h.ref.s.hp -= dmg; res.hits++; burst(h.p, '#7cc8ff', 5, .6); if (h.ref.s.hp <= 0) { h.ref.s.o.removeFromParent(); h.ref.d.orbs.splice(h.ref.d.orbs.indexOf(h.ref.s), 1); burst(h.p, '#7cc8ff', 18, 1.4); } }
    else if (h.ref.orbs.length) { res.blocked = true; burst(h.p, '#ffffff', 4, .5); }
    else { const d = h.ref, crit = area > 0 ? 1 : off(d.o.position, KINDS[d.kind].r * .28) < 0 ? rules.crit : 1, bay = d.kind === 'carrier', guarded = (d.kind === 'guardian' || bay) && d.open < .5 && !(area > 0) && !d.stun; res.hits++; (res.on2 ||= []).push(d); res.crit = crit > 1 && !guarded; res.guard = guarded; const on = h.p.clone().multiplyScalar(1 - KINDS[d.kind].r * .7 / h.p.length()); res.on ||= on; if (guarded) Fx.sparks(on, 14, { col: '#9fdcff', v: 8, life: .4 }); else spark(on, 4); if (harm(d, dmg * crit * (guarded ? bay ? .4 : .3 : bay && d.open > .5 ? 1.7 : 1))) res.kills.push(d); }
  }
  return res;
}
/** Takes health off a drone. True when that finished it. */
function harm(d, n) { if (d.dead) return false; d.hp -= n; d.flash = .1; d.think = Math.min(d.think, .05); d.vy += rand(-.25, .25); if (d.hp > 0) return false; d.dead = true; explode(d); return true; }
/** A round that jumps on from the drone it hit to the nearest other one. Returns the drone it finished, or null */
export function ricochet(p, dmg, arc) { let b = null, l = 5.5; for (const d of drones) { const x = d.o.position.distanceTo(p); if (!d.dead && !d.power && !d.orbs.length && x > .8 && x < l) { l = x; b = d; } } if (!b) return null; const to = b.o.position.clone(); arc ? Fx.arc(p, to) : tracer(p.clone(), to, '#ffe2a0', .007, .09); spark(to, 4); return harm(b, dmg) ? b : null; }
/** A blast at a point: hurts every drone in reach and returns those it finished */
export function blast(p, radius, dmg) { Fx.boom(p, radius * .24, radius > 6); return drones.filter(d => !d.dead && !d.orbs.length && d.o.position.distanceTo(p) < radius).filter(d => harm(d, dmg)); }
const drop = (list, x) => { x.o.removeFromParent(); const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
/** Ice: what was hit flies, turns and shoots at less than half its pace for a while */
export function chill(list, s = 1.8) { for (const d of list || []) if (!d.dead && !d.power) { d.cold = s; burst(d.o.position, '#bfeaff', 3, .35); } }
export const stunAll = s => drones.forEach(d => { d.stun = s; d.wind = 0; });
function explode(d) {                                                    // a flash and flying parts; what is left of the body falls burning
  const p = d.o.position.clone(), k = KINDS[d.kind].r, u = d.o.userData, big = KINDS[d.kind].boss || d.kind === 'stomper'; Fx.boom(p, k, big); d.orbs.forEach(b => b.o.removeFromParent()); d.sign?.removeFromParent(); u.halo.visible = false; if (u.cell) u.cell[1].opacity = 0;
  u.rotors.forEach((r, i) => { if (i > 5) return; r.children[0].visible = true; const w = r.getWorldPosition(new V()), s = r.children[0].scale.x; r.removeFromParent(); r.children[1].visible = false; r.position.copy(w); field.add(r); fx.push({ o: r, v: w.clone().sub(p).multiplyScalar(5).add(new V(rand(-2, 2), rand(1, 4.5), rand(-2, 2))), w: rand(14, 26) * (i % 2 ? 1 : -1), life: 1.5, t: 1.5, g: 8, s: r.scale.clone(), solid: true }); });
  for (let i = 0; i < 5 + k * 5; i++) { const o = Dr.debris(d.power ? 'aid' : d.mk); o.scale.setScalar(rand(.6, 1.1) * (.5 + k)); o.position.copy(p); field.add(o); fx.push({ o, v: new V(rand(-1, 1), rand(-.2, 1), rand(-1, 1)).multiplyScalar(3.4 + k * 2), w: rand(-14, 14), life: 1.4, t: 1.4, g: 9, s: o.scale.clone(), solid: true, hot: i < (big ? 4 : 2) ? .02 : 0 }); }
  const i = drones.indexOf(d); if (i >= 0) drones.splice(i, 1); Dr.scorch(d.o); fx.push({ o: d.o, wreck: d, v: new V(rand(-.8, .8), rand(0, 1.2), rand(-.6, .6)), spin: new V(rand(-2, 2), rand(-3, 3), rand(-2, 2)).multiplyScalar(big ? .45 : 1), life: big ? 1.9 : 1.3, t: big ? 1.9 : 1.3, g: 7.5, puffAt: 0 });
}
/** Thin hot streaks, as metal makes when it is hit */
const spark = (p, n) => Fx.sparks(p, n, { v: 7, life: .38 });
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 30, R = 14 + r() * 18, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, '#ffffff38'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } x.globalCompositeOperation = 'destination-in'; const e = x.createRadialGradient(64, 64, 26, 64, 64, 63); e.addColorStop(0, '#000'); e.addColorStop(1, '#0000'); x.fillStyle = e; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
function puff(p, col, size, life, v, add) { const o = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: col, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, rotation: Math.random() * 6 })); o.position.copy(p); field.add(o); fx.push({ o, v, life, t: life, puff: size }); }
const fireball = (p, k) => Fx.boom(p, k);
export const burst = (p, col, n, v) => Fx.sparks(p, n, { col, v: v * 2.4, life: .75, g: 3, w: .016, len: .02 });      // glowing embers
const caseM = { brass: new T.MeshStandardMaterial({ color: '#c08f3e', roughness: .35, metalness: 1 }), shell: new T.MeshStandardMaterial({ color: '#8f1d16', roughness: .6 }) };
/* The cut a sword throws: a thin bright crescent that flies off along the crosshair and widens */
const cutGeo = new T.PlaneGeometry(2, 2), cutMat = col => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor, toneMapped: false, uniforms: { uC: { value: new T.Color(col) }, uK: { value: 0 }, uA: { value: 1 } }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: 'varying vec2 vP; uniform vec3 uC; uniform float uK, uA; void main(){ vec2 q = vP - vec2( 0., -.72 ); float r = length( q ), a = atan( q.x, q.y ) / .86; if( abs( a ) > 1. ) discard; float w = ( 1. - a * a ), e = r - ( .98 + .22 * w ), edge = exp( -abs( e ) * ( 110. - 70. * w ) ) * w, tail = e < 0. ? exp( e * ( 9. + 6. * uK ) ) * w * w * ( .34 + .2 * sin( r * 90. + a * 7. ) ) : exp( -e * 34. ) * w * .5; float sweep = smoothstep( -1.1, -.75, uK * 9. - 1. - a ); float g = ( edge * 1.5 + tail * 1.15 ) * sweep * uA; vec3 c = uC * g + vec3( 1. ) * pow( edge, 1.4 ) * 1.3 * sweep * uA; gl_FragColor = vec4( c, clamp( g * .55, 0., .8 ) ); }' });
function slash(b, dir, last) {
  const side = vm.dir, d = b ? b.length() : 40; upHold = .9; vm.fire(true, last);
  const o = new T.Mesh(cutGeo, cutMat(GLOW[cfg.id])), at = aim().clone(); o.position.copy(at).multiplyScalar(.9).add(camera.position); o.quaternion.copy(camera.quaternion).multiply(new T.Quaternion().setFromEuler(new T.Euler(-.25, 0, side * -.62 + rand(-.12, .12)))); o.scale.setScalar(.5); o.renderOrder = 6; const life = Math.min(.62, Math.max(.34, d / 34)); field.add(o); fx.push({ o, cut: true, v: at.multiplyScalar(34), life, t: life });
  flashLight.color.set(GLOW[cfg.id]); if (b) { setTimeout(() => Fx.hit(b, dir, 18, true), Math.min(220, d * 14)); }
}
export function shot(to, heavy, rocket, last) {                                // tracer, muzzle flash, smoke and an ejected case
  const a = ads > .85 ? new V(0, -.05, -.5).applyQuaternion(camera.quaternion) : muzzlePos(), b = to || aim().clone().multiplyScalar(40), l = a.distanceTo(b); if (like(cfg.id) === 'sword' && !rocket) return slash(to, b.clone().sub(a).normalize().negate(), last);
  const cut = hide && hide.near < l - .5 ? hide.near : 0, dir = b.clone().sub(a).normalize(), life = rocket || cfg.id === 'rail' ? .3 : .07;                    // cut where a person stands, so only the far part goes behind them
  for (const [p, q] of cut ? [[0, cut], [cut, l]] : [[0, l]]) { const o = new T.Group(); add(o, G.cyl, new T.MeshBasicMaterial({ color: rocket ? '#ff9a4a' : GLOW[cfg.id] || '#ffd79a', transparent: true, blending: T.AdditiveBlending, depthWrite: false }), [rocket ? .04 : cfg.id === 'rail' ? .016 : .0028, q - p, rocket ? .04 : cfg.id === 'rail' ? .016 : .0028]); o.position.copy(a).addScaledVector(dir, (p + q) / 2); o.quaternion.setFromUnitVectors(new V(0, 1, 0), dir); field.add(o); fx.push({ o, life, t: life, beam: true }); }
  upHold = .8; vm.trig = 1; vm.fire(heavy, last); hand.updateMatrixWorld(true); const m = rig.worldToLocal(muzzlePos()); flash.position.copy(m); flash.material.map = flashTex[Math.random() * 4 | 0]; flash.material.color.set({ blaster: '#59dcff', zap: '#59dcff', frost: '#a6e6ff', rail: '#b98aff' }[cfg.id] || '#ffffff'); flashS = (POP[cfg.id] || .22) * (heavy ? 1.12 : 1) * rand(.85, 1.15); flash.material.rotation = Math.random() * 6; flashLight.position.copy(m); flashT = .055; const mz = muzzlePos().clone(), fw = aim().clone(); Fx.muzzle(mz, fw, heavy ? 1.8 : 1); if (!cut && !rocket) cfg.id === 'zap' ? Fx.arc(mz, b) : Fx.bullet(ads > .85 ? a.clone() : mz, b, GLOW[cfg.id] || '#ffc27a', { blaster: .034, launcher: .045, frost: .02 }[cfg.id] || (heavy ? .02 : .011), { blaster: 55, crossbow: 70, launcher: 48, frost: 80 }[cfg.id] || 150);
  if (to) { if (rocket) Fx.boom(to, 1.1, true); else Fx.hit(to, dir.clone().negate(), heavy ? 16 : 9, heavy); }
  if (!rocket && !['sniper', 'blaster', 'zap', 'crossbow', 'frost', 'launcher', 'rail', 'ghost', 'eclipse'].includes(cfg.id)) { const sg = cfg.id === 'shotgun', c = new T.Mesh(G.cyl, sg ? caseM.shell : caseM.brass); sg ? c.scale.set(.0098, .055, .0098) : c.scale.set(.0048, .036, .0048); c.quaternion.copy(camera.quaternion).multiply(new T.Quaternion(.707, 0, 0, .707)); vm.u.port.getWorldPosition(c.position); field.add(c); fx.push({ o: c, v: new V(rand(.9, 1.5), rand(.7, 1.2), rand(-.1, .3)).applyQuaternion(camera.quaternion), w: rand(12, 20), life: .6, t: .6, g: 6, s: c.scale.clone(), solid: true }); }
}
/* Team battles: highlight on a person, and the siege tower on its marker. Screen pixels in, everything else is worked out here. */
const PAD = 14, ray = (x, y, o) => { const t = Math.tan(camera.fov * D / 2), n = o.set(((x + PAD) / (innerWidth + 2 * PAD) * 2 - 1) * t * camera.aspect, (1 - (y + PAD) / (innerHeight + 2 * PAD) * 2) * t, -1); return n; };   // the canvas is 14 px larger than the screen on every side
const view = { get w() { return innerWidth + 2 * PAD; }, get h() { return innerHeight + 2 * PAD; }, get key() { return look.sensor; }, at(x, y, m, o) { camera.localToWorld(ray(x - PAD, y - PAD, o).multiplyScalar(m)); }, depth(m) { const e = camera.projectionMatrix.elements; return Math.min(.9994, (e[10] * -m + e[14]) / m); }, metres(h) { const P = h.xy, on = i => h.p[i].on > .5, f = view.h / 2 / Math.tan(camera.fov * D / 2), head = [0, 1, 2, 3, 4].find(on), feet = [15, 16].filter(on); return f * (head !== undefined && feet.length ? 1.5 / Math.max(8, Math.max(...feet.map(i => P[i].y)) - P[head].y) : .52 / Math.max(5, h.unit)); }, toWorld(x, y, o, q) { ray(x, y, o).normalize(); return look.sensor ? o.applyQuaternion(q || camera.quaternion) : o; }, toScreen(v, o) { const c = tmp.copy(v); if (look.sensor) c.applyQuaternion(iq.copy(camera.quaternion).invert()); const t = Math.tan(camera.fov * D / 2), z = Math.max(.05, -c.z); return o.set((c.x / z / t / camera.aspect + 1) / 2 * view.w, (1 - c.y / z / t) / 2 * view.h); } }, iq = new T.Quaternion();
/** The direction of the phone for the picture on the screen now; null without sensors */
export const facing = () => look.sensor ? camera.quaternion.clone() : null;
/** Where a screen point seen while the phone faced q is on the screen now */
const cv3 = new V(), cv2 = new T.Vector2(); export function carry(x, y, q) { if (!q || !look.sensor) return [x, y]; view.toScreen(view.toWorld(x, y, cv3, q), cv2); return [cv2.x - PAD, cv2.y - PAD]; }
let bodyFx = null, tower = null, hide = null;
/** Highlights on people, up to 6: [{ id, points: [{ x, y, s } x 17] in screen px, team: 0 red | 1 blue | null, out, mate, label, progress: 0..1 for the ring }].
 *  Alive = border only, out = filled body. Keep `id` stable; null or [] fades all out. */
export function showBodies(list) { if (!list?.length && !bodyFx) return; (bodyFx ||= new BodyHighlights(scene)).show(list); }
/** One person, old form: style 'down' | 'mate' | 'foe' instead of team and out */
export const showBody = d => showBodies(d ? [{ id: 'one', out: d.style === 'down', team: d.style === 'mate' ? 1 : d.style === 'foe' ? 0 : null, ...d }] : null);
/** People who hide what is behind them, up to 6: [{ points: as above, distance: metres from the camera (left out = worked out from a 1.7 m body), id: optional }] */
export function setOccluders(list) { if (!list?.length && !hide) return; (hide ||= new Occluders(scene)).set(list); }
/** d: null, or { corners: four screen points in order around the marker, or null when it is not seen now, hp: 0..1, team: 0 | 1, charge: 0..1 | null, shake, size: side of the black square in metres (default 0.148, the A4 poster) } */
export function showTower(d) {
  if (!d) { tower?.show(null); return; } tower ||= new Tower(scene, { puff, fireball: (p, k) => fireball(p, k) }); let pose = null;
  const sig = d.corners?.length === 4 ? d.corners.map(p => p.x + ',' + p.y).join() : '';
  if (sig && sig === tower.sig) tower.age = 0; else if (sig) { tower.sig = sig; const c = d.corners.map(p => { ray(p.x, p.y, tmp); return [tmp.x, tmp.y]; }); const up = new V(0, 1, 0); if (look.sensor) up.applyQuaternion(iq.copy(camera.quaternion).invert()); pose = solvePose(c, up, d.size || MARKER); if (pose && look.sensor) for (const v of [pose.p, pose.n, pose.y]) v.applyQuaternion(camera.quaternion); }
  tower.show({ ...d, pose, eye: Z });
}
/** True while the crosshair is on the tower; towerPoint() is where the shot lands, for W.shot() */
export const towerAim = () => !!tower?.aimed, towerPoint = () => tower?.aimed ? tower.toWorld(tower.touch) : null;
const I4 = new T.Matrix4(); function teamStep(dt) { if (hide) hide.step(dt, view); if (bodyFx) bodyFx.step(dt, view); if (tower) { camera.updateMatrixWorld(); tower.step(dt, look.sensor ? I4 : camera.matrixWorld, { o: Z, d: look.sensor ? aim().clone() : new V(0, 0, -1) }); } }
const Z = new V();
export function step(dt, live, onStrike, onAlly) {
  for (const d of [...drones]) {
    const K = KINDS[d.kind]; d.t += dt * pace; d.stun = Math.max(0, d.stun - dt); d.flash = Math.max(0, d.flash - dt);
    d.cold = Math.max(0, (d.cold || 0) - dt); fly(d, K, dt * pace * (d.cold ? KINDS[d.kind].boss ? .7 : .42 : 1), live, onStrike);
  }
  for (const a of [...allies]) escort(a, dt, live, onAlly);
  for (const b of [...bolts]) { b.o.position.addScaledVector(b.v, dt * pace * rules.bolt); if (b.rocket) { b.v.multiplyScalar(1 + dt * pace * .5); b.o.rotateZ(dt * 6); if ((b.trail -= dt * pace) <= 0) { b.trail = .05; puff(b.o.position.clone(), '#c9c6c0', .3, .7, new V(0, .1, 0)); } } if (b.o.position.length() < .7) { drop(bolts, b); onStrike(b); } }
  for (const f of [...fx]) {
    f.t -= dt; const k = Math.max(0, f.t / f.life);
    if (f.wreck) { f.v.y -= f.g * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x += f.spin.x * dt; f.o.rotation.y += f.spin.y * dt; f.o.rotation.z += f.spin.z * dt; if ((f.puffAt -= dt) <= 0) { f.puffAt = level > 1 ? .16 : .09; const r = KINDS[f.wreck.kind].r; puff(f.o.position.clone(), '#2a2826', r * 1.7, .9, new V(0, .7, 0)); Fx.sparks(f.o.position, 2, { v: 1.6, life: .55, g: 3 }); if (Math.random() > .55) Fx.trail(f.o.position, r * 2.1); } if (f.o.position.y < -1.7 && !f.hit) { f.hit = true; f.t = Math.min(f.t, .12); Fx.boom(f.o.position, KINDS[f.wreck.kind].r * .34); } f.o.scale.setScalar(Math.min(1, f.t / .12)); }
    else if (f.cut) { f.o.position.addScaledVector(f.v, dt); f.o.scale.addScalar(dt * 5.2); f.o.material.uniforms.uK.value = 1 - k; f.o.material.uniforms.uA.value = Math.min(1, k * 2.4); }
    else if (f.beam) f.o.children.forEach(c => c.material.opacity = k); else if (f.puff) { f.o.position.addScaledVector(f.v, dt); f.o.scale.setScalar(f.puff * (.35 + .65 * Math.sqrt(1 - k))); f.o.material.opacity = Math.min(1, k * 1.3); } else { if (f.hot && f.t > .3 && (f.hot -= dt) <= 0) { f.hot = .085; Fx.sparks(f.o.position, 2, { v: 1.2, life: .5, g: 3 }); puff(f.o.position.clone(), '#3a3632', .3, .6, new V(0, .4, 0)); } f.v.y -= f.g * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x += f.w * dt; f.o.rotation.y += f.w * dt; f.o.scale.copy(f.s).multiplyScalar(f.solid ? 1 : Math.max(.01, k)); }
    if (f.t <= 0) { if (f.beam) f.o.children.forEach(c => c.material.dispose()); if (f.puff || f.cut) f.o.material.dispose(); if (f.wreck) Dr.dispose(f.o); drop(fx, f); }
  }
  Fx.step(dt * (pace < .3 ? .5 : 1)); snowStep(dt); tickSkins(dt); if (rig.visible) handStep(dt); standStep(dt); teamStep(dt);
}
/* How one drone flies: it picks a place to be, leans into the turn, holds against the wind, and attacks from there */
const gone = d => { d.orbs.forEach(b => b.o.removeFromParent()); drop(drones, d); Dr.dispose(d.o); }, q2 = new T.Quaternion();
function fly(d, K, q, live, onStrike) {
  const u = d.o.userData, hurt = 1 - Math.max(0, d.hp) / d.max, hot = 1 + (d.mk - 1) * .16 + d.wave * .012; d.o.scale.setScalar(Math.min(1, d.o.scale.x + q * 2.2));
  if (!d.stun) {
    if (d.dive) { d.dive += q; d.vd = -Math.min(13, 2.5 + d.dive * 9); d.yaw += Math.sin(d.t * 9) * .012 * q; d.pitch += (.02 - d.pitch) * q * .9; }
    else {
      if ((d.think -= q) <= 0) { d.think = rand(1.1, 3) / hot; const arc = { courier: 1.1, phantom: .75, stomper: .22, boss: .3, carrier: .2, guardian: .3 }[d.kind] || .5; d.gy = d.base + rand(-arc, arc); d.gp = Math.max(-.06, d.py + rand(-.09, .11)); }
      const k = K.agile * hot, c = 1.7 * Math.sqrt(k); d.vy += ((d.gy - d.yaw) * k - d.vy * c) * q; d.vp += ((d.gp - d.pitch) * k - d.vp * c) * q; const m = K.spd * .42; d.vy = Math.max(-m, Math.min(m, d.vy)); d.vp = Math.max(-m * .5, Math.min(m * .5, d.vp)); d.vd += (((d.leave ? 30 : d.near) - d.dist) * .55 - d.vd) * Math.min(1, q * 1.6); d.vd = Math.max(-3.4 * hot, Math.min(4, d.vd));
      if (d.power && (d.life -= q) <= 0) { d.leave = true; d.gp = .7; if (d.dist > 22) { gone(d); return; } }
    }
    d.yaw += d.vy * q; d.pitch += d.vp * q; d.dist += d.vd * q;
  } else { d.pitch -= q * .012; d.vy *= .96; }
  const gust = d.stun ? .5 : 1, p = polar(d.yaw + Math.sin(d.t * 1.9) * .006 * gust, d.pitch + (Math.sin(d.t * 1.3) * .009 + Math.sin(d.t * 3.7) * .003) * gust, d.dist); d.o.position.copy(p);
  if (d.dive && d.dist < 1.1) { Fx.boom(p, .5); onStrike({ dmg: K.dmg, from: d, o: d.o, crash: true }); gone(d); return; }
  const side = d.dive ? 0 : d.vy * d.dist, tilt = (x, y, k) => x + (y - x) * Math.min(1, q * k); d.bank = tilt(d.bank, Math.max(-.5, Math.min(.5, side * (K.boss ? .04 : .13))), 6); d.nose = tilt(d.nose, d.dive ? 0 : Math.max(-.3, Math.min(.34, -d.vd * .1)), 5); d.o.lookAt(d.kind === 'striker' && !d.dive && d.wind <= 0 ? tmp.set(-p.x * .2 + side * 5 * Math.cos(d.yaw), p.y * .7, -p.z * .2 + side * 5 * Math.sin(d.yaw)) : Z);
  u.body.rotation.set(d.nose + (d.stun ? Math.sin(d.t * 21) * .12 : 0), 0, d.bank + (d.dive ? d.dive * 9 : 0) + (d.stun ? Math.sin(d.t * 27) * .14 : 0) + (hurt > .6 ? Math.sin(d.t * 7) * .06 : 0));
  const far = level > 0 && d.dist > 8; u.rotors.forEach((r, i) => { r.children[0].visible = !far; r.rotateY((i % 2 ? 1 : -1) * q * (d.stun ? 9 : 47)); }); if (u.gun) u.gun.rotation.z += q * (d.burst || d.wind > 0 ? 30 : 3);
  d.orbs.forEach(b => { b.a += q * 1.3; tmp.set(Math.cos(b.a) * 2.9, Math.sin(b.a) * 1.55 + .1, 1.1).applyQuaternion(d.o.quaternion).add(p); b.o.position.copy(tmp); b.o.lookAt(Z); });
  if (hurt > .45 && (d.smoke -= q) <= 0) { d.smoke = hurt > .75 ? .07 : .15; puff(p.clone().add(tmp.set(rand(-.1, .1), .1, -.1)), hurt > .75 ? '#26241f' : '#77736c', K.r * 1.3, 1, new V(-d.vy * .3, .9, 0)); if (hurt > .75 && Math.random() > .5) spark(p, 1); }
  if (live && !d.stun && !d.power && !d.dive && d.dist < 13.5) {
    if (d.burst > 0) { if ((d.gap -= q) <= 0) { d.gap = d.kind === 'stomper' ? .34 : .11; d.burst--; fire(d, d.burst); } }
    else if (d.wind > 0) { if ((d.wind -= q) <= 0) { if (d.kind === 'striker') d.dive = .01; else d.burst = K.burst + (d.mk > 2 && K.burst > 1 ? 1 : 0) + (d.kind === 'boss' && !d.orbs.length ? 2 : 0); d.next = K.fire * rand(.8, 1.3) / hot; } }
    else if ((d.next -= q) <= 0) d.wind = d.kind === 'striker' ? .9 : d.kind === 'guardian' ? .95 : .65;
  }
  if (d.kind === 'carrier' && live && !d.stun && d.dist < 13.5) { d.bay -= q; if (d.bay < 0 && !d.out) { d.out = 2 + (d.mk > 2 ? 1 : 0); d.lift = .9; } if (d.out && (d.lift -= q) <= 0) { d.lift = .8; d.out--; if (drones.length < 8) { const m = spawn(d.mk > 1 && Math.random() > .5 ? 'striker' : 'scout', d.wave, d.yaw + rand(-.02, .02), Math.max(1, d.mk - 1)); m.dist = d.dist - 1; m.pitch = d.pitch; m.vd = -2.5; m.base = d.yaw + rand(-.7, .7); m.think = .1; } if (!d.out) d.bay = 6.5; } }
  const act = d.kind === 'carrier' ? d.bay < 0 || (d.bay > 4.4 && d.bay < 6.5) : d.wind > 0 || d.burst > 0; if (u.shield) { d.open += ((act || d.stun ? 1 : 0) - d.open) * Math.min(1, q * (act ? 7 : 3)); u.shield.rotation.x = -d.open * 1.45; }
  if (d.kind === 'phantom') { d.seen += ((act || d.flash || d.stun || d.dist > 13.5 ? 1 : .07) - d.seen) * Math.min(1, q * (act || d.flash ? 9 : 1.6)); u.own.forEach(m => { if (m.transparent && !m.isSpriteMaterial) m.opacity = d.seen; }); }
  const blink = act ? .55 + .45 * Math.sin(d.t * 38) : 1; u.eye.color.set(d.flash ? '#ffffff' : d.stun ? '#3c4248' : act ? '#fff0a0' : u.colour); u.halo.material.opacity = d.stun ? 0 : (act ? 1 : .5) * blink * Math.min(1, d.seen * 1.2); u.halo.scale.setScalar((act ? 1.9 : 1) * K.r * .55);
  if (u.cell) u.cell[1].opacity = .4 + .2 * Math.sin(d.t * 5);
}
const boltM = { core: glow('#fff6d8'), trail: new T.MeshBasicMaterial({ color: '#ff6a2a', transparent: true, opacity: .8, blending: T.AdditiveBlending, depthWrite: false }), halo: null }, tail = (() => { const g = new T.ConeGeometry(1, 1, 10, 1, true); g.rotateX(-Math.PI / 2); return g; })();
function fire(d, i) {
  const z = d.o.userData.muzzles, m = z[i % z.length].clone(), rkt = d.kind === 'stomper' || (d.kind === 'boss' && i % 3 === 2) || (d.kind === 'carrier' && d.mk > 1), o = rkt ? Dr.rocket() : new T.Group(); d.o.userData.body.updateWorldMatrix(true, false); m.applyMatrix4(d.o.userData.body.matrixWorld); boltM.halo ||= new T.SpriteMaterial({ map: Dr.haloTex(), color: '#ff7a30', blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .7 });
  if (!rkt) { add(o, G.ball, boltM.core, [.028, .028, .12]); add(o, tail, boltM.trail, [.034, .034, 1], [0, 0, -.5], [0, Math.PI, 0]); } const h = new T.Sprite(boltM.halo); h.scale.setScalar(rkt ? .5 : .3); if (rkt) h.position.z = -.22; o.add(h);
  puff(m, '#ffb45a', rkt ? .7 : .34, .09, new V(), true); if (rkt) puff(m, '#b9b5ae', .6, .6, new V(0, .2, 0));
  o.position.copy(m); field.add(o); const at = new V(rand(-.18, .18), rand(-.14, .14), 0).applyQuaternion(q2.copy(camera.quaternion)); o.lookAt(at); bolts.push({ o, v: at.sub(m).normalize().multiplyScalar((rkt ? 3.6 : 6.4) + d.wave * .1), dmg: KINDS[d.kind].dmg * (rkt && d.kind === 'boss' ? 2 : 1), from: d, rocket: rkt, trail: 0 });
  shots.push({ rkt, x: pan(m) });
}
/* A friendly drone keeps its place beside the player's view and shoots at whatever is nearest */
function escort(a, dt, live, onAlly) {
  a.t += dt; a.left -= dt; a.next -= dt; const u = a.o.userData, leave = a.left < 0, t = tmp.set(a.side * (camera.aspect > 1 ? 1.15 : .62), (a.mate ? .66 : .52) + Math.sin(a.t * 1.7) * .05, -2.6).applyQuaternion(camera.quaternion).clone(); if (leave) t.set(a.side * 6, 7, -9);
  a.v.addScaledVector(t.sub(a.o.position), dt * (leave ? 2 : 16)).multiplyScalar(Math.exp(-dt * 5)); a.o.position.addScaledVector(a.v, dt); if (a.left < -2.5) { drop(allies, a); Dr.dispose(a.o); return; } if (a.mate) a.o.userData.halo.scale.lerp(tmp.set(.4, .4, 1), Math.min(1, dt * 4));
  let foe = null; if (!leave) for (const d of drones) if (!d.dead && !d.power && !d.orbs.length && d.dist < 15 && (!foe || d.dist < foe.dist)) foe = d; const look = foe ? foe.o.position : tmp.set(0, 0, -20).applyQuaternion(camera.quaternion); a.aim.lerp(look, Math.min(1, dt * 6)); a.o.lookAt(a.aim);
  u.body.rotation.set(.08 + (leave ? -.3 : 0), 0, Math.max(-.4, Math.min(.4, -a.v.dot(tmp.set(1, 0, 0).applyQuaternion(camera.quaternion)) * .25))); u.rotors.forEach((r, i) => r.rotateY((i % 2 ? 1 : -1) * dt * 47)); a.o.scale.setScalar(.62);
  if (live && foe && a.next <= 0) { a.next = a.mate ? a.rest : .2 + (++a.ring % 4 ? 0 : .55); const m = u.muzzles[0].clone(); u.body.updateWorldMatrix(true, false); m.applyMatrix4(u.body.matrixWorld); const hit = foe.o.position.clone().add(new V(rand(-.2, .2), rand(-.15, .15), 0)); tracer(m, hit, '#8fd0ff', .008, .06); puff(m, '#bfe2ff', .2, .06, new V(), true); spark(hit, 3); const open = (foe.kind !== 'guardian' && foe.kind !== 'carrier') || foe.open > .5; onAlly?.({ x: pan(m), kill: harm(foe, 7 * a.power * (a.bond || 1) * (open ? 1 : .4)) ? foe : null }); }
}
function tracer(a, b, col, w, life) { const l = a.distanceTo(b), o = new T.Group(); add(o, G.cyl, new T.MeshBasicMaterial({ color: col, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), [w, l, w]); o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize()); field.add(o); fx.push({ o, life, t: life, beam: true }); }
/* What the sound needs: shots fired since the last look, and the nearest rotors. pan: -1 left .. 1 right of the player's view */
const shots = [], right = new V(), pan = p => Math.max(-1, Math.min(1, right.set(1, 0, 0).applyQuaternion(camera.quaternion).dot(p) / Math.max(.5, p.length())));
export function sounds() { const s = shots.splice(0), hum = [...drones.map(d => ({ id: d, x: pan(d.o.position), d: d.dist, k: d.kind, dive: !!d.dive, v: d.vd, off: d.stun > 0 })), ...allies.map(a => ({ id: a, x: pan(a.o.position), d: 5, k: 'scout', v: 0 }))].sort((a, b) => a.d - b.d); return { shots: s, hum: hum.slice(0, 4) }; }
// Where threats are when they are off screen: angle for the edge arrows (0 = up, clockwise).
export function threats() {
  return drones.map(d => { tmp.copy(d.o.position).applyMatrix4(camera.matrixWorldInverse); const p = tmp.clone(); const n = p.clone().applyMatrix4(camera.projectionMatrix); const vis = p.z < 0 && Math.abs(n.x) < .92 && Math.abs(n.y) < .92; return vis || d.dead ? null : { a: Math.atan2(p.x, p.y), hot: d.wind > 0 || !!d.dive, power: d.power && Dr.POWERS[d.power] }; }).filter(Boolean);
}
/* A program that nothing uses is thrown away and built again at the next explosion, which stalls a phone. So each one is kept. */
let kept = 0; const keep = () => { const l = renderer.info.programs; if (l.length > kept) { for (const p of l) if (!p.kept) { p.kept = true; p.usedTimes++; } kept = l.length; } };
export const render = () => { if (hide) hide.bake(renderer); if (bodyFx) bodyFx.bake(renderer); renderer.render(scene, camera); keep(); };
/** One more kind of drone, shape, paint and shaders, ready on the graphics chip. false: all done */
export function prebuild() { const g = Dr.next(); if (!g) return false; g.traverse(o => { const m = o.material; if (m) for (const k of ['map', 'bumpMap', 'roughnessMap']) if (m[k]) renderer.initTexture(m[k]); }); renderer.compile(g, camera, scene); keep(); Dr.dispose(g); return true; }
/** Build every drone's shaders before the fight, not in it */
let warmed = false; export function warmup() { if (warmed) return; warmed = true; const g = new T.Group(); for (const k of ['scout', 'phantom', 'guardian', 'carrier']) g.add(Dr.build(k, 2)); const w = Dr.build('scout', 1); Dr.scorch(w); g.add(w, Dr.emitter()); puff(Z, '#fff', .01, .01, new V()); puff(Z, '#fff', .01, .01, new V(), true); renderer.compile(g, camera, scene); renderer.compile(scene, camera); keep(); g.children.forEach(o => Dr.dispose(o)); }

/* Aiming: phone sensors, or drag when there are none */
const zee = new V(0, 0, 1), e = new T.Euler(), q0 = new T.Quaternion(), q1 = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), qy = new T.Quaternion(), qs = new T.Quaternion();
export const look = { yaw: 0, pitch: .06, sensor: false, base: null };
/* The sensors are faster than the camera picture. The 3D layer uses the pose from the moment the shown picture was taken, so both turn together. */
const poses = []; let late = 45;
export const setLag = ms => { late += (Math.max(0, Math.min(130, ms)) - late) * .08; };
export function orient(alpha, beta, gamma, screen, at = performance.now()) {
  e.set(beta * D, alpha * D, -gamma * D, 'YXZ'); qs.setFromEuler(e).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screen * D));
  if (look.base === null) { const f = new V(0, 0, -1).applyQuaternion(qs); look.base = Math.atan2(-f.x, -f.z); poses.length = 0; }
  const p = poses.length > 24 ? poses.shift() : { q: new T.Quaternion(), t: 0 }; p.q.copy(qy.setFromAxisAngle(new V(0, 1, 0), -look.base)).multiply(qs); p.t = at; poses.push(p); if (!look.sensor) { look.sensor = true; camera.quaternion.copy(p.q); }
}
/** Call once a frame, before anything aims */
export function pose() {
  if (!look.sensor || !poses.length) return; const t = performance.now() - late; let i = poses.length - 1; while (i > 0 && poses[i].t > t) i--; const a = poses[i], b = poses[i + 1];
  if (b && b.t > a.t && t > a.t) camera.quaternion.slerpQuaternions(a.q, b.q, Math.min(1, (t - a.t) / (b.t - a.t))); else camera.quaternion.copy(a.q); camera.updateMatrixWorld();
}
export function drag(dx, dy) { if (look.sensor) return; const k = .0042 / zoom; look.yaw += dx * k; look.pitch = Math.max(-1.1, Math.min(1.2, look.pitch + dy * k)); applyDrag(); }
export function applyDrag() { if (!look.sensor) { e.set(look.pitch, look.yaw, 0, 'YXZ'); camera.quaternion.setFromEuler(e); } }
// Bearing and distance of every drone, for the radar.
export const blips = () => { const f = aim(), y = Math.atan2(f.x, -f.z); return drones.map(d => ({ a: d.yaw - y, d: d.dist, big: !!KINDS[d.kind].boss || d.kind === 'stomper', power: d.power && Dr.POWERS[d.power], ghost: d.kind === 'phantom' && d.seen < .4 })); };
/** Where the player looks, as a compass angle in the drones' space */
export const heading = () => { const f = aim(); return Math.atan2(f.x, -f.z); };
export const onTarget = s => { aim(); return drones.some(d => off(d.o.position, KINDS[d.kind].r) < s * .3 * D); };
export const vmRef = () => vm;
// Impact shake moves the camera picture and the 3D layer together, so virtual objects stay locked to the real scene.
let trauma = 0; export const shake = v => trauma = Math.min(1, trauma + v);
export function shakeStep(dt, els) { if (trauma <= 0) return; trauma = Math.max(0, trauma - dt * 2.4); const k = trauma * trauma, a = performance.now() / 1000, x = Math.sin(a * 71) * k * 15, y = Math.sin(a * 93 + 1) * k * 13; els.forEach(e => { e.style.translate = trauma ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''; }); }
// Keeps the game smooth: every half second it looks at the real frame rate and lowers the quality, by two steps when it is far off.
export function adapt(dt) {
  if (dt > .4) return; win.push(dt); if (win.length < (level ? 40 : 24)) return; fps = win.length / win.reduce((a, b) => a + b, 0); win = []; if (locked) { if (mode === 'high' || performance.now() < until) return; locked = false; tried.clear(); }             // a phone gets warm: what was fast enough at the start may not be after ten minutes, so it is asked again now and then
  if (before) { if (fps < before * 1.08 && fps > 26) { locked = true; rest = Math.min(3e5, rest * 2); until = performance.now() + rest; setLevel(level - 1); before = 0; return; } before = 0; }                 // it did not help: the phone itself caps the rate, so take the better picture back
  if (level < 4 && fps < 45) { good = 0; before = fps; tried.add(level); setLevel(Math.min(4, level + (fps < 26 ? 2 : 1))); return; }
  good = fps > 56 ? good + 1 : 0; if (good > 12 && level > (mode === 'smooth' ? 3 : 0) && !tried.has(level - 1)) { good = 0; setLevel(level - 1); }          // ten smooth seconds: take a sharper picture, but never one that was too much before
}
export const quality = () => level;
/** One line for a screenshot when something is slow */
export const report = () => { let g = ''; try { const c = renderer.getContext(), x = c.getExtension('WEBGL_debug_renderer_info'); g = String(c.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : c.RENDERER)).replace(/ANGLE \(|\)$/g, '').slice(0, 40); } catch { } const n = poses.length, hz = n > 2 ? Math.round((n - 1) * 1000 / Math.max(1, poses[n - 1].t - poses[0].t)) : 0; return `FPS ${Math.round(fps)} · Q${level} · CAM ${lens.w}×${lens.h} · GYRO ${hz} · LAG ${Math.round(late)} · ${g}`; };
export const setRecoil = v => { if (vm) vm.recoil = v; };              // 1 = stock weapon, lower = steadier
