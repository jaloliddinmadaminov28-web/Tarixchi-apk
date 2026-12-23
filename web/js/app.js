(function () {
  const $app = document.getElementById('app'), $nav = document.getElementById('nav');
  const A = window.Api;
  const ICON = { 'uz-tarix': '🏛️', 'jahon-tarix': '🌍', sivilizatsiya: '🔺', 'ona-tili': '📖', matematika: '📐', fizika: '⚛️', biologiya: '🌱', 'ingliz-tili': '💬', geografiya: '📍', kimyo: '⚗️' };

  // Xavfsiz DOM yaratish: matn har doim textContent orqali (XSS yo'q)
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const bar = (pct) => h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${pct}%` }));
  const show = (...nodes) => { $app.replaceChildren(h('main', { class: 'screen' }, ...nodes)); window.scrollTo(0, 0); };
  const loading = () => show(h('p', { class: 'mu' }, 'Yuklanmoqda…'));
  const fail = () => show(h('p', null, 'Xatolik yuz berdi.'), h('a', { class: 'btn', href: '#/' }, 'Bosh sahifaga'));
  let last = null; // oxirgi test natijasi

  function setNav(active) {
    $nav.hidden = !active;
    if (!active) return;
    const items = [['#/', 'Bosh sahifa', 'home'], ['#/subjects', 'Fanlar', 'subjects'], ['#/results', 'Natijalar', 'results']];
    $nav.replaceChildren(...items.map(([href, label, key]) => h('a', { href, 'aria-current': key === active ? 'page' : false }, label)));
  }
  function theme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); A.store.set('theme', t); }
  applyTheme(A.store.get('theme') || 'light');
  const themeBtn = () => h('button', { class: 'pill', 'aria-label': 'Tungi/kunduzgi rejim', onclick: () => { applyTheme(theme() === 'dark' ? 'light' : 'dark'); route(); } }, theme() === 'dark' ? '☀️' : '🌙');

  // Umumiy test dvigateli: savollarni birma-bir ko'rsatadi, javoblarni yig'ib serverga yuboradi.
  // To'g'ri javob test davomida ko'rsatilmaydi (server yakunda tekshiradi).
  function runQuiz(qs, submit, exitHref) {
    const answers = []; let i = 0;
    const render = () => {
      const q = qs[i]; let picked = null;
      const opts = q.options.map((o, k) => h('button', { class: 'opt', 'aria-pressed': 'false', onclick: () => {
        if (picked !== null) return; picked = k;
        opts.forEach((b, j) => { b.classList.toggle('ok', j === k); b.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
        answers.push({ qid: q.id, choice: k });
        const next = h('button', { class: 'btn', style: 'margin-top:8px', onclick: async (e) => {
          if (++i < qs.length) return render();
          e.target.disabled = true; loading();
          try { const r = await submit(answers); last = { ...r, kind: exitHref === '#/results' ? 'mistakes' : 'test' }; route('#/result'); } catch (err) { fail(); }
        } }, i + 1 < qs.length ? 'Keyingi savol' : 'Yakunlash');
        $app.querySelector('main').append(next); next.focus();
      } }, o));
      show(h('div', { class: 'row' }, h('a', { class: 'pill', href: exitHref, 'aria-label': 'Chiqish' }, '✕'), h('span', { class: 'mu' }, `Savol ${i + 1} / ${qs.length}`)),
        bar(Math.round(100 * i / qs.length)), h('h1', { style: 'font-size:21px;line-height:28px' }, q.text), opts);
    };
    render();
  }

  const screens = {
    async home() {
      setNav('home'); loading();
      const [me, subjects] = await Promise.all([A.me(), A.subjects()]);
      const first = subjects.find((s) => s.active);
      show(
        h('div', { class: 'row' }, h('div', null, h('div', { class: 'mu' }, 'Assalomu alaykum,'), h('h1', null, me.name)),
          h('div', { class: 'row', style: 'gap:8px' }, themeBtn(), h('span', { class: 'pill', 'aria-label': 'Dinor balansi' }, '🪙 ' + me.dinor))),
        A.demo && h('div', { class: 'note' }, 'Demo rejim: ma\'lumotlar namunaviy.'),
        h('section', { class: 'hero' }, h('span', { class: 'mu', style: 'color:#fff;opacity:.8' }, 'BUGUNGI REJA'),
          h('p', { style: 'margin:0;font-size:18px;font-weight:600' }, first ? `${first.title}: yangi mavzuni boshlang` : 'Fan tanlang'),
          h('a', { class: 'btn gold', href: first ? `#/subject/${first.slug}` : '#/subjects' }, 'Davom etish')),
        h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, 'Fanlar'), h('a', { href: '#/subjects', class: 'mu' }, 'Barchasi')),
        h('div', { class: 'grid' }, subjects.filter((s) => s.active).slice(0, 4).map(subjectCard)),
        h('p', { class: 'mu' }, `🔥 ${me.streak} kunlik seriya`));
    },
    async subjects() {
      setNav('subjects'); loading();
      const subjects = await A.subjects();
      show(h('div', { class: 'row' }, h('h1', null, 'Barcha fanlar'), h('span', { class: 'mu' }, subjects.length + ' ta fan')),
        h('div', { class: 'grid' }, subjects.map(subjectCard)));
    },
    async subject(slug) {
      setNav('subjects'); loading();
      const [subjects, topics] = await Promise.all([A.subjects(), A.topics(slug)]);
      const s = subjects.find((x) => x.slug === slug); if (!s) return fail();
      const done = topics.filter((t) => (t.best ?? 0) >= 70).length;
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/subjects', 'aria-label': 'Orqaga' }, '←'), h('h1', null, s.title)),
        topics.length ? h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch' }, h('div', { class: 'row' }, h('span', null, "O'zlashtirish"), h('b', null, `${done}/${topics.length}`)), bar(Math.round(100 * done / topics.length)))
                      : h('p', { class: 'mu' }, 'Mavzular tez orada qo\'shiladi.'),
        topics.map((t, i) => {
          const can = t.unlocked && t.hasQuestions !== false;
          const body = [h('span', { class: 'ico' }, t.unlocked ? (t.best >= 70 ? '✅' : '📘') : '🔒'),
            h('span', { class: 'grow' }, h('b', null, `${i + 1}-mavzu. ${t.title}`), h('div', { class: 'mu' }, !t.unlocked ? 'Oldingi mavzudan 70% kerak' : t.hasQuestions === false ? 'Savollar tez orada' : t.best == null ? 'Boshlanmagan' : `Eng yaxshi natija: ${t.best}%`)),
            t.best != null && h('b', null, t.best + '%')];
          return can ? h('a', { class: 'card', href: `#/test/${t.id}` }, body) : h('div', { class: 'card locked', 'aria-disabled': 'true' }, body);
        }));
    },
    async test(id) {
      setNav(null); loading();
      const qs = await A.questions(id);
      if (!qs.length) return show(h('p', null, 'Bu mavzuda hali savol yo\'q.'), h('a', { class: 'btn', href: '#/subjects' }, 'Orqaga'));
      runQuiz(qs, (answers) => A.submit(id, answers), '#/subjects');
    },
    async mistakes() {
      setNav('results'); loading();
      const qs = await A.mistakes();
      if (!qs.length) return show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/results', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Xatolar daftari')),
        h('div', { class: 'card' }, h('span', { class: 'ico' }, '🎉'), h('span', null, h('b', null, 'Takrorlash uchun savol yo\'q'), h('div', { class: 'mu' }, 'Xato qilingan savollar ertasi kuni qaytadi.'))));
      setNav(null);
      runQuiz(qs, (answers) => A.mistakesSubmit(answers), '#/results');
    },
    async results() {
      setNav('results'); loading();
      const s = await A.stats();
      const stat = (v, l) => h('div', { class: 'card', style: 'flex-direction:column;align-items:flex-start;gap:2px;padding:12px' }, h('b', { style: 'font-size:20px' }, v), h('span', { class: 'mu' }, l));
      show(h('h1', null, 'Natijalar'),
        h('div', { class: 'grid', style: 'grid-template-columns:repeat(3,1fr)' }, stat(s.tests, 'Yechilgan test'), stat(s.accuracy == null ? '—' : s.accuracy + '%', "To'g'ri javob"), stat(s.streak + ' kun', 'Seriya')),
        h('div', { class: 'card' }, h('span', { class: 'ico' }, '🪙'), h('span', { class: 'grow' }, h('b', null, s.dinor + ' dinor'), h('div', { class: 'mu' }, s.tx.length ? `Oxirgi: +${s.tx[0].amount}` : 'Test yechib dinor to\'plang'))),
        h('a', { class: 'card', href: '#/mistakes', style: s.mistakes.due ? 'border-color:var(--gold)' : '' }, h('span', { class: 'ico' }, '📓'),
          h('span', { class: 'grow' }, h('b', null, 'Xatolar ustida ishlash'), h('div', { class: 'mu' }, s.mistakes.due ? `${s.mistakes.due} ta savol takrorlashni kutyapti` : s.mistakes.total ? 'Hozircha takrorlash vaqti kelmagan' : 'Xato yo\'q')),
          s.mistakes.due ? h('span', { class: 'btn', style: 'min-height:36px;padding:0 14px' }, 'Boshlash') : null),
        s.weak.length ? h('section', null, h('h2', null, 'Zaif mavzular'), s.weak.map((w) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;margin-bottom:8px' }, h('div', { class: 'row' }, h('span', null, w.title), h('b', null, w.best + '%')), bar(w.best)))) : null,
        s.recent.length ? h('section', null, h('h2', null, 'Oxirgi testlar'), s.recent.map((r) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, r.title), h('div', { class: 'mu' }, String(r.created_at).slice(0, 10))), h('b', null, `${r.score}/${r.total}`)))) : h('p', { class: 'mu' }, 'Hali test yechilmagan.'));
    },
    result() {
      setNav(null);
      const r = last;
      if (!r) return route('#/results');
      show(h('h1', null, r.kind === 'mistakes' ? 'Takrorlash natijasi' : 'Test natijasi'),
        h('section', { class: 'hero' }, h('div', { style: 'font-size:40px;font-weight:700' }, r.pct + '%'), h('div', null, `${r.score} / ${r.total} to'g'ri · +${r.reward} dinor`),
          r.kind === 'mistakes' ? h('div', null, r.remaining ? `Takrorlash uchun yana ${r.remaining} ta savol qoldi.` : 'Hamma savol takrorlandi! 🎉')
                                : h('div', null, r.pct >= 70 ? '🎉 Keyingi mavzu ochildi!' : 'Keyingi mavzuni ochish uchun 70% kerak.')),
        r.review.map((x, n) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch' }, h('b', null, `${n + 1}-savol: ${x.ok ? "To'g'ri ✅" : "Noto'g'ri ❌"}`), x.explanation && h('div', { class: 'mu' }, x.explanation))),
        r.kind === 'mistakes' && r.remaining ? h('a', { class: 'btn', href: '#/mistakes' }, 'Davom etish') : null,
        h('a', { class: r.kind === 'mistakes' ? 'btn ghost' : 'btn', href: r.kind === 'mistakes' ? '#/results' : '#/subjects' }, r.kind === 'mistakes' ? 'Natijalarga' : 'Fanlarga qaytish'),
        r.kind !== 'mistakes' && r.review.some((x) => !x.ok) ? h('a', { class: 'btn ghost', href: '#/results' }, 'Xatolar daftari') : null);
    },
    login() {
      setNav(null);
      const w = h('div', { id: 'tg' });
      show(h('h1', null, 'Tarixchi 2.0'), h('p', { class: 'mu' }, 'Davom etish uchun Telegram orqali kiring.'), w);
      window.onTelegramAuth = async (u) => { try { await A.login(u); location.hash = '#/'; } catch (e) { w.textContent = 'Kirishda xatolik.'; } };
      const s = document.createElement('script'); s.async = true; s.src = 'https://telegram.org/js/telegram-widget.js?22';
      s.setAttribute('data-telegram-login', window.CONFIG.BOT_USERNAME); s.setAttribute('data-size', 'large');
      s.setAttribute('data-onauth', 'onTelegramAuth(user)'); s.setAttribute('data-request-access', 'write'); w.append(s);
    },
  };
  function subjectCard(s) {
    const body = [h('span', { class: 'ico' }, s.icon || ICON[s.slug] || '📚'), h('b', null, s.title), s.active ? null : h('span', { class: 'mu' }, 'Tez orada')];
    return s.active ? h('a', { class: 'card', href: `#/subject/${s.slug}` }, body) : h('div', { class: 'card locked', 'aria-disabled': 'true' }, body);
  }
  async function route(force) {
    if (typeof force === 'string') { if (location.hash !== force) { location.hash = force; return; } }
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
    if (!A.demo && !A.store.get('token') && parts[0] !== 'login') { location.hash = '#/login'; return; }
    const fn = screens[parts[0] || 'home'];
    try { await (fn ? fn(parts[1]) : fail()); } catch (e) { if (e.message !== 'unauthorized') fail(); }
  }
  window.addEventListener('hashchange', () => route());
  route();
})();
