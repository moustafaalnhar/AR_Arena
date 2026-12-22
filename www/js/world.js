// 3D layer drawn over the live camera: drones, shots, effects and the weapon in your hands. The real world is always the scene.
import * as T from '../lib/three.module.min.js';
import { gun, tickSkins } from './guns.js'; import { ViewModel } from './viewmodel.js'; import { ATLAS } from './hands.js'; import { SIZE, release, skinId } from '../lib/skins.js'; import { BodyHighlights, Occluders } from '../lib/body.js'; import { Tower, solvePose, MARKER } from './tower.js';
const V = T.Vector3, rand = (a, b) => a + Math.random() * (b - a), D = Math.PI / 180;
export const scene = new T.Scene(), camera = new T.PerspectiveCamera(62, 1, .03, 200);
export let renderer;
const field = new T.Group(), rig = new T.Group(); scene.add(field, camera); camera.add(rig);
const hemi = new T.HemisphereLight('#dfe9f5', '#8d7a66', 1.6), sun = new T.DirectionalLight('#fff0d8', 2.9); sun.position.set(3, 8, 4); scene.add(hemi, sun, sun.target); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -.55, right: .55, top: .55, bottom: -.55, near: .1, far: 3 }); sun.shadow.bias = -.0003; sun.shadow.normalBias = .0016; const sunDir = new V(-.42, .86, .5).normalize();
const flashLight = new T.PointLight('#ffb45a', 0, 4); camera.add(flashLight);        // always in the scene, so no shader is rebuilt when it fires; in the menu it is the rim light
const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .5, metalness: .55, ...o });
const glow = c => new T.MeshBasicMaterial({ color: c });
const M = { hull: mat('#565b52'), dark: mat('#23272a'), steel: mat('#70767a', { roughness: .32, metalness: .9 }), hole: mat('#070808', { roughness: 1, metalness: 0 }), blade: new T.MeshStandardMaterial({ color: '#0c0d0e', transparent: true, opacity: .42, side: T.DoubleSide, roughness: .6 }), lens: mat('#1a2c3a', { roughness: .08, metalness: 1 }), stripe: mat('#c9502a', { metalness: .1 }) };
const G = { ball: new T.SphereGeometry(1, 28, 18), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 28), ring: new T.TorusGeometry(1, .09, 10, 40), cone: new T.ConeGeometry(1, 1, 20), disc: new T.CircleGeometry(1, 28) };
const add = (p, g, m, s, at = [0, 0, 0], r) => { const o = new T.Mesh(g, m); o.scale.set(...(Array.isArray(s) ? s : [s, s, s])); o.position.set(...at); if (r) o.rotation.set(...r); p.add(o); return o; };
const hull = (p, pts, w, m, at = [0, 0, 0], bevel = .03) => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const e = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 }); e.translate(0, 0, -w / 2); e.rotateY(-Math.PI / 2); return add(p, e, m, 1, at); };

