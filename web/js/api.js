(function () {
  const base = (window.CONFIG.API_URL || '').replace(/\/$/, '');
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
                  del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };
  const fail = (code, status) => Object.assign(new Error(code), { status });
  async function raw(path, opts = {}) {
    const token = store.get('token'), { timeout, headers, ...rest } = opts;
    const ctl = timeout ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), timeout);
    try {
      let res;
      try {
        res = await fetch(base + path, { ...rest, signal: ctl ? ctl.signal : undefined, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers } });
      } catch (e) { throw fail('network', 0); }
      if (res.status === 401) { store.del('token'); clearCache(); location.hash = '#/login'; throw fail('unauthorized', 401); }
      if (!res.ok) { let code = 'http_' + res.status; try { code = (await res.json()).error || code; } catch (e) {} throw fail(code, res.status); }
      try { return await res.json(); } catch (e) { throw fail('network', 0); }
    } finally { if (timer) clearTimeout(timer); }
  }
  const temporary = (e) => e.status === 0 || e.status >= 500 || e.status === 429 || e.status === 409 && e.message === 'in_progress';

  // ---------- Oflayn kesh: o'qiladigan ma'lumotlar telefonda saqlanadi, internet bo'lmasa shu nusxa beriladi ----------
  const CACHEABLE = /^\/(me(\/stats)?|subjects(\?.*)?|subjects\/[\w-]+\/(topics|videos|history)(\?.*)?|topics\/\d+\/(questions(\?meta=1)?|tasks)|tasks\/\d+|mistakes|wallet|leaderboard\?.*|library(\/(shelves|books)\/\d+)?|mocks(\/history)?)$/;
  const peek = (path) => { try { const v = store.get('c:' + path); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } };
  function clearCache() { try { Object.keys(localStorage).filter((k) => k.startsWith('c:')).forEach((k) => localStorage.removeItem(k)); } catch (e) {} }
  async function cached(path) {
    try {
      const data = await raw(path, { timeout: peek(path) === undefined ? 0 : 8000 });
      store.set('c:' + path, JSON.stringify(data));
      return data;
    } catch (e) {
      const hit = temporary(e) ? peek(path) : undefined;
      if (hit !== undefined) return hit;
      throw e;
    }
  }
  const call = (path, opts) => (!opts && CACHEABLE.test(path) ? cached(path) : raw(path, opts));

  // ---------- Navbat: internetsiz topshirilgan javoblar internet qaytgach yuboriladi ----------
  const box = () => { try { return JSON.parse(store.get('outbox')) || []; } catch (e) { return []; } };
  const setBox = (list) => { try { localStorage.setItem('outbox', JSON.stringify(list)); return true; } catch (e) { return false; } };
  const uid = () => (peek('/me') || {}).id || Number(store.get('uid')) || 0;
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  const post = (op) => raw(op.path, { method: 'POST', body: op.body, headers: op.id ? { 'X-Op-Id': op.id } : {}, timeout: 20000 });
  async function queued(path, body, withId = true) {
    const op = { id: withId ? newId() : null, user: uid(), path, body: JSON.stringify(body) };
    try { return await post(op); } catch (e) {
      // saqlab bo'lmasa (joy yo'q) "saqlandi" demaymiz
      if (!temporary(e) || !setBox([...box(), op])) throw e;
      throw fail('queued', 0);
    }
  }
  let flushing = false;
  async function flush() {
    if (flushing || !store.get('token')) return;
    flushing = true;
    let sent = 0, rejected = 0;
    try {
      const me = uid();
      for (const op of box().filter((o) => o.user === me)) {
        try { await post(op); sent++; } catch (e) {
          if (temporary(e) || e.status === 401) break;
          rejected++;
        }
        setBox(box().filter((o) => !(o.path === op.path && o.body === op.body && o.id === op.id)));
      }
    } finally {
      if (sent) await cached('/me').catch(() => {}); // dinor va seriya yangilansin
      flushing = false;
      if (sent || rejected) window.dispatchEvent(new CustomEvent('tarix:sync', { detail: { sent, rejected } }));
    }
  }
  if (base) {
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) flush(); });
    setInterval(() => { if (box().length) flush(); }, 30000);
    setTimeout(flush, 1500);
  }

  // Fan sahifasi ochilganda ochiq mavzularning savollari oldindan saqlab qo'yiladi (oflayn test uchun)
  async function prefetch(topics) {
    const want = (Array.isArray(topics) ? topics : []).filter((t) => t.unlocked && t.hasQuestions !== false)
      .map((t) => `/topics/${t.id}/questions?meta=1`).filter((p) => peek(p) === undefined).slice(0, 5);
    for (const p of want) { try { await cached(p); } catch (e) { return; } }
  }
  window.Api = base ? {
    demo: false, store, peek, flush, pending: () => box().filter((o) => o.user === uid()).length,
    login: async (username, password) => { const r = await call('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }); clearCache(); store.set('token', r.token); store.set('uid', String(r.user.id)); return r.user; },
    logout: async () => { try { await call('/auth/logout', { method: 'POST' }); } catch (e) {} store.del('token'); clearCache(); },
    changePassword: (old, next) => call('/me/password', { method: 'POST', body: JSON.stringify({ old, next }) }),
    adminStatus: () => call('/admin/status'),
    adminUnlock: (password) => call('/admin/unlock', { method: 'POST', body: JSON.stringify({ password }) }),
    adminLock: () => call('/admin/lock', { method: 'POST', body: '{}' }),
    adminSubjects: () => call('/admin/subjects'),
    adminSubjectCreate: (title, icon, section) => call('/admin/subjects', { method: 'POST', body: JSON.stringify({ title, icon, section: section || 'main' }) }),
    adminSubjectUpdate: (id, d) => call(`/admin/subjects/${id}`, { method: 'POST', body: JSON.stringify(d) }),
    certSubjects: (track) => call('/cert/subjects?track=' + (track || 'cert')),
    certHistory: (track) => call('/cert/history?track=' + (track || 'cert')),
    certStart: (slug, count, track) => call('/cert/start', { method: 'POST', body: JSON.stringify({ slug, count, track: track || 'cert' }) }),
    topicTasks: (id) => call(`/topics/${id}/tasks`),
    task: (id) => call(`/tasks/${id}`),
    taskSubmit: (id, answers) => queued(`/tasks/${id}/submit`, { answers }),
    teacherTasks: (id) => call(`/teacher/topics/${id}/tasks`),
    teacherTasksAdd: (id, tasks) => call(`/teacher/topics/${id}/tasks`, { method: 'POST', body: JSON.stringify({ tasks }) }),
    teacherTaskDelete: (id) => call(`/teacher/tasks/${id}/delete`, { method: 'POST', body: '{}' }),
    questionsMeta: (id) => call(`/topics/${id}/questions?meta=1`),
    subjectVideos: (slug) => call(`/subjects/${slug}/videos`),
    videoSeen: (id) => queued(`/videos/${id}/seen`, {}, false),
    subjectHistory: (slug) => call(`/subjects/${slug}/history`),
    teacherTopicUpdate: (id, d) => call(`/teacher/topics/${id}`, { method: 'POST', body: JSON.stringify(d) }),
    library: () => call('/library'),
    shelf: (id) => call(`/library/shelves/${id}`),
    book: (id) => call(`/library/books/${id}`),
    shelfAdd: (d) => call('/library/shelves', { method: 'POST', body: JSON.stringify(d) }),
    bookAdd: (d) => call('/library/books', { method: 'POST', body: JSON.stringify(d) }),
    shelfDelete: (id) => call(`/library/shelves/${id}/delete`, { method: 'POST', body: '{}' }),
    bookDelete: (id) => call(`/library/books/${id}/delete`, { method: 'POST', body: '{}' }),
    fileDelete: (id) => call(`/library/files/${id}/delete`, { method: 'POST', body: '{}' }),
    fileUrl: (path) => base + path,
    fileUpload: (id, file, onProgress) => new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${base}/library/books/${id}/files?name=${encodeURIComponent(file.name)}`);
      x.setRequestHeader('Authorization', 'Bearer ' + store.get('token'));
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(100 * e.loaded / e.total)); };
      x.onload = () => { let d = {}; try { d = JSON.parse(x.responseText); } catch (e) {} if (x.status === 200) resolve(d); else reject(new Error(d.error || 'http_' + x.status)); };
      x.onerror = () => reject(new Error('network'));
      x.send(file);
    }),
    teacherNotes: (id) => call(`/teacher/topics/${id}/notes`),
    teacherTopicDelete: (id) => call(`/teacher/topics/${id}/delete`, { method: 'POST', body: '{}' }),
    teacherVideoAdd: (d) => call('/teacher/videos', { method: 'POST', body: JSON.stringify(d) }),
    teacherVideoDelete: (id) => call(`/teacher/videos/${id}/delete`, { method: 'POST', body: '{}' }),
    coverUrl: (id, v) => `${base}/topics/${id}/cover?v=${v || 1}`,
    certSubmit: (id, answers) => queued(`/cert/${id}/submit`, { answers }),
    mockList: () => call('/mocks'),
    mockGet: (id) => raw(`/mocks/${id}`, { timeout: 20000 }),
    mockSubmit: (id, body) => queued(`/mocks/${id}/submit`, body, false),
    mockHistory: () => call('/mocks/history'),
    mockAttempt: (id) => raw(`/mocks/attempts/${id}`, { timeout: 15000 }),
    mockExplain: (attempt_id, key) => call('/mocks/explain', { method: 'POST', body: JSON.stringify({ attempt_id, key, lang: window.I18N && window.I18N.lang }) }),
    adminMocks: () => call('/admin/mocks'),
    adminMockAdd: (mock) => call('/admin/mocks', { method: 'POST', body: JSON.stringify({ mock }) }),
    adminMockActive: (id, active) => call(`/admin/mocks/${id}/active`, { method: 'POST', body: JSON.stringify({ active }) }),
    adminMockAnswers: (id) => call(`/admin/mocks/${id}/answers`),
    adminMockAccept: (id, key, answer) => call(`/admin/mocks/${id}/accept`, { method: 'POST', body: JSON.stringify({ key, answer }) }),
    adminUsers: () => call('/admin/users'),
    adminCreate: (d) => call('/admin/users', { method: 'POST', body: JSON.stringify(d) }),
    adminBulk: (names, grade) => call('/admin/users/bulk', { method: 'POST', body: JSON.stringify({ names, grade: grade || null }) }),
    adminUpdate: (id, d) => call(`/admin/users/${id}`, { method: 'POST', body: JSON.stringify(d) }),
    adminPassword: (id) => call(`/admin/users/${id}/password`, { method: 'POST', body: '{}' }),
    me: () => call('/me'),
    plan: () => call('/plan'),
    planTopic: (id) => call('/plan/topics/' + id),
    subjects: (section) => call('/subjects' + (section ? '?section=' + section : '')),
    topics: async (slug) => { const list = await call(`/subjects/${slug}/topics`); setTimeout(() => prefetch(list), 300); return list; },
    questions: (id) => call(`/topics/${id}/questions`).catch((e) => { const m = peek(`/topics/${id}/questions?meta=1`); if (temporary(e) && m) return m.questions; throw e; }),
    teacherOverview: () => call('/teacher/overview'),
    teacherTopics: () => call('/teacher/topics'),
    createTopic: (subject_slug, title) => call('/teacher/topics', { method: 'POST', body: JSON.stringify({ subject_slug, title }) }),
    teacherQuestions: (id) => call(`/teacher/topics/${id}/questions`),
    deleteQuestions: (ids) => call('/teacher/questions/delete', { method: 'POST', body: JSON.stringify({ ids }) }),
    importQuestions: (topic_id, questions) => call('/questions/import', { method: 'POST', body: JSON.stringify({ topic_id, questions }) }),
    wallet: () => call('/wallet'),
    send: (to, amount) => call('/wallet/send', { method: 'POST', body: JSON.stringify({ to, amount }) }),
    passKey: (id) => call(`/topics/${id}/passkey`, { method: 'POST' }),
    leaderboard: (period) => call('/leaderboard?period=' + period),
    stats: () => call('/me/stats'),
    mistakes: () => call('/mistakes'),
    mistakesSubmit: (answers) => queued('/mistakes/submit', { answers }),
    duelTopics: () => call('/duels/topics'),
    duels: () => call('/duels'),
    createDuel: (topic_id, stake, to) => call('/duels', { method: 'POST', body: JSON.stringify({ topic_id, stake, to: to || undefined }) }),
    joinDuel: (id) => call(`/duels/${id}/join`, { method: 'POST' }),
    duel: (id) => call(`/duels/${id}`),
    duelQuestions: (id) => call(`/duels/${id}/questions`),
    duelSubmit: (id, answers) => call(`/duels/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
    tutor: (message, topic_id, history) => call('/tutor', { method: 'POST', body: JSON.stringify({ message, topic_id: topic_id || undefined, history, lang: window.I18N && window.I18N.lang }) }),
    tutorLeft: () => call('/tutor/left'),
    stt: async (blob) => {
      const token = store.get('token');
      const res = await fetch(base + '/voice/stt', { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: blob });
      if (res.status === 401) { store.del('token'); location.hash = '#/login'; throw new Error('unauthorized'); }
      if (!res.ok) { let code = 'http_' + res.status; try { code = (await res.json()).error || code; } catch (e) {} throw new Error(code); }
      return res.json();
    },
    tts: async (text) => {
      const token = store.get('token');
      const res = await fetch(base + '/voice/tts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ text }) });
      if (res.status === 401) { store.del('token'); location.hash = '#/login'; throw new Error('unauthorized'); }
      if (!res.ok) { let code = 'http_' + res.status; try { code = (await res.json()).error || code; } catch (e) {} throw new Error(code); }
      return res.blob();
    },
    submit: (id, answers) => queued(`/topics/${id}/submit`, { answers }),
  } : { peek: () => undefined, pending: () => 0, demo: true, store, coverUrl: () => null, ...window.MockApi };
})();
