// Demo ma'lumotlar: API_URL bo'sh bo'lganda ishlatiladi. Haqiqiy API bilan bir xil interfeys.
(function () {
  const subjects = [
    ['uz-tarix', "O'zbekiston tarixi", '🏛️', 1], ['jahon-tarix', 'Jahon tarixi', '🌍', 1],
    ['sivilizatsiya', 'Sivilizatsiyalar tarixi', '🔺', 1], ['ona-tili', 'Ona tili va adabiyot', '📖', 1],
    ['matematika', 'Matematika', '📐', 1], ['fizika', 'Fizika', '⚛️', 1], ['biologiya', 'Biologiya', '🌱', 1],
    ['ingliz-tili', 'Ingliz tili', '💬', 1], ['geografiya', 'Geografiya', '📍', 1], ['kimyo', 'Kimyo', '⚗️', 0],
  ].map(([slug, title, icon, active]) => ({ slug, title, icon, active }));
  const topics = { 'uz-tarix': [[1, 'Qadimgi davlatlar'], [2, "Ilk o'rta asrlar"], [3, 'Amir Temur davri'], [4, 'Temuriylar davri']] };
  const Q = {
    1: [["Buyuk Ipak yo'li qaysi shahar orqali o'tgan?", ['Samarqand', 'London', 'Rim yo‘li', 'Moskva'], 0, "Samarqand Buyuk Ipak yo'lining eng muhim markazlaridan biri bo'lgan."],
        ["Xorazmiy qaysi fanning asoschilaridan biri hisoblanadi?", ['Algebra', 'Kimyo', 'Biologiya', 'Geografiya'], 0, "Al-Xorazmiy algebra fanining asoschisi sifatida tan olingan."]],
    2: [["Boburnoma muallifi kim?", ['Zahiriddin Muhammad Bobur', 'Alisher Navoiy', 'Ulug‘bek', 'Amir Temur'], 0, "Boburnoma Bobur qalamiga mansub xotira asari."]],
    3: [["Amir Temur qaysi yilda tug'ilgan?", ['1336-yil', '1370-yil', '1405-yil', '1219-yil'], 0, "Amir Temur 1336-yil 9-aprelda Kesh (Shahrisabz) yaqinida tug'ilgan. 1370 — taxtga chiqqan yil."],
        ["Ulug'bek rasadxonasi qaysi shaharda qurilgan?", ['Samarqand', 'Buxoro', 'Xiva', 'Toshkent'], 0, "Ulug'bek rasadxonasi Samarqandda 1420-yillarda qurilgan."]],
  };
  let tutorUsed = 0; let duelSeq = 10; const duelList = []; const duelOpen = [{ id: 7, creator: 'Dilnoza R.', topic: 'Amir Temur davri', subject: "O'zbekiston tarixi", stake: 10 }, { id: 8, creator: 'Jasur T.', topic: 'Qadimgi davlatlar', subject: "O'zbekiston tarixi", stake: 0 }];
  const duelView = (d) => ({ id: d.id, topic: d.topic, subject: d.subject, stake: d.stake, status: d.status, total: 5, opponent: d.opponent, can_play: !d.done, started: d.started, mine: { done: d.done, score: d.score, ms: d.ms },
    theirs: { done: true, score: d.done ? d.oppScore : null, ms: d.done ? 31000 : null }, result: d.result, prize: d.stake ? 2 * d.stake - 1 : 0, expires_at: Date.now() + 20 * 3600000 }); const best = {}; const keyed = new Set(); const earnedTx = () => tx.filter((x) => x.amount > 0 && (x.reason === 'test' || x.reason === 'xatolar')).reduce((s, x) => s + x.amount, 0); const mist = new Set(); const hist = []; const tx = []; let dinor = 120, tests = 0, sc = 0, tot = 0; const delay = (v) => new Promise((r) => setTimeout(() => r(v), 80));
  const demoTasks = [{ id: 1, type: 'match', name: 'Shaxslar va faoliyati', rule: 'Chapdagini bosing, keyin o\'ngdagi mosini.', minutes: 5, pairs: [['Amir Temur', 'Sohibqiron'], ['Navoiy', 'Shoir'], ['Ulug\'bek', 'Astronom']] }, { id: 2, type: 'venn', name: 'Eyler-Venn: jonzotlar', rule: 'Har bir narsani to\'g\'ri sohaga joylang.', minutes: 5, sets: ['Sut emizuvchi', 'Uchuvchi'], items: [['Sher', [0]], ['Qaldirg\'och', [1]], ['Ko\'rshapalak', [0, 1]], ['Baliq', []]] }];
  const demoVideos = [{ id: 1, title: 'Amir Temur davri: kirish', url: 'https://youtu.be/dQw4w9WgXcQ', embed: null, seen: false }]; let demoUnlocked = false, certBest = null, certQs = []; const demoCert = new Set(['uz-tarix']); const certHist = [];
  const demoNotes = {};
  const lib = { shelves: [], books: [], n: 1 };
  const demoLib = {
    library: () => delay({ storage: false, shelves: lib.shelves.map((s) => ({ ...s, books: lib.books.filter((b) => b.shelf_id === s.id).length })) }),
    shelf: (id) => delay({ shelf: lib.shelves.find((s) => s.id === Number(id)), books: lib.books.filter((b) => b.shelf_id === Number(id)) }),
    book: (id) => { const b = lib.books.find((x) => x.id === Number(id)); return delay(b && { book: { ...b, section: lib.shelves.find((s) => s.id === b.shelf_id).section }, files: [], storage: false }); },
    shelfAdd: (d) => { const id = lib.n++; lib.shelves.push({ id, section: d.section, grade: d.grade, title: d.title || d.grade + '-sinf' }); return delay({ id }); },
    bookAdd: (d) => { const id = lib.n++; lib.books.push({ id, ...d }); return delay({ id }); },
    shelfDelete: (id) => { lib.shelves = lib.shelves.filter((s) => s.id !== Number(id)); return delay({ ok: true }); },
    bookDelete: (id) => { lib.books = lib.books.filter((b) => b.id !== Number(id)); return delay({ ok: true }); },
    fileDelete: () => delay({ ok: true }), fileUrl: (p) => p, fileUpload: () => Promise.reject(new Error('storage_unavailable')),
  };
  const demoUsers = [{ id: 1, name: 'Dilnoza Rahimova', username: 'dilnoza.rahimova', role: 'student', grade: 7, active: 1, last_active: '2026-12-24', has_password: 1 }, { id: 2, name: 'Jasur Toshmatov', username: 'jasur.toshmatov', role: 'student', grade: 7, active: 0, last_active: null, has_password: 1 }, { id: 3, name: 'Malika Ustoz', username: 'malika', role: 'teacher', grade: null, active: 1, last_active: '2026-12-25', has_password: 1 }];
  const rpw = () => Math.random().toString(36).slice(2, 10).replace(/[01lio]/g, 'x');
  const slug = (n) => n.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('.') || 'user';
  const demoAdd = (name, role, grade) => { const u = { id: demoUsers.length + 10, name, username: slug(name) + (demoUsers.length + 10), role: role || 'student', grade: grade || null, active: 1, last_active: null, has_password: 1 }; demoUsers.unshift(u); return { ...u, password: rpw() }; };
  window.MockApi = {
    ...demoLib,
    me: () => delay({ id: 0, name: 'Sardor', username: 'sardor', role: (function () { try { return localStorage.getItem('demoRole') || 'teacher'; } catch (e) { return 'teacher'; } })(), dinor, streak: 3 }),
    logout: () => Promise.resolve(),
    changePassword: (old, next) => delay({ ok: true }),
    adminStatus: () => delay({ unlocked: demoUnlocked, configured: true }),
    adminUnlock: (pw) => { if (pw !== 'demo') return Promise.reject(new Error('bad_panel_password')); demoUnlocked = true; return delay({ unlocked: true }); },
    adminLock: () => { demoUnlocked = false; return delay({ unlocked: false }); },
    adminSubjects: () => delay(subjects.map((s, i) => ({ id: i + 1, slug: s.slug, title: s.title, icon: s.icon, active: s.active, cert: demoCert.has(s.slug) ? 1 : 0, topics: (topics[s.slug] || []).length, questions: s.slug === 'uz-tarix' ? 5 : 0 }))),
    adminSubjectCreate: (title, icon, section) => { subjects.push({ slug: 'yangi-' + subjects.length, title, icon: icon || '📚', active: 1, ...(section && section !== 'main' ? { section, [section]: 1 } : {}) }); return delay({ ok: true }); },
    adminSubjectUpdate: (id, d) => { const s = subjects[id - 1]; if (d.title) s.title = d.title; if (d.icon) s.icon = d.icon; if (d.active !== undefined) s.active = d.active ? 1 : 0; if (d.cert !== undefined) d.cert ? demoCert.add(s.slug) : demoCert.delete(s.slug); return delay({ ok: true }); },
    certSubjects: () => delay([{ slug: 'uz-tarix', title: "O'zbekiston tarixi", icon: '🏛️', questions: 5, best: certBest }]),
    certHistory: () => delay(certHist.slice()),
    certStart: () => { const qs = Object.entries(Q).flatMap(([t, list]) => list.map((q, i) => ({ id: t * 100 + i, text: q[0], options: q[1] }))); certQs = qs; return delay({ id: 1, total: qs.length, limit_ms: qs.length * 90000, questions: qs }); },
    certSubmit: (id, answers) => { const all = Object.entries(Q).flatMap(([t, list]) => list.map((q, i) => ({ id: t * 100 + i, q }))); const ch = new Map(answers.map((a) => [a.qid, a.choice])); let score = 0; const review = all.map(({ id: qid, q }) => { const c = ch.has(qid) ? ch.get(qid) : null; const ok = c === q[2]; if (ok) score++; return { qid, text: q[0], options: q[1], chosen: c, correct: q[2], ok, explanation: q[3] }; }); const pct = Math.round(100 * score / all.length); certBest = Math.max(certBest || 0, pct); certHist.unshift({ id: certHist.length + 1, subject: "O'zbekiston tarixi", score, total: all.length, created_at: '2026-12-25 10:00:00' }); return delay({ score, total: all.length, pct, late: false, review }); },
    adminUsers: () => delay(demoUsers.map((u) => ({ ...u }))),
    adminCreate: (d) => delay(demoAdd(d.name, d.role, d.grade)),
    adminBulk: (names, grade) => delay(names.map((n) => demoAdd(n, 'student', grade))),
    adminUpdate: (id, d) => { const u = demoUsers.find((x) => x.id === id); Object.assign(u, d.active !== undefined ? { ...d, active: d.active ? 1 : 0 } : d); return delay({ ...u }); },
    adminPassword: (id) => delay({ id, username: demoUsers.find((x) => x.id === id).username, password: rpw() }),
    subjects: (section) => delay(section === 'uni' || section === 'cert' ? subjects.filter((s) => s.section === section) : section === 'all' ? subjects : subjects.filter((s) => !s.section)),
    topics: (slug) => {
      let prevOk = true;
      return delay((topics[slug] || []).map(([id, title]) => {
        const t = { id, title, best: best[id] ?? null, unlocked: prevOk || keyed.has(id), keyed: keyed.has(id), hasQuestions: !!Q[id], extras: id === 3 ? 2 : 0, qcount: (Q[id] || []).length, minutes: 10, cover: null };
        prevOk = (best[id] ?? 0) >= 70; return t;
      }));
    },
    questions: (id) => delay((Q[Number(id)] || []).map((q, i) => ({ id: id * 100 + i, text: q[0], options: q[1] }))),
    topicTasks: (id) => delay({ topic: { id, title: 'Mavzu', qcount: (Q[id] || []).length, minutes: 10, subject_slug: 'uz-tarix', section: 'main' }, tasks: demoTasks.map((t) => ({ id: t.id, type: t.type, name: t.name, rule: t.rule, minutes: t.minutes, best: t.best ?? null })) }),
    task: (id) => { const t = demoTasks.find((x) => x.id === Number(id)); return delay(t.type === 'match' ? { ...t, lefts: t.pairs.map((p) => p[0]).reverse(), rights: t.pairs.map((p) => p[1]) } : { ...t, sets: t.sets, items: t.items.map((i) => i[0]) }); },
    taskSubmit: (id, answers) => { const t = demoTasks.find((x) => x.id === Number(id)); let score = 0; const review = [];
      if (t.type === 'match') t.pairs.forEach(([l, r]) => { const g = answers.find((a) => a.left === l); const ok = !!g && g.right === r; if (ok) score++; review.push({ text: l, ok, correct: r, chosen: g ? g.right : null }); });
      else t.items.forEach(([x, reg]) => { const g = answers.find((a) => a.text === x); const m = reg.reduce((n, i) => n | (1 << i), 0); const ok = !!g && g.region === m; if (ok) score++; review.push({ text: x, ok, correct: m ? 'Sohada' : 'Hech biriga kirmaydi', chosen: g ? String(g.region) : null }); });
      const total = review.length, pct = Math.round(100 * score / total); t.best = Math.max(t.best || 0, pct); return delay({ score, total, pct, review }); },
    teacherTasks: () => delay(demoTasks.map((t) => ({ id: t.id, type: t.type, name: t.name, minutes: t.minutes }))),
    teacherTasksAdd: (id, tasks) => delay({ added: tasks.length }),
    teacherTaskDelete: () => delay({ ok: true }),
    questionsMeta: (id) => delay({ minutes: 10, questions: (Q[Number(id)] || []).map((q, i) => ({ id: id * 100 + i, text: q[0], options: q[1] })) }),
    subjectVideos: () => delay(demoVideos.slice()),
    videoSeen: (id) => { const v = demoVideos.find((x) => x.id === id); if (v) v.seen = true; return delay({ ok: true }); },
    subjectHistory: () => delay({ attempts: hist.slice(0, 30).map((h) => ({ topic: h.title, score: h.score, total: h.total, created_at: h.created_at })), mistakes: { total: mist.size, due: mist.size } }),
    teacherNotes: (id) => delay({ notes: demoNotes[id] || '' }),
    teacherTopicUpdate: (id, d) => { if (d.notes !== undefined) demoNotes[id] = d.notes; return delay({ ok: true }); }, teacherTopicDelete: () => delay({ ok: true }),
    teacherVideoAdd: (d) => { const v = { id: 50 + demoVideos.length, title: d.title, url: d.url, embed: null, seen: false }; demoVideos.push(v); return delay(v); },
    teacherVideoDelete: (id) => { const i = demoVideos.findIndex((x) => x.id === id); if (i >= 0) demoVideos.splice(i, 1); return delay({ ok: true }); },
    teacherOverview: () => delay({ students: 28, active7: 24, accuracy: 74, weak: [{ id: 3, title: 'Amir Temur davri', pct: 41, attempts: 12 }, { id: 2, title: "Ilk o'rta asrlar", pct: 58, attempts: 9 }],
      attention: [{ id: 5, name: 'Bobur Karimov', reason: 'low', pct: 38 }, { id: 6, name: 'Nilufar Rahimova', reason: 'inactive', last_active: null }] }),
    teacherTopics: () => delay(Object.entries(topics).flatMap(([slug, list]) => list.map(([id, title]) => ({ id, title, subject_slug: slug, subject: subjects.find((s) => s.slug === slug).title, questions: (Q[id] || []).length })))
      .concat(subjects.filter((s) => s.active && !topics[s.slug]).map((s, i) => ({ id: 1000 + i, title: 'Birinchi mavzu', subject_slug: s.slug, subject: s.title, questions: 0 })))),
    createTopic: (slug, title) => { const list = (topics[slug] = topics[slug] || []); const id = 2000 + list.length; list.push([id, title]); return delay({ id, existed: false }); },
    teacherQuestions: (id) => delay((Q[id] || []).map((q, i) => ({ id: id * 100 + i, text: q[0], options: q[1], correct: q[2], explanation: q[3] }))),
    deleteQuestions: (ids) => { ids.forEach((qid) => { const tid = Math.floor(qid / 100); if (Q[tid]) Q[tid][qid - tid * 100] = null; }); Object.keys(Q).forEach((k) => { Q[k] = Q[k].filter(Boolean); }); return delay({ deleted: ids.length }); },
    importQuestions: (id, qs) => { const cur = (Q[id] = Q[id] || []); const seen = new Set(cur.map((q) => q[0].toLowerCase())); let added = 0;
      qs.forEach((q) => { if (!seen.has(q.text.toLowerCase())) { seen.add(q.text.toLowerCase()); cur.push([q.text, q.options, q.correct, q.explanation || null]); added++; } });
      return delay({ added, skipped: qs.length - added }); },
    wallet: () => delay({ dinor, code: 'K7M2QX', tx: tx.slice(0, 20), keyPrice: 75, fee: 1 }),
    send: (to, amount) => {
      to = String(to).toUpperCase();
      if (to === 'K7M2QX') return Promise.reject(new Error('cannot_send_to_self'));
      if (to !== 'ALI123') return Promise.reject(new Error('recipient_not_found'));
      if (!Number.isInteger(amount) || amount < 1 || amount > 1000) return Promise.reject(new Error('bad_amount'));
      if (dinor < amount + 1) return Promise.reject(new Error('insufficient_funds'));
      dinor -= amount + 1; tx.unshift({ amount: -1, reason: 'fee', created_at: new Date().toISOString() }, { amount: -amount, reason: 'send:Ali K.', created_at: new Date().toISOString() });
      return delay({ sent: amount, fee: 1, to: 'Ali K.', dinor });
    },
    passKey: (id) => {
      id = Number(id);
      if (keyed.has(id)) return Promise.reject(new Error('already_unlocked'));
      if (dinor < 75) return Promise.reject(new Error('insufficient_funds'));
      dinor -= 75; keyed.add(id); tx.unshift({ amount: -75, reason: 'passkey', created_at: new Date().toISOString() });
      return delay({ unlocked: true, price: 75, dinor });
    },
    leaderboard: (period) => { const me = earnedTx(); const rows = [['Dilnoza R.', 310], ['Jasur T.', 240], ['Madina A.', 180], ['Sardor', me], ['Ali K.', 40]].sort((a, b) => b[1] - a[1]);
      return delay({ period, top: rows.map(([name, pts], i) => ({ place: i + 1, name, pts, me: name === 'Sardor' })), me: { pts: me, place: rows.findIndex((r) => r[0] === 'Sardor') + 1 } }); },
    stats: () => delay({ dinor, streak: 3, tests, accuracy: tot ? Math.round(100 * sc / tot) : null, mistakes: { total: mist.size, due: mist.size },
      recent: hist.slice(0, 5), tx: tx.slice(0, 5),
      weak: Object.entries(best).filter(([, v]) => v < 70).map(([id, v]) => ({ id: +id, title: (topics['uz-tarix'].find((x) => x[0] === +id) || [0, 'Mavzu'])[1], best: v })).slice(0, 3) }),
    mistakes: () => delay([...mist].map((qid) => { const tid = Math.floor(qid / 100), q = Q[tid][qid - tid * 100]; return { id: qid, text: q[0], options: q[1] }; })),
    mistakesSubmit: (answers) => {
      const review = answers.map((a) => { const tid = Math.floor(a.qid / 100), q = Q[tid][a.qid - tid * 100]; const ok = a.choice === q[2]; if (ok) mist.delete(a.qid); return { qid: a.qid, ok, correct: q[2], explanation: q[3] }; });
      const score = review.filter((r) => r.ok).length; dinor += score * 2;
      return delay({ score, total: review.length, pct: Math.round(100 * score / review.length), reward: score * 2, review, remaining: mist.size });
    },
    // ---- Bellashuv (demo) ----
    duelTopics: () => delay([{ id: 1, title: 'Qadimgi davlatlar', subject: "O'zbekiston tarixi" }, { id: 3, title: 'Amir Temur davri', subject: "O'zbekiston tarixi" }]),
    duels: () => delay({ dinor, mine: duelList.map(duelView), open: duelOpen.map((o) => ({ ...o })) }),
    createDuel: (topic_id, stake) => {
      if (stake > dinor) return Promise.reject(new Error('insufficient_funds'));
      dinor -= stake; const id = ++duelSeq;
      duelList.unshift({ id, topic: 'Qadimgi davlatlar', subject: "O'zbekiston tarixi", stake, status: 'active', opponent: 'Dilnoza R.', done: false, started: false, oppScore: 3, result: null, score: null, ms: null });
      return delay({ id });
    },
    joinDuel: (id) => {
      const o = duelOpen.find((x) => x.id === id); if (!o) return Promise.reject(new Error('taken'));
      if (o.stake > dinor) return Promise.reject(new Error('insufficient_funds'));
      dinor -= o.stake; duelOpen.splice(duelOpen.indexOf(o), 1);
      duelList.unshift({ id, topic: o.topic, subject: o.subject, stake: o.stake, status: 'active', opponent: o.creator, done: false, started: false, oppScore: 2, result: null, score: null, ms: null });
      return delay({ id });
    },
    duel: (id) => { const d = duelList.find((x) => x.id === Number(id)); return d ? delay(duelView(d)) : Promise.reject(new Error('not_found')); },
    duelQuestions: (id) => { const d = duelList.find((x) => x.id === Number(id)); d.started = true; d.t0 = Date.now(); return delay([...Q[3], ...Q[1], ...Q[2]].map((q, i) => ({ id: 9000 + i, text: q[0], options: q[1] }))); },
    duelSubmit: (id, answers) => {
      const d = duelList.find((x) => x.id === Number(id)); const all = [...Q[3], ...Q[1], ...Q[2]];
      const score = answers.filter((a) => a.choice === all[a.qid - 9000][2]).length; d.done = true; d.score = score; d.ms = Date.now() - d.t0;
      d.status = 'done'; d.result = score > d.oppScore ? 'win' : score < d.oppScore ? 'lose' : 'draw';
      if (d.result === 'win') dinor += d.stake ? 2 * d.stake - 1 : 0; else if (d.result === 'draw') dinor += d.stake;
      return delay({ score, total: all.length, ms: d.ms, duel: duelView(d) });
    },
    tutorLeft: () => delay({ left: Math.max(20 - tutorUsed, 0), limit: 20, voice: false }),
    tutor: (message, topic_id, history) => {
      if (tutorUsed >= 20) return Promise.reject(new Error('daily_limit'));
      tutorUsed++;
      const reply = "Demo javob: haqiqiy AI ustoz ishlaganda bu yerda AI javobi chiqadi. Siz yozdingiz: «" + message.slice(0, 80) + "». Keling, birga o'ylaymiz: bu mavzuning eng muhim sanasi yoki shaxsi kim edi?";
      return delay({ reply, left: 20 - tutorUsed });
    },
    submit: (id, answers) => {
      id = Number(id);
      const review = answers.map((a) => { const q = Q[id][a.qid - id * 100]; return { qid: a.qid, ok: a.choice === q[2], correct: q[2], explanation: q[3] }; });
      const score = review.filter((r) => r.ok).length, total = review.length, pct = Math.round(100 * score / total);
      best[id] = Math.max(best[id] ?? 0, pct); dinor += score * 5; tests++; sc += score; tot += total;
      review.filter((r) => !r.ok).forEach((r) => mist.add(r.qid));
      hist.unshift({ title: (topics['uz-tarix'].find((x) => x[0] === id) || [0, 'Mavzu'])[1], score, total, created_at: new Date().toISOString() });
      if (score) tx.unshift({ amount: score * 5, reason: 'test', created_at: new Date().toISOString() });
      return delay({ score, total, pct, reward: score * 5, review });
    },
  };
})();
