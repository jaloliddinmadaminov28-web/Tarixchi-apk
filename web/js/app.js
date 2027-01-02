(function () {
  const $app = document.getElementById('app'), $nav = document.getElementById('nav'), $top = document.getElementById('top');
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
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  // Parol maydoni + "ko'zcha": bosilsa yozilgan belgilar ochiq ko'rinadi, forma yuborilganda yana yashiriladi.
  const EYE = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z';
  function eye(input) {
    // ochiq holatda telefon klaviaturasi bosh harfga o'tkazmasin yoki "tuzatmasin"
    for (const [k, v] of [['autocapitalize', 'none'], ['autocorrect', 'off'], ['spellcheck', 'false']]) input.setAttribute(k, v);
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'), slash = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '22', height: '22', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    path.setAttribute('d', EYE); slash.setAttribute('d', 'M4 4l16 16'); svg.append(path, slash);
    const set = (open) => { input.type = open ? 'text' : 'password'; btn.setAttribute('aria-pressed', String(open)); slash.style.display = open ? 'none' : ''; };
    // pointerdown/mousedown bekor qilinadi: maydon fokusi va klaviatura joyida qoladi
    const keep = (e) => e.preventDefault();
    const btn = h('button', { type: 'button', class: 'eye', 'aria-label': "Parolni ko'rsatish", onpointerdown: keep, onmousedown: keep, onclick: () => set(input.type === 'password') }, svg);
    set(false);
    queueMicrotask(() => { if (input.form) for (const ev of ['submit', 'reset']) input.form.addEventListener(ev, () => set(false)); });
    return h('span', { class: 'pwbox' }, input, btn);
  }
  const bar = (pct) => h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: `width:${pct}%` }));
  const show = (...nodes) => { $app.replaceChildren(h('main', { class: 'screen' }, ...nodes)); window.scrollTo(0, 0); };
  const loading = () => show(h('p', { class: 'mu' }, 'Yuklanmoqda…'));
  const fail = () => show(h('p', null, 'Xatolik yuz berdi.'), h('a', { class: 'btn', href: '#/' }, 'Bosh sahifaga'));
  const ERR = { insufficient_funds: "Dinor yetarli emas", recipient_not_found: 'Bunday kodli foydalanuvchi topilmadi', cannot_send_to_self: "O'zingizga yubora olmaysiz",
    taken: "Bu chaqiriqni boshqa o'yinchi qabul qildi", not_invited: 'Bu chaqiriq boshqa o\'yinchi uchun', too_many_open: "Ochiq chaqiriqlar 3 tadan oshmasin", not_enough_questions: "Bu mavzuda savol yetarli emas", cannot_play: "Bu bellashuvda hozir o'ynab bo'lmaydi", students_only: "Bellashuv faqat o'quvchilar uchun",
    daily_limit: "Bugungi limit tugadi. Ertaga davom etamiz!", tutor_unavailable: 'AI ustoz hozircha ishlamayapti.', tutor_failed: "AI ustoz javob bera olmadi. Birozdan keyin urinib ko'ring.",
    voice_unavailable: 'Ovozli rejim hali yoqilmagan.', voice_failed: 'Ovoz ishlamadi. Qayta urinib ko\'ring.', no_speech: 'Ovoz eshitilmadi. Yana gapirib ko\'ring.', audio_too_long: 'Yozuv juda uzun. Qisqaroq gapiring.',
    locked: "Admin paneli qulflangan. Qayta oching.", bad_panel_password: "Admin paneli paroli noto'g'ri.", not_configured: "Admin paneli paroli hali o'rnatilmagan (Cloudflare: ADMIN_PANEL_PASSWORD).", already_done: 'Bu imtihon allaqachon topshirilgan.',
    bad_credentials: "Login yoki parol noto'g'ri.", too_many: "Juda ko'p urinish. 15 daqiqadan keyin qayta urining.", disabled: "Hisobingiz bloklangan. Administratorga murojaat qiling.",
    wrong_password: "Joriy parol noto'g'ri.", weak_password: "Parol kamida 6 belgi bo'lsin.", username_taken: 'Bu login band.', bad_username: "Login: 3–24 belgi, faqat kichik lotin harf, raqam, nuqta, chiziq.", cannot_change_self: "O'zingizning rolingiz yoki holatingizni o'zgartira olmaysiz.",
    bad_amount: "Miqdor 1 dan 1000 gacha butun son bo'lishi kerak", already_unlocked: 'Bu mavzu allaqachon ochiq', storage_unavailable: 'Fayl ombori hali ulanmagan.', bad_type: "Bu turdagi fayl mos kelmaydi.", too_large: 'Fayl juda katta (95 MB gacha).', storage_full: "Ombor to'ldi: bepul joy tugadi.", no_space: "Telefonda joy yetmadi.", network: 'Internet uzildi. Qayta urinib ko\'ring.', locked: 'Mavzu qulflangan' };
  const errText = (e) => ERR[e.message] || 'Xatolik yuz berdi. Qayta urinib ko\'ring.';
  const reasonText = (r) => r === 'test' ? 'Test uchun' : r === 'xatolar' ? 'Xatolar ustida ishlash' : r === 'passkey' ? 'Pass Key' : r === 'fee' ? 'Komissiya'
    : r.startsWith('send:') ? 'Yuborildi: ' + r.slice(5) : r.startsWith('recv:') ? 'Qabul qilindi: ' + r.slice(5) : r;
  const KEY_PRICE = 75;
  let last = null; // oxirgi test natijasi
  let pendingCreds = null; // admin ro'yxati qayta chizilgach ko'rsatiladigan login/parollar
  const chats = {}; // AI ustoz suhbatlari (mavzu bo'yicha, xotirada)

  let me = null; // joriy foydalanuvchi (rol uchun)
  // Android ilovada skrinshot faqat admin uchun ochiq (brauzerda hech narsa qilmaydi)
  const screenGuard = () => { const c = window.Capacitor; if (c && c.nativePromise) c.nativePromise('ScreenGuard', 'allow', { on: !!(me && me.role === 'admin') }).catch(() => {}); };
  const isTeacher = () => me && (me.role === 'teacher' || me.role === 'admin');
  const ICONS = { home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', subjects: 'M4 19.5V5a2 2 0 0 1 2-2h13v14H6a2 2 0 0 0-2 2.5zM6 17h13M9 7h6',
    duels: 'M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5L18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2', tutor: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12zM9 12h.01M12 12h.01M15 12h.01',
    results: 'M4 20V10M10 20V4M16 20v-8M22 20H2', teacher: 'M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5' };
  function icon(key) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: '22', height: '22', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.9', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICONS[key] || ICONS.home); svg.append(p); return svg;
  }
  function setNav(active) {
    $nav.hidden = !active;
    if (!active) return;
    const items = [['#/', 'Bosh', 'home'], ['#/subjects', 'Fanlar', 'subjects']];
    if (!isTeacher()) items.push(['#/duels', 'Bellashuv', 'duels']);
    items.push(['#/tutor', 'AI ustoz', 'tutor'], ['#/results', 'Natijalar', 'results']);
    if (isTeacher()) items.push(['#/teacher', 'Ustoz', 'teacher']);
    $nav.replaceChildren(...items.map(([href, label, key]) => h('a', { href, 'aria-current': key === active ? 'page' : false }, icon(key), h('span', null, label))));
  }
  function theme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function applyTheme(t) { document.documentElement.setAttribute('data-theme', t); A.store.set('rejim', t); }
  document.documentElement.setAttribute('data-theme', A.store.get('rejim') || 'light');
  const themeBtn = () => h('button', { class: 'pill', 'aria-label': 'Tungi/kunduzgi rejim', onclick: () => { applyTheme(theme() === 'dark' ? 'light' : 'dark'); route(); } }, theme() === 'dark' ? '☀️' : '🌙');

  // Umumiy test dvigateli: savollarni birma-bir ko'rsatadi, javoblarni yig'ib serverga yuboradi.
  // To'g'ri javob test davomida ko'rsatilmaydi (server yakunda tekshiradi).
  // Internet yo'q paytda topshirilgan javoblar navbatga tushdi
  const savedLater = (back) => { setNav('home'); show(h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' },
    h('b', null, '📥 Javoblaringiz saqlandi'), h('div', { class: 'mu' }, "Internet qaytgach avtomatik yuboriladi va tekshiriladi."), h('a', { class: 'btn', href: back || '#/' }, 'Davom etish'))); };
  window.addEventListener('tarix:sync', (e) => {
    const { sent, rejected } = e.detail;
    const note = h('div', { class: 'note', role: 'status', style: 'position:fixed;left:16px;right:16px;bottom:90px;z-index:20' },
      sent ? h('div', null, '✅ Saqlangan javoblar yuborildi') : null, rejected ? h('div', null, "⚠️ Ayrim javoblar qabul qilinmadi") : null);
    document.body.append(note); setTimeout(() => note.remove(), 6000);
  });
  function runQuiz(qs, submit, exitHref, after, opts) {
    const answers = []; let i = 0, timer = null, done = false; $top.hidden = true;
    const tm = h('b', { class: 'mu', 'aria-hidden': 'true' });
    const finish = async () => {
      if (done) return; done = true; clearInterval(timer); renderTop(); loading();
      try { const r = await submit(answers); if (after) return after(r); last = { ...r, kind: exitHref === '#/results' ? 'mistakes' : 'test' }; route('#/result'); } catch (err) { if (err.message === 'queued') savedLater(exitHref); else fail(); }
    };
    if (opts && opts.limitMs) {
      const end = Date.now() + opts.limitMs;
      const fmt = (ms) => { const t = Math.ceil(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
      const tick = () => { const left = end - Date.now(); if (left <= 0) return finish(); tm.textContent = '⏱ ' + fmt(left); tm.style.color = left < 60000 ? 'var(--bad)' : ''; };
      tick(); timer = setInterval(tick, 1000);
      window.addEventListener('hashchange', () => clearInterval(timer), { once: true });
    }
    const render = () => {
      const q = qs[i]; let picked = null;
      const opts2 = q.options.map((o, k) => h('button', { class: 'opt', 'aria-pressed': 'false', onclick: () => {
        if (picked !== null) return; picked = k;
        opts2.forEach((b, j) => { b.classList.toggle('ok', j === k); b.setAttribute('aria-pressed', j === k ? 'true' : 'false'); });
        answers.push({ qid: q.id, choice: k });
        const next = h('button', { class: 'btn', style: 'margin-top:8px', onclick: (e) => {
          if (++i < qs.length) return render();
          e.target.disabled = true; finish();
        } }, i + 1 < qs.length ? 'Keyingi savol' : 'Yakunlash');
        $app.querySelector('main').append(next); next.focus();
      } }, o));
      show(h('div', { class: 'row' }, h('a', { class: 'pill', href: exitHref, 'aria-label': 'Chiqish' }, '✕'), h('span', { class: 'mu' }, `Savol ${i + 1} / ${qs.length}`), opts && opts.limitMs ? tm : null),
        bar(Math.round(100 * i / qs.length)), h('h1', { style: 'font-size:' + (q.text.length > 140 ? '17px;line-height:25px' : '21px;line-height:28px') + ';white-space:pre-line' }, q.text), opts2);
    };
    render();
  }

  function certResult(r, base) {
    base = typeof base === 'string' ? base : '#/cert';
    setNav('home');
    const band = r.pct >= 90 ? "A'lo daraja" : r.pct >= 75 ? 'Yaxshi' : r.pct >= 55 ? 'Qoniqarli' : "Ko'proq tayyorlanish kerak";
    show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: base, 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Sinov natijasi')),
      h('div', { class: 'hero', style: 'align-items:center;text-align:center' }, h('span', { style: 'font-size:48px;font-weight:700' }, r.pct + '%'), h('span', null, `${r.score} / ${r.total} to'g'ri`), h('b', null, band)),
      r.late ? h('div', { class: 'note' }, 'Vaqt tugagan edi: natija baribir hisoblandi.') : null,
      h('div', { class: 'row', style: 'gap:8px' }, h('a', { class: 'btn', style: 'flex:1', href: base }, 'Yana urinish'), h('a', { class: 'btn ghost', style: 'flex:1', href: '#/mistakes' }, 'Xatolar daftari')),
      h('h2', null, 'Savollar tahlili'),
      r.review.map((x, n) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:6px;margin-bottom:8px;' + (x.ok ? '' : 'border-color:var(--bad)') },
        h('b', { style: 'white-space:pre-line' }, `${n + 1}. ${x.text}`),
        x.options.map((o, k) => h('div', { style: k === x.correct ? 'color:var(--ok);font-weight:600' : k === x.chosen ? 'color:var(--bad)' : 'opacity:.8' }, `${'ABCDEF'[k] || k + 1}) ${o}${k === x.correct ? ' ✓' : k === x.chosen ? ' ✗ (sizning javobingiz)' : ''}`)),
        x.chosen == null ? h('div', { class: 'mu' }, 'Javob berilmagan') : null,
        x.explanation ? h('div', { class: 'mu' }, '💡 ' + x.explanation) : null)));
  }

  const screens = {
    async home() {
      setNav('home');
      // Avval sahifa darhol chiziladi (telefondagi oxirgi ma'lumot bilan), keyin yangisi fonda olinadi
      const paint = (m, subjects) => {
        if (m) { me = m; screenGuard(); }
        setNav('home');
        const first = (subjects || []).find((s) => s.active), y = window.scrollY;
        show(
          h('div', { class: 'card greet' }, h('div', { class: 'grow' }, h('div', { class: 'mu' }, 'Assalomu alaykum,'), h('h1', { 'data-notr': '' }, m ? m.name : '…')),
            h('div', { class: 'row', style: 'gap:8px' }, h('a', { class: 'pill', href: '#/profile', 'aria-label': 'Profil' }, '👤'), h('a', { class: 'pill', href: '#/wallet', 'aria-label': 'Hamyon, balans ' + (m ? m.dinor : '…') }, '🪙 ' + (m ? m.dinor : '…')))),
          A.demo && h('div', { class: 'note' }, 'Demo rejim: ma\'lumotlar namunaviy.'),
          h('a', { class: 'card', href: '#/library' }, h('span', { class: 'ico' }, '📚'), h('span', { class: 'grow' }, h('b', null, 'Kutubxona'), h('div', { class: 'mu' }, 'Darsliklar, badiiy adabiyot, audiokitoblar'))),
          h('a', { class: 'card', href: '#/cert' }, h('span', { class: 'ico' }, '🎓'), h('span', { class: 'grow' }, h('b', null, 'Milliy sertifikatga tayyorlov'), h('div', { class: 'mu' }, 'Vaqtli sinov imtihoni, xatolar tahlili'))),
          h('a', { class: 'card', href: '#/uni' }, h('span', { class: 'ico' }, '🏛️'), h('span', { class: 'grow' }, h('b', null, 'UNIVERSITET FANLARI'), h('div', { class: 'mu' }, 'Vaqtli sinov, abituriyentlar uchun'))),
          isTeacher() ? null : h('a', { class: 'card', href: '#/duels' }, h('span', { class: 'ico' }, '⚔️'), h('span', { class: 'grow' }, h('b', null, 'Bellashuv'), h('div', { class: 'mu' }, 'Do\'st bilan bilim poygasi, stavka bilan'))),
          h('section', { class: 'hero' }, h('span', { class: 'mu', style: 'color:#fff;opacity:.8' }, 'BUGUNGI REJA'),
            h('p', { style: 'margin:0;font-size:18px;font-weight:600' }, first ? `${first.title}: yangi mavzuni boshlang` : 'Fan tanlang'),
            h('a', { class: 'btn gold', href: first ? `#/subject/${first.slug}` : '#/subjects' }, 'Davom etish')),
          h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, 'Fanlar'), h('a', { href: '#/subjects', class: 'mu' }, 'Barchasi')),
          h('div', { class: 'grid' }, subjects ? subjects.filter((s) => s.active).slice(0, 4).map(subjectCard) : h('p', { class: 'mu', role: 'status' }, 'Yuklanmoqda…')),
          m ? h('p', { class: 'mu' }, `🔥 ${m.streak} kunlik seriya`) : null,
          A.pending() ? h('div', { class: 'note' }, '📥 Yuborilishi kutilayotgan javoblar bor') : null);
        window.scrollTo(0, y);
      };
      const cm = A.peek('/me'), cs = A.peek('/subjects');
      paint(cm, cs);
      const [m, subjects] = await Promise.all([A.me(), A.subjects()]);
      if (!['', '#', '#/'].includes(location.hash)) return;
      if (!cm || !cs || JSON.stringify([m, subjects]) !== JSON.stringify([cm, cs])) paint(m, subjects);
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
            h('span', { class: 'grow' }, h('b', null, `${i + 1}-mavzu. ${t.title}`), h('div', { class: 'mu' }, !t.unlocked ? 'Oldingi mavzudan 70% kerak' : t.hasQuestions === false ? 'Savollar tez orada' : t.best == null ? (t.keyed ? 'Pass Key bilan ochilgan' : 'Boshlanmagan') : `Eng yaxshi natija: ${t.best}%`)),
            t.best != null && h('b', null, t.best + '%')];
          if (can) return h('a', { class: 'card', href: `#/test/${t.id}` }, body);
          if (t.unlocked) return h('div', { class: 'card locked', 'aria-disabled': 'true' }, body);
          return h('div', { class: 'card', style: 'flex-wrap:wrap' }, body,
            h('button', { class: 'btn gold', style: 'width:100%;min-height:42px', onclick: async (e) => {
              if (!confirm(`Pass Key: "${t.title}" mavzusini ${KEY_PRICE} dinorga ochasizmi?`)) return;
              e.target.disabled = true;
              try { await A.passKey(t.id); me = await A.me(); screens.subject(slug); } catch (err) { e.target.disabled = false; alert(errText(err)); }
            } }, `🔑 Pass Key bilan ochish · ${KEY_PRICE} dinor`));
        }));
    },
    async test(id) {
      setNav(null); loading();
      const qs = await A.questions(id);
      if (!qs.length) return show(h('p', null, 'Bu mavzuda hali savol yo\'q.'), h('a', { class: 'btn', href: '#/subjects' }, 'Orqaga'));
      runQuiz(qs, async (answers) => ({ ...(await A.submit(id, answers)), topicId: Number(id) }), '#/subjects');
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
      const stat = (v, l) => h('div', { class: 'card stat' }, h('b', null, v), h('span', { class: 'mu' }, l));
      show(h('h1', null, 'Natijalar'),
        h('div', { class: 'grid', style: 'grid-template-columns:repeat(3,1fr)' }, stat(s.tests, 'Yechilgan test'), stat(s.accuracy == null ? '—' : s.accuracy + '%', "To'g'ri javob"), stat(s.streak + ' kun', 'Seriya')),
        h('a', { class: 'card', href: '#/wallet' }, h('span', { class: 'ico' }, '🪙'), h('span', { class: 'grow' }, h('b', null, s.dinor + ' dinor'), h('div', { class: 'mu' }, 'Hamyon, o\'tkazma, Pass Key'))),
        h('a', { class: 'card', href: '#/tutor' }, h('span', { class: 'ico' }, '🤖'), h('span', { class: 'grow' }, h('b', null, 'AI ustoz'), h('div', { class: 'mu' }, 'Qiyin mavzuni so\'rang, tushuntirib beradi'))),
        h('a', { class: 'card', href: '#/rating' }, h('span', { class: 'ico' }, '🏆'), h('span', { class: 'grow' }, h('b', null, 'Reyting'), h('div', { class: 'mu' }, 'Eng ko\'p dinor topganlar'))),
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
        r.kind !== 'mistakes' && r.review.some((x) => !x.ok) ? h('a', { class: 'btn gold', href: '#/tutor/' + (r.topicId || '') }, '🤖 AI ustoz bilan maslahatlashish') : null,
        r.kind !== 'mistakes' && r.review.some((x) => !x.ok) ? h('a', { class: 'btn ghost', href: '#/results' }, 'Xatolar daftari') : null);
    },
    async duels() {
      if (isTeacher()) return route('#/');
      setNav('duels'); loading();
      const r = await A.duels();
      const sec = (t) => h('h2', null, t);
      const stakeTxt = (n) => (n ? `🪙 ${n} dinor` : 'Do\'stona (dinorsiz)');
      const status = (d) => d.result === 'win' ? `🏆 G'alaba +${d.prize}` : d.result === 'lose' ? '❌ Mag\'lubiyat' : d.result === 'draw' ? '🤝 Durang' : d.result === 'expired' ? '⌛ Muddati tugadi'
        : d.can_play ? '▶️ Sizning navbatingiz' : d.status === 'open' ? '⏳ Raqib kutilmoqda' : '⏳ Raqib o\'ynayapti';
      show(h('div', { class: 'row' }, h('h1', null, '⚔️ Bellashuv'), h('a', { class: 'pill', href: '#/wallet' }, '🪙 ' + r.dinor)),
        h('p', { class: 'mu', style: 'margin:0' }, "Bir xil 5 ta savol: ko'p to'g'ri javob bergan yutadi, teng bo'lsa tezroq javob bergan. Stavka bo'lsa g'olib ikkalasini oladi (1 dinor komissiya)."),
        h('a', { class: 'btn gold', href: '#/duel-new' }, '＋ Yangi bellashuv'),
        r.open.length ? sec('Chaqiriqlar') : null,
        r.open.map((o) => h('div', { class: 'card', style: 'flex-wrap:wrap' }, h('span', { class: 'ico' }, '⚔️'),
          h('span', { class: 'grow' }, h('b', null, o.creator), h('div', { class: 'mu' }, `${o.topic} · ${stakeTxt(o.stake)}`)),
          h('button', { class: 'btn', style: 'min-height:40px', onclick: async (e) => {
            e.currentTarget.disabled = true;
            try { await A.joinDuel(o.id); location.hash = '#/duel/' + o.id; } catch (err) { alert(errText(err)); route(); }
          } }, 'Qabul qilish'))),
        sec('Mening bellashuvlarim'),
        r.mine.length ? r.mine.map((d) => h('a', { class: 'card', href: '#/duel/' + d.id, style: d.can_play ? 'border-color:var(--gold)' : '' }, h('span', { class: 'ico' }, d.result === 'win' ? '🏆' : '⚔️'),
          h('span', { class: 'grow' }, h('b', null, d.opponent ? 'Raqib: ' + d.opponent : 'Raqib kutilmoqda'), h('div', { class: 'mu' }, `${d.topic} · ${stakeTxt(d.stake)}`), h('div', null, status(d)))))
          : h('p', { class: 'mu' }, 'Hali bellashuv yo\'q. Birinchisini boshlang!'));
    },
    async duelnew() {
      if (isTeacher()) return route('#/');
      setNav('duels'); loading();
      const [topics, w] = await Promise.all([A.duelTopics(), A.duels()]);
      if (!topics.length) return show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/duels', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Yangi bellashuv')),
        h('p', { class: 'mu' }, "Bellashuv uchun kamida 3 ta savoli bor ochiq mavzu kerak. Avval biror mavzuda test yeching."));
      let stake = 0;
      const sel = h('select', { class: 'opt', 'aria-label': 'Mavzu' }, topics.map((t) => h('option', { value: t.id }, `${t.subject}: ${t.title}`)));
      const code = h('input', { class: 'opt', placeholder: "Do'st kodi (ixtiyoriy)", maxlength: 8, style: 'text-transform:uppercase', 'aria-label': "Do'st kodi" });
      const chips = [0, 10, 25, 50].map((n) => h('button', { class: n === 0 ? 'btn' : 'btn ghost', style: 'min-height:42px;flex:1', 'aria-pressed': n === 0 ? 'true' : 'false', disabled: n > w.dinor,
        onclick: () => { stake = n; chips.forEach((c, i) => { const on = [0, 10, 25, 50][i] === n; c.className = on ? 'btn' : 'btn ghost'; c.setAttribute('aria-pressed', on ? 'true' : 'false'); }); } }, n ? n + '🪙' : 'Tekin'));
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/duels', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Yangi bellashuv')),
        h('label', null, 'Mavzu'), sel, h('label', null, 'Stavka'), h('div', { class: 'row', style: 'gap:8px' }, chips),
        h('p', { class: 'mu', style: 'margin:0' }, `Hamyoningizda ${w.dinor} dinor. Stavka darrov yechiladi; raqib topilmasa 24 soatdan keyin qaytadi.`),
        h('label', null, "Do'stni chaqirish"), code,
        h('button', { class: 'btn', onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { const r = await A.createDuel(Number(sel.value), stake, code.value.trim()); location.hash = '#/duel/' + r.id; }
          catch (err) { e.currentTarget.disabled = false; alert(errText(err)); }
        } }, 'Chaqiriq yuborish'));
    },
    async duel(id) {
      if (isTeacher()) return route('#/');
      setNav('duels'); loading();
      const d = await A.duel(id);
      const back = h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/duels', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Bellashuv'));
      const sec = (n) => (n == null ? '—' : (n / 1000).toFixed(1) + ' s');
      const info = h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch' }, h('b', null, `${d.subject}: ${d.topic}`),
        h('div', { class: 'mu' }, `${d.total} ta savol · ${d.stake ? d.stake + ' dinor stavka · g\'olibga ' + d.prize : 'dinorsiz (do\'stona)'}`), d.opponent ? h('div', null, 'Raqib: ' + d.opponent) : h('div', { class: 'mu' }, 'Raqib hali qo\'shilmagan'));
      if (d.can_play) {
        return show(back, info, h('p', { class: 'mu', style: 'margin:0' }, d.started ? "Siz allaqachon boshlagansiz: vaqt ketmoqda!" : 'Boshlaganingizda vaqt hisoblana boshlaydi. Tez va to\'g\'ri javob bering.'),
          h('button', { class: 'btn gold', onclick: async (e) => {
            e.currentTarget.disabled = true; loading();
            try {
              const qs = await A.duelQuestions(id);
              setNav(null);
              runQuiz(qs, (answers) => A.duelSubmit(id, answers), '#/duels', () => screens.duel(id));
            } catch (err) { alert(errText(err)); screens.duel(id); }
          } }, d.started ? 'Davom etish' : '▶️ Boshlash'));
      }
      const res = d.result;
      show(back, info,
        res ? h('section', { class: 'hero' }, h('div', { style: 'font-size:34px;font-weight:700' }, res === 'win' ? '🏆 G\'alaba!' : res === 'lose' ? 'Mag\'lubiyat' : res === 'draw' ? '🤝 Durang' : '⌛ Muddati tugadi'),
            res === 'win' && d.stake ? h('div', null, `+${d.prize} dinor hamyoningizda`) : res === 'draw' || res === 'expired' ? h('div', null, d.stake ? 'Stavkangiz qaytarildi.' : '') : h('div', null, d.stake ? `Stavka (${d.stake} dinor) raqibga ketdi.` : 'Keyingisida omad!'))
            : h('div', { class: 'note' }, d.mine.done ? "Natijangiz saqlandi. Raqib o'ynagach natija shu yerda chiqadi." : 'Raqib qo\'shilishini kuting.'),
        d.mine.done ? h('div', { class: 'card' }, h('span', { class: 'grow' }, h('b', null, 'Siz'), h('div', { class: 'mu' }, `${d.mine.score}/${d.total} · ${sec(d.mine.ms)}`)),
          d.theirs.score != null ? h('span', { class: 'grow' }, h('b', null, d.opponent || 'Raqib'), h('div', { class: 'mu' }, `${d.theirs.score}/${d.total} · ${sec(d.theirs.ms)}`)) : null) : null,
        h('a', { class: 'btn', href: '#/duels' }, 'Bellashuvlarga qaytish'));
    },
    async tutor(topicId) {
      setNav('tutor');
      const tid = Number(topicId) || 0, key = tid || 'g';
      const msgs = (chats[key] = chats[key] || []);
      let info = { left: null, limit: 20, voice: false };
      try { info = await A.tutorLeft(); } catch (e) { if (e.message === 'unauthorized') return; }
      const canMic = !!(info.voice && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
      const list = h('div', { class: 'chat', role: 'log', 'aria-live': 'polite' });
      const leftEl = h('span', { class: 'pill' });
      const setLeft = (n) => { info.left = n; leftEl.textContent = n == null ? '' : `${n} ta savol qoldi`; };
      const notice = (t) => { const el = h('div', { class: 'note', role: 'alert' }, t); list.append(el); setTimeout(() => el.remove(), 6000); el.scrollIntoView({ block: 'nearest' }); };
      const plain = (t) => String(t).replace(/[*_#`]+/g, '').trim();

      async function speak(text, btn) {
        btn.disabled = true; btn.textContent = '⏳ Yuklanmoqda…';
        try {
          const url = URL.createObjectURL(await A.tts(text));
          const au = new Audio(url); au.onended = () => URL.revokeObjectURL(url);
          await au.play(); btn.textContent = '🔊 Qayta tinglash';
        } catch (e) { btn.textContent = '🔊 Tinglash'; if (e.message !== 'unauthorized') notice(errText(e)); }
        btn.disabled = false;
      }
      function bubble(role, text) {
        const el = h('div', { class: 'msg ' + (role === 'user' ? 'me' : 'ai') }, plain(text));
        if (role !== 'user' && info.voice && text !== '…') el.append(h('button', { class: 'spk', onclick: (e) => speak(text, e.currentTarget) }, '🔊 Tinglash'));
        list.append(el); el.scrollIntoView({ block: 'nearest' });
        return el;
      }
      if (!msgs.length) msgs.push({ role: 'model', local: true, text: tid ? "Salom! Men AI ustozman. Shu mavzuda nima qiyin tuyuldi? Qaysi joyini tushunmadingiz?" : "Salom! Men AI ustozman. Qaysi fan yoki mavzuda qiynalyapsiz? Savolingizni yozing." });
      msgs.forEach((m) => bubble(m.role, m.text));

      const input = h('textarea', { rows: 1, maxlength: 1000, placeholder: 'Savolingizni yozing…', 'aria-label': 'Savol' });
      let busy = false;
      const sendBtn = h('button', { class: 'btn', 'aria-label': 'Yuborish', onclick: () => send(input.value) }, '➤');
      async function send(text) {
        text = String(text).trim();
        if (!text || busy) return;
        if (chips) chips.remove();
        busy = true; sendBtn.disabled = true; input.value = '';
        const hist = msgs.filter((m) => !m.local).slice(-6).map((m) => ({ role: m.role, text: m.text }));
        msgs.push({ role: 'user', text }); bubble('user', text);
        const wait = bubble('model', '…');
        try {
          const r = await A.tutor(text, tid, hist);
          msgs.push({ role: 'model', text: r.reply }); wait.remove(); bubble('model', r.reply); setLeft(r.left);
        } catch (e) {
          msgs.pop(); wait.remove();
          if (e.message === 'unauthorized') return;
          input.value = text; notice(errText(e));
          if (e.message === 'daily_limit') setLeft(0);
        }
        busy = false; sendBtn.disabled = false; input.focus();
      }

      let rec = null, timer = null;
      const micBtn = canMic ? h('button', { class: 'btn ghost', 'aria-label': 'Gapirib yozish', onclick: async () => {
        if (rec) { rec.stop(); return; }
        let stream;
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return notice('Mikrofonga ruxsat berilmadi.'); }
        const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
        const chunks = [];
        rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
        rec.onstop = async () => {
          clearTimeout(timer); stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: (rec && rec.mimeType) || mime || 'audio/webm' });
          rec = null; micBtn.classList.remove('rec'); micBtn.textContent = '🎤';
          if (blob.size < 1500) return notice('Ovoz juda qisqa. Qayta urinib ko\'ring.');
          micBtn.disabled = true; micBtn.textContent = '⏳';
          try { const r = await A.stt(blob); input.value = (input.value + ' ' + r.text).trim(); input.focus(); }
          catch (e) { if (e.message !== 'unauthorized') notice(errText(e)); }
          micBtn.disabled = false; micBtn.textContent = '🎤';
        };
        rec.start(); micBtn.classList.add('rec'); micBtn.textContent = '⏹';
        timer = setTimeout(() => { if (rec) rec.stop(); }, 45000);
      } }, '🎤') : null;

      let chips = !msgs.some((m) => !m.local) ? h('div', { class: 'chips' }, (tid
        ? ['Bu mavzuni sodda tushuntir', 'Xatolarimni tushuntirib ber', 'Meni sinab ko\'r']
        : ['Tarixdan yordam kerak', 'Matematikada qiynalyapman', 'Qanday yaxshi o\'qiyman?']).map((t) => h('button', { onclick: (e) => { e.currentTarget.parentNode.remove(); send(t); } }, t))) : null;
      setLeft(info.left);
      show(h('div', { class: 'row' }, h('div', { class: 'row', style: 'justify-content:flex-start' }, tid ? h('a', { class: 'pill', href: '#/results', 'aria-label': 'Orqaga' }, '←') : null, h('h1', null, '🤖 AI ustoz')), leftEl),
        A.demo && h('div', { class: 'note' }, 'Demo rejim: javoblar namunaviy.'),
        list, chips,
        h('div', { class: 'composer' }, micBtn, input, sendBtn),
        h('p', { class: 'mu' }, "AI xato qilishi mumkin: muhim sana va faktlarni darslikdan tekshiring. Ism, telefon kabi shaxsiy ma'lumot yozmang."));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(input.value); } });
    },
    async teacher() {
      if (!isTeacher()) return route('#/');
      setNav('teacher'); loading();
      const o = await A.teacherOverview();
      const stat = (v, l) => h('div', { class: 'card stat' }, h('b', null, v), h('span', { class: 'mu' }, l));
      show(h('div', { class: 'row' }, h('h1', null, 'Ustoz paneli')),
        h('div', { class: 'grid', style: 'grid-template-columns:repeat(3,1fr)' }, stat(o.students, "O'quvchi"), stat(`${o.active7}/${o.students}`, 'Haftada faol'), stat(o.accuracy == null ? '—' : o.accuracy + '%', "O'rtacha natija")),
        h('a', { class: 'card', href: '#/topicset' }, h('span', { class: 'ico' }, '🖼️'), h('span', { class: 'grow' }, h('b', null, 'Mavzu sozlamalari'), h('div', { class: 'mu' }, 'Muqova rasmi, vaqt, videodarslar'))),
        h('a', { class: 'card', href: '#/import' }, h('span', { class: 'ico' }, '📥'), h('span', { class: 'grow' }, h('b', null, 'Excel dan savol yuklash'), h('div', { class: 'mu' }, '.xlsx, CSV yoki nusxalab qo\'yish'))),
        h('a', { class: 'card', href: '#/questions' }, h('span', { class: 'ico' }, '📝'), h('span', { class: 'grow' }, h('b', null, 'Savollar'), h('div', { class: 'mu' }, "Ko'rish va o'chirish"))),
        o.weak.length ? h('section', null, h('h2', null, 'Zaif mavzular'), o.weak.map((w) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;margin-bottom:8px' }, h('div', { class: 'row' }, h('span', null, w.title), h('b', null, w.pct + '%')), bar(w.pct)))) : null,
        o.attention.length ? h('section', null, h('h2', null, "E'tibor kerak"), o.attention.map((s) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, s.name), h('div', { class: 'mu' }, s.reason === 'low' ? `Natija past: ${s.pct}%` : s.last_active ? `Oxirgi faollik: ${s.last_active}` : 'Hali kirmagan')))) ) : h('p', { class: 'mu' }, "Hozircha e'tibor talab qiladigan o'quvchi yo'q."));
    },
    async questions(topicId) {
      if (!isTeacher()) return route('#/');
      setNav('teacher'); loading();
      if (!topicId) {
        const topics = await A.teacherTopics();
        const bySubject = {};
        topics.forEach((t) => (bySubject[t.subject] = bySubject[t.subject] || []).push(t));
        return show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/teacher', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Savollar')),
          h('p', { class: 'mu' }, 'Mavzuni oching: savollar va AI ustoz uchun konspekt.'),
          Object.entries(bySubject).map(([s, list]) => h('section', null, h('h2', null, s), list.map((t) =>
            h('a', { class: 'card', style: 'margin-bottom:8px', href: `#/questions/${t.id}` }, h('span', { class: 'grow' }, h('b', null, t.title)), h('span', { class: 'mu' }, t.questions + ' ta'))))));
      }
      const [qs, saved] = await Promise.all([A.teacherQuestions(topicId), A.teacherNotes(topicId)]);
      const notes = h('textarea', { class: 'opt', rows: '8', maxlength: '6000', 'aria-label': 'AI ustoz uchun konspekt', placeholder: "Masalan:\nAmir Temur 1336-yil 9-aprelda tug'ilgan.\n1370-yilda hokimiyatga kelgan." });
      notes.value = saved.notes;
      const noteMsg = h('p', { role: 'status', style: 'margin:0;min-height:20px' });
      const noteCard = h('form', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px', onsubmit: async (e) => {
        e.preventDefault(); noteMsg.textContent = 'Saqlanmoqda…'; noteMsg.style.color = '';
        try { await A.teacherTopicUpdate(Number(topicId), { notes: notes.value }); noteMsg.textContent = 'Saqlandi. AI ustoz endi shunga tayanadi.'; noteMsg.style.color = 'var(--ok)'; }
        catch (x) { noteMsg.textContent = errText(x); noteMsg.style.color = 'var(--bad)'; }
      } }, h('b', null, '📝 AI ustoz uchun konspekt'), h('div', { class: 'mu' }, "Darslikdagi muhim sana, ism va faktlarni yozing (6000 belgigacha)."), notes, noteMsg, h('button', { class: 'btn', type: 'submit' }, 'Konspektni saqlash'));
      const sel = new Set();
      const del = h('button', { class: 'btn', style: 'background:var(--bad)', disabled: true, onclick: async () => {
        if (!confirm(`${sel.size} ta savol o'chirilsinmi?`)) return;
        await A.deleteQuestions([...sel]); screens.questions(topicId);
      } }, "Tanlanganlarni o'chirish");
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/questions', 'aria-label': 'Orqaga' }, '←'), h('h1', null, `${qs.length} ta savol`)),
        noteCard,
        qs.length ? null : h('p', { class: 'mu' }, "Bu mavzuda savol yo'q."),
        qs.map((q) => h('label', { class: 'card', style: 'align-items:flex-start' },
          h('input', { type: 'checkbox', 'aria-label': 'Tanlash', style: 'width:20px;height:20px;margin-top:2px', onchange: (e) => { e.target.checked ? sel.add(q.id) : sel.delete(q.id); del.disabled = !sel.size; } }),
          h('span', { class: 'grow' }, h('b', null, q.text), q.options.map((o, i) => h('div', { class: 'mu', style: i === q.correct ? 'color:var(--ok);font-weight:600' : '' }, `${'ABCD'[i]}) ${o}${i === q.correct ? ' ✓' : ''}`)),
            q.explanation && h('div', { class: 'mu', style: 'margin-top:4px' }, '💡 ' + q.explanation)))),
        qs.length ? del : null);
    },
    async import() {
      if (!isTeacher()) return route('#/');
      setNav('teacher'); loading();
      const topics = await A.teacherTopics();
      const subjects = [...new Map(topics.map((t) => [t.subject_slug, t.subject])).entries()];
      const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
      const sSel = h('select', { class: 'opt' }, subjects.map(([slug, title]) => h('option', { value: slug }, title)));
      const tSel = h('select', { class: 'opt' });
      const newTitle = h('input', { class: 'opt', placeholder: 'Yangi mavzu nomi', maxlength: '120', hidden: true });
      const fillTopics = () => {
        tSel.replaceChildren(...topics.filter((t) => t.subject_slug === sSel.value).map((t) => h('option', { value: t.id }, `${t.title} (${t.questions} ta)`)), h('option', { value: 'new' }, '➕ Yangi mavzu'));
        newTitle.hidden = tSel.value !== 'new';
      };
      sSel.addEventListener('change', fillTopics); tSel.addEventListener('change', () => { newTitle.hidden = tSel.value !== 'new'; }); fillTopics();
      const paste = h('textarea', { class: 'opt', rows: '5', placeholder: "Excel'dan qatorlarni nusxalab shu yerga qo'ying", 'aria-label': 'Nusxalangan matn', style: 'font:13px monospace' });
      const out = h('div', { 'aria-live': 'polite' });
      let parsed = null;
      const preview = (grid) => {
        parsed = QImport.parseGrid(grid);
        const { questions, errors } = parsed, meta = grid.meta || null;
        if (meta) { tSel.value = 'new'; newTitle.hidden = false; if (!newTitle.value.trim()) newTitle.value = meta.title; }
        out.replaceChildren(
          h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch' },
            meta ? h('div', { class: 'mu' }, `Mavzu: ${meta.title}` + (meta.minutes ? ` · ${meta.minutes} daqiqa` : '') + (meta.image ? ' · muqova bor' : '')) : null,
            meta && meta.tasks.length ? h('div', { class: 'mu' }, 'Topshiriqlar: ' + meta.tasks.map((t) => ({ match: '🔗 moslashtirish', cw: '🧩 krossvord', venn: '⭕ Eyler-Venn' })[t.type]).join(', ')) : null,
            h('b', null, `✅ ${questions.length} ta savol tayyor` + (errors.length ? `, ❌ ${errors.length} ta xato` : '')),
            errors.slice(0, 8).map((e) => h('div', { class: 'mu', style: 'color:var(--bad)' }, `${e.line}-qator: ${e.msg}`)),
            errors.length > 8 && h('div', { class: 'mu' }, `…yana ${errors.length - 8} ta`),
            questions.slice(0, 3).map((q) => h('div', { class: 'mu' }, `• ${q.text} → ${q.options[q.correct]}`))),
          questions.length || (meta && meta.tasks.length) ? h('button', { class: 'btn', onclick: async (e) => {
            e.target.disabled = true;
            try {
              let id = tSel.value;
              if (id === 'new') { const title = newTitle.value.trim(); if (!title) { newTitle.focus(); e.target.disabled = false; return; } id = (await A.createTopic(sSel.value, title)).id; }
              const fresh = tSel.value === 'new';
              const res = questions.length ? await A.importQuestions(Number(id), questions.map(({ line, ...q }) => q)) : { added: 0, skipped: 0 };
              let taskNote = '';
              if (meta && meta.tasks.length) { try { const tr = await A.teacherTasksAdd(Number(id), meta.tasks); taskNote = ` Topshiriqlar: ${tr.added} ta.`; } catch (x) { taskNote = " Topshiriqlarni yuklab bo'lmadi: ma'lumot noto'g'ri (krossvorddagi harflar mos kelishini va juftliklar takrorlanmasligini tekshiring)."; } }
              if (fresh && meta && (meta.minutes || meta.image)) { try { await A.teacherTopicUpdate(Number(id), { title: newTitle.value.trim(), minutes: meta.minutes, ...(meta.image ? { image: meta.image } : {}) }); } catch (x) {} }
              out.replaceChildren(h('div', { class: 'note' }, `Yuklandi: ${res.added} ta yangi savol` + (res.skipped ? `, ${res.skipped} tasi oldin bor edi (o'tkazib yuborildi)` : '') + '.' + taskNote),
                h('a', { class: 'btn', href: `#/questions/${id}` }, "Savollarni ko'rish"));
            } catch (err) { e.target.disabled = false; out.prepend(h('div', { class: 'note' }, 'Yuklashda xatolik. Qayta urinib ko\'ring.')); }
          } }, `Yuklash (${questions.length} ta savol${meta && meta.tasks.length ? ' + ' + meta.tasks.length + ' topshiriq' : ''})`) : null);
      };
      const file = h('input', { type: 'file', accept: '.xlsx,.csv,.txt,.json,application/json', class: 'opt', 'aria-label': 'Fayl tanlash', onchange: async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { preview(await QImport.readFile(f)); } catch (err) { out.replaceChildren(h('div', { class: 'note' }, err.message || "Faylni o'qib bo'lmadi")); }
      } });
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/teacher', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Savol yuklash')),
        h('div', { class: 'note' }, h('b', null, 'Ustunlar: '), "Savol | A | B | C | D | To'g'ri javob (A–D) | Tushuntirish. Birinchi qator sarlavha bo'lishi mumkin. Yoki eski Tarixchi .json fayli: test (QZ) va to'g'ri/noto'g'ri (TF) yuklanadi."),
        h('button', { class: 'btn ghost', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([QImport.template()], { type: 'text/csv' })), download: 'tarixchi-namuna.csv' }); a.click(); URL.revokeObjectURL(a.href); } }, 'Namuna faylni yuklab olish'),
        h('button', { class: 'btn ghost', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([QImport.vennTemplate()], { type: 'application/json' })), download: 'eyler-venn-namuna.json' }); a.click(); URL.revokeObjectURL(a.href); } }, 'Namuna JSON (Eyler-Venn, moslashtirish, krossvord)'),
        field('Fan', sSel), field('Mavzu', tSel), newTitle,
        field('Excel (.xlsx) yoki CSV fayl', file),
        field("Yoki nusxalab qo'ying", paste),
        h('button', { class: 'btn ghost', onclick: () => { try { preview(/^\s*\{/.test(paste.value) ? QImport.fromJson(paste.value) : QImport.parseDelimited(paste.value)); } catch (err) { out.replaceChildren(h('div', { class: 'note' }, err.message)); } } }, 'Matnni tekshirish'),
        out);
    },
    async wallet() {
      setNav('results'); loading();
      const w = await A.wallet();
      const to = h('input', { class: 'opt', placeholder: 'Qabul qiluvchi kodi', maxlength: '8', autocapitalize: 'characters', 'aria-label': 'Qabul qiluvchi kodi', style: 'text-transform:uppercase' });
      const amt = h('input', { class: 'opt', type: 'number', inputmode: 'numeric', min: '1', max: '1000', placeholder: 'Miqdor (dinor)', 'aria-label': 'Miqdor' });
      const msg = h('div', { 'aria-live': 'polite' });
      const btn = h('button', { class: 'btn', onclick: async () => {
        const n = Number(amt.value);
        if (!to.value.trim() || !Number.isInteger(n)) { msg.replaceChildren(h('div', { class: 'note' }, 'Kod va butun son kiriting.')); return; }
        if (!confirm(`${n} dinor yuborilsinmi? Komissiya: ${w.fee} dinor.`)) return;
        btn.disabled = true;
        try { const r = await A.send(to.value.trim(), n); me = await A.me(); await screens.wallet(); document.getElementById('app').prepend(h('div', { class: 'note', style: 'margin:12px 20px 0' }, `✅ ${r.to} ga ${r.sent} dinor yuborildi.`)); }
        catch (err) { btn.disabled = false; msg.replaceChildren(h('div', { class: 'note' }, errText(err))); }
      } }, 'Yuborish');
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/results', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Hamyon')),
        h('section', { class: 'hero' }, h('span', { style: 'opacity:.8' }, 'BALANS'), h('div', { style: 'font-size:36px;font-weight:700' }, '🪙 ' + w.dinor),
          h('div', { class: 'row' }, h('span', null, 'Mening kodim: ', h('b', { style: 'letter-spacing:2px' }, w.code)),
            h('button', { class: 'pill', style: 'color:#101828', onclick: async (e) => { try { await navigator.clipboard.writeText(w.code); e.target.textContent = 'Nusxalandi ✓'; } catch (err) { e.target.textContent = w.code; } } }, 'Nusxalash'))),
        h('div', { class: 'note' }, `🔑 Pass Key: ${w.keyPrice} dinor. Qulflangan mavzuni 70% natijasiz ochadi.`),
        h('section', { style: 'display:flex;flex-direction:column;gap:10px' }, h('h2', { style: 'margin:0' }, 'Dinor yuborish'), to, amt, h('div', { class: 'mu' }, `Komissiya: ${w.fee} dinor.`), btn, msg),
        h('h2', null, 'Tarix'), w.tx.length ? w.tx.map((x) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, reasonText(x.reason)), h('div', { class: 'mu' }, String(x.created_at).slice(0, 10))),
          h('b', { style: `color:${x.amount > 0 ? 'var(--ok)' : 'var(--bad)'}` }, (x.amount > 0 ? '+' : '') + x.amount))) : h('p', { class: 'mu' }, 'Hali amal yo\'q.'));
    },
    async rating(period) {
      setNav('results'); loading();
      const p = period === 'all' ? 'all' : 'week';
      const r = await A.leaderboard(p);
      const medal = (n) => (n === 1 ? '🥇' : n === 2 ? '🥈' : n === 3 ? '🥉' : n);
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/results', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Reyting')),
        h('div', { class: 'row', style: 'justify-content:flex-start' }, [['week', 'Bu hafta'], ['all', 'Hamma vaqt']].map(([k, l]) => h('a', { class: k === p ? 'btn' : 'btn ghost', style: 'min-height:38px', href: '#/rating/' + k, 'aria-current': k === p ? 'page' : false }, l))),
        h('div', { class: 'card' }, h('span', { class: 'ico' }, '🏆'), h('span', { class: 'grow' }, h('b', null, r.me.place ? `Sizning o'rningiz: ${r.me.place}` : 'Reytingda hali yo\'qsiz'), h('div', { class: 'mu' }, `${r.me.pts} dinor topilgan`))),
        r.top.length ? r.top.map((x) => h('div', { class: 'card', style: x.me ? 'border:2px solid var(--gold)' : '' }, h('b', { style: 'width:32px;text-align:center' }, medal(x.place)), h('span', { class: 'grow' }, x.name + (x.me ? ' (siz)' : '')), h('b', null, x.pts))) : h('p', { class: 'mu' }, 'Hali hech kim dinor topmagan. Birinchi bo\'ling!'),
        h('p', { class: 'mu' }, "Reyting topilgan dinor bo'yicha tuziladi. Sarflash o'rningizni tushirmaydi."));
    },
    login() {
      setNav(null); me = null;
      const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
      const err = h('p', { role: 'alert', style: 'color:var(--bad);margin:0;min-height:20px' });
      const u = h('input', { class: 'inp', name: 'username', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', maxlength: '40', required: true });
      const p = h('input', { class: 'inp', name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '200', required: true });
      const btn = h('button', { class: 'btn glow', type: 'submit' }, 'Kirish →');
      const form = h('form', { style: 'display:flex;flex-direction:column;gap:12px', onsubmit: async (e) => {
        e.preventDefault(); err.textContent = ''; btn.disabled = true;
        try { await A.login(u.value.trim(), p.value); me = null; location.replace('#/'); }
        catch (x) { err.textContent = errText(x); btn.disabled = false; p.value = ''; p.focus(); }
      } }, field('Login', u), field('Parol', eye(p)), err, btn);
      show(h('div', { class: 'login screen-inner', style: 'display:flex;flex-direction:column' },
        h('div', { class: 'ltheme' }, themeBtn()),
        h('div', { class: 'lgb' }, [['uz', "O'zbekcha"], ['ru', 'Русский'], ['en', 'English']].map(([k, l]) => h('button', { type: 'button', 'data-notr': '', class: window.I18N.lang === k ? 'on' : '', onclick: () => changeLang(k) }, l))),
        h('div', { class: 'logo', 'aria-hidden': 'true' }, 'T'),
        h('div', null, h('h1', { class: 'brand', 'data-notr': '' }, 'TARIXCHI 2.0'), h('p', { class: 'tagline' }, 'Testlar, AI ustoz va bilim poygasi')),
        h('div', { class: 'glass' }, form),
        h('p', { class: 'mu', style: 'margin:0' }, "Login va parolni o'qituvchingiz yoki administrator beradi.")));
    },
    async profile() {
      setNav('home'); loading();
      me = await A.me(); setNav('home');
      const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
      const pw = (name, ac) => h('input', { class: 'opt', type: 'password', name, autocomplete: ac, maxlength: '72', required: true });
      const old = pw('old', 'current-password'), n1 = pw('n1', 'new-password'), n2 = pw('n2', 'new-password');
      const msg = h('p', { role: 'status', style: 'margin:0;min-height:20px' });
      const form = h('form', { style: 'display:flex;flex-direction:column;gap:12px', onsubmit: async (e) => {
        e.preventDefault(); msg.style.color = 'var(--bad)'; msg.textContent = '';
        if (n1.value !== n2.value) { msg.textContent = 'Yangi parollar bir xil emas.'; return; }
        try { await A.changePassword(old.value, n1.value); msg.style.color = 'var(--ok)'; msg.textContent = "Parol almashtirildi."; form.reset(); }
        catch (x) { msg.textContent = errText(x); }
      } }, h('h2', { style: 'margin:0' }, 'Parolni almashtirish'), field('Joriy parol', eye(old)), field('Yangi parol (kamida 6 belgi)', eye(n1)), field('Yangi parolni takrorlang', eye(n2)), msg, h('button', { class: 'btn', type: 'submit' }, 'Saqlash'));
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Profil')),
        h('div', { class: 'card' }, h('span', { class: 'ico' }, '👤'), h('span', { class: 'grow' }, h('b', null, me.name), h('div', { class: 'mu' }, 'Login: ' + (me.username || '—')))),
        me.role === 'admin' ? h('a', { class: 'card', href: '#/admin' }, h('span', { class: 'ico' }, '⚙️'), h('span', { class: 'grow' }, h('b', null, 'Boshqaruv'), h('div', { class: 'mu' }, 'Alohida parol bilan ochiladi'))) : null,
        form,
        h('button', { class: 'btn ghost', onclick: async () => { await A.logout(); me = null; location.replace('#/login'); } }, 'Chiqish'));
    },
    async admin(sub) {
      if (!me || me.role !== 'admin') return route('#/');
      setNav('home'); loading();
      const st = await A.adminStatus();
      if (!st.unlocked) {
        const pw = h('input', { class: 'inp', type: 'password', name: 'panel', autocomplete: 'off', maxlength: '200', required: true, 'aria-label': 'Admin paneli paroli' });
        const err = h('p', { role: 'alert', style: 'color:var(--bad);margin:0;min-height:20px' });
        const btn = h('button', { class: 'btn glow', type: 'submit' }, 'Ochish');
        return show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/profile', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Boshqaruv')),
          h('p', { class: 'mu' }, st.configured ? "Bu bo'lim alohida parol bilan ochiladi." : "Admin paneli paroli hali o'rnatilmagan: Cloudflare → Worker → Variables and secrets → ADMIN_PANEL_PASSWORD."),
          h('form', { class: 'glass', style: 'display:flex;flex-direction:column;gap:12px', onsubmit: async (e) => {
            e.preventDefault(); err.textContent = ''; btn.disabled = true;
            try { await A.adminUnlock(pw.value); screens.admin(sub); } catch (x) { err.textContent = errText(x); btn.disabled = false; pw.value = ''; }
          } }, h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, 'Admin paneli paroli', eye(pw)), err, btn));
      }
      if (sub === 'users') return screens.adminUsers();
      if (sub === 'subjects') return screens.adminSubjects();
      if (sub === 'mocks') return screens.mockadmin();
      show(h('div', { class: 'row' }, h('h1', null, 'Boshqaruv'), h('button', { class: 'pill', onclick: async () => { await A.adminLock(); route('#/'); } }, '🔒 Qulflash')),
        h('a', { class: 'card', href: '#/admin/subjects' }, h('span', { class: 'ico' }, '📚'), h('span', { class: 'grow' }, h('b', null, 'Fanlar'), h('div', { class: 'mu' }, "Yangi fan qo'shish, yoqish/o'chirish, sertifikat bo'limi"))),
        h('a', { class: 'card', href: '#/admin/users' }, h('span', { class: 'ico' }, '👥'), h('span', { class: 'grow' }, h('b', null, 'Foydalanuvchilar'), h('div', { class: 'mu' }, 'Login va parol berish, bloklash, rol'))),
        h('a', { class: 'card', href: '#/admin/mocks' }, h('span', { class: 'ico' }, '⏱️'), h('span', { class: 'grow' }, h('b', null, 'MOCK variantlar'), h('div', { class: 'mu' }, 'Milliy sertifikat: variant yuklash, ochiq javoblarni tekshirish'))),
        h('p', { class: 'mu' }, "Panel 30 daqiqadan keyin o'zi qulflanadi."));
    },
    async adminSubjects() {
      setNav('home'); loading();
      const list = await A.adminSubjects();
      const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
      const act = async (fn) => { msg.textContent = ''; try { await fn(); await screens.adminSubjects(); } catch (x) { if (x.message === 'locked') return screens.admin(); msg.textContent = errText(x); } };
      const ic = h('input', { class: 'inp', maxlength: '8', value: '📚', 'aria-label': 'Belgi (emoji)', style: 'width:76px;text-align:center;font-size:22px' });
      const nm = h('input', { class: 'inp', maxlength: '60', placeholder: 'Fan nomi, masalan: Kimyo', required: true, 'aria-label': 'Fan nomi' });
      const SEC = { main: 'Fanlar (asosiy)', uni: '🏛️ Universitet', cert: '🎓 Milliy sertifikat' };
      const secSel = h('select', { class: 'opt', 'aria-label': "Bo'lim" }, Object.entries(SEC).map(([v, l]) => h('option', { value: v }, l)));
      const add = h('form', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px', onsubmit: (e) => { e.preventDefault(); act(() => A.adminSubjectCreate(nm.value.trim(), ic.value.trim(), secSel.value)); } },
        h('b', null, '➕ Yangi fan'), h('div', { class: 'row', style: 'gap:8px' }, ic, nm), h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, "Qaysi bo'limga", secSel), h('button', { class: 'btn', type: 'submit' }, "Fan qo'shish"));
      const toggle = (label, on, fn) => h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:13px' }, h('input', { type: 'checkbox', checked: !!on, style: 'width:18px;height:18px', onchange: (e) => act(() => fn(e.target.checked)) }), label);
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/admin', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Fanlar')), msg, add,
        h('p', { class: 'mu', style: 'margin:0' }, "Fan qo'shgach: Ustoz paneli → \"Excel dan savol yuklash\" orqali mavzu va savollar kiriting. Universitet va Milliy sertifikat bo'limlari alohida: ularga fanni shu yerda tanlab qo'shasiz."),
        list.map((s) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' + (s.active ? '' : ';opacity:.7') },
          h('div', { class: 'row' }, h('span', { class: 'ico' }, s.icon || '📚'), h('span', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'mu' }, `${s.topics} mavzu · ${s.questions} savol · ${SEC[s.section || 'main']}`)),
            h('button', { class: 'pill', 'aria-label': "Nomini o'zgartirish", onclick: () => { const t = prompt('Fan nomi:', s.title); if (t === null) return; const i2 = prompt('Belgi (emoji):', s.icon || '📚'); act(() => A.adminSubjectUpdate(s.id, { title: t.trim() || s.title, icon: (i2 || '').trim() || s.icon || '📚' })); } }, '✏️')),
          h('div', { class: 'row', style: 'justify-content:flex-start;gap:16px' }, toggle('Faol', s.active, (v) => A.adminSubjectUpdate(s.id, { active: v })), (s.section || 'main') === 'main' ? [toggle('🎓 Sertifikat ham', s.cert, (v) => A.adminSubjectUpdate(s.id, { cert: v })), toggle('🏛️ Universitet ham', s.uni, (v) => A.adminSubjectUpdate(s.id, { uni: v }))] : null))));
    },
    async cert() {
      setNav('home'); loading();
      const [subs, hist] = await Promise.all([A.certSubjects(), A.certHistory()]);
      const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
      const start = async (slug, n, btns) => {
        msg.textContent = ''; btns.forEach((b) => { b.disabled = true; });
        try { const ex = await A.certStart(slug, n); runQuiz(ex.questions, (answers) => A.certSubmit(ex.id, answers), '#/cert', certResult, { limitMs: ex.limit_ms }); }
        catch (x) { msg.textContent = errText(x); btns.forEach((b) => { b.disabled = false; }); }
      };
      show(h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Milliy sertifikat')),
        h('div', { class: 'note' }, "Bu rasmiy imtihon emas: vaqt cheklangan sinov mashqi. Savollar fanning barcha mavzularidan tasodifiy olinadi. Har savolga 1,5 daqiqa. Natija va xatolar tahlili oxirida chiqadi, xatolar daftaringizga qo'shiladi."),
        msg,
        subs.length ? subs.map((s) => {
          const counts = [10, 20, 30, 45].filter((n) => n <= s.questions);
          if (!counts.length && s.questions >= 5) counts.push(s.questions);
          const btns = counts.map((n) => h('button', { class: 'btn ghost', style: 'min-height:40px', onclick: () => start(s.slug, n, btns) }, `${n} ta savol`));
          return h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' },
            h('div', { class: 'row' }, h('span', { class: 'ico' }, s.icon || '📚'), h('span', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'mu' }, `${s.questions} ta savol bazada` + (s.best != null ? ` · eng yaxshi: ${s.best}%` : '')))),
            btns.length ? h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, btns) : h('p', { class: 'mu', style: 'margin:0' }, 'Imtihon uchun savollar yetarli emas (kamida 5 ta kerak).'));
        }) : h('p', { class: 'mu' }, "Hozircha sertifikat bo'limiga fan qo'shilmagan. Administrator fanni shu bo'limga qo'shadi."),
        hist.length ? h('section', null, h('h2', null, 'Oxirgi sinovlar'), hist.map((r) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, r.subject), h('div', { class: 'mu' }, String(r.created_at).slice(0, 10))), h('b', null, `${r.score}/${r.total}`)))) : null);
    },
    async adminUsers() {
      if (!me || me.role !== 'admin') return route('#/');
      setNav('home'); loading();
      const users = await A.adminUsers();
      const ROLE = { student: "O'quvchi", teacher: 'Ustoz', admin: 'Admin' };
      const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
      const gradeSel = () => h('select', { class: 'opt' }, h('option', { value: '' }, 'Sinf: —'), Array.from({ length: 11 }, (_, i) => h('option', { value: i + 1 }, `${i + 1}-sinf`)));
      const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
      const creds = h('div');
      const csvCell = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
      const showCreds = (rows) => {
        const text = rows.map((r) => `${r.name} — login: ${r.username} — parol: ${r.password}`).join('\n');
        creds.replaceChildren(h('div', { class: 'note', style: 'display:flex;flex-direction:column;gap:8px' },
          h('b', null, `Login va parollar (${rows.length} ta) — faqat hozir ko'rinadi!`),
          h('p', { style: 'margin:0;font-size:13px' }, "Saqlab oling va foydalanuvchilarga bering. Keyin parolni ko'rib bo'lmaydi, faqat yangisini berish mumkin."),
          h('pre', { style: 'margin:0;white-space:pre-wrap;word-break:break-word;font-size:14px;user-select:all' }, text),
          h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px' },
            h('button', { class: 'btn', onclick: async (e) => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Nusxalandi ✓'; } catch (x) { e.target.textContent = "Nusxalab bo'lmadi: matnni belgilang"; } } }, 'Nusxalash'),
            h('button', { class: 'btn ghost', onclick: () => {
              const csv = '\ufeff' + ['Ism,Login,Parol', ...rows.map((r) => [r.name, r.username, r.password].map(csvCell).join(','))].join('\r\n');
              const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'foydalanuvchilar.csv' });
              document.body.append(a); a.click(); a.remove();
            } }, 'CSV yuklab olish'))));
        creds.scrollIntoView({ block: 'start' });
      };
      // bitta foydalanuvchi
      const nm = h('input', { class: 'opt', maxlength: '80', placeholder: 'Ism familiya', required: true });
      const roleSel = h('select', { class: 'opt' }, Object.entries(ROLE).map(([v, l]) => h('option', { value: v }, l)));
      const g1 = gradeSel();
      const one = h('form', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px', onsubmit: async (e) => {
        e.preventDefault(); msg.textContent = '';
        try { const r = await A.adminCreate({ name: nm.value.trim(), role: roleSel.value, grade: g1.value || null }); pendingCreds = [r]; await screens.adminUsers(); }
        catch (x) { msg.textContent = errText(x); }
      } }, h('b', null, '➕ Yangi foydalanuvchi'), nm, h('div', { class: 'row', style: 'gap:8px' }, roleSel, g1), h('button', { class: 'btn', type: 'submit' }, 'Yaratish va parol berish'));
      // ro'yxat bo'yicha
      const ta = h('textarea', { class: 'opt', rows: '5', placeholder: "Har qatorga bitta ism:\nAli Valiyev\nGulnora Karimova", style: 'resize:vertical' });
      const g2 = gradeSel();
      const bulkBtn = h('button', { class: 'btn', type: 'submit' }, "Hammasini yaratish");
      const bulk = h('form', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px', onsubmit: async (e) => {
        e.preventDefault(); msg.textContent = '';
        const names = [...new Set(ta.value.split('\n').map((x) => x.trim()).filter(Boolean))];
        if (!names.length) return;
        if (names.length > 300) { msg.textContent = "Bir vaqtda 300 tagacha."; return; }
        bulkBtn.disabled = true; const done = [];
        try {
          for (let i = 0; i < names.length; i += 10) { bulkBtn.textContent = `Yaratilmoqda… ${done.length}/${names.length}`; done.push(...await A.adminBulk(names.slice(i, i + 10), g2.value || null)); }
          pendingCreds = done; await screens.adminUsers();
        } catch (x) { msg.textContent = errText(x) + (done.length ? ` (${done.length} ta yaratildi)` : ''); if (done.length) { pendingCreds = done; await screens.adminUsers(); } else { bulkBtn.disabled = false; bulkBtn.textContent = 'Hammasini yaratish'; } }
      } }, h('b', null, "👥 Sinf ro'yxati bo'yicha"), ta, g2, bulkBtn);
      // ro'yxat
      const q = h('input', { class: 'opt', type: 'search', placeholder: 'Ism yoki login bo\'yicha qidirish', 'aria-label': 'Qidirish' });
      const list = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
      const act = async (fn) => { msg.textContent = ''; try { await fn(); } catch (x) { if (x.message === 'locked') return screens.admin(); msg.textContent = errText(x); } };
      const row = (u) => {
        const self = u.id === me.id;
        const roleS = h('select', { class: 'opt', style: 'min-height:38px;padding:6px;width:auto;flex:none', 'aria-label': 'Rol', disabled: self, onchange: (e) => act(async () => { await A.adminUpdate(u.id, { role: e.target.value }); u.role = e.target.value; }) },
          Object.entries(ROLE).map(([v, l]) => h('option', { value: v, selected: v === u.role }, l)));
        return h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' + (u.active ? '' : ';opacity:.6') },
          h('div', { class: 'row' }, h('span', { class: 'grow' }, h('b', null, u.name), h('div', { class: 'mu' }, `${u.username || 'logini yo\'q'}${u.grade ? ' · ' + u.grade + '-sinf' : ''}${u.active ? '' : ' · bloklangan'}`)), roleS),
          h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px' },
            h('button', { class: 'btn ghost', style: 'min-height:38px', onclick: () => act(async () => { if (!confirm(`${u.name} uchun yangi parol berilsinmi? Eski parol ishlamay qoladi.`)) return; const r = await A.adminPassword(u.id); showCreds([{ name: u.name, username: r.username, password: r.password }]); }) }, '🔑 Yangi parol'),
            self ? null : h('button', { class: 'btn ghost', style: 'min-height:38px', onclick: () => act(async () => { await A.adminUpdate(u.id, { active: !u.active }); await screens.adminUsers(); }) }, u.active ? '⛔ Bloklash' : '✅ Faollashtirish')));
      };
      const draw = () => { const t = q.value.trim().toLowerCase(); list.replaceChildren(...users.filter((u) => !t || u.name.toLowerCase().includes(t) || (u.username || '').includes(t)).slice(0, 200).map(row), users.length ? '' : h('p', { class: 'mu' }, "Hali foydalanuvchi yo'q.")); };
      q.addEventListener('input', draw); draw();
      show(h('div', { class: 'row' }, h('div', { class: 'row', style: 'justify-content:flex-start' }, h('a', { class: 'pill', href: '#/admin', 'aria-label': 'Orqaga' }, '←'), h('h1', null, 'Foydalanuvchilar')), h('span', { class: 'mu' }, users.length + ' ta')), msg, creds, one, bulk, q, list);
      if (pendingCreds) { showCreds(pendingCreds); pendingCreds = null; }
    },
  };
  screens['duel-new'] = screens.duelnew;
  function subjectCard(s) {
    const body = [h('span', { class: 'ico' }, s.icon || ICON[s.slug] || '📚'), h('b', null, s.title), s.active ? null : h('span', { class: 'mu' }, 'Tez orada')];
    return s.active ? h('a', { class: 'card', href: `#/subject/${s.slug}` }, body) : h('div', { class: 'card locked', 'aria-disabled': 'true' }, body);
  }
  function changeLang(l) { if (window.I18N.set(l)) { renderTop(); route(); } }
  function renderTop(hide) {
    $top.hidden = !!hide; document.body.classList.toggle('notop', !!hide);
    if (hide) return;
    const L = window.I18N.lang;
    $top.replaceChildren(h('a', { class: 'tbrand', href: '#/', 'data-notr': '' }, 'TARIXCHI 2.0'),
      h('div', { class: 'row', style: 'gap:8px' },
        h('div', { class: 'lg', role: 'group', 'aria-label': 'Til' }, ['uz', 'ru', 'en'].map((k) => h('button', { type: 'button', 'data-notr': '', class: k === L ? 'on' : '', 'aria-pressed': String(k === L), onclick: () => changeLang(k) }, k.toUpperCase()))),
        themeBtn()));
  }
  Object.assign(screens, window.TarixExt ? window.TarixExt({ h, show, loading, setNav, A, errText, runQuiz, route: (x) => route(x), isTeacher, certResult, KEY_PRICE, fail, bar }) : {});
  Object.assign(screens, window.TarixPlan({ h, show, loading, setNav, A, errText, runQuiz, route: (x) => route(x) }));
  Object.assign(screens, window.TarixExam({ h, show, loading, setNav, A, errText, route: (x) => route(x) }));
  Object.assign(screens, window.TarixLib({ h, show, loading, setNav, A, errText, route: (x) => route(x), isTeacher, fail }));
  const offlinePage = () => { setNav('home'); show(h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' },
    h('b', null, "Internet yo'q"), h('div', { class: 'mu' }, "Bu sahifa hali telefonda saqlanmagan. Internet bilan bir marta ochsangiz, keyin oflayn ishlaydi."),
    h('a', { class: 'btn', href: '#/saved' }, 'Yuklab olinganlar'), h('a', { class: 'btn ghost', href: '#/mock' }, 'MOCK imtihoni'), h('a', { class: 'btn ghost', href: '#/' }, 'Bosh sahifaga'))); };
  async function route(force) {
    if (typeof force === 'string') { if (location.hash !== force) { location.replace(force); return; } }
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
    document.documentElement.setAttribute('data-theme', A.store.get('rejim') || 'light');
    renderTop(parts[0] === 'login');
    if (!A.demo && !A.store.get('token') && parts[0] !== 'login') { location.replace('#/login'); return; }
    if (!A.demo && parts[0] === 'login' && A.store.get('token')) { location.replace('#/'); return; }
    if (!me && parts[0] !== 'login') {
      me = A.peek('/me') || null;
      // bosh sahifa /me ni o'zi so'raydi: bu yerda kutib, ekranni bo'sh qoldirmaymiz
      if (!me && parts[0] && parts[0] !== 'home') { try { me = await A.me(); } catch (e) { if (e.message === 'unauthorized') return; } }
    }
    screenGuard();
    const fn = screens[parts[0] || 'home'];
    try { await (fn ? fn(parts[1]) : fail()); screenGuard(); } catch (e) {
      if (e.message === 'unauthorized') return;
      // internet yo'q va bu sahifa hali telefonda saqlanmagan
      if (e.message === 'network') offlinePage(); else fail();
    }
  }
  window.addEventListener('hashchange', () => route());
  // Ilova ichidagi "←": oldingi sahifa shu bo'lsa tarixda orqaga qaytadi, aks holda almashtiradi.
  // Shunda telefonning "orqaga" tugmasi bilan sahifalar aylanib qolmaydi.
  const plain = (h) => (h || '').replace(/^#?\/?/, '');
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a.pill[href^="#"]');
    if (!a || a.textContent.trim() !== '←') return;
    e.preventDefault();
    const nav = window.navigation, prev = nav && nav.currentEntry && nav.entries()[nav.currentEntry.index - 1];
    if (prev && plain(new URL(prev.url).hash) === plain(a.getAttribute('href'))) history.back();
    else location.replace(a.getAttribute('href'));
  });
  route();
})();
