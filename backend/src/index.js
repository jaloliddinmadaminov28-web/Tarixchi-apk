// Tarixchi 2.0 API (Cloudflare Worker + D1)
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

function cors(env, req) {
  const origin = req.headers.get('Origin') || '';
  const allow = env.ALLOWED_ORIGIN || '*';
  return {
    'Access-Control-Allow-Origin': allow === '*' ? '*' : origin === allow ? origin : allow,
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}
const json = (data, status, h) => new Response(JSON.stringify(data), { status: status || 200, headers: { 'Content-Type': 'application/json', ...h } });

async function verifyTelegram(data, botToken) {
  const { hash, ...rest } = data;
  if (!hash || !rest.id || !rest.auth_date) return false;
  if (Date.now() / 1000 - Number(rest.auth_date) > 86400) return false;
  const check = Object.keys(rest).sort().map((k) => `${k}=${rest[k]}`).join('\n');
  const secret = await crypto.subtle.digest('SHA-256', enc.encode(botToken));
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = hex(await crypto.subtle.sign('HMAC', key, enc.encode(check)));
  return sig === hash;
}

async function authUser(req, env) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!m) return null;
  const th = await sha256(m[1]);
  return env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
  ).bind(th).first();
}
const rank = { student: 1, teacher: 2, admin: 3 };

// Mavzu ochiq: birinchi mavzu doim ochiq; keyingisi oldingisidan >= unlock_pct natija bo'lsa.
async function topicsFor(env, user, subjectId) {
  const { results: topics } = await env.DB.prepare(
    `SELECT t.id, t.title, t.sort, t.unlock_pct,
            (SELECT MAX(100.0 * a.score / a.total) FROM attempts a WHERE a.user_id = ? AND a.topic_id = t.id) AS best
     FROM topics t WHERE t.subject_id = ? ORDER BY t.sort, t.id`
  ).bind(user.id, subjectId).all();
  let prevOk = true;
  return topics.map((t) => {
    const unlocked = prevOk;
    prevOk = (t.best ?? 0) >= t.unlock_pct;
    return { id: t.id, title: t.title, best: t.best === null ? null : Math.round(t.best), unlocked };
  });
}

async function isUnlocked(env, user, topicId) {
  const t = await env.DB.prepare('SELECT subject_id FROM topics WHERE id = ?').bind(topicId).first();
  if (!t) return false;
  const list = await topicsFor(env, user, t.subject_id);
  return !!list.find((x) => x.id === Number(topicId))?.unlocked;
}

