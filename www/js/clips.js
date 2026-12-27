// The last seconds of play as a short film: camera picture, the 3D layer, a small score line and our mark. Off until start() is called.
// Everything stays in memory on this phone and is thrown away with stop(). Sound is the game's own effects only: this file never touches a
// microphone or the voice chat, and refuses a sound source that carries anything other than what the game's mixer makes.
//   clips.setup({ video, layer, zoom, line, audio })   optional, any part of it: the camera element, the WebGL canvas, zoom() -> number, line() -> string,
//                                                       audio() -> MediaStream of the game mixer (audio.js: export const tap). By default they are found on the game page.
//   clips.start() / clips.stop()
//   await clips.save() -> { blob, type, seconds } or null
// How: a running film cannot lose its beginning, so two recorders run half a step apart and start over in turns. save() closes the older one.
// A clip is therefore 8 to 16 seconds long, always ending now.
import * as Sound from './audio.js';
const FULL = 16000, HALF = FULL / 2, FPS = 24, LONG = 854, SHORT = 480;
const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
const $ = id => document.getElementById(id), text = id => $(id)?.innerText.replace(/\s+/g, ' ').trim();
let S = { zoom: () => parseFloat(getComputedStyle($('cam')).getPropertyValue('--z')) || 1, line: () => ['scA', 'scM', 'scB'].map(text).filter(Boolean).join('  '), audio: () => Sound.tap?.(), slow: 9 }, zoomed = 1, said = '', loop = 0, cv = null, x = null, stream = null, recs = [], timer = 0, last = 0, cost = 0, frames = 0, halted = '';
const type = () => typeof MediaRecorder === 'undefined' ? null : TYPES.find(t => MediaRecorder.isTypeSupported?.(t)) || null;
const pick = t => { const i = t.indexOf(';'); return i < 0 ? t : t.slice(0, i); };

function recorder() {
  const r = { t0: performance.now(), parts: [], m: new MediaRecorder(stream, { mimeType: type(), videoBitsPerSecond: 2200000, audioBitsPerSecond: 64000 }) };
  r.end = new Promise(ok => { r.m.onstop = ok; r.m.onerror = ok; }); r.m.ondataavailable = e => { if (e.data?.size) r.parts.push(e.data); }; r.m.start(1000); return r;
}
const drop = r => { r.dead = true; r.m.ondataavailable = null; try { if (r.m.state !== 'inactive') r.m.stop(); } catch { } r.parts = []; };
function rotate() { if (!stream) return; const old = recs.filter(r => performance.now() - r.t0 >= FULL - 60); old.forEach(drop); recs = recs.filter(r => !r.dead); if (recs.length < 2) try { recs.push(recorder()); } catch (e) { halt('failed', e); } }
function halt(why, e) { halted = why; if (e) console.warn('clips', e); clips.stop(); }

// Runs after the game's own frame, because the game asked for this animation frame first. Only then the 3D layer can still be read.
function frame() {
  loop = requestAnimationFrame(frame);
  if (!stream || S.fresh?.() === false) return; const now = performance.now(); if (now - last < 1000 / FPS - 4) return; last = now; const W = cv.width, H = cv.height, v = S.video, vw = v.videoWidth, vh = v.videoHeight, z = zoomed; if (frames % 6 === 0) { zoomed = S.zoom?.() || 1; said = said; }
  const cover = (src, w, h, k) => { const s = Math.max(W / w, H / h) * k; x.drawImage(src, (W - w * s) / 2, (H - h * s) / 2, w * s, h * s); };                     // the same cut as on the screen
  if (vw) cover(v, vw, vh, z); else { x.fillStyle = '#121415'; x.fillRect(0, 0, W, H); } if (S.layer.width) cover(S.layer, S.layer.width, S.layer.height, 1);
  const u = Math.min(W, H) / 480; x.fillStyle = 'rgba(12,14,15,.55)'; x.fillRect(0, H - 34 * u, W, 34 * u); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.direction = 'ltr'; x.font = `700 ${15 * u}px Changa, sans-serif`; x.textAlign = 'right'; x.fillText('AR ARENAS', W - 12 * u, H - 16 * u); x.textAlign = 'left'; x.font = `500 ${15 * u}px Changa, sans-serif`; x.fillText(said, 12 * u, H - 16 * u, W - 120 * u);
  // Drawing must stay cheap, otherwise the game stutters for the sake of a film nobody may want.
  cost = cost * .95 + (performance.now() - now) * .05; if (++frames > 90 && cost > S.slow) halt('slow');
}

