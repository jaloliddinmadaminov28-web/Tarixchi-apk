// Fan ichidagi bo'limlar: Topshiriqlar, Videodarslar, Tarix, Universitet + ustoz uchun mavzu/video sozlamalari.
// app.js shu funksiyani chaqirib, qaytgan ekranlarni o'z ro'yxatiga qo'shadi.
window.TarixExt = function (c) {
  const { h, show, loading, setNav, A, errText, runQuiz, route, isTeacher, certResult, KEY_PRICE } = c;
  const row = (...k) => h('div', { class: 'row', style: 'justify-content:flex-start' }, ...k);
  const back = (href) => h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←');
  const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
  const grad = (id) => `linear-gradient(135deg,hsl(${(id * 67) % 360} 70% 38%),hsl(${(id * 67 + 50) % 360} 70% 22%))`;
  const find = async (slug) => { const subs = await A.subjects('all'); return subs.find((x) => x.slug === slug); };
  const homeOf = (s) => (s && s.section === 'uni' ? '#/uni' : s && s.section === 'cert' ? '#/cert' : '#/subject/' + (s ? s.slug : ''));

  const S = {};

  // ---------- Fan bosh sahifasi: 4 bo'lim ----------
  S.subject = async (slug) => {
    setNav('subjects'); loading();
    const [s, topics, vids] = await Promise.all([find(slug), A.topics(slug), A.subjectVideos(slug).catch(() => [])]);
    if (!s) return c.fail();
    const done = topics.filter((t) => (t.best ?? 0) >= 70).length;
    const seen = vids.filter((v) => v.seen).length;
    const tile = (cls, icon, title, sub, href, off) => {
      const body = [h('i', { class: 'tile ' + cls }, icon), h('span', { class: 'grow' }, h('b', null, title), h('div', { class: 'mu' }, sub))];
      return off ? h('div', { class: 'card locked', 'aria-disabled': 'true' }, body) : h('a', { class: 'card', href }, body);
    };
    show(row(back('#/subjects'), h('h1', null, `${s.icon || '📚'} ${s.title}`)),
      topics.length ? h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch' }, h('div', { class: 'row' }, h('b', null, "O'zlashtirish"), h('span', { class: 'mu' }, `${done}/${topics.length}`)), c.bar(Math.round(100 * done / topics.length))) : null,
      tile('c0', '📝', 'Topshiriqlar', `${topics.length} mavzu · ${done} ta bajarilgan`, `#/tasks/${slug}`),
      tile('c1', '🎬', 'Videodarslar', vids.length ? `${seen}/${vids.length} ta video ko'rilgan` : 'Tez orada', `#/videos/${slug}`),
      tile('c2', '📚', 'Tarix', 'Natijalar va xatolar', `#/history/${slug}`));
  };

  // ---------- Topshiriqlar: muqovali kartalar ----------
  S.tasks = async (slug) => {
    setNav('subjects'); loading();
    const [s, topics] = await Promise.all([find(slug), A.topics(slug)]);
    if (!s) return c.fail();
    show(row(back(homeOf(s)), h('h1', null, 'Topshiriqlar')),
      topics.length ? null : h('p', { class: 'mu' }, "Bu fan bo'yicha hali topshiriq yo'q."),
      topics.map((t, i) => {
        const can = t.unlocked && t.hasQuestions !== false;
        const cover = t.cover ? A.coverUrl(t.id, t.cover) : null;
        const banner = h('div', { class: 'tcover', style: `background-image:linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.72))${cover ? `,url("${cover}")` : ''};background-color:#2b2f6b` + (cover ? '' : `;background-image:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.6)),${grad(t.id)}`) },
          h('h3', null, `${i + 1}-mavzu. ${t.title}`), !t.unlocked ? h('span', { class: 'lock' }, '🔒') : null);
        const meta = h('div', { class: 'tfoot' }, h('span', { class: 'mu' }, t.hasQuestions === false ? 'Savollar tez orada' : `${t.qcount || 0} savol${t.extras ? ` + ${t.extras} topshiriq` : ''} · ${t.minutes || Math.max(5, Math.ceil((t.qcount || 0) * 0.75))} daqiqa`),
          t.best != null ? h('em', { class: 'dn' }, `Bajarildi ${t.best}%`) : t.unlocked ? h('em', null, 'Boshlash') : h('em', { class: 'off' }, 'Qulflangan'));
        if (can) return h('a', { class: 'tcard', href: t.extras ? `#/topic/${t.id}` : `#/test/${t.id}` }, banner, meta);
        if (t.unlocked) return h('div', { class: 'tcard locked', 'aria-disabled': 'true' }, banner, meta);
        return h('div', { class: 'tcard' }, banner, meta, h('div', { style: 'padding:0 12px 12px' },
          h('button', { class: 'btn gold', style: 'width:100%;min-height:42px', onclick: async (e) => {
            if (!confirm(`Pass Key: "${t.title}" mavzusini ${KEY_PRICE} dinorga ochasizmi?`)) return;
            e.target.disabled = true;
            try { await A.passKey(t.id); S.tasks(slug); } catch (err) { e.target.disabled = false; alert(errText(err)); }
          } }, `🔑 Pass Key bilan ochish · ${KEY_PRICE} dinor`)));
      }));
  };

  // ---------- Test: mavzu daqiqasi bo'yicha taymer ----------
  S.test = async (id) => {
    setNav(null); loading();
    const r = await A.questionsMeta(id), qs = r.questions || [];
    if (!qs.length) return show(h('p', null, "Bu mavzuda hali savol yo'q."), h('a', { class: 'btn', href: '#/subjects' }, 'Orqaga'));
    const mins = r.minutes || Math.max(5, Math.ceil(qs.length * 0.75));
    runQuiz(qs, async (answers) => ({ ...(await A.submit(id, answers)), topicId: Number(id) }), '#/subjects', null, { limitMs: mins * 60000 });
  };

  // ---------- Videodarslar ----------
  S.videos = async (slug) => {
    setNav('subjects'); loading();
    const [s, vids] = await Promise.all([find(slug), A.subjectVideos(slug)]);
    if (!s) return c.fail();
    show(row(back('#/subject/' + slug), h('h1', null, 'Videodarslar')),
      vids.length ? null : h('p', { class: 'mu' }, "Videodarslar tez orada qo'shiladi."),
      vids.map((v) => {
        const mark = h('em', { class: v.seen ? 'dn' : '' }, v.seen ? "✓ Ko'rildi" : "Ko'rilmagan");
        const seen = async () => { if (v.seen) return; v.seen = true; mark.textContent = "✓ Ko'rildi"; mark.className = 'dn'; try { await A.videoSeen(v.id); } catch (e) {} };
        const box = h('div', { class: 'vp' });
        const play = () => { if (!v.embed) { window.open(v.url, '_blank', 'noopener'); return seen(); } box.replaceChildren(h('iframe', { src: v.embed + (v.embed.includes('?') ? '&' : '?') + 'autoplay=1&rel=0&playsinline=1', allow: 'autoplay;encrypted-media;picture-in-picture;fullscreen', allowfullscreen: true, title: v.title })); seen(); };
        box.append(h('button', { class: 'vplay', 'aria-label': 'Videoni ochish', onclick: play }, '▶'));
        return h('div', { class: 'card vd' }, box, h('div', { class: 'row' }, h('b', null, v.title), mark));
      }));
  };

  // ---------- Tarix: urinishlar va xatolar ----------
  S.history = async (slug) => {
    setNav('subjects'); loading();
    const [s, hs] = await Promise.all([find(slug), A.subjectHistory(slug)]);
    if (!s) return c.fail();
    const fmt = (d) => { try { return new Date(String(d).replace(' ', 'T') + (String(d).includes('Z') ? '' : 'Z')).toLocaleDateString(window.I18N.locale()); } catch (e) { return ''; } };
    show(row(back('#/subject/' + slug), h('h1', null, 'Tarix')),
      h('a', { class: 'card', href: '#/mistakes', style: hs.mistakes.due ? 'border-color:var(--gold)' : '' }, h('span', { class: 'ico' }, '🧠'),
        h('span', { class: 'grow' }, h('b', null, 'Xatolarni takrorlash'), h('div', { class: 'mu' }, hs.mistakes.total ? `Xatolar: ${hs.mistakes.total} ta · takrorlash vaqti kelgan: ${hs.mistakes.due}` : "Xato yo'q. Ajoyib!"))),
      hs.attempts.length ? h('section', null, h('h2', null, 'Oxirgi urinishlar'), hs.attempts.map((a) => { const p = a.total ? Math.round(100 * a.score / a.total) : 0;
        return h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, a.topic), h('div', { class: 'mu' }, `${a.score}/${a.total} · ${fmt(a.created_at)}`)), h('b', { style: `color:${p >= 70 ? 'var(--ok)' : 'var(--bad)'}` }, p + '%')); }))
        : h('p', { class: 'mu' }, "Hali bajarilgan topshiriq yo'q. Natijalaringiz va xatolaringiz shu yerda ko'rinadi."));
  };

  // ---------- Milliy sertifikat / Universitet (bitta dvigatel, ikki yo'nalish) ----------
  const examScreen = (track) => async (only) => {
    const uni = track === 'uni', base = uni ? '#/uni' : '#/cert';
    setNav('home'); loading();
    // MOCK imtihoni faqat Milliy sertifikatda; internet bo'lmasa ham ochiladi (yuklab olingan variantlar)
    const mockCard = !uni && !A.demo ? h('a', { class: 'card', href: '#/mock' }, h('span', { class: 'ico' }, '⏱️'), h('span', { class: 'grow' }, h('b', null, 'MOCK imtihoni'), h('div', { class: 'mu' }, '45 topshiriq · 90 daqiqa · Rasch bali'))) : null;
    const planCard = !uni && !A.demo ? h('a', { class: 'card', href: '#/plan' }, h('span', { class: 'ico' }, '🗓️'), h('span', { class: 'grow' }, h('b', null, 'Kunlik reja'), h('div', { class: 'mu' }, "Har kuni 4 ta Jahon va 4 ta O'zbekiston mavzusi"))) : null;
    let subs, hist;
    try { [subs, hist] = await Promise.all([A.certSubjects(track), A.certHistory(track)]); }
    catch (e) { if (e.message !== 'network' || !mockCard) throw e; return show(row(back('#/'), h('h1', null, 'Milliy sertifikat')), mockCard, h('p', { class: 'mu' }, "Internet yo'q: fan sinovlari internet bilan ochiladi.")); }
    if (only) subs = subs.filter((s) => s.slug === only);
    const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
    const start = async (slug, n, btns) => {
      msg.textContent = ''; btns.forEach((b) => { b.disabled = true; });
      try { const ex = await A.certStart(slug, n, track); runQuiz(ex.questions, (answers) => A.certSubmit(ex.id, answers), base, (r) => certResult(r, base), { limitMs: ex.limit_ms }); }
      catch (x) { msg.textContent = errText(x); btns.forEach((b) => { b.disabled = false; }); }
    };
    show(row(back('#/'), h('h1', null, uni ? 'UNIVERSITET FANLARI' : 'Milliy sertifikat')), planCard, mockCard,
      h('div', { class: 'note' }, "Bu rasmiy imtihon emas: vaqt cheklangan sinov mashqi. Savollar fanning barcha mavzularidan tasodifiy olinadi. Har savolga 1,5 daqiqa."), msg,
      subs.length ? subs.map((s) => {
        const counts = [10, 20, 30, 45].filter((n) => n <= s.questions); if (!counts.length && s.questions >= 5) counts.push(s.questions);
        const btns = counts.map((n) => h('button', { class: 'btn ghost', style: 'min-height:40px', onclick: () => start(s.slug, n, btns) }, `${n} ta savol`));
        return h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' },
          h('div', { class: 'row' }, h('span', { class: 'ico' }, s.icon || '📚'), h('span', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'mu' }, `${s.questions} ta savol bazada` + (s.best != null ? ` · eng yaxshi: ${s.best}%` : '')))),
          h('a', { class: 'btn ghost', style: 'min-height:40px', href: `#/tasks/${s.slug}` }, '📝 Mavzular'), btns.length ? h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, btns) : h('p', { class: 'mu', style: 'margin:0' }, 'Imtihon uchun savollar yetarli emas (kamida 5 ta kerak).'));
      }) : h('p', { class: 'mu' }, uni ? "Hozircha universitet bo'limiga fan qo'shilmagan. Administrator fanni shu bo'limga qo'shadi." : "Hozircha sertifikat bo'limiga fan qo'shilmagan. Administrator fanni shu bo'limga qo'shadi."),
      hist.length ? h('section', null, h('h2', null, 'Oxirgi sinovlar'), hist.map((r) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, r.subject || r.title || ''), h('div', { class: 'mu' }, `${r.score}/${r.total}`)), h('b', null, (r.total ? Math.round(100 * r.score / r.total) : 0) + '%')))) : null);
  };
  S.cert = examScreen('cert');
  S.uni = examScreen('uni');

  // ---------- Ustoz: mavzu sozlamalari (muqova, daqiqa) ----------
  const resizeCover = (file) => new Promise((ok, no) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return no(new Error('type'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      for (const [w, q] of [[800, 0.78], [640, 0.7], [480, 0.6]]) {
        const sc = Math.min(1, w / img.width), cv = document.createElement('canvas'); cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const d = cv.toDataURL('image/jpeg', q); if (d.length <= 440000) return ok(d);
      }
      no(new Error('big'));
    };
    img.onerror = () => no(new Error('type')); img.src = url;
  });
  S.topicset = async (id) => {
    if (!isTeacher()) return route('#/');
    setNav('teacher'); loading();
    const topics = await A.teacherTopics();
    if (!id) {
      const by = {}; topics.forEach((t) => (by[t.subject] = by[t.subject] || []).push(t));
      return show(row(back('#/teacher'), h('h1', null, 'Mavzu sozlamalari')),
        h('a', { class: 'card', href: '#/tvideos' }, h('span', { class: 'ico' }, '🎬'), h('span', { class: 'grow' }, h('b', null, 'Videodarslar'), h('div', { class: 'mu' }, "Fanga YouTube havolasini qo'shish"))),
        Object.entries(by).map(([sn, list]) => h('section', null, h('h2', null, sn), list.map((t) => h('a', { class: 'card', style: 'margin-bottom:8px', href: `#/topicset/${t.id}` }, h('span', { class: 'grow' }, h('b', null, t.title), h('div', { class: 'mu' }, `${t.questions} ta savol · ${t.minutes || 'avto'} daqiqa${t.cover ? ' · muqova bor' : ''}`)), h('span', { class: 'mu' }, '›'))))));
    }
    const t = topics.find((x) => x.id === Number(id)); if (!t) return c.fail();
    let image;  // undefined = o'zgarmaydi, null = o'chirish, string = yangi
    const title = h('input', { class: 'opt', value: t.title, maxlength: '120' });
    const min = h('input', { class: 'opt', type: 'number', min: '1', max: '240', value: t.minutes || '', placeholder: `Bo'sh qoldirsangiz avtomatik (${Math.max(5, Math.ceil(t.questions * 0.75))})` });
    const prev = h('div', { class: 'tcover', style: 'min-height:120px;border-radius:16px;' + (t.cover ? `background-image:linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.6)),url("${A.coverUrl(t.id, t.cover)}")` : `background-image:${grad(t.id)}`) }, h('h3', null, t.title));
    const msg = h('p', { role: 'status', style: 'margin:0;min-height:20px;color:var(--bad)' });
    const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', class: 'opt', 'aria-label': 'Muqova rasmi', onchange: async (e) => {
      const f = e.target.files[0]; if (!f) return; msg.textContent = '';
      try { image = await resizeCover(f); prev.style.backgroundImage = `linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.6)),url("${image}")`; } catch (x) { msg.textContent = x.message === 'big' ? 'Rasm juda katta. Kichikroq rasm tanlang.' : 'Faqat JPG, PNG yoki WebP rasm.'; }
    } });
    const save = h('button', { class: 'btn', onclick: async (e) => {
      msg.textContent = ''; e.target.disabled = true;
      try {
        const d = { title: title.value.trim() || t.title, minutes: min.value ? Number(min.value) : null }; if (image !== undefined) d.image = image;
        await A.teacherTopicUpdate(t.id, d); msg.style.color = 'var(--ok)'; msg.textContent = 'Saqlandi ✓';
      } catch (x) { msg.style.color = 'var(--bad)'; msg.textContent = errText(x); }
      e.target.disabled = false;
    } }, 'Saqlash');
    const extras = await A.teacherTasks(t.id).catch(() => []);
    const exBox = extras.length ? h('section', null, h('h2', null, "Qo'shimcha topshiriqlar"), extras.map((x) => h('div', { class: 'card', style: 'margin-bottom:8px' }, h('span', { class: 'grow' }, h('b', null, x.name), h('div', { class: 'mu' }, ({ match: 'Moslashtirish', cw: 'Krossvord', venn: 'Eyler-Venn' })[x.type] + (x.minutes ? ` · ${x.minutes} daqiqa` : ''))),
      h('button', { class: 'pill', 'aria-label': "O'chirish", onclick: async (e) => { if (!confirm("Topshiriq o'chirilsinmi?")) return; try { await A.teacherTaskDelete(x.id); e.target.closest('.card').remove(); } catch (er) { msg.textContent = errText(er); } } }, '🗑')))) : null;
    show(row(back('#/topicset'), h('h1', null, 'Mavzu sozlamalari')), prev, field('Mavzu nomi', title), field('Vaqt (daqiqa)', min), field('Muqova rasmi (JPG/PNG/WebP)', file),
      h('button', { class: 'btn ghost', onclick: () => { image = null; file.value = ''; prev.style.backgroundImage = `${grad(t.id)}`; } }, "Muqovani olib tashlash"), msg, save,
      exBox, h('button', { class: 'btn ghost', style: 'color:var(--bad)', onclick: async (e) => { if (!confirm("Mavzu va uning savollari o'chirilsinmi? Bu qaytarilmaydi.")) return; e.target.disabled = true; try { await A.teacherTopicDelete(t.id); route('#/topicset'); } catch (x) { e.target.disabled = false; msg.textContent = errText(x); } } }, "🗑 Mavzuni o'chirish"));
  };

  // ---------- Ustoz: videodarslar ----------
  S.tvideos = async () => {
    if (!isTeacher()) return route('#/');
    setNav('teacher'); loading();
    const subs = await A.subjects(); const sel = h('select', { class: 'opt' }, subs.map((s) => h('option', { value: s.slug }, s.title)));
    const list = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
    const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
    const load = async () => { list.replaceChildren(h('p', { class: 'mu' }, 'Yuklanmoqda…')); const v = await A.subjectVideos(sel.value);
      list.replaceChildren(...(v.length ? v.map((x) => h('div', { class: 'card' }, h('span', { class: 'grow' }, h('b', null, x.title), h('div', { class: 'mu', style: 'overflow-wrap:anywhere' }, x.url)),
        h('button', { class: 'pill', 'aria-label': "O'chirish", onclick: async () => { if (!confirm("Video o'chirilsinmi?")) return; try { await A.teacherVideoDelete(x.id); load(); } catch (e) { msg.textContent = errText(e); } } }, '🗑'))) : [h('p', { class: 'mu' }, "Bu fanda video yo'q.")])); };
    sel.addEventListener('change', load);
    const ti = h('input', { class: 'opt', placeholder: 'Dars nomi', maxlength: '120' }), ur = h('input', { class: 'opt', placeholder: 'https://youtu.be/…', inputmode: 'url', maxlength: '400' });
    show(row(back('#/topicset'), h('h1', null, 'Videodarslar')), field('Fan', sel), h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' }, h('b', null, "➕ Video qo'shish"), ti, ur,
      h('button', { class: 'btn', onclick: async (e) => { msg.textContent = ''; e.target.disabled = true; try { await A.teacherVideoAdd({ subject_slug: sel.value, title: ti.value.trim(), url: ur.value.trim() }); ti.value = ''; ur.value = ''; load(); } catch (x) { msg.textContent = x.message === 'bad_request' ? "Nom va https:// havola kerak." : errText(x); } e.target.disabled = false; } }, "Qo'shish")),
      msg, list);
    load();
  };

  // ---------- Mavzu sahifasi: test + qo'shimcha topshiriqlar ----------
  const TYPE = { match: ['🔗', 'Moslashtirish'], cw: ['🧩', 'Krossvord'], venn: ['⭕', 'Eyler-Venn'] };
  S.topic = async (id) => {
    setNav('subjects'); loading();
    const r = await A.topicTasks(id), t = r.topic; try { sessionStorage.setItem('lastTopic', String(id)); } catch (e) {}
    const sub = await find(t.subject_slug);
    show(row(back(`#/tasks/${t.subject_slug}`), h('h1', { style: 'font-size:21px;line-height:27px' }, t.title)),
      t.qcount ? h('a', { class: 'card', href: `#/test/${t.id}` }, h('i', { class: 'tile c0' }, '📝'), h('span', { class: 'grow' }, h('b', null, 'Test'), h('div', { class: 'mu' }, `${t.qcount} savol · ${t.minutes || Math.max(5, Math.ceil(t.qcount * 0.75))} daqiqa`))) : null,
      r.tasks.map((k, i) => h('a', { class: 'card', href: `#/task/${k.id}` }, h('i', { class: 'tile c' + ((i + 1) % 4) }, TYPE[k.type][0]), h('span', { class: 'grow' }, h('b', null, k.name), h('div', { class: 'mu' }, TYPE[k.type][1] + (k.minutes ? ` · ${k.minutes} daqiqa` : ''))), k.best != null ? h('em', { class: 'chip ok' }, k.best + '%') : null)),
      !t.qcount && !r.tasks.length ? h('p', { class: 'mu' }, "Bu mavzuda hali topshiriq yo'q.") : null);
  };

  const clock = (minutes, onEnd) => {
    const el = h('b', { class: 'mu', 'aria-hidden': 'true' });
    if (!minutes) return { el, stop() {} };
    const end = Date.now() + minutes * 60000; let t;
    const tick = () => { const left = end - Date.now(); if (left <= 0) { clearInterval(t); el.textContent = '⏱ 0:00'; return onEnd(); } const sec = Math.ceil(left / 1000); el.textContent = `⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
    tick(); t = setInterval(tick, 1000);
    window.addEventListener('hashchange', () => clearInterval(t), { once: true });
    return { el, stop: () => clearInterval(t) };
  };
  const reviewView = (k, r, topicHref) => {
    setNav('subjects');
    show(row(back(topicHref), h('h1', null, k.name)),
      h('section', { class: 'hero', style: 'align-items:center;text-align:center' }, h('span', { style: 'font-size:44px;font-weight:700' }, r.pct + '%'), h('span', null, `${r.score} / ${r.total} to'g'ri`)),
      h('div', { class: 'row', style: 'gap:8px' }, h('a', { class: 'btn', style: 'flex:1', href: `#/task/${k.id}` }, 'Yana urinish'), h('a', { class: 'btn ghost', style: 'flex:1', href: topicHref }, 'Mavzuga qaytish')),
      h('h2', null, 'Tahlil'),
      r.review.map((x) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:4px' }, h('b', null, (x.ok ? '✅ ' : '❌ ') + x.text),
        x.ok ? null : h('div', { class: 'mu' }, 'Sizning javobingiz: ' + (x.chosen || 'javob berilmagan')),
        x.ok ? null : h('div', { style: 'color:var(--ok);font-weight:600' }, "To'g'ri javob: " + x.correct))));
  };

  S.task = async (id) => {
    setNav(null); loading();
    const k = await A.task(id);
    const topicHref = '#/subjects';
    let get, done = false;
    const submit = async () => { if (done) return; done = true; ck.stop(); loading(); try { const r = await A.taskSubmit(k.id, get()); reviewView(k, r, backHref); } catch (e) {
      if (e.message === 'queued') return show(h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' },
        h('b', null, '📥 Javoblaringiz saqlandi'), h('div', { class: 'mu' }, 'Internet qaytgach avtomatik yuboriladi va tekshiriladi.'), h('a', { class: 'btn', href: backHref }, 'Davom etish')));
      done = false; alert(errText(e)); S.task(id); } };
    const ck = clock(k.minutes, submit);
    let backHref = topicHref; try { const tid = sessionStorage.getItem('lastTopic'); if (tid) backHref = '#/topic/' + tid; } catch (e) {}
    const body = k.type === 'match' ? playMatch(k) : k.type === 'cw' ? playCw(k) : playVenn(k);
    get = body.get;
    show(row(h('a', { class: 'pill', href: backHref, 'aria-label': 'Chiqish' }, '✕'), h('h1', { style: 'font-size:20px;line-height:26px;flex:1' }, k.name), ck.el),
      k.rule ? h('p', { class: 'mu', style: 'margin:0' }, k.rule) : null, body.el,
      h('button', { class: 'btn', onclick: (e) => { if (!e.target.dataset.arm) { e.target.dataset.arm = 1; e.target.textContent = 'Aniq topshirasizmi? Yana bosing'; return; } submit(); } }, 'Topshirish'));
  };

  function playMatch(k) {
    const links = new Map(); let sel = null;
    const L = h('div', { class: 'col' }), R = h('div', { class: 'col' });
    const order = () => [...links.keys()];
    const draw = () => {
      const num = (txt, map) => { const i = order().findIndex((l) => (map === 'l' ? l : links.get(l)) === txt); return i < 0 ? null : i + 1; };
      L.replaceChildren(...k.lefts.map((t) => { const n = num(t, 'l'); return h('button', { class: 'mi' + (sel === t ? ' sel' : '') + (n ? ' on' : ''), onclick: () => { if (links.has(t)) links.delete(t); sel = sel === t ? null : t; draw(); } }, n ? h('i', null, n) : null, t); }));
      R.replaceChildren(...k.rights.map((t) => { const n = num(t, 'r'); return h('button', { class: 'mi' + (n ? ' on' : ''), onclick: () => { for (const [l, r] of links) if (r === t) links.delete(l); if (sel) { links.set(sel, t); sel = null; } draw(); } }, n ? h('i', null, n) : null, t); }));
    };
    draw();
    return { el: h('div', { class: 'mboard' }, L, R), get: () => [...links].map(([left, right]) => ({ left, right })) };
  }

  function playCw(k) {
    const cells = new Map(); let cur = 0;
    k.words.forEach((w, wi) => { for (let i = 0; i < w.len; i++) { const r = w.r + (w.d === 'D' ? i : 0), c = w.c + (w.d === 'A' ? i : 0), key = r * 100 + c; const o = cells.get(key) || { r, c, ws: [], num: null, inp: null }; o.ws.push(wi); if (i === 0) o.num = (o.num ? o.num + '/' : '') + w.n; cells.set(key, o); } });
    const cellsOf = (wi) => { const w = k.words[wi]; return Array.from({ length: w.len }, (_, i) => (w.r + (w.d === 'D' ? i : 0)) * 100 + w.c + (w.d === 'A' ? i : 0)); };
    const cur$ = h('div', { class: 'cwcur' });
    const hl = () => { cells.forEach((o) => o.el.classList.remove('hl')); cellsOf(cur).forEach((key) => cells.get(key).el.classList.add('hl')); const w = k.words[cur]; cur$.textContent = `${w.n}. ${w.d === 'A' ? '→' : '↓'} ${k.clues[w.n - 1] || ''} (${w.len} harf)`; };
    const grid = h('div', { class: 'cwg', style: `grid-template-columns:repeat(${k.cols},minmax(0,1fr))` });
    for (let r = 0; r < k.rows; r++) for (let c = 0; c < k.cols; c++) {
      const o = cells.get(r * 100 + c);
      if (!o) { grid.append(h('div')); continue; }
      o.inp = h('input', { maxlength: '1', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': `Katak ${r + 1}-${c + 1}`,
        onfocus: (e) => { if (!o.ws.includes(cur)) cur = o.ws[0]; hl(); e.target.select(); },
        onmousedown: (e) => { if (document.activeElement === e.target && o.ws.length > 1) { cur = o.ws[(o.ws.indexOf(cur) + 1) % o.ws.length]; hl(); } },
        oninput: (e) => { e.target.value = e.target.value.replace(/[^a-zA-Z]/g, '').slice(-1).toUpperCase(); if (e.target.value) mv(r * 100 + c, 1); },
        onkeydown: (e) => { if (e.key === 'Backspace' && !e.target.value) mv(r * 100 + c, -1); } });
      o.el = h('div', { class: 'cell' }, o.num ? h('i', null, o.num) : null, o.inp); grid.append(o.el);
    }
    function mv(key, d) { const a = cellsOf(cur), i = a.indexOf(key) + d; if (i >= 0 && i < a.length) cells.get(a[i]).inp.focus(); }
    const clueList = (d, title) => { const ws = k.words.filter((w) => w.d === d); return ws.length ? h('div', null, h('h2', { style: 'margin:12px 0 6px;font-size:15px' }, title), h('ul', { class: 'cl' }, ws.map((w) => h('li', null, h('b', null, w.n + '. '), `${k.clues[w.n - 1] || ''} (${w.len} harf)`)))) : null; };
    setTimeout(hl, 0);
    return { el: h('div', null, cur$, grid, clueList('A', 'Gorizontal →'), clueList('D', 'Vertikal ↓')), get: () => { const o = {}; k.words.forEach((w, wi) => { o[w.n + w.d] = cellsOf(wi).map((key) => cells.get(key).inp.value || '').join(''); }); return o; } };
  }

  const regionLabel = (sets, m) => { if (!m) return 'Hech biriga kirmaydi'; const n = sets.filter((_, i) => m & (1 << i)); return n.length === 1 ? `Faqat: ${n[0]}` : `Kesishma: ${n.join(' + ')}`; };
  function vennSvg(sets) {
    const NS = 'http://www.w3.org/2000/svg', mk = (t, a) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
    const three = sets.length === 3, svg = mk('svg', { viewBox: three ? '0 0 300 230' : '0 0 300 170', class: 'venn', role: 'img', 'aria-label': 'Eyler-Venn diagrammasi: ' + sets.join(', ') });
    const pos = three ? [[110, 85], [190, 85], [150, 148]] : [[112, 85], [188, 85]], col = ['#f59e0b', '#fde68a', '#f2c25b'], R = three ? 62 : 70;
    pos.forEach(([x, y], i) => svg.append(mk('circle', { cx: x, cy: y, r: R, fill: col[i], 'fill-opacity': '.28', stroke: col[i], 'stroke-width': '2' })));
    sets.forEach((n, i) => { const [x, y] = pos[i]; const t = mk('text', { x: three ? (i === 0 ? 70 : i === 1 ? 230 : 150) : (i === 0 ? 70 : 230), y: three ? (i === 2 ? 222 : 22) : 160, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': '12', 'font-weight': '700' }); t.textContent = n.length > 22 ? n.slice(0, 21) + '…' : n; svg.append(t); });
    return svg;
  }
  function playVenn(k) {
    const masks = Array.from({ length: 1 << k.sets.length }, (_, i) => i);
    const sels = k.items.map((text) => h('select', { class: 'opt', 'aria-label': text }, h('option', { value: '' }, '— sohani tanlang —'), masks.map((m) => h('option', { value: m }, regionLabel(k.sets, m)))));
    const el = h('div', { style: 'display:flex;flex-direction:column;gap:10px' }, vennSvg(k.sets),
      k.items.map((text, i) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px' }, h('b', null, text), sels[i])));
    return { el, get: () => k.items.map((text, i) => ({ text, region: sels[i].value === '' ? -1 : Number(sels[i].value) })) };
  }
  return S;
};
