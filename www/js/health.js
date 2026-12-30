// Two small jobs that keep the game healthy: telling the player when their copy is too old, and telling the server when something breaks.
import { APP, CHANNEL, SERVER } from './config.js';
const native = () => !!globalThis.Capacitor?.isNativePlatform?.(), ios = () => globalThis.Capacitor?.getPlatform?.() === 'ios';
export const place = () => !native() ? 'web' : ios() ? 'ios' : 'android' + (CHANNEL === 'play' ? 'play' : '');
/** Where a newer copy comes from; null: loading the page again is enough */
export const source = () => !native() ? null : ios() ? 'https://ararenas.online/' : CHANNEL === 'play' ? 'https://play.google.com/store/apps/details?id=my.ararenas' : 'https://ararenas.online/get/AR-Arenas.apk';
/** 'must': too old to play with others. 'can': there is a newer one. null: fine, or nobody can say.
 *  A copy from Google Play never asks: Google hands a new version out only after its review, days after the server knows it, and then updates the phone itself. */
export async function age(get = fetch, channel = CHANNEL) { if (channel === 'play') return null; try { const r = await (await get(SERVER + '/v1/app', { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })).json(); return !r.ok ? null : APP < r.oldest ? 'must' : APP < r.latest ? 'can' : null; } catch { return null; } }

/* Error reports: what broke, where in the code, which version and which kind of phone. Never a name, an account, a picture or what the player typed. */
const clean = s => String(s ?? '').replace(/https?:\/\/[^\s)]*?\/((?:js|lib)\/)/g, '$1').replace(/https?:\/\/[^\s)]+/g, 'url'), told = new Set();
export function oops(e, send = fetch) {
  const text = clean(e?.message || e).slice(0, 300), stack = clean(e?.stack).slice(0, 1500); if (!SERVER || !text || told.size >= 5 || told.has(text) || /^Script error|ResizeObserver|AbortError|NotAllowedError|The play\(\) request/i.test(text + (e?.name || ''))) return false; told.add(text);
  send(SERVER + '/v1/oops', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: APP, place: place(), text, stack, phone: String(globalThis.navigator?.userAgent || '').slice(0, 200) }), keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer' }).catch(() => { }); return true;
}
export function listen() { addEventListener('error', e => { if (e.error || e.message) oops(e.error || e.message); }); addEventListener('unhandledrejection', e => oops(e.reason)); }
