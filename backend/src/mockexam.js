// Milliy sertifikat MOCK imtihoni: variantlar, urinishlar, Rasch bali, AI izoh.
// Hisob-kitob qoidalari telefondagi bilan bir xil faylda: web/js/score.js
import '../../web/js/score.js';

const M = globalThis.MockScore;
const MAX_DATA = 950_000; // D1 qatori 2 MB gacha; rasmlar bilan birga zaxira qoldiramiz

const EXPLAIN_SYSTEM = `Sen tarix fanidan Milliy sertifikatga tayyorlayotgan ustozsan. O'zbek tilida, lotin alifbosida, sodda va qisqa (6 gapgacha) yoz.
Imtihon tugagan: to'g'ri javobni ayt, nima uchun to'g'riligini va o'quvchi javobi nega noto'g'riligini tushuntir, oxirida nimani takrorlashni ayt.
Asosiy manba ustoz izohi va berilgan to'g'ri javob. Ularda yo'q sana yoki faktni aniq bilmasang, to'qima.`;

// Faqat variantda bor bandlar va to'g'ri turdagi javoblar saqlanadi
function cleanAnswers(mock, raw) {
  const out = {};
  for (const b of M.bands(mock)) {
    const v = raw && Object.prototype.hasOwnProperty.call(raw, b.key) ? raw[b.key] : undefined;
    if (b.answers) { if (typeof v === 'string' && v.trim()) out[b.key] = v.trim().slice(0, 200); }
    else if (Number.isInteger(v) && v >= 0 && v < (b.options || mock.matching).length) out[b.key] = v;
  }
  return out;
}

async function variant(env, id) {
  const row = await env.DB.prepare('SELECT id, title, data, active FROM mock_variants WHERE id = ?').bind(id).first();
  return row ? { ...row, mock: JSON.parse(row.data) } : null;
}

async function attempt(env, userId, where, value) {
  const a = await env.DB.prepare(`SELECT * FROM mock_attempts WHERE user_id = ? AND ${where} = ?`).bind(userId, value).first();
  if (!a) return null;
  const v = await variant(env, a.mock_id);
  const result = M.grade_attempt(v.mock, JSON.parse(a.answers));
  return { id: a.id, mock_id: a.mock_id, client_id: a.client_id, started: a.started_ms, finished: a.finished_ms, offline: !!a.offline, ...result };
}

