(function () {
  const base = (window.CONFIG.API_URL || '').replace(/\/$/, '');
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
                  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} },
                  del: (k) => { try { localStorage.removeItem(k); } catch (e) {} } };
  async function call(path, opts) {
    const token = store.get('token');
    const res = await fetch(base + path, { ...opts, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
    if (res.status === 401) { store.del('token'); location.hash = '#/login'; throw new Error('unauthorized'); }
    if (!res.ok) { let code = 'http_' + res.status; try { code = (await res.json()).error || code; } catch (e) {} throw new Error(code); }
    return res.json();
  }
  window.Api = base ? {
    demo: false, store,
    login: async (username, password) => { const r = await call('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }); store.set('token', r.token); return r.user; },
    logout: async () => { try { await call('/auth/logout', { method: 'POST' }); } catch (e) {} store.del('token'); },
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
    taskSubmit: (id, answers) => call(`/tasks/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
    teacherTasks: (id) => call(`/teacher/topics/${id}/tasks`),
    teacherTasksAdd: (id, tasks) => call(`/teacher/topics/${id}/tasks`, { method: 'POST', body: JSON.stringify({ tasks }) }),
    teacherTaskDelete: (id) => call(`/teacher/tasks/${id}/delete`, { method: 'POST', body: '{}' }),
    questionsMeta: (id) => call(`/topics/${id}/questions?meta=1`),
    subjectVideos: (slug) => call(`/subjects/${slug}/videos`),
    videoSeen: (id) => call(`/videos/${id}/seen`, { method: 'POST', body: '{}' }),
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
    certSubmit: (id, answers) => call(`/cert/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
    adminUsers: () => call('/admin/users'),
    adminCreate: (d) => call('/admin/users', { method: 'POST', body: JSON.stringify(d) }),
    adminBulk: (names, grade) => call('/admin/users/bulk', { method: 'POST', body: JSON.stringify({ names, grade: grade || null }) }),
    adminUpdate: (id, d) => call(`/admin/users/${id}`, { method: 'POST', body: JSON.stringify(d) }),
    adminPassword: (id) => call(`/admin/users/${id}/password`, { method: 'POST', body: '{}' }),
    me: () => call('/me'),
    subjects: (section) => call('/subjects' + (section ? '?section=' + section : '')),
    topics: (slug) => call(`/subjects/${slug}/topics`),
    questions: (id) => call(`/topics/${id}/questions`),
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
    mistakesSubmit: (answers) => call('/mistakes/submit', { method: 'POST', body: JSON.stringify({ answers }) }),
    duelTopics: () => call('/duels/topics'),
    duels: () => call('/duels'),
    createDuel: (topic_id, stake, to) => call('/duels', { method: 'POST', body: JSON.stringify({ topic_id, stake, to: to || undefined }) }),
    joinDuel: (id) => call(`/duels/${id}/join`, { method: 'POST' }),
    duel: (id) => call(`/duels/${id}`),
    duelQuestions: (id) => call(`/duels/${id}/questions`),
    duelSubmit: (id, answers) => call(`/duels/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
    tutor: (message, topic_id, history) => call('/tutor', { method: 'POST', body: JSON.stringify({ message, topic_id: topic_id || undefined, history }) }),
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
    submit: (id, answers) => call(`/topics/${id}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),
  } : { demo: true, store, coverUrl: () => null, ...window.MockApi };
})();