export function initRenderer(canvas) {
  if (navigator.deviceMemory <= 3) { ATLAS.size = 512; SIZE.n = 256; sun.shadow.mapSize.set(512, 512); }             // small phones get smaller textures
  renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  {                                                                  // soft studio reflections, so metal looks like metal
    const e = new T.Scene(), put = (c, x, y, z, w, h, k) => { const o = new T.Mesh(G.box, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); o.position.set(x, y, z); o.scale.set(w, h, .2); o.lookAt(0, 0, 0); e.add(o); }; e.background = new T.Color('#565b60'); put('#ffffff', 0, 6, 0, 7, 7, 3.2); put('#ffe2bd', 6, 2, 2, 4, 6, 2.4); put('#bcd3e6', -6, 1, 1, 4, 6, 1.8); put('#fff4e6', -1.5, 2.2, 6, 5, 2.2, 1.7); put('#dbe6ee', 1, 1.5, -6, 8, 1.6, 1.3); put('#4a443c', 0, -5, 0, 12, 12, 1);
    const g = new T.PMREMGenerator(renderer); scene.environment = g.fromScene(e, .03).texture; scene.environmentIntensity = .75; g.dispose();
  }
  resize(); addEventListener('resize', resize);
}
export function resize() { const w = innerWidth + 28, h = innerHeight + 28; renderer.setSize(w, h, false); camera.aspect = w / h; setZoom(zoom); }
let zoom = 1; export function setZoom(z) { zoom = z; const base = innerWidth > innerHeight ? 46 : 62; camera.fov = 2 * Math.atan(Math.tan(base * D / 2) / z) / D; camera.updateProjectionMatrix(); }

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
const flash = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); for (let i = 0; i < 9; i++) { x.rotate(.698 + (i % 2) * .1); const g = x.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, '#fffbe0'); g.addColorStop(.4, '#ffc04acc'); g.addColorStop(1, '#ff6a0000'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -9); x.lineTo(34 + (i % 3) * 13, 0); x.lineTo(0, 9); x.fill(); } const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, '#fff'); g.addColorStop(.5, '#ffd98acc'); g.addColorStop(1, '#ff900000'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const o = new T.Sprite(new T.SpriteMaterial({ map: t, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); o.visible = false; return o; })(); rig.add(flash); let flashT = 0;
export function equip(id, camo, quick) { cfg = { id, camo }; hand.clear(); vm = new ViewModel(id, camo); hand.add(vm.g); swapT = quick ? 0 : 1; }
export const setAds = v => adsOn = v, startReload = (ms, need) => vm.reload(ms / 1000, need), reloadPose = () => !!vm.rel;
export const showBlaster = v => rig.visible = v;
const muzzlePos = () => vm.u.muzzle.getWorldPosition(new V());
let hideG = false; export const hideGun = v => hideG = v;
const Z4 = [0, 0, 0, 0], HIP = { rifle: [.098, -.15, -.33], smg: [.095, -.146, -.35], shotgun: [.1, -.15, -.33], sniper: [.1, -.165, -.33], lmg: [.106, -.162, -.34], pistol: [.055, -.14, -.42] }, ADSZ = { rifle: -.3, smg: -.31, shotgun: -.3, sniper: -.3, lmg: -.3, pistol: -.42 };
const WIDE = { rifle: [.054, .036, -.17, .12, .18, -.025], smg: [.054, .036, -.17, .12, .18, -.025], shotgun: [.054, .038, -.17, .14, .18, -.02], sniper: [.044, .038, -.16, .12, .16, -.035], lmg: [.044, .036, -.16, .12, .16, -.03], pistol: [.01, .03, -.1, .02, .08, 0] };       // landscape [x, y, z, roll, yaw, pitch] on top of HIP: turned so the stock leaves on the right and the trigger hand and its forearm are in view
let downOn = false, low = 0; /** The player is out: weapon lowered, hands relaxed, no aiming; false raises it again */
export function setDown(v) { v = !!v; if (v === downOn) return; downOn = v; if (v && vm?.rel) { vm.rel = null; vm.rest(); } }
function handStep(dt) {
  if (!vm) return; const u = vm.u, k = vm.step(dt); low += ((downOn ? 1 : 0) - low) * (1 - Math.exp(-dt * (downOn ? 5 : 7))); vm.slack = low; ads += ((adsOn && !vm.rel && !downOn ? 1 : 0) - ads) * Math.min(1, dt * 13); swapT = Math.max(0, swapT - dt * 2.6); sway += dt;
  const dq = prev.clone().invert().multiply(camera.quaternion); prev.copy(camera.quaternion); lag.x += (Math.max(-.06, Math.min(.06, dq.y * 1.3)) - lag.x) * Math.min(1, dt * 8); lag.y += (Math.max(-.06, Math.min(.06, dq.x * 1.3)) - lag.y) * Math.min(1, dt * 8);
  const wide = camera.aspect > 1, h = HIP[cfg.id], m = (a, b) => a + (b - a) * ads, calm = 1 - ads * .9, rc = 1 - ads * .7, wd = wide ? WIDE[cfg.id] : Z4, narrow = Math.min(1, camera.aspect * .5 + .6), br = Math.sin(sway * 1.5), e = swapT * swapT * (3 - 2 * swapT), dn = low * low * (3 - 2 * low), bh = Math.sin(sway * .9) * dn, two = cfg.id === 'pistol' ? .6 : 1;
  hand.position.set(m(h[0] * narrow + wd[0], 0) + lag.x * calm + k.x * calm + Math.cos(sway * .75) * .0012 * calm, m(h[1] + wd[1], -u.sight) + br * .0019 * calm - lag.y * calm + k.y * rc - e * .24 - dn * (wide ? .075 : .05) * two + bh * .004, m(h[2] + wd[2], ADSZ[cfg.id]) + k.z * (1 - ads * .35) + e * .05);
  hand.rotation.set(m(wd[5] || 0, 0) + k.rx * rc + br * .003 * calm - lag.y * .5 * calm - e * .75 - dn * .5 * two + bh * .012, m(.055 + (wd[4] || 0), 0) + k.ry + lag.x * .8 * calm + e * .35 + dn * .3, m(-wd[3], 0) + k.rz * rc + lag.x * 1.4 * calm - e * .25 - dn * .16);
  hand.updateMatrix(); vm.arms(hand.matrix); hand.visible = !hideG; flashT -= dt; flash.visible = flashT > 0 && !hideG; if (flashT > 0) flashLight.color.set('#ffb45a'); flashLight.intensity = flashT > 0 ? 3 : 0;
  const c = aim().clone().multiplyScalar(.36).add(camera.position); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 1.4);
}
let rt = null; const thumbs = {};
export function thumb(id, camo) {                                        // side-view picture for the menus and the ammo card, in the same light as the game
  const key = id + camo; if (thumbs[key]) return thumbs[key]; const W = 460, H = 190; rt ||= new T.WebGLRenderTarget(W, H, { samples: 4, type: T.UnsignedByteType });
  const s = new T.Scene(), g = gun(id, camo); g.rotation.y = -Math.PI / 2; s.environment = scene.environment; s.environmentIntensity = 1.5; const d = new T.DirectionalLight('#fff', 5); d.position.set(-.5, 1, 1.5); s.add(g, d, new T.HemisphereLight('#fff', '#999', 2.4));
  const b = new T.Box3().setFromObject(g), c = b.getCenter(new V()), z = b.getSize(new V()), k = Math.max(z.x / W, z.y / H) * 1.06, cam = new T.OrthographicCamera(-W / 2 * k, W / 2 * k, H / 2 * k, -H / 2 * k, .1, 10); cam.position.set(c.x, c.y, 3); s.updateMatrixWorld(true);
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = ((H - 1 - j) * W + i) * 4, q = (j * W + i) * 4, al = px[o + 3]; for (let n = 0; n < 3; n++) { const v = px[o + n] / (al || 1) * 1.35; im.data[q + n] = al ? 255 * Math.min(1, v / (1 + v * .42)) ** .4545 : 0; } im.data[q + 3] = al; } x.putImageData(im, 0, 0); { const k = skinId(camo); if (k !== skinId(cfg.camo) && k !== stand.children[0]?.userData.skin) release(k); } return thumbs[key] = cv.toDataURL();
}
/* Weapon on display in the menu */
const stand = new T.Group(); stand.visible = false; camera.add(stand); let turn = 0, came = 0;
export function display(id, camo) { stand.clear(); const g = gun(id, camo), b = new T.Box3().setFromObject(g), c = b.getCenter(new V()), z = b.getSize(new V()); g.position.copy(c).negate(); const w = new T.Group(); w.add(g); Object.assign(w.userData, { len: z.z, tall: z.y, skin: skinId(camo) }); stand.add(w); came = 0; }
export const showDisplay = v => { if (v && !stand.visible) came = 0; stand.visible = v; if (!v) flashLight.intensity = 0; scene.environmentIntensity = v ? 1.4 : .75; };
// A slow show of both sides: it rests in three-quarter view, sweeps past the muzzle, and lingers on the detail. A new weapon swings in.
function standStep(dt) {
  if (!stand.visible || !stand.children[0]) return; const c = aim().clone().multiplyScalar(1.2).add(camera.position); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 1.6); turn += dt; came = Math.min(1, came + dt * 1.7);
  const w = stand.children[0], wide = camera.aspect > 1, half = Math.tan(camera.fov * D / 2) * 1.2, hw = half * camera.aspect, q = 1 - (1 - came) ** 3, a = Math.sin(turn * .42), sweep = Math.sign(a) * Math.abs(a) ** .7; w.rotation.set(.05 + Math.sin(turn * .31) * .035, Math.PI / 2 - .12 + sweep * .44 + (1 - q) * 1.1, 0, 'XYZ');
  const fit = Math.min(hw * 2 * (wide ? .31 : .84) / w.userData.len, half * 2 * (wide ? .4 : .24) / w.userData.tall); stand.scale.setScalar(fit * (.9 + .1 * q)); stand.position.set(wide ? -hw * .57 : 0, (wide ? .02 : half * .4) + Math.sin(turn * .9) * .004 - (1 - q) * .05, -1.2);
  flashLight.position.set(stand.position.x + .5, stand.position.y + .42, -1.75); flashLight.color.set('#cfe4ff'); flashLight.intensity = 5;                    // cool light from behind draws the outline
}

