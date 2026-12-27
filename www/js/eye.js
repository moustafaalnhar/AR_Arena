// The player detector in a thread of its own, on the processor instead of the graphics chip. For phones whose graphics chip is too old, too slow
// or counts wrongly. In: { id, px } with 192 x 192 RGBA bytes. Out: { id, d } with 17 x (y, x, score), or { id, e } when it failed.
self.window = self;
let model = null;
const start = (async () => {
  importScripts('../lib/tf.min.js', '../lib/tf-wasm.min.js', '../lib/movenet.js');
  const at = f => new URL('../lib/' + f, self.location.href).href; tf.wasm.setWasmPaths({ 'tfjs-backend-wasm.wasm': at('tf-wasm.wasm'), 'tfjs-backend-wasm-simd.wasm': at('tf-wasm-simd.wasm'), 'tfjs-backend-wasm-threaded-simd.wasm': at('tf-wasm-simd.wasm') }); tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  if (!await tf.setBackend('wasm')) throw Error('no wasm'); await tf.ready();
  const { json, bin } = self.MOVENET, raw = atob(bin), buf = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) buf[i] = raw.charCodeAt(i); self.MOVENET = null;
  model = await tf.loadGraphModel({ load: async () => ({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: buf.buffer, format: json.format, signature: json.signature }) });
})();
self.onmessage = async ({ data: { id, px } }) => {
  try {
    await start; const n = px.length / 4, rgb = new Int32Array(n * 3); for (let i = 0; i < n; i++) { rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2]; }
    const out = tf.tidy(() => model.execute(tf.tensor4d(rgb, [1, 192, 192, 3], 'int32'))), d = await out.data(); out.dispose(); self.postMessage({ id, d });
  } catch (e) { self.postMessage({ id, e: String(e?.message || e) }); }
};
