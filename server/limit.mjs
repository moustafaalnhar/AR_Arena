// Fixed-window counters in memory. Good enough for one process; a restart only forgives.
export function createLimiter({ now = Date.now, max = 200000 } = {}) {
  const m = new Map(); let swept = 0;
  return {
    /** Is this key already at its limit? Counts nothing. */
    over(key, limit) { const e = m.get(key); return !!e && e.until > now() && e.n >= limit; },
    /** Counts one hit. Returns 0 when allowed, otherwise the seconds to wait. */
    hit(key, limit, windowMs) {
      const t = now(); if (t - swept > 60000 || m.size > max) { swept = t; for (const [k, v] of m) if (v.until <= t) m.delete(k); if (m.size > max) m.clear(); }
      let e = m.get(key); if (!e || e.until <= t) m.set(key, e = { n: 0, until: t + windowMs });
      return ++e.n > limit ? Math.max(1, Math.ceil((e.until - t) / 1000)) : 0;
    },
  };
}
/** The client's address. Proxy headers count only when we were told how many proxies stand in front. IPv6 is grouped by /64, which is what one customer gets. */
export function addressOf(req, proxies) {
  let ip = req.socket.remoteAddress || '';
  if (proxies > 0) { const l = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); if (l.length) ip = l[Math.max(0, l.length - proxies)]; }
  ip = ip.replace(/^::ffff:(?=\d+\.)/, ''); if (!ip.includes(':')) return ip.slice(0, 45);
  const [h, t] = ip.split('%')[0].split('::'), a = h ? h.split(':') : []; if (t !== undefined) { const b = t ? t.split(':') : []; while (a.length + b.length < 8) a.push('0'); a.push(...b); } return a.slice(0, 4).map(x => parseInt(x, 16) || 0).join(':') + '::/64';
}
