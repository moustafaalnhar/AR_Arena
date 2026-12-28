// Shown on the privacy page and the page for deleting an account. Google Play wants a working e-mail address in both. Also fill in SITE in index.html.
const CONTACT = { name: 'AR Arenas', email: 'support@ararenas.online' };
{
  const pick = l => { document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; document.getElementById('lang').textContent = l === 'ar' ? 'English' : 'العربية'; };
  let l = (navigator.language || '').startsWith('ar') ? 'ar' : 'en'; try { l = localStorage.getItem('ararena.site') || l; } catch { } const q = new URLSearchParams(location.search).get('lang'); if (q === 'ar' || q === 'en') l = q; pick(l === 'ar' ? 'ar' : 'en');
  document.getElementById('lang').onclick = () => { const n = document.documentElement.lang === 'ar' ? 'en' : 'ar'; pick(n); try { localStorage.setItem('ararena.site', n); } catch { } };
  for (const e of document.querySelectorAll('.contact')) {
    const ar = e.closest('[data-l]')?.dataset.l === 'ar'; if (!CONTACT.email) { e.textContent = ar ? 'سيُنشر هنا اسم صاحب اللعبة وبريده الإلكتروني قبل إطلاق اللعبة.' : 'The name and email address of the owner will be published here before the game is released.'; continue; }
    const a = Object.assign(document.createElement('a'), { href: 'mailto:' + CONTACT.email, textContent: CONTACT.email, dir: 'ltr' }); e.replaceChildren(...(CONTACT.name ? [CONTACT.name, ar ? '، ' : ', '] : []), a);
  }
}
