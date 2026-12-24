// Deletes an account from outside the game. The server lets only the holder of an account delete it, so this page becomes a phone for a moment: it asks for
// an empty guest account, logs in from there (which gives it the real account and removes the empty one), and deletes that.
/** who: { user, pass } or { code }. Answers 'done' | 'wrong' | 'limit' | 'offline' | 'half'. guest is kept between tries, so a typing mistake does not make a new one. */
export async function deleteAccount(who, guest = {}, { server, fetch = (...a) => globalThis.fetch(...a) } = {}) {
  const call = async (path, body, key) => {
    try {
      const r = await fetch(server + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(key && { authorization: `Bearer ${key.id}.${key.secret}` }) }, body: JSON.stringify(body), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      const b = await r.json(); return r.status === 429 ? { code: 'limit' } : r.status >= 500 ? { code: 'offline' } : b;
    } catch { return { code: 'offline' }; }
  }, known = c => ['limit', 'offline'].includes(c) ? c : 'wrong';
  if (!guest.id) { const g = await call('/v1/accounts', {}); if (!g.ok) return g.code === 'limit' ? 'limit' : 'offline'; guest.id = g.id; guest.secret = g.secret; }
  const m = await (who.code ? call('/v1/links/use', { code: who.code, keep: 'there' }, guest) : call('/v1/links/login', { user: who.user, pass: who.pass, keep: 'there' }, guest));
  if (!m.ok || !m.id || !m.secret) return known(m.code); delete guest.id;
  for (let i = 0; i < 3; i++) { const d = await call('/v1/account/delete', {}, m); if (d.ok || d.code === 'auth') return 'done'; await new Promise(r => setTimeout(r, 700)); }   // 'auth': an earlier try worked and only its answer was lost
  return 'half';
}

if (globalThis.document) {
  const { SERVER } = await import('../play/js/config.js'), $ = id => document.getElementById(id), guest = {}; let code = false, busy = false;
  const SAY = {
    wait: ['Deleting…', 'جارٍ الحذف…'], done: ['Your account is deleted.', 'تم حذف حسابك.'], wrong: ['That does not match an account. Check it and try again.', 'لا يوجد حساب مطابق. تأكد من البيانات وحاول مرة أخرى.'], limit: ['Too many tries. Wait an hour.', 'محاولات كثيرة. انتظر ساعة.'],
    offline: ['The game server did not answer. Try again later. Nothing was deleted.', 'لم يستجب خادم اللعبة. حاول لاحقاً. لم يُحذف شيء.'], half: ['The connection broke before the account was deleted. Try again.', 'انقطع الاتصال قبل حذف الحساب. حاول مرة أخرى.'], empty: ['Fill in the form first.', 'املأ البيانات أولاً.'],
  }, say = k => { $('say').className = ['wait', 'done'].includes(k) ? '' : 'bad'; $('say').innerHTML = ['en', 'ar'].map((l, i) => `<span data-l="${l}">${SAY[k][i]}</span>`).join(''); };
  $('sure').onchange = () => $('go').disabled = busy || !$('sure').checked;
  $('way').onclick = () => { code = !code; $('byCode').hidden = !code; $('byName').hidden = code; $('way').querySelector('.n').hidden = code; $('way').querySelector('.c').hidden = !code; $('say').textContent = ''; };
  $('f').onsubmit = async e => {
    e.preventDefault(); if (busy || !$('sure').checked) return; const who = code ? { code: $('code').value.trim() } : { user: $('user').value.trim(), pass: $('pass').value }; if (code ? !who.code : !who.user || !who.pass) return say('empty');
    busy = $('go').disabled = true; say('wait'); const r = await deleteAccount(who, guest, { server: SERVER }); busy = false; say(r); if (r === 'done') { $('f').reset(); } else $('go').disabled = !$('sure').checked;
  };
}
