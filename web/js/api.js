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
    login: async (tg) => { const r = await call('/auth/telegram', { method: 'POST', body: JSON.stringify(tg) }); store.set('token', r.token); return r.user; },
    me: () => call('/me'),
    subjects: () => call('/subjects'),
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
  } : { demo: true, store, ...window.MockApi };
})();
