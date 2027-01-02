// Kunlik reja: har kuni 4 ta Jahon + 4 ta O'zbekiston mavzusi. Savollar plan/*.js fayllarida,
// birinchi so'rovda bazaga qo'shiladi (faqat yangilari: id lar o'zgarmaydi, xatolar daftari saqlanadi).
import DATA from './plan/index.js';

const PER_DAY = 4;
const SLUG = { jh: 'jahon-tarix', uz: 'uz-tarix' };
const VERSION = DATA.reduce((n, t) => n + t.q.length + 1, 0);
const ready = new WeakMap();

const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
// fayldagi qator: [savol, to'g'ri javob, xato, xato, xato, izoh] - variantlar o'rni matnga qarab aralashtiriladi
function build([text, right, w1, w2, w3, explanation]) {
  const opts = [right, w1, w2, w3].map((v, i) => ({ v, k: hash(text + '|' + i) })).sort((a, b) => a.k - b.k).map((x) => x.v);
  return { text, options: opts, correct: opts.indexOf(right), explanation };
}

async function seed(env) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS plan_topics (topic_id INTEGER PRIMARY KEY REFERENCES topics(id) ON DELETE CASCADE, track TEXT NOT NULL, ord INTEGER NOT NULL, grade INTEGER NOT NULL, pages TEXT, seeded INTEGER NOT NULL DEFAULT 0, UNIQUE (track, ord))').run();
  const { results: have } = await env.DB.prepare('SELECT topic_id, track, ord, seeded FROM plan_topics').all();
  if (have.reduce((n, t) => n + t.seeded + 1, 0) >= VERSION) return true;
  const subs = (await env.DB.prepare("SELECT id, slug FROM subjects WHERE slug IN ('jahon-tarix', 'uz-tarix')").all()).results;
  // bepul tarifda bitta so'rovga 50 ta baza amali: har safar ko'pi bilan 15 mavzu, qolgani keyingi so'rovda
  let work = 0;
  for (const t of DATA) {
    const ord = t.grade * 100 + t.n;
    const row = have.find((x) => x.track === t.track && x.ord === ord);
    const sub = subs.find((x) => x.slug === SLUG[t.track]);
    if (!sub || (row && row.seeded >= t.q.length)) continue;
    if (++work > 15) return false;
    const add = (id, from) => t.q.slice(from).map(build).map((q) => env.DB.prepare('INSERT INTO questions (topic_id, text, options, correct, explanation) VALUES (?, ?, ?, ?, ?)')
      .bind(id, q.text, JSON.stringify(q.options), q.correct, q.explanation));
    if (row) {
      // band qilish: bir savol ikki marta qo'shilmasin
      const claim = await env.DB.prepare('UPDATE plan_topics SET seeded = ? WHERE topic_id = ? AND seeded = ?').bind(t.q.length, row.topic_id, row.seeded).run();
      if (claim.meta.changes === 1) await env.DB.batch(add(row.topic_id, row.seeded));
      continue;
    }
    const r = await env.DB.prepare('INSERT INTO topics (subject_id, title, sort, unlock_pct) VALUES (?, ?, ?, 0)').bind(sub.id, `${t.grade}-sinf · ${t.title}`, ord).run();
    const id = r.meta.last_row_id;
    try {
      // bitta tranzaksiya; UNIQUE (track, ord) bir vaqtda kelgan ikkinchi so'rovni to'xtatadi
      await env.DB.batch([env.DB.prepare('INSERT INTO plan_topics (topic_id, track, ord, grade, pages, seeded) VALUES (?, ?, ?, ?, ?, ?)').bind(id, t.track, ord, t.grade, t.pages, t.q.length), ...add(id, 0)]);
    } catch (e) {
      await env.DB.prepare('DELETE FROM topics WHERE id = ?').bind(id).run();
      throw e;
    }
  }
  return true;
}

export const isPlanTopic = async (env, id) => {
  try { return !!(await env.DB.prepare('SELECT 1 AS x FROM plan_topics WHERE topic_id = ?').bind(Number(id)).first()); } catch (e) { return false; }
};

export async function plan(req, env, path, user, json) {
  if (req.method !== 'GET') return json({ error: 'not_found' }, 404);
  if (!ready.has(env.DB)) ready.set(env.DB, seed(env).then((all) => { if (!all) ready.delete(env.DB); }, (e) => { ready.delete(env.DB); throw e; }));
  await ready.get(env.DB);

  const m = path.match(/^\/plan\/topics\/(\d+)$/);
  if (m) {
    const t = await env.DB.prepare('SELECT t.id, t.title, p.pages, p.track FROM plan_topics p JOIN topics t ON t.id = p.topic_id WHERE t.id = ?').bind(Number(m[1])).first();
    if (!t) return json({ error: 'not_found' }, 404);
    // bitta urinishda 50 tagacha javob qabul qilinadi
    const { results } = await env.DB.prepare('SELECT id, text, options FROM questions WHERE topic_id = ? ORDER BY RANDOM() LIMIT 50').bind(t.id).all();
    return json({ ...t, questions: results.map((q) => ({ id: q.id, text: q.text, options: JSON.parse(q.options) })) });
  }
  if (path !== '/plan') return json({ error: 'not_found' }, 404);

  const { results } = await env.DB.prepare(
    `SELECT t.id, t.title, p.track, p.pages,
            (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) AS qcount,
            (SELECT ROUND(MAX(100.0 * a.score / a.total)) FROM attempts a WHERE a.user_id = ? AND a.topic_id = t.id) AS best
     FROM plan_topics p JOIN topics t ON t.id = p.topic_id ORDER BY p.track, p.ord`).bind(user.id).all();
  const by = { jh: results.filter((t) => t.track === 'jh'), uz: results.filter((t) => t.track === 'uz') };
  const count = Math.ceil(Math.max(by.jh.length, by.uz.length) / PER_DAY);
  const days = Array.from({ length: count }, (_, i) => ({ n: i + 1, jh: by.jh.slice(i * PER_DAY, (i + 1) * PER_DAY), uz: by.uz.slice(i * PER_DAY, (i + 1) * PER_DAY) }));
  const due = await env.DB.prepare(`SELECT COUNT(*) AS c FROM mistakes WHERE user_id = ? AND next_review <= datetime('now')`).bind(user.id).first();
  const first = days.find((d) => [...d.jh, ...d.uz].some((t) => t.best === null));
  return json({ days, current: first ? first.n : days.length, done: !first && days.length > 0, due: due.c });
}
