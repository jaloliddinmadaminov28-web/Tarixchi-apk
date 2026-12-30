// Milliy sertifikat MOCK imtihoni: ro'yxat, yuklab olish, imtihon, natija, tarix va admin yuklash.
// Javoblar har bosishda telefonga yoziladi; yuklab olingan variant internetsiz ham yechiladi.
window.TarixExam = function (c) {
  const { h, show, loading, setNav, A, errText, route } = c;
  const M = window.MockScore, LIMIT = M.MINUTES * 60000;
  const row = (...k) => h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, ...k);
  const head = (href, title) => row(h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←'), h('h1', null, title));
  const col = (...k) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' }, ...k);
  const raw = (tag, attrs, ...k) => h(tag, { 'data-notr': true, ...attrs }, ...k); // savol matni tarjima qilinmaydi
  const picture = (src) => (src ? h('img', { src, alt: 'Savol rasmi', style: 'max-width:100%;border-radius:12px' }) : null);
  const grid = (rows) => (rows ? raw('div', { class: 'qtable' }, h('table', null, rows.map((r, i) => h('tr', null, r.map((v) => h(i ? 'td' : 'th', null, v)))))) : null);
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
  const uid = () => (A.peek('/me') || {}).id || Number(A.store.get('uid')) || 0;
  const when = (ms) => new Date(ms).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const gradeText = (g) => g || 'Daraja yo‘q';

  // ---------- Telefondagi ombor ----------
  const mem = { mocks: new Map(), runs: new Map() };
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((ok) => {
    try {
      const r = indexedDB.open('tarixchi-mock', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('mocks', { keyPath: 'id' }); r.result.createObjectStore('runs', { keyPath: 'client_id' }); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
    } catch (e) { ok(null); }
  }));
  async function tx(store, mode, fn) {
    const d = await db();
    if (!d) return undefined;
    return new Promise((ok, no) => { const t = d.transaction(store, mode), rq = fn(t.objectStore(store)); t.oncomplete = () => ok(rq && rq.result); t.onerror = t.onabort = () => no(t.error); });
  }
  const keyOf = (v) => v.id || v.client_id;
  async function put(store, v) { mem[store].set(keyOf(v), v); try { await tx(store, 'readwrite', (s) => s.put(v)); return true; } catch (e) { return false; } }
  async function get(store, k) { try { return (await tx(store, 'readonly', (s) => s.get(k))) || mem[store].get(k); } catch (e) { return mem[store].get(k); } }
  async function all(store) { try { return (await tx(store, 'readonly', (s) => s.getAll())) || [...mem[store].values()]; } catch (e) { return [...mem[store].values()]; } }

  // Boshlangan (tugamagan) imtihon: har foydalanuvchida bittadan
  const activeKey = () => 'mockrun:' + uid();
  const active = () => { try { return JSON.parse(A.store.get(activeKey())); } catch (e) { return null; } };
  const saveActive = (run) => A.store.set(activeKey(), JSON.stringify(run));

  async function download(id) {
    const saved = await get('mocks', id);
    try {
      const r = await A.mockGet(id);
      const v = { id: r.id, title: r.mock.title, mock: r.mock, saved: Date.now() };
      await put('mocks', v);
      return v;
    } catch (e) { if (saved) return saved; throw e; }
  }

  // ---------- Yakunlash va yuborish ----------
  let alarm = null, finishing = null;
  function arm() {
    clearTimeout(alarm);
    const run = active();
    if (run) alarm = setTimeout(() => finish().then((id) => { if (id && location.hash === '#/mockrun') route('#/mockres/' + id); }), Math.max(run.started + LIMIT - Date.now(), 0) + 50);
  }
  function finish() {
    return finishing || (finishing = (async () => {
      const run = active();
      if (!run) return null;
      const v = await get('mocks', run.mock_id);
      const done = { ...run, uid: uid(), title: v ? v.title : run.title, finished: Math.min(Date.now(), run.started + LIMIT), offline: !navigator.onLine };
      const stored = await put('runs', done);
      A.store.del(activeKey()); clearTimeout(alarm);
      const sending = A.mockSubmit(done.mock_id, { client_id: done.client_id, answers: done.answers, started: done.started, finished: done.finished, offline: done.offline })
        .then((r) => put('runs', { ...done, serverId: r.id })).catch(() => {}); // internet yo'q bo'lsa navbatda turadi
      if (!stored) await sending;
      return done.client_id;
    })().finally(() => { finishing = null; }));
  }
  const expired = (run) => run && Date.now() >= run.started + LIMIT;

  const S = {};

  // ---------- Ro'yxat ----------
  S.mock = async () => {
    setNav('home'); loading();
    if (expired(active())) await finish();
    let list = null;
    try { list = await A.mockList(); } catch (e) { if (e.message !== 'network') throw e; }
    const saved = await all('mocks'), run = active();
    const offline = !list;
    if (!list) list = saved.map((v) => ({ id: v.id, title: v.title }));
    show(head('#/cert', 'MOCK imtihoni'),
      h('div', { class: 'note' }, '45 ta topshiriq · 90 daqiqa · ball Rasch modeli bo‘yicha taxminiy hisoblanadi (rasmiy natija emas).'),
      offline ? h('p', { class: 'mu' }, 'Internet yo‘q: faqat yuklab olingan variantlar ko‘rsatilmoqda.') : null,
      run ? h('a', { class: 'btn gold', href: '#/mockrun' }, '▶ Boshlangan imtihonni davom ettirish') : null,
      h('a', { class: 'btn ghost', href: '#/mockhist' }, '📊 Tarix va statistika'),
      list.length ? list.map((m) => h('a', { class: 'card', href: '#/mockstart/' + m.id },
        h('span', { class: 'ico' }, '📝'),
        h('span', { class: 'grow' }, raw('b', null, m.title), h('div', { class: 'mu' }, m.attempts ? `${m.attempts} marta yechilgan · eng yaxshi: ${m.best} ball` : 'Hali yechilmagan')),
        saved.some((v) => v.id === m.id) ? h('span', { class: 'chip ok' }, 'Yuklangan') : null))
        : h('p', { class: 'mu' }, 'Hozircha MOCK variant yo‘q. Administrator «Boshqaruv» bo‘limidan yuklaydi.'));
  };

  S.mockstart = async (idText) => {
    const id = Number(idText);
    setNav('home'); loading();
    let v = await get('mocks', id);
    const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
    const run = active();
    let listed = null;
    if (!v) { try { listed = (await A.mockList()).find((m) => m.id === id); } catch (e) {} }
    const load = async (btn) => {
      btn.disabled = true; msg.textContent = '';
      try { return await download(id); } catch (e) { msg.textContent = errText(e); return null; } finally { btn.disabled = false; }
    };
    const start = async (btn) => {
      const got = await load(btn); // internet bo'lsa variant yangilanadi
      if (!got) return;
      saveActive({ client_id: newId(), mock_id: id, title: got.title, started: Date.now(), answers: {}, pos: 1 });
      arm(); route('#/mockrun');
    };
    show(head('#/mock', 'MOCK imtihoni'),
      col(raw('h2', null, v ? v.title : listed ? listed.title : 'Variant'),
        h('div', { class: 'mu' }, '1–20 siyosiy tarix · 21–26 ijtimoiy-iqtisodiy · 27–32 madaniy tarix (test) · 33–35 moslashtirish · 36–45 ochiq javob (a va b band)'),
        h('div', { class: 'mu' }, 'Vaqt: 90 daqiqa. Boshlangach to‘xtatib bo‘lmaydi; vaqt tugasa o‘zi yakunlanadi.'), msg,
        v ? h('span', { class: 'chip ok' }, '✓ Telefonga yuklangan: internetsiz ishlaydi')
          : h('button', { class: 'btn ghost', onclick: async (e) => { if (await load(e.currentTarget)) S.mockstart(idText); } }, '⬇ Internetsiz yechish uchun yuklab olish'),
        run ? h('a', { class: 'btn gold', href: '#/mockrun' }, '▶ Avval boshlangan imtihonni tugating')
          : h('button', { class: 'btn', onclick: (e) => start(e.currentTarget) }, 'Imtihonni boshlash')));
  };

  // ---------- Imtihon ----------
  S.mockrun = async () => {
    setNav(''); loading();
    let run = active();
    if (!run) return route('#/mock');
    if (expired(run)) return route('#/mockres/' + await finish());
    const v = await get('mocks', run.mock_id) || await download(run.mock_id);
    const mock = v.mock, total = M.keys(mock).length;
    document.getElementById('top').hidden = true;
    arm();
    let pos = run.pos || 1;
    const has = (k) => run.answers[k] !== undefined && String(run.answers[k]).trim() !== '';
    const done = (it) => (it.parts ? has(it.n + 'a') && has(it.n + 'b') : has(String(it.n)));
    const set = (k, val) => { run = active() || run; run.answers[k] = val; run.pos = pos; saveActive(run); count(); };
    const clock = h('b', { style: 'font-size:20px;font-variant-numeric:tabular-nums' });
    const counter = h('span', { class: 'mu' });
    const body = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const map = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:6px' });
    const confirmBox = h('div');
    const count = () => {
      counter.textContent = `${M.keys(mock).filter(has).length}/${total} band`;
      map.replaceChildren(...mock.items.map((it) => h('button', { type: 'button', class: 'qn' + (done(it) ? ' done' : '') + (it.n === pos ? ' cur' : ''), 'aria-label': `${it.n}-savol`, onclick: () => go(it.n) }, it.n)));
    };
    const options = (key, list) => list.map((text, i) => {
      const b = raw('button', { type: 'button', class: 'opt' + (run.answers[key] === i ? ' sel' : ''), 'aria-pressed': String(run.answers[key] === i), onclick: () => { set(key, i); for (const x of b.parentNode.querySelectorAll('.opt')) { x.classList.toggle('sel', x === b); x.setAttribute('aria-pressed', String(x === b)); } } }, `${'ABCDEF'[i]}) ${text}`);
      return b;
    });
    function go(n) {
      pos = n; const it = mock.items[n - 1];
      run = active() || run; run.pos = pos; saveActive(run);
      body.replaceChildren(
        h('div', { class: 'mu' }, `${n}-savol / 45 · ${M.SECTIONS[M.section(n)]}`),
        raw('div', { style: 'font-weight:600;white-space:pre-wrap' }, it.q), picture(it.image) || '', grid(it.table) || '',
        ...(it.parts ? it.parts.map((p, i) => {
          const key = n + 'ab'[i];
          return h('label', { style: 'display:flex;flex-direction:column;gap:6px' }, raw('span', { style: 'white-space:pre-wrap' }, `${'ab'[i]}) ${p.q}`),
            h('input', { class: 'opt', type: 'text', maxlength: '200', autocomplete: 'off', placeholder: 'Javobingizni yozing', value: run.answers[key] || '', oninput: (e) => set(key, e.target.value) }));
        }) : options(String(n), it.options || mock.matching)),
        h('div', { class: 'row', style: 'gap:8px' },
          h('button', { type: 'button', class: 'btn ghost grow', disabled: n === 1, onclick: () => go(n - 1) }, '← Oldingi'),
          h('button', { type: 'button', class: 'btn grow', disabled: n === 45, onclick: () => go(n + 1) }, 'Keyingi →')));
      count(); window.scrollTo(0, 0);
    }
    const ask = () => {
      const blank = total - M.keys(mock).filter(has).length;
      confirmBox.replaceChildren(col(h('b', null, blank ? `${blank} ta band bo‘sh qoldi. Yakunlaysizmi?` : 'Imtihonni yakunlaysizmi?'),
        h('button', { class: 'btn', onclick: async (e) => { e.currentTarget.disabled = true; route('#/mockres/' + await finish()); } }, 'Ha, yakunlash'),
        h('button', { class: 'btn ghost', onclick: () => confirmBox.replaceChildren() }, 'Davom etaman')));
      confirmBox.scrollIntoView({ block: 'nearest' });
    };
    show(h('div', { class: 'exbar' }, clock, counter, h('button', { class: 'pill', onclick: ask }, 'Yakunlash')),
      confirmBox, body, map, h('button', { class: 'btn gold', onclick: ask }, 'Imtihonni yakunlash'));
    go(pos);
    const tick = () => {
      const left = Math.max(run.started + LIMIT - Date.now(), 0), s = Math.ceil(left / 1000);
      clock.textContent = '⏱ ' + [s / 3600, s / 60 % 60, s % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
      clock.style.color = left < 5 * 60000 ? 'var(--bad)' : '';
      if (!left) { clearInterval(timer); finish().then((id) => { if (location.hash === '#/mockrun') route('#/mockres/' + (id || run.client_id)); }); }
    };
    const timer = setInterval(tick, 500); tick();
    window.addEventListener('hashchange', () => clearInterval(timer), { once: true });
  };

  // ---------- Natija ----------
  async function serverId(run) {
    if (run.serverId) return run.serverId;
    const hist = await A.mockHistory();
    const hit = hist.attempts.find((a) => a.client_id === run.client_id);
    return hit ? hit.id : null;
  }
  S.mockres = async (key) => {
    setNav('results'); loading();
    const numeric = /^\d{1,12}$/.test(key);
    const run = (await all('runs')).find((r) => (numeric ? r.serverId === Number(key) : r.client_id === key));
    let result = null, attemptId = numeric ? Number(key) : run && run.serverId;
    if (numeric) { try { result = await A.mockAttempt(attemptId); } catch (e) { if (!run) throw e; } }
    if (!result && run) { const v = await get('mocks', run.mock_id); if (v) result = M.grade_attempt(v.mock, run.answers); }
    if (!result) return route('#/mockhist');
    const list = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    const tabs = [['wrong', `Xatolar (${result.wrong})`], ['blank', `Bo‘sh (${result.blank})`], ['ok', `To‘g‘ri (${result.correct})`]];
    const explain = (r) => {
      const out = h('div', { 'data-notr': true, style: 'white-space:pre-wrap' });
      const btn = h('button', { class: 'btn ghost', onclick: async () => {
        btn.disabled = true; out.textContent = 'Yozilmoqda…';
        try {
          if (!attemptId && run) attemptId = await serverId(run);
          if (!attemptId) { out.textContent = 'Natija serverga hali yuborilmagan. Internetga ulanib, birozdan keyin bosing.'; btn.disabled = false; return; }
          out.textContent = (await A.mockExplain(attemptId, r.key)).reply;
        } catch (e) { out.textContent = errText(e); btn.disabled = false; }
      } }, '🤖 AI ustoz tushuntirsin');
      return [btn, out];
    };
    const paint = (status) => {
      const items = result.review.filter((r) => r.status === status);
      for (const b of bar.children) b.setAttribute('aria-pressed', String(b.dataset.s === status));
      list.replaceChildren(...(items.length ? items.map((r) => col(
        h('div', { class: 'mu' }, `${r.key}-band · ${r.topic}`),
        raw('div', { style: 'font-weight:600;white-space:pre-wrap' }, r.question), picture(r.image), grid(r.table),
        r.chosen ? h('div', { style: `color:var(--${r.status === 'ok' ? 'ok' : 'bad'})` }, 'Sizning javobingiz: ', raw('span', null, r.chosen)) : h('div', { class: 'mu' }, 'Javob berilmagan'),
        r.status === 'ok' ? null : h('div', { style: 'color:var(--ok)' }, 'To‘g‘ri javob: ', raw('span', null, r.answer)),
        r.near ? h('div', { class: 'mu' }, 'Imlosi yaqin: administrator tasdiqlasa, ball qayta hisoblanadi.') : null,
        r.explanation ? raw('div', { class: 'note', style: 'white-space:pre-wrap' }, r.explanation) : null,
        r.status === 'ok' ? null : explain(r))) : [h('p', { class: 'mu' }, 'Bu bo‘limda savol yo‘q.')]));
    };
    const bar = h('div', { class: 'chips' }, tabs.map(([s, label]) => h('button', { type: 'button', 'data-s': s, onclick: () => paint(s) }, label)));
    show(head('#/mock', 'Natija'),
      h('div', { class: 'hero' }, raw('span', null, result.title), h('b', { style: 'font-size:34px' }, `${result.score} ball`), h('b', null, gradeText(result.grade)),
        h('span', null, 'Taxminiy baho (Rasch modeli, qiyinlik admin belgisi bo‘yicha)')),
      col(h('div', null, `✅ To‘g‘ri: ${result.correct} / ${result.total}`), h('div', null, `❌ Xato: ${result.wrong}`), h('div', null, `⬜ Bo‘sh: ${result.blank}`),
        result.sections.map((s) => h('div', { class: 'row' }, h('span', { class: 'mu' }, s.title), h('b', null, `${s.ok}/${s.total}`)))),
      result.weak.length ? col(h('b', null, 'Zaif mavzular'), result.weak.slice(0, 6).map((w) => h('div', { class: 'row' }, raw('span', null, w.topic), h('b', null, `${w.ok}/${w.total}`)))) : null,
      bar, list);
    paint(result.wrong ? 'wrong' : result.blank ? 'blank' : 'ok');
  };

  // ---------- Tarix va statistika ----------
  S.mockhist = async () => {
    setNav('results'); loading();
    if (expired(active())) await finish();
    let data = null;
    try { data = await A.mockHistory(); } catch (e) { if (e.message !== 'network') throw e; }
    const sent = new Set(((data && data.attempts) || []).map((a) => a.client_id));
    const local = [];
    for (const r of await all('runs')) {
      if (r.uid !== uid() || sent.has(r.client_id) || (data && r.serverId)) continue;
      const v = await get('mocks', r.mock_id);
      if (!v) continue;
      const res = M.grade_attempt(v.mock, r.answers);
      local.push({ key: r.client_id, title: v.title, finished: r.finished, score: res.score, grade: res.grade, correct: res.correct, wrong: res.wrong, blank: res.blank, pending: !r.serverId });
    }
    const items = [...local, ...((data && data.attempts) || []).map((a) => ({ ...a, key: a.id }))].sort((a, b) => b.finished - a.finished);
    const s = data && data.stats;
    show(head('#/mock', 'MOCK tarixi'),
      s && s.count ? col(h('div', { class: 'row' }, h('span', null, 'Urinishlar'), h('b', null, s.count)), h('div', { class: 'row' }, h('span', null, 'Eng yaxshi ball'), h('b', null, s.best)), h('div', { class: 'row' }, h('span', null, 'O‘rtacha ball'), h('b', null, s.avg))) : null,
      s && s.weak.length ? col(h('b', null, 'Zaif mavzular (oxirgi 10 urinish)'), s.weak.map((w) => h('div', { class: 'row' }, raw('span', null, w.topic), h('b', null, `${w.pct}%`)))) : null,
      !data ? h('p', { class: 'mu' }, 'Internet yo‘q: faqat shu telefondagi natijalar.') : null,
      items.length ? items.map((a) => h('a', { class: 'card', href: '#/mockres/' + a.key },
        h('span', { class: 'grow' }, raw('b', null, a.title), h('div', { class: 'mu' }, `${when(a.finished)} · ✅${a.correct} ❌${a.wrong} ⬜${a.blank}`), a.pending ? h('div', { class: 'mu' }, 'Serverga hali yuborilmagan') : null),
        h('b', null, `${a.score}${a.grade ? ' · ' + a.grade : ''}`))) : h('p', { class: 'mu' }, 'Hali urinish yo‘q.'));
  };

  // ---------- Admin: variant yuklash ----------
  const save = (name, text, type) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); URL.revokeObjectURL(a.href); };
  const csv = () => '\uFEFF' + M.template().map((r) => r.map((x) => (/[;"\n]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x)).join(';')).join('\r\n') + '\r\n';
  const shrink = (file) => new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height)), cv = h('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => no(new Error('Rasmni o‘qib bo‘lmadi')); img.src = url;
  });
  S.mockadmin = async () => {
    setNav('home'); loading();
    const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
    const guard = async (fn) => { msg.textContent = ''; try { await fn(); } catch (e) { if (e.message === 'locked') return route('#/admin'); msg.textContent = e.message === 'bad_mock' ? 'Variant qabul qilinmadi.' : errText(e); } };
    let list;
    try { list = await A.adminMocks(); } catch (e) { if (e.message === 'locked') return route('#/admin'); throw e; }
    const out = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const name = h('input', { class: 'opt', type: 'text', maxlength: '100', placeholder: 'Variant nomi, masalan: MOCK №1', 'aria-label': 'Variant nomi' });
    let source = null; // {kind:'json', data} yoki {kind:'grid', grid}
    const images = {};
    const build = () => {
      const x = source.kind === 'json' ? { ...source.data, title: name.value.trim() || source.data.title } : M.fromGrid(source.grid, name.value.trim());
      for (const [n, src] of Object.entries(images)) { const it = (x.items || []).find((i) => Number(i.n) === Number(n)); if (it) it.image = src; }
      return x;
    };
    // Bitta faylda bir nechta variant: {mocks:[...]}
    const bulk = (items) => {
      const checked = items.map((m) => M.validate(m)), bad = checked.findIndex((x) => x.error);
      if (bad >= 0) return out.replaceChildren(h('div', { class: 'note' }, `⚠️ ${bad + 1}-variant: ${checked[bad].error}`));
      const have = new Set(list.map((m) => m.title));
      const todo = checked.map((x) => x.mock).filter((m) => !have.has(m.title)); // qayta bosilsa takrorlanmaydi
      out.replaceChildren(h('div', { class: 'mu' }, `✓ ${items.length} ta variant topildi, ${todo.length} tasi yangi.`),
        todo.length ? h('button', { class: 'btn', onclick: (e) => { const btn = e.currentTarget; btn.disabled = true; guard(async () => {
          for (const [i, m] of todo.entries()) { btn.textContent = `Yuklanmoqda… ${i + 1}/${todo.length}`; await A.adminMockAdd(m); }
          await S.mockadmin();
        }).finally(() => { btn.disabled = false; btn.textContent = 'Qayta urinish'; }); } }, `Hammasini yuklash (${todo.length})`) : '');
    };
    const preview = () => {
      if (!source) return;
      if (source.kind === 'json' && Array.isArray(source.data.mocks)) return bulk(source.data.mocks);
      const { mock, error } = M.validate(build());
      if (error) return out.replaceChildren(h('div', { class: 'note' }, '⚠️ ' + error));
      const bands = M.bands(mock), lv = (d) => bands.filter((b) => (d < 0 ? b.difficulty < 0 : d > 0 ? b.difficulty > 0 : b.difficulty === 0)).length;
      const num = h('input', { class: 'opt', type: 'number', min: '1', max: '45', placeholder: '№', style: 'width:84px', 'aria-label': 'Rasm qo‘yiladigan savol raqami' });
      const pic = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': 'Savol rasmi', onchange: async (e) => {
        const n = Number(num.value), f = e.target.files[0];
        if (!(n >= 1 && n <= 45) || !f) { msg.textContent = 'Avval savol raqamini yozing (1–45).'; e.target.value = ''; return; }
        try { images[n] = await shrink(f); msg.textContent = ''; preview(); } catch (x) { msg.textContent = x.message; }
      } });
      out.replaceChildren(
        h('div', { class: 'mu' }, `✓ 45 topshiriq, ${bands.length} band. Qiyinlik: oson ${lv(-1)}, o‘rta ${lv(0)}, qiyin ${lv(1)}.`),
        h('div', { class: 'mu' }, 'Rasm qo‘shish (ixtiyoriy): savol raqami va fayl.' + (Object.keys(images).length ? ` Rasmli savollar: ${Object.keys(images).join(', ')}` : '')),
        row(num, pic),
        h('details', null, h('summary', null, 'Javoblarni tekshirib chiqish'), bands.map((b) => raw('div', { class: 'mu', style: 'margin-top:6px' }, `${b.key}. ${b.q.slice(0, 80)} → ${b.answers ? b.answers.join(' / ') : 'ABCDEF'[b.correct]}`))),
        h('button', { class: 'btn', onclick: (e) => { const btn = e.currentTarget; btn.disabled = true; guard(async () => { await A.adminMockAdd(mock); await S.mockadmin(); }).finally(() => { btn.disabled = false; }); } }, 'Variantni yuklash'));
    };
    name.addEventListener('input', preview);
    const file = h('input', { type: 'file', accept: '.xlsx,.csv,.json,application/json', 'aria-label': 'Variant fayli', onchange: async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      msg.textContent = '';
      try {
        if (/\.json$/i.test(f.name)) { const data = JSON.parse((await f.text()).replace(/^\uFEFF/, '')); source = { kind: 'json', data }; if (!name.value) name.value = data.title || ''; if (Array.isArray(data.mocks)) { preview(); return; } }
        else source = { kind: 'grid', grid: await window.QImport.readFile(f) };
        if (!name.value) name.value = f.name.replace(/\.\w+$/, '');
        preview();
      } catch (x) { source = null; out.replaceChildren(h('div', { class: 'note' }, 'Faylni o‘qib bo‘lmadi: ' + x.message)); }
    } });
    const review = async (m, box) => guard(async () => {
      const rows = await A.adminMockAnswers(m.id);
      box.replaceChildren(...(rows.length ? rows.map((r) => col(h('div', { class: 'mu' }, `${r.key}-band · ${r.count} marta` + (r.near ? ' · imlosi yaqin' : '')),
        raw('div', null, r.question), h('div', null, 'Yozilgan: ', raw('b', null, r.given)), h('div', { class: 'mu' }, 'Kalit: ', raw('span', null, r.answer)),
        h('button', { class: 'btn ghost', onclick: () => guard(async () => { await A.adminMockAccept(m.id, r.key, r.given); await review(m, box); }) }, 'To‘g‘ri deb qabul qilish'))) : [h('p', { class: 'mu' }, 'Tekshiriladigan javob yo‘q.')]));
    });
    show(head('#/admin', 'MOCK variantlar'), msg,
      col(h('b', null, 'Yangi variant yuklash'),
        h('div', { class: 'mu' }, 'Namunani yuklab, Excel’da to‘ldiring va shu yerga yuklang (.xlsx tavsiya etiladi). Tayyor .json to‘plam ham yuklanadi.'),
        h('button', { class: 'btn ghost', onclick: () => save('mock-namuna.csv', csv(), 'text/csv;charset=utf-8') }, '⬇ Namuna jadval'),
        h('details', null, h('summary', null, 'Qanday to‘ldiriladi?'),
          h('div', { class: 'mu', style: 'white-space:pre-wrap' }, '1–32: Savol, A–D variantlar, Javob = A/B/C/D.\n33–35: Javob = harf. Umumiy variantlar (A–F) faqat 33-qatorga yoziladi.\n36–45: har biriga a va b qatori. Javob = qabul qilinadigan javoblar, nuqta-vergul (;) bilan. Umumiy matn bo‘lsa a qatorida: «matn | a savoli».\nMavzu: zaif mavzular shu bo‘yicha chiqadi.\nQiyinlik: oson, o‘rta yoki qiyin (bo‘sh = o‘rta).\nIzoh: natijada ko‘rsatiladi va AI ustoz shunga tayanadi.')),
        name, file, out),
      h('h2', null, 'Yuklangan variantlar'),
      list.length ? list.map((m) => {
        const box = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
        return col(raw('b', null, m.title), h('div', { class: 'mu' }, `${m.attempts} urinish · ${m.active ? 'ko‘rinadi' : 'yashirilgan'}`),
          row(h('button', { class: 'btn ghost', onclick: () => guard(async () => { await A.adminMockActive(m.id, !m.active); await S.mockadmin(); }) }, m.active ? 'Yashirish' : 'Ko‘rsatish'),
            h('button', { class: 'btn ghost', onclick: () => review(m, box) }, 'Ochiq javoblarni tekshirish')), box);
      }) : h('p', { class: 'mu' }, 'Hali variant yo‘q.'));
  };

  arm();
  return S;
};