export default {
  async fetch(req, env) {
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (path === '/auth/telegram' && req.method === 'POST') {
        const d = await req.json();
        if (!env.BOT_TOKEN || !(await verifyTelegram(d, env.BOT_TOKEN))) return json({ error: 'auth_failed' }, 401, h);
        const tg = String(d.id);
        const name = [d.first_name, d.last_name].filter(Boolean).join(' ') || d.username || 'Foydalanuvchi';
        const role = env.ADMIN_TG_ID && tg === String(env.ADMIN_TG_ID) ? 'admin' : 'student';
        await env.DB.prepare(
          `INSERT INTO users (tg_id, name, role) VALUES (?, ?, ?)
           ON CONFLICT(tg_id) DO UPDATE SET name = excluded.name, role = CASE WHEN excluded.role = 'admin' THEN 'admin' ELSE users.role END`
        ).bind(tg, name, role).run();
        const user = await env.DB.prepare('SELECT id, name, role, dinor FROM users WHERE tg_id = ?').bind(tg).first();
        const token = hex(crypto.getRandomValues(new Uint8Array(32)));
        await env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now','+30 days'))`)
          .bind(await sha256(token), user.id).run();
        return json({ token, user }, 200, h);
      }

      const user = await authUser(req, env);
      if (!user) return json({ error: 'unauthorized' }, 401, h);

      if (path === '/me') return json({ id: user.id, name: user.name, role: user.role, dinor: user.dinor, streak: user.streak }, 200, h);

      if (path === '/subjects') {
        const { results } = await env.DB.prepare('SELECT slug, title, active FROM subjects ORDER BY sort').all();
        return json(results, 200, h);
      }

      let m = path.match(/^\/subjects\/([\w-]+)\/topics$/);
      if (m) {
        const s = await env.DB.prepare('SELECT id FROM subjects WHERE slug = ?').bind(m[1]).first();
        if (!s) return json({ error: 'not_found' }, 404, h);
        return json(await topicsFor(env, user, s.id), 200, h);
      }

      // Savollar javobsiz qaytariladi: to'g'ri javob faqat serverda.
      m = path.match(/^\/topics\/(\d+)\/questions$/);
      if (m && req.method === 'GET') {
        if (!(await isUnlocked(env, user, m[1]))) return json({ error: 'locked' }, 403, h);
        const { results } = await env.DB.prepare('SELECT id, text, options FROM questions WHERE topic_id = ? ORDER BY RANDOM() LIMIT 15').bind(m[1]).all();
        return json(results.map((q) => ({ id: q.id, text: q.text, options: JSON.parse(q.options) })), 200, h);
      }

      m = path.match(/^\/topics\/(\d+)\/submit$/);
      if (m && req.method === 'POST') {
        const topicId = Number(m[1]);
        if (!(await isUnlocked(env, user, topicId))) return json({ error: 'locked' }, 403, h);
        const { answers } = await req.json(); // [{qid, choice}]
        if (!Array.isArray(answers) || !answers.length || answers.length > 50) return json({ error: 'bad_request' }, 400, h);
        const ids = [...new Set(answers.map((a) => Number(a.qid)))];
        const { results: qs } = await env.DB.prepare(
          `SELECT id, correct, explanation FROM questions WHERE topic_id = ? AND id IN (${ids.map(() => '?').join(',')})`
        ).bind(topicId, ...ids).all();
        const byId = new Map(qs.map((q) => [q.id, q]));
        let score = 0;
        const review = [];
        const stmts = [];
        for (const a of answers) {
          const q = byId.get(Number(a.qid));
          if (!q) continue;
          const ok = Number(a.choice) === q.correct;
          if (ok) score++;
          else
            stmts.push(env.DB.prepare(
              `INSERT INTO mistakes (user_id, question_id, next_review) VALUES (?, ?, datetime('now','+1 day'))
               ON CONFLICT(user_id, question_id) DO UPDATE SET wrong_count = wrong_count + 1, next_review = datetime('now','+1 day')`
            ).bind(user.id, q.id));
          review.push({ qid: q.id, ok, correct: q.correct, explanation: q.explanation });
        }
        const total = review.length;
        if (!total) return json({ error: 'no_valid_answers' }, 400, h);
        const reward = score * 5;
        stmts.push(env.DB.prepare('INSERT INTO attempts (user_id, topic_id, score, total) VALUES (?, ?, ?, ?)').bind(user.id, topicId, score, total));
        if (reward) {
          stmts.push(env.DB.prepare('UPDATE users SET dinor = dinor + ? WHERE id = ?').bind(reward, user.id));
          stmts.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) VALUES (?, ?, 'test')`).bind(user.id, reward));
        }
        await env.DB.batch(stmts);
        return json({ score, total, pct: Math.round((100 * score) / total), reward, review }, 200, h);
      }

      // O'qituvchi: savollarni ommaviy yuklash
      if (path === '/questions/import' && req.method === 'POST') {
        if (rank[user.role] < rank.teacher) return json({ error: 'forbidden' }, 403, h);
        const { topic_id, questions } = await req.json();
        if (!Array.isArray(questions) || !questions.length || questions.length > 500) return json({ error: 'bad_request' }, 400, h);
        const bad = questions.findIndex((q) => !q.text || !Array.isArray(q.options) || q.options.length < 2 || !Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length);
        if (bad >= 0) return json({ error: 'invalid_question', index: bad }, 400, h);
        await env.DB.batch(questions.map((q) =>
          env.DB.prepare('INSERT INTO questions (topic_id, text, options, correct, explanation, created_by) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(topic_id, String(q.text).slice(0, 1000), JSON.stringify(q.options.map((o) => String(o).slice(0, 300))), q.correct, q.explanation ? String(q.explanation).slice(0, 2000) : null, user.id)
        ));
        return json({ added: questions.length }, 200, h);
      }

      return json({ error: 'not_found' }, 404, h);
    } catch (e) {
      return json({ error: 'server_error' }, 500, h);
    }
  },
};
