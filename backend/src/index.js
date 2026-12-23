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
// Javoblarni tozalash: takrorlar olib tashlanadi, 1..50 ta, butun sonlar bo'lishi shart
function dedupe(answers) {
  if (!Array.isArray(answers) || !answers.length || answers.length > 50) return null;
  const seen = new Set();
  const out = [];
  for (const a of answers) {
    const qid = Number(a && a.qid), choice = Number(a && a.choice);
    if (!Number.isInteger(qid) || !Number.isInteger(choice) || seen.has(qid)) continue;
    seen.add(qid);
    out.push({ qid, choice });
  }
  return out.length ? out : null;
}
// Kunlik seriya (O'zbekiston kuni: UTC+5)
const streakStmt = (env, uid) => env.DB.prepare(
  `UPDATE users SET streak = CASE WHEN last_active = date('now','+5 hours') THEN streak WHEN last_active = date('now','+5 hours','-1 day') THEN streak + 1 ELSE 1 END,
   last_active = date('now','+5 hours') WHERE id = ?`).bind(uid);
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
        const body = await req.json();
        const given = dedupe(body.answers);
        if (!given) return json({ error: 'bad_request' }, 400, h);
        const { results: qs } = await env.DB.prepare(
          `SELECT id, correct, explanation FROM questions WHERE topic_id = ? AND id IN (${given.map(() => '?').join(',')})`
        ).bind(topicId, ...given.map((a) => a.qid)).all();
        const byId = new Map(qs.map((q) => [q.id, q]));
        let score = 0;
        const review = [];
        const stmts = [];
        for (const a of given) {
          const q = byId.get(a.qid);
          if (!q) continue;
          const ok = a.choice === q.correct;
          if (ok) score++;
          else
            stmts.push(env.DB.prepare(
              `INSERT INTO mistakes (user_id, question_id, box, next_review) VALUES (?, ?, 0, datetime('now','+1 day'))
               ON CONFLICT(user_id, question_id) DO UPDATE SET wrong_count = wrong_count + 1, box = 0, next_review = datetime('now','+1 day')`
            ).bind(user.id, q.id));
          review.push({ qid: q.id, ok, correct: q.correct, explanation: q.explanation });
        }
        const total = review.length;
        if (!total) return json({ error: 'no_valid_answers' }, 400, h);
        // Mukofot: bir mavzu uchun kuniga 3 ta urinishgacha (dinor "fermasi"dan himoya)
        const today = await env.DB.prepare(
          `SELECT COUNT(*) AS c FROM attempts WHERE user_id = ? AND topic_id = ? AND date(created_at,'+5 hours') = date('now','+5 hours')`
        ).bind(user.id, topicId).first();
        const reward = today.c < 3 ? score * 5 : 0;
        stmts.push(env.DB.prepare('INSERT INTO attempts (user_id, topic_id, score, total) VALUES (?, ?, ?, ?)').bind(user.id, topicId, score, total));
        stmts.push(streakStmt(env, user.id));
        if (reward) {
          stmts.push(env.DB.prepare('UPDATE users SET dinor = dinor + ? WHERE id = ?').bind(reward, user.id));
          stmts.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) VALUES (?, ?, 'test')`).bind(user.id, reward));
        }
        await env.DB.batch(stmts);
        return json({ score, total, pct: Math.round((100 * score) / total), reward, review }, 200, h);
      }

      // Xatolar daftari: oraliqli takrorlash (1, 3, 7, 14 kun)
      if (path === '/mistakes' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT q.id, q.text, q.options FROM mistakes m JOIN questions q ON q.id = m.question_id
           WHERE m.user_id = ? AND m.next_review <= datetime('now') ORDER BY m.next_review LIMIT 10`
        ).bind(user.id).all();
        return json(results.map((q) => ({ id: q.id, text: q.text, options: JSON.parse(q.options) })), 200, h);
      }
      if (path === '/mistakes/submit' && req.method === 'POST') {
        const body = await req.json();
        const given = dedupe(body.answers);
        if (!given) return json({ error: 'bad_request' }, 400, h);
        const { results: rows } = await env.DB.prepare(
          `SELECT q.id, q.correct, q.explanation, m.box FROM mistakes m JOIN questions q ON q.id = m.question_id
           WHERE m.user_id = ? AND m.next_review <= datetime('now') AND q.id IN (${given.map(() => '?').join(',')})`
        ).bind(user.id, ...given.map((a) => a.qid)).all();
        const byId = new Map(rows.map((r) => [r.id, r]));
        const DAYS = [1, 3, 7, 14];
        const stmts = [];
        const review = [];
        let score = 0;
        for (const a of given) {
          const r = byId.get(a.qid);
          if (!r) continue;
          const ok = a.choice === r.correct;
          if (ok) {
            score++;
            const box = r.box + 1;
            stmts.push(box >= DAYS.length
              ? env.DB.prepare('DELETE FROM mistakes WHERE user_id = ? AND question_id = ?').bind(user.id, r.id)
              : env.DB.prepare(`UPDATE mistakes SET box = ?, next_review = datetime('now', ?) WHERE user_id = ? AND question_id = ?`)
                  .bind(box, `+${DAYS[box]} days`, user.id, r.id));
          } else {
            stmts.push(env.DB.prepare(`UPDATE mistakes SET box = 0, wrong_count = wrong_count + 1, next_review = datetime('now','+1 day') WHERE user_id = ? AND question_id = ?`).bind(user.id, r.id));
          }
          review.push({ qid: r.id, ok, correct: r.correct, explanation: r.explanation });
        }
        const total = review.length;
        if (!total) return json({ error: 'no_valid_answers' }, 400, h);
        const reward = score * 2;
        stmts.push(streakStmt(env, user.id));
        if (reward) {
          stmts.push(env.DB.prepare('UPDATE users SET dinor = dinor + ? WHERE id = ?').bind(reward, user.id));
          stmts.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) VALUES (?, ?, 'xatolar')`).bind(user.id, reward));
        }
        await env.DB.batch(stmts);
        const left = await env.DB.prepare(`SELECT COUNT(*) AS c FROM mistakes WHERE user_id = ? AND next_review <= datetime('now')`).bind(user.id).first();
        return json({ score, total, pct: Math.round((100 * score) / total), reward, review, remaining: left.c }, 200, h);
      }

      if (path === '/me/stats' && req.method === 'GET') {
        const agg = await env.DB.prepare('SELECT COUNT(*) AS tests, COALESCE(SUM(score),0) AS s, COALESCE(SUM(total),0) AS t FROM attempts WHERE user_id = ?').bind(user.id).first();
        const mist = await env.DB.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(next_review <= datetime('now')),0) AS due FROM mistakes WHERE user_id = ?`).bind(user.id).first();
        const { results: recent } = await env.DB.prepare(
          `SELECT t.title, a.score, a.total, a.created_at FROM attempts a JOIN topics t ON t.id = a.topic_id WHERE a.user_id = ? ORDER BY a.id DESC LIMIT 5`
        ).bind(user.id).all();
        const { results: weak } = await env.DB.prepare(
          `SELECT t.id, t.title, ROUND(MAX(100.0 * a.score / a.total)) AS best FROM attempts a JOIN topics t ON t.id = a.topic_id
           WHERE a.user_id = ? GROUP BY t.id HAVING best < 70 ORDER BY best LIMIT 3`
        ).bind(user.id).all();
        const { results: tx } = await env.DB.prepare('SELECT amount, reason, created_at FROM wallet_tx WHERE user_id = ? ORDER BY id DESC LIMIT 5').bind(user.id).all();
        const fresh = await env.DB.prepare('SELECT dinor, streak FROM users WHERE id = ?').bind(user.id).first();
        return json({
          dinor: fresh.dinor, streak: fresh.streak, tests: agg.tests,
          accuracy: agg.t ? Math.round((100 * agg.s) / agg.t) : null,
          mistakes: { total: mist.total, due: mist.due }, recent, weak, tx,
        }, 200, h);
      }

      // ---------- O'qituvchi / admin ----------
      if (path.startsWith('/teacher') || path === '/questions/import' || path.startsWith('/admin')) {
        if (rank[user.role] < rank.teacher) return json({ error: 'forbidden' }, 403, h);
      }

      if (path === '/teacher/overview' && req.method === 'GET') {
        const grade = Number(url.searchParams.get('grade')) || null;
        const gf = grade ? 'AND u.grade = ?' : '';
        const gb = grade ? [grade] : [];
        const tot = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users u WHERE u.role = 'student' ${gf}`).bind(...gb).first();
        const act = await env.DB.prepare(
          `SELECT COUNT(DISTINCT a.user_id) AS n FROM attempts a JOIN users u ON u.id = a.user_id
           WHERE u.role = 'student' ${gf} AND date(a.created_at,'+5 hours') >= date('now','+5 hours','-6 day')`).bind(...gb).first();
        const acc = await env.DB.prepare(
          `SELECT SUM(a.score) AS s, SUM(a.total) AS t FROM attempts a JOIN users u ON u.id = a.user_id WHERE u.role = 'student' ${gf}`).bind(...gb).first();
        const { results: weak } = await env.DB.prepare(
          `SELECT t.id, t.title, ROUND(100.0 * SUM(a.score) / SUM(a.total)) AS pct, COUNT(*) AS attempts
           FROM attempts a JOIN topics t ON t.id = a.topic_id JOIN users u ON u.id = a.user_id
           WHERE u.role = 'student' ${gf} GROUP BY t.id HAVING COUNT(*) >= 3 ORDER BY pct LIMIT 5`).bind(...gb).all();
        const { results: rows } = await env.DB.prepare(
          `SELECT u.id, u.name, u.last_active, COUNT(a.id) AS attempts,
                  CASE WHEN SUM(a.total) > 0 THEN ROUND(100.0 * SUM(a.score) / SUM(a.total)) END AS pct
           FROM users u LEFT JOIN attempts a ON a.user_id = u.id
           WHERE u.role = 'student' ${gf} GROUP BY u.id`).bind(...gb).all();
        const limit = new Date(Date.now() + 5 * 3600e3 - 6 * 86400e3).toISOString().slice(0, 10);
        const attention = [];
        for (const r of rows) {
          if (r.attempts >= 2 && r.pct < 50) attention.push({ id: r.id, name: r.name, reason: 'low', pct: r.pct });
          else if (!r.last_active || r.last_active < limit) attention.push({ id: r.id, name: r.name, reason: 'inactive', last_active: r.last_active });
        }
        return json({
          students: tot.n, active7: act.n, accuracy: acc.t ? Math.round((100 * acc.s) / acc.t) : null,
          weak, attention: attention.slice(0, 8),
        }, 200, h);
      }

      if (path === '/teacher/topics' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT t.id, t.title, s.slug AS subject_slug, s.title AS subject,
                  (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) AS questions
           FROM topics t JOIN subjects s ON s.id = t.subject_id ORDER BY s.sort, t.sort, t.id`).all();
        return json(results, 200, h);
      }
      if (path === '/teacher/topics' && req.method === 'POST') {
        const { subject_slug, title } = await req.json();
        const name = String(title || '').trim().slice(0, 120);
        const s = await env.DB.prepare('SELECT id FROM subjects WHERE slug = ?').bind(String(subject_slug)).first();
        if (!s || !name) return json({ error: 'bad_request' }, 400, h);
        const dup = await env.DB.prepare('SELECT id FROM topics WHERE subject_id = ? AND title = ?').bind(s.id, name).first();
        if (dup) return json({ id: dup.id, existed: true }, 200, h);
        const next = await env.DB.prepare('SELECT COALESCE(MAX(sort),0) + 1 AS n FROM topics WHERE subject_id = ?').bind(s.id).first();
        const r = await env.DB.prepare('INSERT INTO topics (subject_id, title, sort) VALUES (?, ?, ?)').bind(s.id, name, next.n).run();
        const row = await env.DB.prepare('SELECT id FROM topics WHERE subject_id = ? AND title = ?').bind(s.id, name).first();
        return json({ id: row.id, existed: false }, 200, h);
      }

      m = path.match(/^\/teacher\/topics\/(\d+)\/questions$/);
      if (m && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, text, options, correct, explanation FROM questions WHERE topic_id = ? ORDER BY id LIMIT 300').bind(m[1]).all();
        return json(results.map((q) => ({ ...q, options: JSON.parse(q.options) })), 200, h);
      }
      if (path === '/teacher/questions/delete' && req.method === 'POST') {
        const { ids } = await req.json();
        const list = Array.isArray(ids) ? [...new Set(ids.map(Number))].filter(Number.isInteger).slice(0, 100) : [];
        if (!list.length) return json({ error: 'bad_request' }, 400, h);
        await env.DB.prepare(`DELETE FROM questions WHERE id IN (${list.map(() => '?').join(',')})`).bind(...list).run();
        return json({ deleted: list.length }, 200, h);
      }

      // Savollarni ommaviy yuklash (Excel/CSV'dan klient tomonida tayyorlanadi)
      if (path === '/questions/import' && req.method === 'POST') {
        const { topic_id, questions } = await req.json();
        if (!Array.isArray(questions) || !questions.length || questions.length > 500) return json({ error: 'bad_request' }, 400, h);
        const topic = await env.DB.prepare('SELECT id FROM topics WHERE id = ?').bind(Number(topic_id)).first();
        if (!topic) return json({ error: 'topic_not_found' }, 404, h);
        const bad = questions.findIndex((q) => !q || !String(q.text || '').trim() || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6
          || q.options.some((o) => !String(o).trim()) || !Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length);
        if (bad >= 0) return json({ error: 'invalid_question', index: bad }, 400, h);
        const { results: ex } = await env.DB.prepare('SELECT text FROM questions WHERE topic_id = ?').bind(topic.id).all();
        const seen = new Set(ex.map((x) => x.text.trim().toLowerCase()));
        const fresh = [];
        for (const q of questions) {
          const key = String(q.text).trim().toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          fresh.push(q);
        }
        if (fresh.length) await env.DB.batch(fresh.map((q) =>
          env.DB.prepare('INSERT INTO questions (topic_id, text, options, correct, explanation, created_by) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(topic.id, String(q.text).trim().slice(0, 1000), JSON.stringify(q.options.map((o) => String(o).trim().slice(0, 300))), q.correct,
              q.explanation ? String(q.explanation).trim().slice(0, 2000) : null, user.id)));
        return json({ added: fresh.length, skipped: questions.length - fresh.length }, 200, h);
      }

      if (path === '/admin/role' && req.method === 'POST') {
        if (user.role !== 'admin') return json({ error: 'forbidden' }, 403, h);
        const { tg_id, role } = await req.json();
        if (!['student', 'teacher', 'admin'].includes(role) || !tg_id) return json({ error: 'bad_request' }, 400, h);
        if (String(tg_id) === user.tg_id) return json({ error: 'cannot_change_self' }, 400, h);
        const r = await env.DB.prepare('UPDATE users SET role = ? WHERE tg_id = ?').bind(role, String(tg_id)).run();
        const u = await env.DB.prepare('SELECT id, name, role FROM users WHERE tg_id = ?').bind(String(tg_id)).first();
        return u ? json(u, 200, h) : json({ error: 'user_not_found' }, 404, h);
      }

      return json({ error: 'not_found' }, 404, h);
    } catch (e) {
      return json({ error: 'server_error' }, 500, h);
    }
  },
};