export async function mockAdmin(req, env, path, user, reply) {
  if (path === '/admin/mocks' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT v.id, v.title, v.active, v.created_at, (SELECT COUNT(*) FROM mock_attempts a WHERE a.mock_id = v.id) AS attempts
       FROM mock_variants v ORDER BY v.id DESC`).all();
    return reply(results);
  }
  if (path === '/admin/mocks' && req.method === 'POST') {
    const body = await req.json();
    const { mock, error } = M.validate(body && body.mock);
    if (error) return reply({ error: 'bad_mock', message: error }, 400);
    const data = JSON.stringify(mock);
    if (new TextEncoder().encode(data).length > MAX_DATA) return reply({ error: 'bad_mock', message: 'Variant juda katta: rasmlarni kichraytiring (jami 900 KB gacha)' }, 413);
    const r = await env.DB.prepare('INSERT INTO mock_variants (title, data, created_by) VALUES (?, ?, ?)').bind(mock.title, data, user.id).run();
    return reply({ id: r.meta.last_row_id, title: mock.title });
  }
  const m = path.match(/^\/admin\/mocks\/(\d+)\/(active|answers|accept)$/);
  if (!m) return reply({ error: 'not_found' }, 404);
  const v = await variant(env, Number(m[1]));
  if (!v) return reply({ error: 'not_found' }, 404);
  if (m[2] === 'active' && req.method === 'POST') {
    const { active } = await req.json();
    await env.DB.prepare('UPDATE mock_variants SET active = ? WHERE id = ?').bind(active ? 1 : 0, v.id).run();
    return reply({ active: !!active });
  }
  const { results } = await env.DB.prepare('SELECT id, answers FROM mock_attempts WHERE mock_id = ?').bind(v.id).all();
  // Ochiq savollarda xato deb topilgan javoblar: admin to'g'ri deb tasdiqlashi mumkin
  if (m[2] === 'answers' && req.method === 'GET') {
    const seen = new Map();
    for (const a of results) {
      for (const r of M.grade_attempt(v.mock, JSON.parse(a.answers)).review) {
        if (r.status !== 'wrong' || !/[ab]$/.test(r.key)) continue;
        const k = r.key + '|' + M.norm(r.chosen);
        const x = seen.get(k) || { key: r.key, question: r.question, given: r.chosen, answer: r.answer, near: r.near, count: 0 };
        x.count++; seen.set(k, x);
      }
    }
    return reply([...seen.values()].sort((a, b) => b.near - a.near || b.count - a.count));
  }
  if (m[2] === 'accept' && req.method === 'POST') {
    const { key, answer } = await req.json();
    const km = String(key || '').match(/^(\d+)([ab])$/);
    const item = km && v.mock.items.find((i) => i.n === Number(km[1]) && i.parts);
    const text = typeof answer === 'string' ? answer.trim().slice(0, 200) : '';
    if (!item || !M.norm(text)) return reply({ error: 'bad_request' }, 400);
    const part = item.parts['ab'.indexOf(km[2])];
    if (M.check(text, part.answers) !== 'ok') part.answers.push(text);
    const stmts = [env.DB.prepare('UPDATE mock_variants SET data = ? WHERE id = ?').bind(JSON.stringify(v.mock), v.id)];
    for (const a of results) {
      const r = M.grade_attempt(v.mock, JSON.parse(a.answers));
      stmts.push(env.DB.prepare('UPDATE mock_attempts SET correct = ?, wrong = ?, blank = ?, theta = ?, score = ?, grade = ? WHERE id = ?')
        .bind(r.correct, r.wrong, r.blank, r.theta, r.score, r.grade, a.id));
    }
    await env.DB.batch(stmts);
    return reply({ ok: true, regraded: results.length });
  }
  return reply({ error: 'not_found' }, 404);
}

// askAI(system, prompt) -> {status, reply, left, error, limit}; kunlik limit AI ustoz bilan umumiy
export async function mockExam(req, env, path, user, reply, askAI) {
  if (path === '/mocks' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT v.id, v.title,
         (SELECT COUNT(*) FROM mock_attempts a WHERE a.mock_id = v.id AND a.user_id = ?1) AS attempts,
         (SELECT MAX(score) FROM mock_attempts a WHERE a.mock_id = v.id AND a.user_id = ?1) AS best
       FROM mock_variants v WHERE v.active = 1 ORDER BY v.id DESC`).bind(user.id).all();
    return reply(results);
  }

  if (path === '/mocks/history' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.client_id, a.mock_id, v.title, a.answers, a.finished_ms AS finished, a.offline, a.correct, a.wrong, a.blank, a.score, a.grade
       FROM mock_attempts a JOIN mock_variants v ON v.id = a.mock_id WHERE a.user_id = ? ORDER BY a.finished_ms DESC, a.id DESC LIMIT 100`).bind(user.id).all();
    // Zaif mavzular oxirgi 10 urinish bo'yicha
    // (variant matni katta bo'lishi mumkin: har biri bir marta o'qiladi)
    const cache = new Map(), review = [];
    for (const a of results.slice(0, 10)) {
      if (!cache.has(a.mock_id)) cache.set(a.mock_id, (await variant(env, a.mock_id)).mock);
      review.push(...M.grade_attempt(cache.get(a.mock_id), JSON.parse(a.answers)).review);
    }
    const scores = results.map((a) => a.score);
    const stats = {
      count: results.length,
      best: scores.length ? Math.max(...scores) : null,
      avg: scores.length ? Math.round(10 * scores.reduce((s, x) => s + x, 0) / scores.length) / 10 : null,
      weak: M.weakTopics(review).slice(0, 8),
    };
    return reply({ stats, attempts: results.map(({ answers, ...a }) => a) });
  }

  let m = path.match(/^\/mocks\/attempts\/(\d+)$/);
  if (m && req.method === 'GET') {
    const a = await attempt(env, user.id, 'id', Number(m[1]));
    return a ? reply(a) : reply({ error: 'not_found' }, 404);
  }

  if (path === '/mocks/explain' && req.method === 'POST') {
    const { attempt_id, key, lang } = await req.json();
    const a = await attempt(env, user.id, 'id', Number(attempt_id) || 0);
    const r = a && a.review.find((x) => x.key === String(key));
    if (!r) return reply({ error: 'not_found' }, 404);
    const prompt = `Mavzu: ${r.topic}\nSavol: ${r.question}\nO'quvchi javobi: ${r.chosen || "(bo'sh qoldirgan)"}\nTo'g'ri javob: ${r.answer}` + (r.explanation ? `\nUstoz izohi: ${r.explanation}` : '');
    const out = await askAI(EXPLAIN_SYSTEM, prompt, lang);
    if (out.status !== 200) return reply({ error: out.error, limit: out.limit }, out.status);
    return reply({ reply: out.reply, left: out.left });
  }

  m = path.match(/^\/mocks\/(\d+)$/);
  if (m && req.method === 'GET') {
    // Oflayn yechish uchun javoblar kaliti bilan birga beriladi
    const v = await variant(env, Number(m[1]));
    if (!v || !v.active) return reply({ error: 'not_found' }, 404);
    return reply({ id: v.id, mock: v.mock });
  }

  m = path.match(/^\/mocks\/(\d+)\/submit$/);
  if (m && req.method === 'POST') {
    const body = await req.json();
    const clientId = String((body && body.client_id) || '');
    if (!/^[\w-]{8,64}$/.test(clientId)) return reply({ error: 'bad_request' }, 400);
    const v = await variant(env, Number(m[1]));
    if (!v) return reply({ error: 'not_found' }, 404);
    const answers = cleanAnswers(v.mock, body.answers);
    const r = M.grade_attempt(v.mock, answers);
    const now = Date.now();
    const finished = Math.min(Number(body.finished) || now, now);
    const started = Math.min(Math.max(Number(body.started) || finished, finished - (M.MINUTES + 5) * 60000), finished);
    await env.DB.prepare(
      `INSERT OR IGNORE INTO mock_attempts (user_id, mock_id, client_id, answers, started_ms, finished_ms, offline, correct, wrong, blank, theta, score, grade)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(user.id, v.id, clientId, JSON.stringify(answers), started, finished, body.offline ? 1 : 0, r.correct, r.wrong, r.blank, r.theta, r.score, r.grade).run();
    return reply(await attempt(env, user.id, 'client_id', clientId));
  }
  return reply({ error: 'not_found' }, 404);
}
