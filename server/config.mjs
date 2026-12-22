// Reads and checks the environment. Secrets come from here and nowhere else.
import { readFileSync } from 'node:fs';
const whole = (env, k, d) => { const v = env[k]; if (v === undefined || v === '') return d; if (!/^\d+$/.test(v)) throw Error(k + ' must be a whole number'); return +v; };
export function readConfig(env = process.env) {
  if (!env.TICKET_SECRET || env.TICKET_SECRET.length < 32) throw Error('TICKET_SECRET is missing or shorter than 32 characters. Make one with: openssl rand -base64 48');
  let account = null; const raw = env.GOOGLE_SERVICE_ACCOUNT_JSON || (env.GOOGLE_SERVICE_ACCOUNT_FILE ? readFileSync(env.GOOGLE_SERVICE_ACCOUNT_FILE, 'utf8') : '');
  if (raw) { try { account = JSON.parse(raw); } catch { } if (!account?.client_email || !account?.private_key) throw Error('the Google service account is not a valid key file'); }
  if (env.APPLE_APP_ID && !/^\d{5,15}$/.test(env.APPLE_APP_ID)) throw Error('APPLE_APP_ID must be the numeric Apple ID of the app');
  if (!!env.GOOGLE_PUSH_AUDIENCE !== !!env.GOOGLE_PUSH_EMAIL) throw Error('set both GOOGLE_PUSH_AUDIENCE and GOOGLE_PUSH_EMAIL, or neither');
  const id = env.APP_ID || 'com.ararena.game', allowSandbox = env.ALLOW_SANDBOX === '1';
  return {
    port: whole(env, 'PORT', 8787), host: env.HOST || '127.0.0.1', file: env.DB_FILE || 'ararena.db', secret: env.TICKET_SECRET, proxies: whole(env, 'TRUST_PROXY', 0), allowSandbox,
    // The two apps, plus any web address listed by the owner. https://localhost and capacitor://localhost are what Capacitor uses on Android and iPhone.
    origins: ['https://localhost', 'capacitor://localhost', ...(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)],
    apple: env.APPLE_APP_ID ? { bundleId: id, appId: env.APPLE_APP_ID, allowSandbox } : null,
    google: account ? { packageName: id, account, pushAudience: env.GOOGLE_PUSH_AUDIENCE, pushEmail: env.GOOGLE_PUSH_EMAIL, allowSandbox } : null,
  };
}
