// Fan ichidagi bo'limlar: Topshiriqlar, Videodarslar, Tarix, Universitet + ustoz uchun mavzu/video sozlamalari.
// app.js shu funksiyani chaqirib, qaytgan ekranlarni o'z ro'yxatiga qo'shadi.
window.TarixExt = function (c) {
  const { h, show, loading, setNav, A, errText, runQuiz, route, isTeacher, certResult, KEY_PRICE } = c;
  const row = (...k) => h('div', { class: 'row', style: 'justify-content:flex-start' }, ...k);
  const back = (href) => h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←');
  const field = (label, el) => h('label', { style: 'display:flex;flex-direction:column;gap:4px;font-weight:600' }, label, el);
  const grad = (id) => `linear-gradient(135deg,hsl(${(id * 67) % 360} 70% 38%),hsl(${(id * 67 + 50) % 360} 70% 22%))`;
  const find = async (slug) => { const subs = await A.subjects(); return subs.find((x) => x.slug === slug); };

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
      tile('c2', '📚', 'Tarix', 'Natijalar va xatolar', `#/history/${slug}`),
      tile('c3', '🏛️', 'Universitet', s.uni ? 'Vaqtli sinov, abituriyentlar uchun' : 'Tez orada', `#/uni/${slug}`, !s.uni));
  };

  // ---------- Topshiriqlar: muqovali kartalar ----------
  S.tasks = async (slug) => {
    setNav('subjects'); loading();
    const [s, topics] = await Promise.all([find(slug), A.topics(slug)]);
    if (!s) return c.fail();
    show(row(back('#/subject/' + slug), h('h1', null, 'Topshiriqlar')),
      topics.length ? null : h('p', { class: 'mu' }, "Bu fan bo'yicha hali topshiriq yo'q."),
      topics.map((t, i) => {
        const can = t.unlocked && t.hasQuestions !== false;
        const cover = t.cover ? A.coverUrl(t.id, t.cover) : null;
        const banner = h('div', { class: 'tcover', style: `background-image:linear-gradient(180deg,rgba(0,0,0,.08),rgba(0,0,0,.72))${cover ? `,url("${cover}")` : ''};background-color:#2b2f6b` + (cover ? '' : `;background-image:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.6)),${grad(t.id)}`) },
          h('h3', null, `${i + 1}-mavzu. ${t.title}`), !t.unlocked ? h('span', { class: 'lock' }, '🔒') : null);
        const meta = h('div', { class: 'tfoot' }, h('span', { class: 'mu' }, t.hasQuestions === false ? 'Savollar tez orada' : `${t.qcount || 0} savol · ${t.minutes || Math.max(5, Math.ceil((t.qcount || 0) * 0.75))} daqiqa`),
          t.best != null ? h('em', { class: 'dn' }, `Bajarildi ${t.best}%`) : t.unlocked ? h('em', null, 'Boshlash') : h('em', { class: 'off' }, 'Qulflangan'));
        if (can) return h('a', { class: 'tcard', href: `#/test/${t.id}` }, banner, meta);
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
    let [subs, hist] = await Promise.all([A.certSubjects(track), A.certHistory(track)]);
    if (only) subs = subs.filter((s) => s.slug === only);
    const msg = h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
    const start = async (slug, n, btns) => {
      msg.textContent = ''; btns.forEach((b) => { b.disabled = true; });
      try { const ex = await A.certStart(slug, n, track); runQuiz(ex.questions, (answers) => A.certSubmit(ex.id, answers), base, (r) => certResult(r, base), { limitMs: ex.limit_ms }); }
      catch (x) { msg.textContent = errText(x); btns.forEach((b) => { b.disabled = false; }); }
    };
    show(row(back(only ? '#/subject/' + only : '#/'), h('h1', null, uni ? 'Universitet' : 'Milliy sertifikat')),
      h('div', { class: 'note' }, "Bu rasmiy imtihon emas: vaqt cheklangan sinov mashqi. Savollar fanning barcha mavzularidan tasodifiy olinadi. Har savolga 1,5 daqiqa."), msg,
      subs.length ? subs.map((s) => {
        const counts = [10, 20, 30, 45].filter((n) => n <= s.questions); if (!counts.length && s.questions >= 5) counts.push(s.questions);
        const btns = counts.map((n) => h('button', { class: 'btn ghost', style: 'min-height:40px', onclick: () => start(s.slug, n, btns) }, `${n} ta savol`));
        return h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' },
          h('div', { class: 'row' }, h('span', { class: 'ico' }, s.icon || '📚'), h('span', { class: 'grow' }, h('b', null, s.title), h('div', { class: 'mu' }, `${s.questions} ta savol bazada` + (s.best != null ? ` · eng yaxshi: ${s.best}%` : '')))),
          btns.length ? h('div', { class: 'row', style: 'justify-content:flex-start;gap:8px;flex-wrap:wrap' }, btns) : h('p', { class: 'mu', style: 'margin:0' }, 'Imtihon uchun savollar yetarli emas (kamida 5 ta kerak).'));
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
    show(row(back('#/topicset'), h('h1', null, 'Mavzu sozlamalari')), prev, field('Mavzu nomi', title), field('Vaqt (daqiqa)', min), field('Muqova rasmi (JPG/PNG/WebP)', file),
      h('button', { class: 'btn ghost', onclick: () => { image = null; file.value = ''; prev.style.backgroundImage = `${grad(t.id)}`; } }, "Muqovani olib tashlash"), msg, save,
      h('button', { class: 'btn ghost', style: 'color:var(--bad)', onclick: async (e) => { if (!confirm("Mavzu va uning savollari o'chirilsinmi? Bu qaytarilmaydi.")) return; e.target.disabled = true; try { await A.teacherTopicDelete(t.id); route('#/topicset'); } catch (x) { e.target.disabled = false; msg.textContent = errText(x); } } }, "🗑 Mavzuni o'chirish"));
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
  return S;
};