export const clips = {
  /** Can this browser record at all? */
  get available() { return !!type() && typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream && !halted; },
  /** A weak phone: leave it off unless the player asks. */
  get weak() { const n = globalThis.navigator || {}; return (n.hardwareConcurrency || 8) <= 4 || (n.deviceMemory || 8) <= 3; },
  get running() { return !!stream; }, get cost() { return cost; },
  /** Why it stopped by itself: 'slow' (it cost the game too much time) or 'failed'. */
  get reason() { return halted || undefined; },
  setup(o) { S = { ...S, ...o }; },
  start() {
    if (stream) return true; S.video ||= $('cam'); S.layer ||= $('gl'); if (!S.video || !S.layer) return false; halted = ''; if (!clips.available) return false; const wide = innerWidth >= innerHeight; cv ||= document.createElement('canvas'); cv.width = wide ? LONG : SHORT; cv.height = wide ? SHORT : LONG; x = cv.getContext('2d', { alpha: false }); x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, cv.height);
    stream = cv.captureStream(FPS); const sound = S.audio?.(); for (const t of sound?.getAudioTracks?.() || []) if (!t.getSettings?.().deviceId || t.getSettings().deviceId.startsWith('WebAudio')) stream.addTrack(t.clone());      // a microphone has a device id
    last = cost = frames = 0; recs = []; rotate(); timer = setInterval(rotate, HALF); loop = requestAnimationFrame(frame); return !!stream;
  },
  /** Closes the clip and keeps recording. Before the first second there is nothing to save. */
  async save() {
    const r = recs[0], t = r && performance.now() - r.t0; if (!r || t < 1000) return null; recs = recs.slice(1); try { r.m.requestData?.(); r.m.stop(); } catch { } await r.end; if (stream) rotate(); const kind = pick(r.m.mimeType || type()), blob = new Blob(r.parts, { type: kind }); r.parts = [];
    return blob.size ? { blob, type: kind, seconds: Math.round(t / 100) / 10 } : null;
  },
  /** Hands a saved clip to the phone's own share sheet. In the app that needs a file, which is written to the cache and removed afterwards. -> { ok } | { ok: false, code: 'cancelled' | 'fail' } */
  async share({ blob, type: kind }) {
    const name = `ar-arena.${/webm/.test(kind) ? 'webm' : 'mp4'}`, cap = window.Capacitor, no = e => ({ ok: false, code: /cancel|abort/i.test(`${e?.name} ${e?.message}`) ? 'cancelled' : 'fail' });
    if (!cap?.isNativePlatform?.()) { const files = [new File([blob], name, { type: kind })]; if (!navigator.canShare?.({ files })) return no(); try { await navigator.share({ files }); return { ok: true }; } catch (e) { return no(e); } }
    try {
      const data = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => bad(r.error); r.readAsDataURL(blob); }), { uri } = await cap.nativePromise('Filesystem', 'writeFile', { path: name, data, directory: 'CACHE' });
      try { await cap.nativePromise('Share', 'share', { files: [uri] }); return { ok: true }; } finally { setTimeout(() => cap.nativePromise('Filesystem', 'deleteFile', { path: name, directory: 'CACHE' }).catch(() => { }), 120000); }      // the other app may still be reading it
    } catch (e) { console.warn('clip', e); return no(e); }
  },
  /** Can clips.share() do anything here? */
  get shareable() { return !!window.Capacitor?.isNativePlatform?.() || !!navigator.canShare?.({ files: [new File(['x'], 'x.mp4', { type: 'video/mp4' })] }); },
  stop() { clearInterval(timer); cancelAnimationFrame(loop); recs.forEach(drop); recs = []; stream?.getTracks().forEach(t => t.stop()); stream = null; },
};
