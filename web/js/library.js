// Kutubxona ekranlari va audiokitob pleyeri. app.js shu funksiyani chaqirib ekranlarni qo'shadi.
window.TarixLib = function (c) {
  const { h, show, loading, setNav, A, errText, isTeacher, fail } = c;
  const row = (...k) => h('div', { class: 'row', style: 'justify-content:flex-start' }, ...k);
  const back = (href) => h('a', { class: 'pill', href, 'aria-label': 'Orqaga' }, '←');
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

  const S = {};
  S.library = async (section) => {
    setNav('home'); loading();
    const lib = await A.library();
    if (!SEC[section]) {
      return show(row(back('#/'), h('h1', null, 'Kutubxona')),
        Object.entries(SEC).map(([k, [icon, title]]) => link('#/library/' + k, icon, title, `${lib.shelves.filter((s) => s.section === k).reduce((n, s) => n + s.books, 0)} ta kitob`)));
    }
    const list = lib.shelves.filter((s) => s.section === section);
    const err = msg(), textbook = section === 'textbook';
    const grade = textbook ? h('select', { class: 'opt', name: 'grade', 'aria-label': 'Sinf' }, Array.from({ length: 11 }, (_, i) => h('option', { value: i + 1 }, `${i + 1}-sinf`))) : null;
    show(row(back('#/library'), h('h1', null, SEC[section][1])),
      list.length ? null : h('p', { class: 'mu' }, "Hali javon yo'q."),
      list.map((s) => link('#/shelf/' + s.id, '🗂️', raw(s.title), `${s.books} ta kitob`)),
      isTeacher() ? form('Yangi javon', err, [grade, input('title', textbook ? 'Javon nomi (ixtiyoriy)' : 'Janr nomi')], "Javon qo'shish", async (f) => {
        await A.shelfAdd({ section, title: f.title.value, grade: textbook ? Number(f.grade.value) : null }); await S.library(section);
      }) : null);
  };

  S.shelf = async (id) => {
    setNav('home'); loading();
    const r = await A.shelf(id), err = msg();
    show(row(back('#/library/' + r.shelf.section), h('h1', { 'data-notr': '' }, r.shelf.title)),
      r.books.length ? null : h('p', { class: 'mu' }, "Bu javonda hali kitob yo'q."),
      r.books.map((b) => link('#/book/' + b.id, SEC[r.shelf.section][0], raw(b.title), b.author)),
      isTeacher() ? [form('Yangi kitob', err, [input('title', 'Kitob nomi', { required: true }), input('author', 'Muallif (ixtiyoriy)')], "Kitob qo'shish", async (f) => {
        const made = await A.bookAdd({ shelf_id: Number(id), title: f.title.value, author: f.author.value }); c.route('#/book/' + made.id);
      }), remove("Javon va undagi hamma kitoblar o'chirilsinmi?", async () => { await A.shelfDelete(id); c.route('#/library/' + r.shelf.section); }, "Javonni o'chirish")] : null);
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
      i = n; err.textContent = ''; el.src = A.fileUrl(files[n].url); el.playbackRate = speed; name.textContent = files[n].title; seek.value = 0; now.textContent = dur.textContent = '0:00';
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
    const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
    show(row(back('#/shelf/' + book.shelf_id), h('h1', { 'data-notr': '' }, book.title)),
      book.author ? h('p', { class: 'mu', 'data-notr': '' }, book.author) : null,
      files.length ? null : h('p', { class: 'mu' }, 'Fayl hali yuklanmagan.'),
      isAudio ? (files.length ? player(book, files) : null)
        : files.map((f) => h('a', { class: 'card', href: A.fileUrl(f.url), target: '_blank', rel: 'noopener', style: 'margin-bottom:8px' }, h('span', { class: 'ico' }, '📄'), h('span', { class: 'grow' }, h('b', { 'data-notr': '' }, f.title), h('div', { class: 'mu' }, mb(f.size))), h('em', null, "O'qish"))),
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