/* Drones */
export const KINDS = {
  scout:   { hp: 24,  r: .42, spd: 1.25, fire: 3.4, dmg: 8,  pts: 100 },
  gunner:  { hp: 60,  r: .6,  spd: .75,  fire: 2.5, dmg: 12, pts: 200 },
  stomper: { hp: 150, r: .95, spd: .4,   fire: 3.6, dmg: 24, pts: 400 },
  boss:    { hp: 620, r: 1.7, spd: .3,   fire: 1.9, dmg: 9, pts: 2000 },
};
function rotor(g, x, y, z, r, tilt = 0) { const o = new T.Group(); o.position.set(x, y, z); o.rotation.z = tilt; add(o, G.ring, M.dark, [r, r, r * 1.2], [0, 0, 0], [Math.PI / 2, 0, 0]); add(o, G.cyl, M.steel, [r * .16, r * .34, r * .16]); add(o, G.box, M.dark, [r * 1.9, r * .05, r * .06], [0, -r * .06, 0]); const b = new T.Group(); b.position.y = r * .1; for (let i = 0; i < 3; i++) { const q = new T.Group(); q.rotation.y = i * 2.094; add(q, G.box, M.dark, [r * .86, r * .02, r * .13], [r * .46, 0, 0], [.25, 0, 0]); b.add(q); } add(b, G.disc, M.blade, r * .93, [0, 0, 0], [-Math.PI / 2, 0, 0]); o.add(b); g.add(o); (g.userData.rotors ||= []).push(b); }
const arm = (g, x, z, t) => { const l = Math.hypot(x, z); add(g, G.box, M.dark, [t, t * .7, l], [x / 2, 0, z / 2], [0, Math.atan2(x, z), 0]); };
const halo = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#ffffff'); q.addColorStop(.25, '#ffffff70'); q.addColorStop(1, '#ffffff00'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
function sensor(g, eye, r, y, z) { const h = new T.Sprite(new T.SpriteMaterial({ map: halo, color: '#ff3a22', blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: .75 })); h.scale.setScalar(r * 5); h.position.set(0, y, z + r * 1.7); g.add(h); add(g, G.cyl, M.dark, [r * 1.5, r * .5, r * 1.5], [0, y + r * 1.25, z]); add(g, G.ball, M.steel, r * 1.25, [0, y, z]); add(g, G.cyl, M.hole, [r * .8, r * .6, r * .8], [0, y, z + r * .98], [Math.PI / 2, 0, 0]); add(g, G.ball, eye, r * .58, [0, y, z + r * 1.05]); }
function barrel(g, x, y, z, r, l) { add(g, G.cyl, M.steel, [r, l, r], [x, y, z + l / 2], [Math.PI / 2, 0, 0]); add(g, G.cyl, M.dark, [r * 1.5, l * .22, r * 1.5], [x, y, z + l * .95], [Math.PI / 2, 0, 0]); add(g, G.cyl, M.hole, [r * .8, .01, r * .8], [x, y, z + l * 1.064], [Math.PI / 2, 0, 0]); }
function model(kind) {                                                // nose points at +z, toward the player
  const g = new T.Group(), eye = glow('#ff2a1a'), k = KINDS[kind].r; g.userData.eye = eye;
  if (kind === 'scout') { hull(g, [[-.24, -.03], [-.12, -.07], [.16, -.06], [.26, 0], [.14, .07], [-.18, .08]], .13, M.hull); add(g, G.box, M.dark, [.1, .03, .2], [0, .11, -.02]); add(g, G.box, M.stripe, [.172, .02, .05], [0, .03, -.12]); for (const x of [-1, 1]) for (const z of [-1, 1]) { arm(g, x * .33, z * .27, .045); rotor(g, x * .33, .05, z * .27, .19); add(g, G.cyl, M.dark, [.008, .16, .008], [x * .12, -.13, z * .1], [0, 0, x * .3]); } sensor(g, eye, .055, -.1, .16); add(g, G.cyl, M.dark, [.004, .2, .004], [.05, .2, -.15]); }
  if (kind === 'gunner') { hull(g, [[-.44, .02], [-.3, -.13], [.24, -.13], [.46, -.02], [.3, .12], [-.1, .19], [-.4, .13]], .24, M.hull, [0, 0, 0], .04); add(g, G.box, M.dark, [.2, .06, .3], [0, .2, -.08]); for (const x of [-1, 1]) { add(g, G.box, M.stripe, [.01, .05, .12], [x * .165, .02, -.18]); for (const z of [-1, 1]) { arm(g, x * .56, z * .4, .07); rotor(g, x * .56, .07, z * .4, .29); } barrel(g, x * .21, -.13, .12, .028, .5); add(g, G.box, M.dark, [.1, .11, .3], [x * .21, -.13, .05]); } sensor(g, eye, .075, -.2, .3); }
  if (kind === 'stomper') { hull(g, [[-.75, -.05], [-.6, -.27], [.5, -.27], [.8, -.08], [.72, .1], [.3, .3], [-.5, .34], [-.72, .2]], .62, M.hull, [0, 0, 0], .06); for (const x of [-1, 1]) { hull(g, [[-.42, -.18], [.44, -.18], [.58, 0], [.4, .2], [-.4, .2]], .07, M.dark, [x * .42, 0, .02]); add(g, G.box, M.stripe, [.02, .07, .22], [x * .49, .06, -.2]); for (const z of [-.6, .0, .6]) { arm(g, x * .84, z, .1); rotor(g, x * .84, .1, z, .29); } } add(g, G.cyl, M.dark, [.27, .16, .27], [0, .42, 0]); add(g, G.box, M.hull, [.34, .17, .4], [0, .53, .02]); barrel(g, 0, .53, .2, .062, .78); sensor(g, eye, .1, -.36, .5); for (let i = 0; i < 4; i++) add(g, G.box, M.hole, [.36, .02, .04], [0, .405, -.32 - i * .07]); }
  if (kind === 'boss') { hull(g, [[-1.9, .24], [-1.75, -.02], [-.9, -.42], [.7, -.48], [1.5, -.22], [1.7, 0], [1.3, .26], [.6, .52], [-.6, .56], [-1.2, .34]], .74, M.hull, [0, 0, 0], .1); hull(g, [[.5, .3], [1.32, .22], [1.1, .4], [.62, .56]], .6, M.lens, [0, .03, 0], .05); for (const x of [-1, 1]) { hull(g, [[-.5, -.05], [.4, -.05], [.3, .08], [-.4, .08]], 1.0, M.dark, [x * .9, .1, -.1]); rotor(g, x * 1.55, .2, -.05, .74, -x * .16); add(g, G.cyl, M.hull, [.25, .56, .25], [x * .74, -.34, .3], [Math.PI / 2, 0, 0]); for (let i = 0; i < 6; i++) add(g, G.cyl, M.hole, [.055, .02, .055], [x * .74 + Math.cos(i * 1.047) * .14, -.34 + Math.sin(i * 1.047) * .14, .585], [Math.PI / 2, 0, 0]); add(g, G.box, M.stripe, [.02, .12, .5], [x * .48, .1, -.75]); hull(g, [[-1.95, .2], [-1.55, .2], [-1.7, .8], [-1.95, .84]], .04, M.dark, [x * .34, 0, 0]); } barrel(g, -.1, -.62, .7, .05, .9); barrel(g, .1, -.62, .7, .05, .9); add(g, G.ball, M.dark, [.24, .2, .3], [0, -.58, .7]); sensor(g, eye, .15, -.32, 1.36); }
  return g;
}
export const drones = [], bolts = []; const fx = [];
const polar = (yaw, pitch, d) => new V(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, -Math.cos(yaw) * Math.cos(pitch) * d);
export function spawn(kind, wave, yaw) {
  const K = KINDS[kind], o = model(kind), hp = K.hp * (1 + wave * .05);
  const d = { kind, o, hp, max: hp, yaw, base: yaw, pitch: kind === 'stomper' ? -.06 : rand(.02, .34), dist: kind === 'boss' ? 16 : rand(12, 16), near: kind === 'boss' ? 9 : rand(5, 8), t: rand(0, 9), next: rand(1.5, K.fire + 1), wind: 0, stun: 0, flash: 0, orbs: [], wave };
  if (kind === 'boss') for (let i = 0; i < 3; i++) { const s = add(o, G.ball, new T.MeshStandardMaterial({ color: '#0d2233', emissive: '#1277d8', emissiveIntensity: .9, metalness: .6, roughness: .3 }), .22); add(s, G.ring, M.steel, 1.35); add(s, G.box, M.dark, [.5, 3.1, .5]); d.orbs.push({ o: s, hp: 60, a: i * 2.09 }); }
  o.scale.setScalar(.01); field.add(o); drones.push(d); return d;
}
export function clearField() { for (const a of [drones, bolts, fx]) { a.forEach(d => d.o.removeFromParent()); a.length = 0; } }

