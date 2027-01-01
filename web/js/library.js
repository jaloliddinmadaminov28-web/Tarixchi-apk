// Kutubxona ekranlari va audiokitob pleyeri. app.js shu funksiyani chaqirib ekranlarni qo'shadi.
window.TarixLib = function (c) {
  const { h, show, loading, setNav, A, errText, isTeacher, fail } = c;
  const row = (...k) => h('div', { class: 'row', style: 'justify-content:flex-start' }, ...k);
  const back = (href) => h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←');
  const subj = (n) => (window.I18N ? window.I18N.subject(n) : n);
  const SEC = { textbook: ['📘', 'Sinf darsliklari'], fiction: ['📖', 'Badiiy adabiyot'], audio: ['🎧', 'Audiokitoblar'] };
  const link = (href, icon, title, sub) => h('a', { class: 'card', href, style: 'margin-bottom:8px' }, h('span', { class: 'ico' }, icon), h('span', { class: 'grow' }, h('b', { 'data-notr': title.notr ? '' : false }, title.text ?? title), sub ? h('div', { class: 'mu' }, sub) : null));
  const raw = (text) => ({ text, notr: true }); // foydalanuvchi yozgan nomlar tarjima qilinmaydi
  const input = (name, placeholder, extra) => h('input', { class: 'opt', name, placeholder, 'aria-label': placeholder, maxlength: '160', ...extra });
  const msg = () => h('p', { role: 'status', style: 'margin:0;color:var(--bad)' });
  const form = (title, err, fields, label, submit) => h('form', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
    try { await submit(e.target); } catch (x) { err.textContent = errText(x); } finally { btn.disabled = false; }
  } }, h('b', null, title), fields, err, h('button', { class: 'btn', type: 'submit' }, label));
  const remove = (question, fn, label) => h('button', { class: 'btn', type: 'button', style: 'background:var(--bad)', onclick: async () => {
    if (!confirm(question)) return;
    try { await fn(); } catch (x) { alert(errText(x)); }
  } }, label);

  let audio = null;
  const stop = () => { if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null; } };
  window.addEventListener('hashchange', stop);

  // ---------- PDF o'qigich: kitob ilovaning o'zida ochiladi (pdf.js, web/vendor/pdfjs) ----------
  let closeReader = null;
  const shut = () => { if (closeReader) { closeReader(); closeReader = null; } };
  window.addEventListener('hashchange', shut);
  let lib = null;
  const pdfjs = () => (lib = lib || import('../vendor/pdfjs/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.mjs'; return m; }).catch((e) => { lib = null; throw e; }));

  const GRADES = [5, 6, 7, 8, 9, 10, 11];
  const SUBJECTS = ['Ona tili', 'Adabiyot', 'Matematika', 'Algebra', 'Geometriya', 'Fizika', 'Kimyo', 'Biologiya', 'Geografiya', "O'zbekiston tarixi", 'Jahon tarixi', 'Ingliz tili', 'Rus tili', 'Informatika', 'Huquq'];
  const tile = (href, icon, title, sub, notr) => h('a', { class: 'card', href }, h('span', { class: 'ico' }, icon), h('b', { 'data-notr': notr ? '' : false }, title), h('span', { class: 'mu' }, sub));
  const count = (list) => `${list.reduce((n, s) => n + s.books, 0)} ta kitob`;
  const O = window.Offline;
  const isPdf = (f) => f.mime === 'application/pdf';
  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  // Kitob fayli uchun "O'qish" va "Yuklab olish" (ilova ichiga saqlash) tugmalari
  const keeper = (book, f) => {
    const box = h('div', { style: 'flex:1;display:flex' });
    const meta = { id: f.id, bookId: book.id, bookTitle: book.title, author: book.author || '', section: book.section, title: f.title, mime: f.mime, size: f.size };
    async function paint() {
      if (await O.get(f.id)) {
        box.replaceChildren(h('button', { class: 'pill', type: 'button', style: 'flex:1;color:var(--tx)', onclick: async () => {
          if (!confirm("Telefondagi nusxa o'chirilsinmi?")) return;
          await O.remove(f.id); paint();
        } }, '✓ Saqlangan'));
        return;
      }
      box.replaceChildren(h('button', { class: 'btn gold', type: 'button', style: 'flex:1', onclick: async (e) => {
        const btn = e.target; btn.disabled = true; btn.textContent = '0%';
        try { await O.save(meta, A.fileUrl(f.url), (p) => { btn.textContent = p + '%'; }); await paint(); }
        catch (x) { alert(errText(x)); await paint(); }
      } }, '⬇ Yuklab olish'));
    }
    paint();
    return box;
  };
  const actions = (book, f) => h('div', { class: 'row', style: 'gap:8px' },
    isPdf(f) ? h('a', { class: 'btn', style: 'flex:1', href: `#/read/${book.id}-${f.id}` }, "O'qish") : null,
    keeper(book, f));
  const fileCard = (book, f) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px;margin-bottom:8px' },
    h('div', null, h('b', { 'data-notr': '' }, f.title), h('div', { class: 'mu', 'data-notr': '' }, mb(f.size))), actions(book, f));

  // Saqlangan audio qismlar internet o'rniga telefondan o'ynaladi
  let urls = [];
  window.addEventListener('hashchange', () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; });
  const local = (files) => Promise.all(files.map(async (f) => {
    const blob = await O.blob(f.id);
    if (!blob) return f;
    const src = URL.createObjectURL(blob); urls.push(src);
    return { ...f, src };
  }));

  const S = {};
  S.grade = async (g) => {
    setNav('home'); loading();
    const grade = Number(g);
    if (!GRADES.includes(grade)) return fail();
    const list = (await A.library()).shelves.filter((s) => s.section === 'textbook' && s.grade === grade);
    const err = msg();
    const add = async (title) => { await A.shelfAdd({ section: 'textbook', title, grade }); await S.grade(g); };
    const have = new Set(list.map((s) => s.title.toLowerCase()));
    show(row(back('#/library/textbook'), h('h1', null, `${grade}-sinf`)),
      list.length ? h('div', { class: 'grid' }, list.map((s) => tile('#/shelf/' + s.id, '📘', subj(s.title), `${s.books} ta kitob`, true))) : h('p', { class: 'mu' }, "Bu sinfga hali fan qo'shilmagan."),
      isTeacher() ? [h('h2', null, "Fan qo'shish"),
        h('div', { style: 'display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px' }, SUBJECTS.filter((n) => !have.has(n.toLowerCase())).map((n) => h('button', { class: 'pill', type: 'button', 'data-notr': '', style: 'color:var(--tx)', onclick: async (e) => {
          e.target.disabled = true; try { await add(n); } catch (x) { e.target.disabled = false; err.textContent = errText(x); }
        } }, '+ ' + n))),
        form('Boshqa fan', err, [input('title', 'Fan nomi', { required: true })], "Fan qo'shish", (f) => add(f.title.value))] : null);
  };
  S.read = async (ids) => {
    shut(); setNav(null); loading();
    const [bookId, fileId] = String(ids || '').split('-').map(Number);
    const saved = await O.blob(fileId);
    const r = saved ? null : await A.book(bookId), file = saved ? await O.get(fileId) : r && r.files.find((f) => f.id === fileId);
    if (!file) return fail();
    const url = saved ? null : A.fileUrl(file.url), key = 'pdf:' + file.id;
    const status = h('p', { class: 'mu', role: 'status' }, 'Kitob ochilmoqda…');
    const pages = h('div', { style: 'overflow-x:auto' });
    const num = h('input', { class: 'opt', type: 'number', min: '1', inputmode: 'numeric', 'aria-label': 'Bet', style: 'width:80px;min-height:42px;text-align:center;margin:0' });
    const total = h('span', { class: 'mu', 'data-notr': '' });
    const tool = (label, name, fn) => h('button', { class: 'pill', type: 'button', 'aria-label': name, 'data-notr': '', style: 'color:var(--tx)', onclick: fn }, label);
    let zoom = 1, doc = null, task = null, watcher = null, dead = false, current = 1, holders = [];
    const bar = h('div', { class: 'row', style: 'position:sticky;top:calc(env(safe-area-inset-top) + 56px);z-index:5;gap:8px;padding:8px 0;background:var(--bg)' },
      h('div', { class: 'row', style: 'gap:6px' }, num, total), h('div', { class: 'row', style: 'gap:6px' }, tool('−', 'Kichraytirish', () => resize(-0.5)), tool('+', 'Kattalashtirish', () => resize(0.5))));
    show(row(back(saved && !navigator.onLine ? '#/saved' : '#/book/' + bookId), h('h1', { 'data-notr': '', style: 'font-size:18px' }, file.title)), bar, status, pages);
    closeReader = () => { dead = true; if (watcher) watcher.disconnect(); if (task) task.destroy(); };
    const free = (el) => { el.drawn = null; el.replaceChildren(); };
    async function draw(el) {
      if (el.drawn === zoom || dead) return;
      const z = (el.drawn = zoom), page = await doc.getPage(el.page);
      const base = page.getViewport({ scale: 1 }), width = (pages.clientWidth || 340) * z;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // canvas hajmi telefon xotirasidan oshmasin
      const scale = Math.min(width * dpr / base.width, Math.sqrt(6e6 / (base.width * base.height)));
      const view = page.getViewport({ scale });
      const canvas = h('canvas', { style: 'width:100%;height:100%;display:block' });
      canvas.width = Math.floor(view.width); canvas.height = Math.floor(view.height);
      el.style.aspectRatio = `${base.width} / ${base.height}`;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
      if (!dead && el.drawn === z && el.near) el.replaceChildren(canvas);
    }
    function observe() {
      if (watcher) watcher.disconnect();
      watcher = new IntersectionObserver((list) => list.forEach((e) => {
        e.target.near = e.isIntersecting;
        if (e.isIntersecting) draw(e.target).catch(() => { e.target.drawn = null; }); else free(e.target);
      }), { rootMargin: '600px 0px' });
      holders.forEach((el) => watcher.observe(el));
    }
    function go(n) { const el = holders[n - 1]; if (el) window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - bar.offsetHeight - 64); }
    function resize(step) {
      const next = Math.min(3, Math.max(1, zoom + step));
      if (next === zoom || !doc) return;
      const at = current; zoom = next;
      holders.forEach((el) => { free(el); el.style.width = zoom * 100 + '%'; });
      observe(); go(at);
    }
    const track = () => {
      if (dead) return window.removeEventListener('scroll', track);
      const mid = window.innerHeight / 2, i = holders.findIndex((el) => el.getBoundingClientRect().bottom > mid);
      if (i < 0 || i + 1 === current) return;
      current = i + 1; if (document.activeElement !== num) num.value = current; A.store.set(key, String(current));
    };
    try {
      const m = await pdfjs();
      if (dead) return;
      const source = saved ? { data: await saved.arrayBuffer() } : { url };
      task = m.getDocument({ ...source, rangeChunkSize: 262144, disableAutoFetch: true, disableStream: true, standardFontDataUrl: 'vendor/pdfjs/standard_fonts/', isEvalSupported: false });
      doc = await task.promise;
      const first = (await doc.getPage(1)).getViewport({ scale: 1 });
      if (dead) return;
      holders = Array.from({ length: doc.numPages }, (_, i) => {
        const el = h('div', { class: 'pdfpage', style: `background:#fff;margin-bottom:8px;width:100%;aspect-ratio:${first.width} / ${first.height}` });
        el.page = i + 1; return el;
      });
      pages.replaceChildren(...holders); status.remove();
      total.textContent = '/ ' + doc.numPages; num.max = doc.numPages;
      const at = Math.min(doc.numPages, Number(A.store.get(key)) || 1);
      current = at; num.value = at;
      num.addEventListener('change', () => { const n = Math.min(doc.numPages, Math.max(1, Number(num.value) || 1)); num.value = n; go(n); });
      observe(); if (at > 1) go(at);
      window.addEventListener('scroll', track, { passive: true });
    } catch (e) { if (!dead) status.textContent = "Kitobni ochib bo'lmadi. Sahifani yangilab ko'ring."; }
  };
  S.library = async (section) => {
    setNav('home'); loading();
    const lib = await A.library();
    if (!SEC[section]) {
      return show(row(back('#/'), h('h1', null, 'Kutubxona')),
        link('#/saved', '📥', 'Yuklab olinganlar', 'Internetsiz ishlaydi'),
        Object.entries(SEC).map(([k, [icon, title]]) => link('#/library/' + k, icon, title, `${lib.shelves.filter((s) => s.section === k).reduce((n, s) => n + s.books, 0)} ta kitob`)));
    }
    const list = lib.shelves.filter((s) => s.section === section);
    if (section === 'textbook') {
      return show(row(back('#/library'), h('h1', null, SEC[section][1])),
        h('div', { class: 'grid' }, GRADES.map((g) => tile('#/grade/' + g, '🎒', `${g}-sinf`, count(list.filter((s) => s.grade === g))))));
    }
    const err = msg();
    show(row(back('#/library'), h('h1', null, SEC[section][1])),
      list.length ? null : h('p', { class: 'mu' }, "Hali javon yo'q."),
      list.map((s) => link('#/shelf/' + s.id, '🗂️', raw(subj(s.title)), `${s.books} ta kitob`)),
      isTeacher() ? form('Yangi javon', err, [input('title', 'Janr nomi', { required: true })], "Javon qo'shish", async (f) => {
        await A.shelfAdd({ section, title: f.title.value }); await S.library(section);
      }) : null);
  };

  S.saved = async () => {
    stop(); setNav('home'); loading();
    const list = (await O.list()).sort((a, b) => a.bookTitle.localeCompare(b.bookTitle, 'uz') || a.title.localeCompare(b.title, 'uz', { numeric: true }));
    const books = [...new Set(list.map((f) => f.bookId))].map((id) => list.filter((f) => f.bookId === id));
    const del = (f) => remove("Telefondagi nusxa o'chirilsinmi?", async () => { await O.remove(f.id); await S.saved(); }, '🗑 ' + mb(f.size));
    show(row(back('#/library'), h('h1', null, 'Yuklab olinganlar')),
      navigator.onLine ? null : h('div', { class: 'note', style: 'margin-bottom:8px' }, "Internet yo'q. Saqlangan kitoblar ishlayveradi."),
      books.length ? null : h('p', { class: 'mu' }, 'Hali hech narsa yuklab olinmagan.'),
      books.map((files) => h('section', null, h('h2', { 'data-notr': '' }, files[0].bookTitle),
        files[0].section === 'audio' ? [h('a', { class: 'btn', style: 'display:block;margin-bottom:8px', href: '#/listen/' + files[0].bookId }, 'Tinglash'), files.map(del)]
          : files.map((f) => h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:8px;margin-bottom:8px' },
            h('b', { 'data-notr': '' }, f.title),
            h('div', { class: 'row', style: 'gap:8px' }, isPdf(f) ? h('a', { class: 'btn', style: 'flex:1', href: `#/read/${f.bookId}-${f.id}` }, "O'qish") : null, del(f)))))));
  };
  S.listen = async (id) => {
    stop(); setNav('home'); loading();
    const mine = (await O.list()).filter((f) => f.bookId === Number(id)).sort((a, b) => a.title.localeCompare(b.title, 'uz', { numeric: true }));
    if (!mine.length) return S.saved();
    const book = { id: Number(id), title: mine[0].bookTitle, author: mine[0].author };
    show(row(back('#/saved'), h('h1', { 'data-notr': '' }, book.title)), player(book, await local(mine)));
  };

  S.shelf = async (id) => {
    setNav('home'); loading();
    const r = await A.shelf(id), err = msg(), textbook = r.shelf.section === 'textbook';
    const up = textbook ? '#/grade/' + r.shelf.grade : '#/library/' + r.shelf.section;
    // darslikda kitob(lar) fayllari shu sahifaning o'zida ko'rinadi (ikki qismli fanlarda ikkalasi ham)
    const full = textbook ? await Promise.all(r.books.map((b) => A.book(b.id))) : null;
    show(row(back(up), h('h1', { 'data-notr': '' }, subj(r.shelf.title))),
      textbook ? h('p', { class: 'mu', style: 'margin-top:-6px' }, `${r.shelf.grade}-sinf`) : null,
      r.books.length ? null : h('p', { class: 'mu' }, "Bu javonda hali kitob yo'q."),
      textbook ? r.books.map((b, n) => h('section', null, h('h2', { 'data-notr': '' }, b.title),
        full[n].files.length ? full[n].files.map((f) => fileCard(full[n].book, f)) : h('p', { class: 'mu' }, 'Fayl hali yuklanmagan.'),
        isTeacher() ? h('a', { class: 'mu', href: '#/book/' + b.id }, '✏️ Fayllarni boshqarish') : null))
        : r.books.map((b) => link('#/book/' + b.id, SEC[r.shelf.section][0], raw(b.title), b.author)),
      isTeacher() ? [form('Yangi kitob', err, [input('title', 'Kitob nomi', { required: true }), input('author', 'Muallif (ixtiyoriy)')], "Kitob qo'shish", async (f) => {
        const made = await A.bookAdd({ shelf_id: Number(id), title: f.title.value, author: f.author.value }); location.hash = '#/book/' + made.id;
      }), remove("Javon va undagi hamma kitoblar o'chirilsinmi?", async () => { await A.shelfDelete(id); c.route(up); }, "Javonni o'chirish")] : null);
  };

  function player(book, files) {
    const el = (audio = new Audio());
    el.preload = 'metadata';
    const key = 'abook:' + book.id;
    let saved = {}; try { saved = JSON.parse(A.store.get(key)) || {}; } catch (e) {}
    let i = Math.max(0, files.findIndex((f) => f.id === saved.file)), resume = saved.time || 0, speed = 1;
    const time = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
    const name = h('b', { 'data-notr': '' }), now = h('span', { class: 'mu', 'data-notr': '' }, '0:00'), dur = h('span', { class: 'mu', 'data-notr': '' }, '0:00'), err = msg();
    const seek = h('input', { type: 'range', min: '0', max: '1000', value: '0', 'aria-label': 'Vaqt', style: 'width:100%', oninput: () => { if (el.duration) el.currentTime = el.duration * seek.value / 1000; } });
    const play = h('button', { class: 'btn gold', type: 'button', 'aria-label': 'Ijro yoki pauza', style: 'min-width:72px;font-size:22px', onclick: () => (el.paused ? start() : el.pause()) }, '▶');
    const jump = (sec, label) => h('button', { class: 'pill', type: 'button', style: 'color:var(--tx)', onclick: () => { el.currentTime = Math.max(0, el.currentTime + sec); } }, label);
    const rate = h('button', { class: 'pill', type: 'button', 'data-notr': '', 'aria-label': 'Tezlik', style: 'color:var(--tx)', onclick: () => { const r = [1, 1.25, 1.5, 2, 0.75]; speed = r[(r.indexOf(speed) + 1) % r.length]; el.playbackRate = speed; rate.textContent = speed + '×'; } }, '1×');
    const parts = files.map((f, n) => h('button', { class: 'opt', type: 'button', 'data-notr': '', style: 'display:block;width:100%;margin-bottom:8px;text-align:left', onclick: () => { load(n); start(); } }, f.title));
    const start = () => el.play().catch(() => { err.textContent = "Audioni ijro etib bo'lmadi. Sahifani yangilab ko'ring."; });
    function load(n) {
      i = n; err.textContent = ''; el.src = files[n].src || A.fileUrl(files[n].url); el.playbackRate = speed; name.textContent = files[n].title; seek.value = 0; now.textContent = dur.textContent = '0:00';
      parts.forEach((p, k) => { p.setAttribute('aria-current', k === n ? 'true' : 'false'); p.style.borderColor = k === n ? 'var(--gold)' : ''; });
      if ('mediaSession' in navigator && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: files[n].title, artist: book.author || '', album: book.title });
    }
    let last = 0;
    el.addEventListener('loadedmetadata', () => { if (resume && resume < el.duration - 3) el.currentTime = resume; resume = 0; dur.textContent = time(el.duration); });
    el.addEventListener('timeupdate', () => {
      now.textContent = time(el.currentTime); if (el.duration) seek.value = Math.round(1000 * el.currentTime / el.duration);
      if (el.currentTime && Math.abs(el.currentTime - last) >= 3) { last = el.currentTime; A.store.set(key, JSON.stringify({ file: files[i].id, time: el.currentTime })); }
    });
    el.addEventListener('play', () => { play.textContent = '⏸'; });
    el.addEventListener('pause', () => { play.textContent = '▶'; });
    el.addEventListener('ended', () => { if (i + 1 < files.length) { load(i + 1); start(); } });
    load(i);
    return [h('div', { class: 'card', style: 'flex-direction:column;align-items:stretch;gap:10px' }, name, seek, h('div', { class: 'row' }, now, dur),
      h('div', { class: 'row', style: 'justify-content:center;gap:12px' }, jump(-15, '−15'), play, jump(30, '+30'), rate), err),
    files.length > 1 ? h('div', null, h('h2', null, 'Qismlar'), parts) : null];
  }

  S.book = async (id) => {
    stop(); setNav('home'); loading();
    const r = await A.book(id);
    if (!r) return fail();
    const { book, files } = r, isAudio = book.section === 'audio', err = msg();
    const pick = h('input', { type: 'file', multiple: true, 'aria-label': 'Fayl tanlash', accept: isAudio ? '.mp3,.m4a,.m4b,.ogg,.opus,audio/*' : '.pdf,.epub,application/pdf' });
    const progress = h('p', { role: 'status', class: 'mu', style: 'margin:0' });
    show(row(back('#/shelf/' + book.shelf_id), h('h1', { 'data-notr': '' }, book.title)),
      book.author ? h('p', { class: 'mu', 'data-notr': '' }, book.author) : null,
      files.length ? null : h('p', { class: 'mu' }, 'Fayl hali yuklanmagan.'),
      isAudio ? (files.length ? [player(book, await local(files)), h('h2', null, 'Internetsiz tinglash'), files.map((f) => fileCard(book, f))] : null)
        : files.map((f) => fileCard(book, f)),
      isTeacher() ? [
        r.storage ? form('Fayl yuklash', err, [h('div', { class: 'mu' }, isAudio ? 'MP3, M4A yoki OGG. Har bir fayl 95 MB gacha.' : 'PDF yoki EPUB. Har bir fayl 95 MB gacha.'), pick, progress], 'Yuklash', async () => {
          const chosen = [...pick.files].sort((a, b) => a.name.localeCompare(b.name, 'uz', { numeric: true }));
          if (!chosen.length) return;
          for (const [n, f] of chosen.entries()) {
            if (f.size > 95 * 1048576) throw new Error('too_large');
            await A.fileUpload(id, f, (p) => { progress.textContent = `${n + 1}/${chosen.length} · ${p}%`; });
          }
          await S.book(id);
        }) : h('div', { class: 'note' }, 'Fayl ombori hali ulanmagan.'),
        ...files.map((f) => remove(`"${f.title}" o'chirilsinmi?`, async () => { await A.fileDelete(f.id); await S.book(id); }, `🗑 ${f.title}`)),
        remove("Kitob butunlay o'chirilsinmi?", async () => { await A.bookDelete(id); c.route('#/shelf/' + book.shelf_id); }, "Kitobni o'chirish")] : null);
  };
  return S;
};
