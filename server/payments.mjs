// The latest payments through Wayl: node server/payments.mjs file.db. Shows no names.
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2], { readOnly: true }), rows = db.prepare(`SELECT o.*, p.portion FROM orders o LEFT JOIN purchases p ON p.key = 'wayl:' || o.ref ORDER BY o.created DESC LIMIT 40`).all(), sum = db.prepare(`SELECT count(*) n, coalesce(sum(iqd), 0) s FROM orders WHERE state = 'paid' AND env = 'live'`).get();
for (const r of rows) console.log(new Date(r.created).toISOString().slice(0, 16).replace('T', ' '), r.state === 'paid' && r.portion > 0 ? 'refunded' : r.state === 'paid' ? 'paid    ' : r.state === 'open' ? 'waiting ' : 'not paid', r.env === 'live' ? '    ' : 'test', String(r.iqd).padStart(7), 'IQD', r.product.padEnd(14), r.ref);
console.log(`\nReal payments so far: ${sum.n}, together ${sum.s.toLocaleString('en')} IQD before Wayl's fee.`);