const fwd = new V(), tmp = new V();
export const aim = () => camera.getWorldDirection(fwd);
const off = (p, r) => { const l = p.length(); return p.angleTo(fwd) - Math.atan(r / l); };   // <0 means the crosshair is on it
// Shot from the crosshair. Returns what it struck.
export function shoot(dmg, assist, area = 0) {
  aim(); let best = null, out = [];
  const seen = (ref, type, p, r) => { const o = off(p, r); if (o < assist * D) { const c = { ref, type, o, d: p.length(), p: p.clone() }; out.push(c); if (!best || c.d < best.d) best = c; } };
  bolts.forEach(b => seen(b, 'bolt', b.o.position, .32));
  drones.forEach(d => { if (d.dead) return; d.orbs.forEach(s => seen({ d, s }, 'orb', s.o.getWorldPosition(tmp), .36)); seen(d, 'drone', d.o.position, KINDS[d.kind].r); });
  if (!best) return null;
  const take = area ? [...new Set([best, ...out, ...drones.filter(d => !d.dead && d.o.position.distanceTo(best.p) < area).map(d => ({ ref: d, type: 'drone', p: d.o.position.clone() }))])] : [best];
  const done = new Set(), res = { point: best.p, kills: [], hits: 0, bolts: 0, blocked: false };
  for (const h of take) {
    if (done.has(h.ref)) continue; done.add(h.ref);
    if (h.type === 'bolt') { drop(bolts, h.ref); burst(h.p, '#ffb38a', 6, .5); res.bolts++; }
    else if (h.type === 'orb') { h.ref.s.hp -= dmg; res.hits++; burst(h.p, '#7cc8ff', 5, .6); if (h.ref.s.hp <= 0) { h.ref.s.o.removeFromParent(); h.ref.d.orbs.splice(h.ref.d.orbs.indexOf(h.ref.s), 1); burst(h.p, '#7cc8ff', 18, 1.4); } }
    else if (h.ref.orbs.length) { res.blocked = true; burst(h.p, '#ffffff', 4, .5); }
    else { const crit = area ? 1 : off(h.ref.o.position, KINDS[h.ref.kind].r * .28) < 0 ? 1.5 : 1; h.ref.hp -= dmg * crit; h.ref.flash = .1; res.hits++; res.crit = crit > 1; burst(h.p, '#fff1d6', 4, .5); if (h.ref.hp <= 0) { h.ref.dead = true; res.kills.push(h.ref); explode(h.ref); } }
  }
  return res;
}
const drop = (list, x) => { x.o.removeFromParent(); const i = list.indexOf(x); if (i >= 0) list.splice(i, 1); };
export const stunAll = s => drones.forEach(d => { d.stun = s; d.wind = 0; });
function explode(d) {
  const p = d.o.position.clone(), k = KINDS[d.kind].r;
  fireball(p, k); burst(p, '#ffb050', 18, 3 * k + 1.5); burst(p, '#33302c', 12, 2 * k + 1);
  [...d.o.children].forEach(c => { if (c.isSprite) { c.removeFromParent(); return; } const w = c.getWorldPosition(new V()); c.removeFromParent(); c.position.copy(w); field.add(c); fx.push({ o: c, v: w.clone().sub(p).multiplyScalar(4).add(new V(rand(-1.5, 1.5), rand(1, 4), rand(-1.5, 1.5))), w: rand(-6, 6), life: 1.1, t: 1.1, g: 7, s: c.scale.clone() }); });
  drop(drones, d);
}
const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 30, R = 14 + r() * 18, px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, '#ffffff38'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } return new T.CanvasTexture(c); })();
function puff(p, col, size, life, v, add) { const o = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: col, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, rotation: Math.random() * 6 })); o.position.copy(p); field.add(o); fx.push({ o, v, life, t: life, puff: size }); }
function fireball(p, k) { const j = s => new V(rand(-s, s), rand(-s, s), rand(-s, s)); for (let i = 0; i < 5; i++) puff(p.clone().add(j(k * .4)), '#ff9a3a', k * 3.2, .38, j(k), true); puff(p, '#fff1c8', k * 4, .2, new V(), true); for (let i = 0; i < 6; i++) puff(p.clone().add(j(k * .6)), i % 2 ? '#2f2d2b' : '#57534e', k * 3.4, rand(.9, 1.5), j(k * .7).add(new V(0, .8, 0))); }
export function burst(p, col, n, v) { const m = glow(col); for (let i = 0; i < n; i++) { const o = new T.Mesh(G.box, m), s = rand(.03, .09); o.scale.setScalar(s); o.position.copy(p); field.add(o); fx.push({ o, v: new V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(v * 2.2), w: 4, life: .5, t: .5, g: 2, s: o.scale.clone() }); } }
const caseM = { brass: new T.MeshStandardMaterial({ color: '#c08f3e', roughness: .35, metalness: 1 }), shell: new T.MeshStandardMaterial({ color: '#8f1d16', roughness: .6 }) };
export function shot(to, heavy, rocket, last) {                                // tracer, muzzle flash, smoke and an ejected case
  const a = ads > .85 ? new V(0, -.05, -.5).applyQuaternion(camera.quaternion) : muzzlePos(), b = to || aim().clone().multiplyScalar(40), l = a.distanceTo(b);
  const cut = hide && hide.near < l - .5 ? hide.near : 0, dir = b.clone().sub(a).normalize(), life = rocket ? .3 : .07;                    // cut where a person stands, so only the far part goes behind them
  for (const [p, q] of cut ? [[0, cut], [cut, l]] : [[0, l]]) { const o = new T.Group(); add(o, G.cyl, new T.MeshBasicMaterial({ color: rocket ? '#ff9a4a' : '#ffd79a', transparent: true, blending: T.AdditiveBlending, depthWrite: false }), [rocket ? .05 : .006, q - p, rocket ? .05 : .006]); o.position.copy(a).addScaledVector(dir, (p + q) / 2); o.quaternion.setFromUnitVectors(new V(0, 1, 0), dir); field.add(o); fx.push({ o, life, t: life, beam: true }); }
  vm.trig = 1; vm.fire(heavy, last); hand.updateMatrixWorld(true); const m = rig.worldToLocal(muzzlePos()); flash.position.copy(m); flash.scale.setScalar(heavy ? .34 : .2); flash.material.rotation = Math.random() * 6; flashLight.position.copy(m); flashT = .045; puff(muzzlePos(), '#b9b4ab', .16, .35, aim().clone().multiplyScalar(.6));
  if (!rocket && cfg.id !== 'sniper') { const sg = cfg.id === 'shotgun', c = new T.Mesh(G.cyl, sg ? caseM.shell : caseM.brass); sg ? c.scale.set(.0098, .055, .0098) : c.scale.set(.0048, .036, .0048); c.quaternion.copy(camera.quaternion).multiply(new T.Quaternion(.707, 0, 0, .707)); vm.u.port.getWorldPosition(c.position); field.add(c); fx.push({ o: c, v: new V(rand(.9, 1.5), rand(.7, 1.2), rand(-.1, .3)).applyQuaternion(camera.quaternion), w: rand(12, 20), life: .6, t: .6, g: 6, s: c.scale.clone(), solid: true }); }
}
/* Team battles: highlight on a person, and the siege tower on its marker. Screen pixels in, everything else is worked out here. */
const PAD = 14, ray = (x, y, o) => { const t = Math.tan(camera.fov * D / 2), n = o.set(((x + PAD) / (innerWidth + 2 * PAD) * 2 - 1) * t * camera.aspect, (1 - (y + PAD) / (innerHeight + 2 * PAD) * 2) * t, -1); return n; };   // the canvas is 14 px larger than the screen on every side
const view = { get w() { return innerWidth + 2 * PAD; }, get h() { return innerHeight + 2 * PAD; }, get key() { return look.sensor; }, at(x, y, m, o) { camera.localToWorld(ray(x - PAD, y - PAD, o).multiplyScalar(m)); }, depth(m) { const e = camera.projectionMatrix.elements; return Math.min(.9994, (e[10] * -m + e[14]) / m); }, metres(h) { const P = h.xy, on = i => h.p[i].on > .5, f = view.h / 2 / Math.tan(camera.fov * D / 2), head = [0, 1, 2, 3, 4].find(on), feet = [15, 16].filter(on); return f * (head !== undefined && feet.length ? 1.5 / Math.max(8, Math.max(...feet.map(i => P[i].y)) - P[head].y) : .52 / Math.max(5, h.unit)); }, toWorld(x, y, o) { ray(x, y, o).normalize(); return look.sensor ? o.applyQuaternion(camera.quaternion) : o; }, toScreen(v, o) { const c = tmp.copy(v); if (look.sensor) c.applyQuaternion(iq.copy(camera.quaternion).invert()); const t = Math.tan(camera.fov * D / 2), z = Math.max(.05, -c.z); return o.set((c.x / z / t / camera.aspect + 1) / 2 * view.w, (1 - c.y / z / t) / 2 * view.h); } }, iq = new T.Quaternion();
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
export function step(dt, live, onStrike) {
  for (const d of drones) {
    const K = KINDS[d.kind]; d.t += dt; d.stun = Math.max(0, d.stun - dt); d.flash = Math.max(0, d.flash - dt);
    const s = Math.min(1, d.o.scale.x + dt * 3);
    if (!d.stun) { const w = K.spd * (1 + d.wave * .03); d.yaw = d.base + Math.sin(d.t * w * .8) * .34 + Math.sin(d.t * w * 1.7) * .08; if (d.dist > d.near) d.dist -= dt * (.6 + w); }
    const p = polar(d.yaw, d.pitch + Math.sin(d.t * 1.6) * .035, d.dist); d.o.position.copy(p); d.o.lookAt(Z); if (d.stun) d.o.rotation.z += Math.sin(d.t * 30) * .12;
    (d.o.userData.rotors || []).forEach((r, i) => r.rotation.y += dt * (i % 2 ? 38 : -38));
    d.orbs.forEach(b => { b.a += dt * 1.5; b.o.position.set(Math.cos(b.a) * 2.7, Math.sin(b.a) * 1.6, .8); });
    if (live && !d.stun) {
      if (d.wind > 0) { d.wind -= dt; if (d.wind <= 0) { const n = d.kind === 'boss' && !d.orbs.length ? 3 : 1; for (let i = 0; i < n; i++) fire(d, (i - (n - 1) / 2) * .9); d.next = K.fire * rand(.8, 1.3) / (1 + d.wave * .025); } }
      else if ((d.next -= dt) <= 0) d.wind = .65;
    }
    d.o.userData.eye.color.set(d.flash ? '#ffffff' : d.wind > 0 ? '#fff0a0' : d.stun ? '#4a4a4a' : '#ff2a1a');
    d.o.scale.setScalar(s * (d.flash ? 1.07 : 1) * (d.wind > 0 ? 1 + .06 * Math.sin(d.t * 40) : 1)); if (d.flash === 0 && s >= 1 && d.wind <= 0) d.o.scale.setScalar(1);
  }
  for (const b of [...bolts]) { b.o.position.addScaledVector(b.v, dt); if (b.o.position.length() < .7) { drop(bolts, b); onStrike(b); } }
  for (const f of [...fx]) {
    f.t -= dt; const k = Math.max(0, f.t / f.life);
    if (f.beam) f.o.children.forEach(c => c.material.opacity = k); else if (f.puff) { f.o.position.addScaledVector(f.v, dt); f.o.scale.setScalar(f.puff * (.35 + .65 * Math.sqrt(1 - k))); f.o.material.opacity = Math.min(1, k * 1.3); } else { f.v.y -= f.g * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x += f.w * dt; f.o.rotation.y += f.w * dt; f.o.scale.copy(f.s).multiplyScalar(f.solid ? 1 : Math.max(.01, k)); }
    if (f.t <= 0) { if (f.beam) f.o.children.forEach(c => c.material.dispose()); if (f.puff) f.o.material.dispose(); drop(fx, f); }
  }
  tickSkins(dt); if (rig.visible) handStep(dt); standStep(dt); teamStep(dt);
}
function fire(d, side) {
  const o = new T.Group(), big = d.kind === 'stomper' ? 1.7 : 1; add(o, G.ball, glow('#fff3d0'), .055 * big); add(o, G.cyl, new T.MeshBasicMaterial({ color: '#ff5a2a', transparent: true, opacity: .75, blending: T.AdditiveBlending, depthWrite: false }), [.075 * big, .7 * big, .075 * big], [0, 0, -.25], [Math.PI / 2, 0, 0]); add(o, G.ball, new T.MeshBasicMaterial({ color: '#ff6a2a', transparent: true, opacity: .35, blending: T.AdditiveBlending, depthWrite: false }), .2 * big);
  o.position.copy(d.o.position); o.position.x += side * Math.cos(d.yaw); o.position.z += side * Math.sin(d.yaw); field.add(o); o.lookAt(Z);
  bolts.push({ o, v: o.position.clone().negate().normalize().multiplyScalar(4.6 + d.wave * .12), dmg: KINDS[d.kind].dmg, from: d });
}
// Where threats are when they are off screen: angle for the edge arrows (0 = up, clockwise).
export function threats() {
  return drones.map(d => { tmp.copy(d.o.position).applyMatrix4(camera.matrixWorldInverse); const p = tmp.clone(); const n = p.clone().applyMatrix4(camera.projectionMatrix); const vis = p.z < 0 && Math.abs(n.x) < .92 && Math.abs(n.y) < .92; return vis || d.dead ? null : { a: Math.atan2(p.x, p.y), hot: d.wind > 0 }; }).filter(Boolean);
}
export const render = () => renderer.render(scene, camera);

/* Aiming: phone sensors, or drag when there are none */
const zee = new V(0, 0, 1), e = new T.Euler(), q0 = new T.Quaternion(), q1 = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), qy = new T.Quaternion(), qs = new T.Quaternion();
export const look = { yaw: 0, pitch: .06, sensor: false, base: null };
export function orient(alpha, beta, gamma, screen) {
  e.set(beta * D, alpha * D, -gamma * D, 'YXZ'); qs.setFromEuler(e).multiply(q1).multiply(q0.setFromAxisAngle(zee, -screen * D));
  if (look.base === null) { const f = new V(0, 0, -1).applyQuaternion(qs); look.base = Math.atan2(-f.x, -f.z); }
  camera.quaternion.copy(qy.setFromAxisAngle(new V(0, 1, 0), -look.base)).multiply(qs); look.sensor = true;
}
export function drag(dx, dy) { if (look.sensor) return; const k = .0042 / zoom; look.yaw += dx * k; look.pitch = Math.max(-1.1, Math.min(1.2, look.pitch + dy * k)); applyDrag(); }
export function applyDrag() { if (!look.sensor) { e.set(look.pitch, look.yaw, 0, 'YXZ'); camera.quaternion.setFromEuler(e); } }
// Bearing and distance of every drone, for the radar.
export const blips = () => { const f = aim(), y = Math.atan2(f.x, -f.z); return drones.map(d => ({ a: d.yaw - y, d: d.dist, big: d.kind === 'boss' || d.kind === 'stomper' })); };
export const onTarget = s => { aim(); return drones.some(d => off(d.o.position, KINDS[d.kind].r) < s * .3 * D); };
export const vmRef = () => vm;
// Impact shake moves the camera picture and the 3D layer together, so virtual objects stay locked to the real scene.
let trauma = 0; export const shake = v => trauma = Math.min(1, trauma + v);
export function shakeStep(dt, els) { if (trauma <= 0) return; trauma = Math.max(0, trauma - dt * 2.4); const k = trauma * trauma, a = performance.now() / 1000, x = Math.sin(a * 71) * k * 15, y = Math.sin(a * 93 + 1) * k * 13; els.forEach(e => { e.style.translate = trauma ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''; }); }
// Keeps the game smooth on weaker phones: watches the frame time and lowers resolution, then shadows, when it stays slow.
let level = 0, slow = 0, seen = 0;
export function adapt(dt) {
  if (++seen < 40 || level > 2) return; slow += ((dt > .03 ? 1 : 0) - slow) * .03; if (slow < .75) return; level++; slow = 0; seen = 0;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [2, 1.4, 1, .7][level])); if (level === 1) { sun.shadow.mapSize.set(512, 512); sun.shadow.map?.dispose(); sun.shadow.map = null; } if (level > 1) { sun.castShadow = false; } resize();
}
export const quality = () => level;
export const setRecoil = v => { if (vm) vm.recoil = v; };              // 1 = stock weapon, lower = steadier
