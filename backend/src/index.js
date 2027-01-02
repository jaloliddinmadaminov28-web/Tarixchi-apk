// Tarixchi 2.0 API (Cloudflare Worker + D1)
import { library, serveFile } from './library.js';
import { mockExam, mockAdmin } from './mockexam.js';
import { plan, isPlanTopic } from './plan.js';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

function cors(env, req) {
  const origin = req.headers.get('Origin') || '';
  const allow = env.ALLOWED_ORIGIN || '*';
  const list = allow.split(',').map((x) => x.trim()).filter(Boolean);
  return {
    'Access-Control-Allow-Origin': allow === '*' ? '*' : list.includes(origin) ? origin : list[0],
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, X-Op-Id',
    // preflight natijasi brauzerda saqlanadi: har so'rov oldidan qayta tekshirilmaydi
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range',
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


// ---------- Login + parol ----------
const PW_ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'; // 0/o, 1/l/i kabi adashtiradigan belgilarsiz
const genPassword = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => PW_ALPHA[b % PW_ALPHA.length]).join('');
const pwIter = (env) => Math.min(Math.max(Number(env.PBKDF2_ITER) || 10000, 1000), 100000);
async function pbkdf2(pw, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256));
}
async function hashPw(env, pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = pwIter(env);
  return `p1$${iter}$${hex(salt)}$${await pbkdf2(pw, salt, iter)}`;
}
const unhex = (h2) => new Uint8Array((h2.match(/../g) || []).map((x) => parseInt(x, 16)));
function same(a, b) { // vaqtga bog'liq bo'lmagan taqqoslash
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function verifyPw(stored, pw) {
  const p = String(stored || '').split('$');
  if (p.length !== 4 || p[0] !== 'p1' || !/^[a-f0-9]{32}$/.test(p[2])) return false;
  return same(await pbkdf2(pw, unhex(p[2]), Number(p[1])), p[3]);
}
const LOGIN_WIN = 15 * 60 * 1000;
async function isLocked(env, k, max) {
  const r = await env.DB.prepare('SELECT n, start_ms FROM login_fails WHERE k = ?').bind(k).first();
  return !!r && Date.now() - r.start_ms < LOGIN_WIN && r.n >= max;
}
async function addFail(env, k) {
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO login_fails (k, n, start_ms) VALUES (?, 1, ?)
     ON CONFLICT(k) DO UPDATE SET n = CASE WHEN ? - start_ms > ? THEN 1 ELSE n + 1 END,
                                  start_ms = CASE WHEN ? - start_ms > ? THEN ? ELSE start_ms END`
  ).bind(k, now, now, LOGIN_WIN, now, LOGIN_WIN, now).run();
}
async function newSession(env, user) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now','+30 days'))`).bind(await sha256(token), user.id).run();
  return { token, user: { id: user.id, name: user.name, role: user.role, dinor: user.dinor } };
}
const ADMIN_TTL = 30 * 60 * 1000;
function ytEmbed(u) {
  try {
    const x = new URL(u);
    const host = x.hostname.replace(/^www\./, '').replace(/^m\./, '');
    let id = null;
    if (host === 'youtu.be') id = x.pathname.slice(1);
    else if (host === 'youtube.com') id = x.searchParams.get('v') || (x.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1];
    return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  } catch (e) { return null; }
}
const validUsername = (u) => typeof u === 'string' && /^[a-z0-9._-]{3,24}$/.test(u);
const validPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 72;
function slugUser(name) {
  const w = String(name).toLowerCase().replace(/[ʻʼ'‘’`´]/g, '').split(/\s+/).map((x) => x.replace(/[^a-z0-9]/g, '')).filter(Boolean);
  let u = w.slice(0, 2).join('.').slice(0, 20);
  return u.length >= 3 ? u : 'user';
}
async function freeUsername(env, base) {
  for (let i = 0; i < 30; i++) {
    const cand = i === 0 && base !== 'user' ? base : `${base}${10 + (crypto.getRandomValues(new Uint8Array(1))[0] % 90)}${i > 10 ? i : ''}`.slice(0, 24);
    if (!(await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(cand).first())) return cand;
  }
  throw new Error('username_failed');
}
async function createUser(env, { name, username, role, grade, password }) {
  const uname = username || await freeUsername(env, slugUser(name));
  const pw = password || genPassword();
  const r = await env.DB.prepare('INSERT INTO users (name, username, pass_hash, role, grade) VALUES (?, ?, ?, ?, ?)')
    .bind(name, uname, await hashPw(env, pw), role, grade).run();
  return { id: r.meta.last_row_id, name, username: uname, role, grade, password: pw };
}
async function loginPassword(env, req, d) {
  const username = typeof d.username === 'string' ? d.username.trim().toLowerCase() : '';
  const password = typeof d.password === 'string' ? d.password : '';
  if (!username || !password || username.length > 40 || password.length > 200) return { status: 400, error: 'bad_credentials' };
  const ip = req.headers.get('CF-Connecting-IP') || 'x';
  const ku = 'u:' + username, ki = 'i:' + ip;
  if ((await isLocked(env, ku, 8)) || (await isLocked(env, ki, 40))) return { status: 429, error: 'too_many' };
  let u = await env.DB.prepare('SELECT id, name, role, dinor, pass_hash, active FROM users WHERE username = ?').bind(username).first();
  let ok = false;
  if (u) ok = !!u.pass_hash && (await verifyPw(u.pass_hash, password));
  else {
    // birinchi admin: ADMIN_PASSWORD (Cloudflare secret) bilan, faqat shu nom hali yo'q bo'lsa
    const an = String(env.ADMIN_USERNAME || 'admin').toLowerCase();
    if (env.ADMIN_PASSWORD && username === an && same(await sha256(password), await sha256(String(env.ADMIN_PASSWORD)))) {
      await env.DB.prepare(`INSERT OR IGNORE INTO users (name, username, pass_hash, role) VALUES ('Admin', ?, ?, 'admin')`).bind(username, await hashPw(env, password)).run();
      u = await env.DB.prepare('SELECT id, name, role, dinor, pass_hash, active FROM users WHERE username = ?').bind(username).first();
      ok = !!u;
    } else await pbkdf2(password, new Uint8Array(16), pwIter(env)); // vaqt bo'yicha farq bo'lmasin
  }
  if (!ok || !u.active) {
    await addFail(env, ku); await addFail(env, ki);
    return { status: 400, error: ok ? 'disabled' : 'bad_credentials' };
  }
  await env.DB.prepare('DELETE FROM login_fails WHERE k = ?').bind(ku).run();
  if (Math.random() < 0.05) await env.DB.prepare('DELETE FROM login_fails WHERE start_ms < ?').bind(Date.now() - 3600000).run();
  return { status: 200, ...(await newSession(env, u)) };
}

async function authUser(req, env) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!m) return null;
  const th = await sha256(m[1]);
  return env.DB.prepare(
    `SELECT u.*, s.admin_until AS admin_until FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > datetime('now') AND u.active = 1`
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
const KEY_PRICE = 75, FEE = 1, MAX_SEND = 1000;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O, 1/I chalkashmasligi uchun olib tashlangan
function randomCode(n = 6) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('');
}
async function ensureCode(env, user) {
  if (user.code) return user.code;
  for (let i = 0; i < 8; i++) {
    const c = randomCode();
    try {
      await env.DB.prepare('UPDATE users SET code = ? WHERE id = ? AND code IS NULL').bind(c, user.id).run();
      const row = await env.DB.prepare('SELECT code FROM users WHERE id = ?').bind(user.id).first();
      if (row.code) return row.code;
    } catch (e) { /* kod band: qayta urinish */ }
  }
  throw new Error('code_failed');
}
const shortName = (n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0]; };
const rank = { student: 1, teacher: 2, admin: 3 };

// Mavzu ochiq: birinchi mavzu doim ochiq; keyingisi oldingisidan >= unlock_pct natija bo'lsa.

// ---- Qo'shimcha topshiriq turlari ----
const TASK_TYPES = ['match', 'cw', 'venn'];
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
function cleanTask(x) {
  if (!x || !TASK_TYPES.includes(x.type)) return null;
  const name = str(x.name, 80) || ({ match: 'Moslashtiring', cw: 'Krossvord', venn: 'Eyler-Venn diagrammasi' })[x.type];
  const rule = str(x.rule, 400) || null;
  const minutes = Number(x.minutes) > 0 ? Math.min(240, Math.round(Number(x.minutes))) : null;
  const d = x.data || {};
  if (x.type === 'match') {
    const pairs = (Array.isArray(d.pairs) ? d.pairs : []).map((p) => [str(p && p[0], 200), str(p && p[1], 300)]).filter((p) => p[0] && p[1]).slice(0, 30);
    if (pairs.length < 3 || new Set(pairs.map((p) => p[0].toLowerCase())).size !== pairs.length || new Set(pairs.map((p) => p[1].toLowerCase())).size !== pairs.length) return null;
    return { type: 'match', name, rule, minutes, data: { pairs } };
  }
  if (x.type === 'cw') {
    const words = (Array.isArray(d.words) ? d.words : []).slice(0, 30).map((w) => ({ n: Number(w.n), a: str(w.a, 30).toUpperCase(), r: Number(w.r), c: Number(w.c), d: w.d === 'D' ? 'D' : 'A' }));
    const clues = (Array.isArray(d.clues) ? d.clues : []).slice(0, 30).map((c) => str(c, 300));
    if (words.length < 2 || words.some((w) => !Number.isInteger(w.n) || w.n < 1 || !/^[A-Z]{2,30}$/.test(w.a) || !Number.isInteger(w.r) || !Number.isInteger(w.c) || w.r < 0 || w.c < 0 || w.r > 40 || w.c > 40)) return null;
    // kesishgan kataklar mos bo'lishi kerak
    const grid = new Map();
    for (const w of words) for (let i = 0; i < w.a.length; i++) { const key = (w.r + (w.d === 'D' ? i : 0)) * 100 + w.c + (w.d === 'A' ? i : 0); if (grid.has(key) && grid.get(key) !== w.a[i]) return null; grid.set(key, w.a[i]); }
    const rows = Math.max(...words.map((w) => w.r + (w.d === 'D' ? w.a.length : 1))), cols = Math.max(...words.map((w) => w.c + (w.d === 'A' ? w.a.length : 1)));
    return { type: 'cw', name, rule, minutes, data: { rows, cols, words, clues } };
  }
  const sets = (Array.isArray(d.sets) ? d.sets : []).map((v) => str(v, 60)).filter(Boolean).slice(0, 3);
  const items = (Array.isArray(d.items) ? d.items : []).map((it) => ({ text: str(it && it[0], 200), region: Array.isArray(it && it[1]) ? it[1].reduce((m2, i) => (Number.isInteger(i) && i >= 0 && i < sets.length ? m2 | (1 << i) : m2), 0) : -1 })).filter((it) => it.text && it.region >= 0).slice(0, 30);
  if (sets.length < 2 || items.length < 3 || new Set(items.map((i) => i.text.toLowerCase())).size !== items.length) return null;
  return { type: 'venn', name, rule, minutes, data: { sets, items } };
}
const shuf = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function taskPublic(type, d) {
  if (type === 'match') return { lefts: shuf(d.pairs.map((p) => p[0])), rights: shuf(d.pairs.map((p) => p[1])) };
  if (type === 'cw') return { rows: d.rows, cols: d.cols, words: d.words.map((w) => ({ n: w.n, len: w.a.length, r: w.r, c: w.c, d: w.d })), clues: d.clues };
  return { sets: d.sets, items: shuf(d.items.map((i) => i.text)) };
}
function gradeTask(type, d, ans) {
  const review = []; let score = 0;
  if (type === 'match') {
    const a = Array.isArray(ans) ? ans : [];
    for (const [l, r] of d.pairs) { const got = a.find((x) => x && x.left === l); const ok = !!got && got.right === r; if (ok) score++; review.push({ text: l, ok, correct: r, chosen: got ? String(got.right || '') : null }); }
    return { score, total: d.pairs.length, review };
  }
  if (type === 'cw') {
    const a = ans && typeof ans === 'object' ? ans : {};
    for (const w of d.words) { const got = String(a[w.n + w.d] || '').toUpperCase().replace(/[^A-Z]/g, ''); const ok = got === w.a; if (ok) score++; review.push({ text: `${w.n}. ${d.clues[w.n - 1] || ''}`, ok, correct: w.a, chosen: got || null }); }
    return { score, total: d.words.length, review };
  }
  const a = Array.isArray(ans) ? ans : [];
  for (const it of d.items) { const got = a.find((x) => x && x.text === it.text); const ok = !!got && Number(got.region) === it.region; if (ok) score++; review.push({ text: it.text, ok, correct: regionName(d.sets, it.region), chosen: got && Number.isInteger(Number(got.region)) && Number(got.region) >= 0 ? regionName(d.sets, Number(got.region)) : null }); }
  return { score, total: d.items.length, review };
}
function regionName(sets, mask) {
  if (!mask) return 'Hech biriga kirmaydi';
  const names = sets.filter((_, i) => mask & (1 << i));
  return names.length === 1 ? `Faqat: ${names[0]}` : `Kesishma: ${names.join(' + ')}`;
}

async function topicsFor(env, user, subjectId) {
  const { results: topics } = await env.DB.prepare(
    `SELECT t.id, t.title, t.sort, t.unlock_pct, t.minutes,
            (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) AS qcount,
            (SELECT COUNT(*) FROM topic_tasks k WHERE k.topic_id = t.id) AS extras,
            CASE WHEN t.image IS NULL THEN 0 ELSE LENGTH(t.image) END AS cover_v,
            (SELECT MAX(100.0 * a.score / a.total) FROM attempts a WHERE a.user_id = ? AND a.topic_id = t.id) AS best,
            EXISTS (SELECT 1 FROM topic_unlocks k WHERE k.user_id = ? AND k.topic_id = t.id AND k.charged = 1) AS keyed
     FROM topics t WHERE t.subject_id = ? ORDER BY t.sort, t.id`
  ).bind(user.id, user.id, subjectId).all();
  let prevOk = true;
  return topics.map((t) => {
    const unlocked = prevOk || !!t.keyed;
    prevOk = (t.best ?? 0) >= t.unlock_pct;
    return { id: t.id, title: t.title, best: t.best === null ? null : Math.round(t.best), unlocked, keyed: !!t.keyed, minutes: t.minutes, qcount: t.qcount, extras: t.extras, hasQuestions: t.qcount > 0, cover: t.cover_v || null };
  });
}

async function isUnlocked(env, user, topicId) {
  if (await isPlanTopic(env, topicId)) return true;
  const t = await env.DB.prepare('SELECT subject_id FROM topics WHERE id = ?').bind(topicId).first();
  if (!t) return false;
  const list = await topicsFor(env, user, t.subject_id);
  return !!list.find((x) => x.id === Number(topicId))?.unlocked;
}

// ---- AI ustoz (matnli, Cloudflare Workers AI) ----
const TUTOR_LIMIT = 20;            // bir foydalanuvchiga kuniga (Toshkent kuni)
const TUTOR_MAX_CHARS = 1000;
const TUTOR_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const NOTES_MAX = 6000;
// Mavzu tanlanmagan bo'lsa, savoldagi so'zlar bo'yicha eng mos konspektni topadi (kamida 2 ta so'z mos kelsin)
const stems = (s) => [...new Set((String(s).toLowerCase().replace(/[ʻʼ’‘`']/g, '').match(/[\p{L}\p{N}]{4,}/gu) || []).map((w) => w.slice(0, 5)))];
async function findNotes(env, query) {
  const words = stems(query);
  const { results } = await env.DB.prepare("SELECT title, notes FROM topics WHERE notes IS NOT NULL AND notes != '' LIMIT 300").all();
  let best = null, score = 1;
  for (const t of results) {
    const have = new Set(stems(t.title + ' ' + t.notes));
    const n = words.filter((w) => have.has(w)).length;
    if (n > score) { best = t; score = n; }
  }
  return best;
}
const TUTOR_SYSTEM = `Sen "Tarixchi" ta'lim ilovasining AI ustozisan. O'quvchilar maktab o'quvchilari.
Qoidalar:
- Faqat o'zbek tilida (lotin yozuvida), sodda, mehribon va qisqa javob ber (6-8 gapdan oshmasin).
- O'quvchi qiynalayotgan mavzuni tushuntir, misol keltir, oxirida 1 ta qisqa tekshiruv savoli ber.
- Test yoki uy vazifasi savolining tayyor javobini berib qo'yma: avval o'ylashga yo'naltir.
- O'quvchi aniq fakt so'rasa (sana, yil, ism, joy), birinchi gapda to'g'ridan-to'g'ri javob ber, keyin qisqa tushuntir.
- "Ustoz konspekti" berilgan bo'lsa, u eng ishonchli manba: sana va faktlarni aynan undan ol, o'zingnikiga zid bo'lsa konspektga amal qil.
- Asrni yildan hisobla: 1301–1400 yillar XIV asr, 1401–1500 yillar XV asr.
- Aniq bilmagan sana, ism yoki faktni to'qima: "aniq bilmayman, darslikdan tekshiring" de.
- Mavzudan tashqari yoki nomaqbul savollarga muloyimlik bilan rad ber va darsga qaytar.
- O'quvchidan ism, telefon, manzil kabi shaxsiy ma'lumot so'rama.`;

function cleanText(x) { return typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, TUTOR_MAX_CHARS) : ''; }

// Interfeys tili rus yoki ingliz bo'lsa, AI ham shu tilda javob beradi
function langNote(lang) {
  const name = lang === 'ru' ? 'rus tilida (по-русски)' : lang === 'en' ? 'ingliz tilida (in English)' : '';
  return name ? `\n\nMUHIM: yuqoridagi til qoidasi o'rniga javobni faqat ${name} yoz.` : '';
}

async function tutorReply(env, body, user) {
  const message = cleanText(body && body.message);
  if (!message) return { status: 400, error: 'empty_message' };
  const hist = Array.isArray(body.history) ? body.history.slice(-6) : [];
  const contents = [];
  for (const t of hist) {
    const text = cleanText(t && t.text);
    if (text && (t.role === 'user' || t.role === 'model')) contents.push({ role: t.role, parts: [{ text }] });
  }
  // Suhbat navbati: birinchi xabar 'user' bo'lishi kerak va rollar almashib kelishi kerak
  while (contents.length && contents[0].role !== 'user') contents.shift();
  const turns = [];
  for (const c of contents) { if (!turns.length || turns[turns.length - 1].role !== c.role) turns.push(c); }
  if (turns.length && turns[turns.length - 1].role === 'user') turns.pop();
  turns.push({ role: 'user', parts: [{ text: message }] });

  // Kontekst: mavzu nomi va o'quvchining shu mavzudagi xatolari (ism yoki boshqa shaxsiy ma'lumotsiz)
  let ctx = '';
  const topicId = Number(body.topic_id);
  if (Number.isInteger(topicId) && topicId > 0) {
    if (!(await isUnlocked(env, user, topicId))) return { status: 403, error: 'locked' };
    const t = await env.DB.prepare('SELECT t.title, t.notes, s.title AS subject FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE t.id = ?').bind(topicId).first();
    if (t) {
      ctx = `Fan: ${t.subject}. Mavzu: ${t.title}.`;
      if (t.notes) ctx += '\nUstoz konspekti:\n' + t.notes;
      const { results } = await env.DB.prepare(
        `SELECT q.text, q.explanation FROM mistakes m JOIN questions q ON q.id = m.question_id
         WHERE m.user_id = ? AND q.topic_id = ? ORDER BY m.wrong_count DESC LIMIT 5`
      ).bind(user.id, topicId).all();
      if (results.length) ctx += '\nO\'quvchi xato qilgan savollar:\n' + results.map((q, i) => `${i + 1}. ${q.text}${q.explanation ? ' (izoh: ' + q.explanation + ')' : ''}`).join('\n');
    }
  }

  if (!ctx) {
    const found = await findNotes(env, turns.filter((t) => t.role === 'user').map((t) => t.parts[0].text).join(' '));
    if (found) ctx = `Mavzu: ${found.title}.\nUstoz konspekti:\n${found.notes}`;
  }

  return askModel(env, user, [{ role: 'system', content: TUTOR_SYSTEM + (ctx ? '\n\n' + ctx : '') + langNote(body.lang) },
    ...turns.map((t) => ({ role: t.role === 'model' ? 'assistant' : 'user', content: t.parts[0].text }))]);
}

// Model chaqiruvi va kunlik limit (AI ustoz va MOCK izohlari uchun umumiy)
async function askModel(env, user, messages) {
  // Kunlik limit: avval band qilamiz (poyga holatiga qarshi), model xato bersa qaytaramiz
  const limit = Number(env.TUTOR_DAILY_LIMIT) > 0 ? Number(env.TUTOR_DAILY_LIMIT) : TUTOR_LIMIT;
  const day = "date('now','+5 hours')";
  await env.DB.prepare(`INSERT OR IGNORE INTO tutor_usage (user_id, day, n) VALUES (?, ${day}, 0)`).bind(user.id).run();
  const claim = await env.DB.prepare(`UPDATE tutor_usage SET n = n + 1 WHERE user_id = ? AND day = ${day} AND n < ?`).bind(user.id, limit).run();
  if (!claim.meta || claim.meta.changes !== 1) return { status: 429, error: 'daily_limit', limit };
  const release = () => env.DB.prepare(`UPDATE tutor_usage SET n = MAX(n - 1, 0) WHERE user_id = ? AND day = ${day}`).bind(user.id).run();

  if (!env.AI) { await release(); return { status: 503, error: 'tutor_unavailable' }; }
  let text = '';
  try {
    // Kalit kerak emas: model wrangler.toml dagi [ai] bog'lanishi orqali chaqiriladi.
    const out = await env.AI.run(env.TUTOR_MODEL || TUTOR_MODEL, {
      messages, max_completion_tokens: 700, temperature: 0.2, chat_template_kwargs: { enable_thinking: false },
    });
    const choice = out && out.choices && out.choices[0];
    text = String((choice && choice.message && choice.message.content) || (out && out.response) || '').trim();
    if (!text) throw new Error('ai_empty');
  } catch (e) {
    console.error('tutor', e && e.message); // Cloudflare loglarida sababi ko'rinadi
    await release();
    return { status: 502, error: 'tutor_failed' };
  }
  const row = await env.DB.prepare(`SELECT n FROM tutor_usage WHERE user_id = ? AND day = ${day}`).bind(user.id).first();
  return { status: 200, reply: text, left: Math.max(limit - (row ? row.n : limit), 0) };
}


// ---- Ovoz (ElevenLabs): nutq -> matn va matn -> nutq. Kalit faqat serverda. ----
const VOICE_LIMIT = 20;            // har bir turdan kuniga
const VOICE_MAX_AUDIO = 1_500_000; // ~60 soniya
const VOICE_MAX_TEXT = 700;
async function claimVoice(env, userId, kind) {
  const limit = Number(env.VOICE_DAILY_LIMIT) > 0 ? Number(env.VOICE_DAILY_LIMIT) : VOICE_LIMIT;
  const day = "date('now','+5 hours')";
  await env.DB.prepare(`INSERT OR IGNORE INTO voice_usage (user_id, day, kind, n) VALUES (?, ${day}, ?, 0)`).bind(userId, kind).run();
  const c = await env.DB.prepare(`UPDATE voice_usage SET n = n + 1 WHERE user_id = ? AND day = ${day} AND kind = ? AND n < ?`).bind(userId, kind, limit).run();
  if (!c.meta || c.meta.changes !== 1) return null;
  return () => env.DB.prepare(`UPDATE voice_usage SET n = MAX(n - 1, 0) WHERE user_id = ? AND day = ${day} AND kind = ?`).bind(userId, kind).run();
}
async function voiceStt(env, req, user, h) {
  if (!env.ELEVENLABS_API_KEY) return json({ error: 'voice_unavailable' }, 503, h);
  const type = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (!/^audio\/[\w.+-]+$/.test(type)) return json({ error: 'bad_audio' }, 415, h);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json({ error: 'bad_audio' }, 400, h);
  if (buf.byteLength > VOICE_MAX_AUDIO) return json({ error: 'audio_too_long' }, 413, h);
  const release = await claimVoice(env, user.id, 'stt');
  if (!release) return json({ error: 'daily_limit' }, 429, h);
  try {
    const fd = new FormData();
    fd.append('model_id', env.ELEVENLABS_STT_MODEL || 'scribe_v1');
    fd.append('language_code', 'uzb');
    fd.append('file', new Blob([buf], { type }), 'audio.' + (type.split('/')[1] || 'webm').replace(/[^\w]/g, ''));
    const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY }, body: fd });
    if (!res.ok) throw new Error('stt_' + res.status);
    const text = cleanText((await res.json()).text);
    if (!text) { await release(); return json({ error: 'no_speech' }, 422, h); }
    return json({ text }, 200, h);
  } catch (e) { await release(); return json({ error: 'voice_failed' }, 502, h); }
}
async function voiceTts(env, req, user, h) {
  if (!env.ELEVENLABS_API_KEY) return json({ error: 'voice_unavailable' }, 503, h);
  let body = {}; try { body = await req.json(); } catch (e) {}
  const text = typeof body.text === 'string' ? body.text.replace(/[*_#`>]+/g, '').replace(/\s+/g, ' ').trim().slice(0, VOICE_MAX_TEXT) : '';
  if (!text) return json({ error: 'empty_message' }, 400, h);
  const release = await claimVoice(env, user.id, 'tts');
  if (!release) return json({ error: 'daily_limit' }, 429, h);
  const voice = String(env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM').replace(/[^\w]/g, '');
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
      method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL || 'eleven_v3' }),
    });
    if (!res.ok) throw new Error('tts_' + res.status);
    return new Response(res.body, { status: 200, headers: { ...h, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
  } catch (e) { await release(); return json({ error: 'voice_failed' }, 502, h); }
}

// ---- Bellashuv: 1:1 asinxron duel (bir xil 5 ta savol, ball keyin vaqt bo'yicha g'olib) ----
const DUEL_STAKES = [0, 10, 25, 50];
const DUEL_Q = 5, DUEL_MIN_Q = 3, DUEL_TTL = 24 * 3600 * 1000, DUEL_MAX_OPEN = 3;

function duelWinner(d) {
  if (d.c_score > d.o_score) return d.creator_id;
  if (d.o_score > d.c_score) return d.opponent_id;
  if (d.c_ms < d.o_ms) return d.creator_id;
  if (d.o_ms < d.c_ms) return d.opponent_id;
  return null; // durang
}
// Duelni yopadi va stavkani taqsimlaydi. Faqat bir marta ishlaydi (status/paid_out darvozasi).
async function finishDuel(env, id, winnerId, newStatus) {
  const d = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
  if (!d || (d.status !== 'open' && d.status !== 'active')) return;
  const gate = `EXISTS (SELECT 1 FROM duels WHERE id = ? AND status = ? AND paid_out = 0)`;
  const st = [env.DB.prepare(`UPDATE duels SET status = ?, winner_id = ?, finished_at = ? WHERE id = ? AND status IN ('open','active') AND paid_out = 0`).bind(newStatus, winnerId, Date.now(), id)];
  const credit = (uid, amount, reason) => {
    st.push(env.DB.prepare(`UPDATE users SET dinor = dinor + ? WHERE id = ? AND ${gate}`).bind(amount, uid, id, newStatus));
    st.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, ? WHERE ${gate}`).bind(uid, amount, reason, id, newStatus));
  };
  if (d.stake > 0) {
    if (winnerId) credit(winnerId, 2 * d.stake - FEE, 'duel:win');
    else { credit(d.creator_id, d.stake, 'duel:refund'); if (d.opponent_id) credit(d.opponent_id, d.stake, 'duel:refund'); }
  }
  st.push(env.DB.prepare(`UPDATE duels SET paid_out = 1 WHERE id = ? AND status = ? AND paid_out = 0`).bind(id, newStatus));
  await env.DB.batch(st);
}
// 24 soatdan oshgan duellar: ochiq -> bekor (stavka qaytadi); faol -> o'ynamagan texnik mag'lub, ikkalasi ham o'ynamagan bo'lsa qaytariladi
async function settleStale(env, uid) {
  const cutoff = Date.now() - DUEL_TTL;
  const { results } = await env.DB.prepare(
    `SELECT * FROM duels WHERE (creator_id = ? OR opponent_id = ?) AND ((status = 'open' AND created_ms < ?) OR (status = 'active' AND joined_ms < ?))`
  ).bind(uid, uid, cutoff, cutoff).all();
  for (const d of results) {
    if (d.status === 'open') await finishDuel(env, d.id, null, 'expired');
    else {
      const c = d.c_score != null, o = d.o_score != null;
      await finishDuel(env, d.id, c && !o ? d.creator_id : o && !c ? d.opponent_id : c && o ? duelWinner(d) : null, 'done');
    }
  }
}
async function duelView(env, d, uid) {
  const side = d.creator_id === uid ? 'c' : 'o';
  const other = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(side === 'c' ? d.opponent_id || 0 : d.creator_id).first();
  const t = await env.DB.prepare('SELECT t.title, s.title AS subject FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE t.id = ?').bind(d.topic_id).first();
  const mine = d[side + '_score'] != null, theirs = d[(side === 'c' ? 'o' : 'c') + '_score'] != null, fin = d.status === 'done';
  const canPlay = !mine && (side === 'c' ? d.status === 'open' || d.status === 'active' : d.status === 'active');
  return {
    id: d.id, topic: t ? t.title : '', subject: t ? t.subject : '', stake: d.stake, status: d.status, total: JSON.parse(d.qids).length,
    opponent: other ? shortName(other.name) : null, can_play: canPlay, started: d[side + '_start'] != null,
    mine: { done: mine, score: mine ? d[side + '_score'] : null, ms: mine ? d[side + '_ms'] : null },
    theirs: { done: theirs, score: fin && theirs ? d[(side === 'c' ? 'o' : 'c') + '_score'] : null, ms: fin && theirs ? d[(side === 'c' ? 'o' : 'c') + '_ms'] : null },
    result: fin ? (d.winner_id == null ? 'draw' : d.winner_id === uid ? 'win' : 'lose') : d.status === 'expired' ? 'expired' : null,
    prize: d.stake > 0 ? 2 * d.stake - FEE : 0,
    expires_at: d.status === 'open' ? d.created_ms + DUEL_TTL : d.status === 'active' ? d.joined_ms + DUEL_TTL : null,
  };
}
async function duelsRoute(env, req, user, path, h) {
  if (user.role !== 'student') return json({ error: 'students_only' }, 403, h);
  const now = Date.now();

  if (path === '/duels/topics' && req.method === 'GET') {
    const { results: subs } = await env.DB.prepare(`SELECT DISTINCT s.id, s.title FROM subjects s JOIN topics t ON t.subject_id = s.id WHERE s.active = 1`).all();
    const out = [];
    for (const s of subs) {
      const { results: cnt } = await env.DB.prepare(`SELECT t.id, COUNT(q.id) AS n FROM topics t LEFT JOIN questions q ON q.topic_id = t.id WHERE t.subject_id = ? GROUP BY t.id`).bind(s.id).all();
      const n = Object.fromEntries(cnt.map((x) => [x.id, x.n]));
      for (const t of await topicsFor(env, user, s.id)) if (t.unlocked && (n[t.id] || 0) >= DUEL_MIN_Q) out.push({ id: t.id, title: t.title, subject: s.title });
    }
    return json(out, 200, h);
  }

  if (path === '/duels' && req.method === 'GET') {
    await settleStale(env, user.id);
    const { results: mine } = await env.DB.prepare(`SELECT * FROM duels WHERE creator_id = ? OR opponent_id = ? ORDER BY id DESC LIMIT 20`).bind(user.id, user.id).all();
    const { results: open } = await env.DB.prepare(
      `SELECT d.id, d.topic_id, d.stake, d.created_ms, u.name AS creator, t.title, s.title AS subject FROM duels d JOIN users u ON u.id = d.creator_id JOIN topics t ON t.id = d.topic_id JOIN subjects s ON s.id = t.subject_id
       WHERE d.status = 'open' AND d.opponent_id IS NULL AND d.creator_id <> ? AND (d.invited_id IS NULL OR d.invited_id = ?) AND d.created_ms > ? ORDER BY d.id DESC LIMIT 20`).bind(user.id, user.id, now - DUEL_TTL).all();
    const openOk = [];
    for (const o of open) if (await isUnlocked(env, user, o.topic_id)) openOk.push({ id: o.id, creator: shortName(o.creator), topic: o.title, subject: o.subject, stake: o.stake });
    const fresh = await env.DB.prepare('SELECT dinor FROM users WHERE id = ?').bind(user.id).first();
    return json({ dinor: fresh.dinor, mine: await Promise.all(mine.map((d) => duelView(env, d, user.id))), open: openOk }, 200, h);
  }

  if (path === '/duels' && req.method === 'POST') {
    const b = await req.json();
    const topicId = Number(b.topic_id), stake = b.stake === undefined ? 0 : b.stake;
    if (!Number.isInteger(topicId) || !DUEL_STAKES.includes(stake)) return json({ error: 'bad_request' }, 400, h);
    if (!(await env.DB.prepare('SELECT id FROM topics WHERE id = ?').bind(topicId).first())) return json({ error: 'not_found' }, 404, h);
    if (!(await isUnlocked(env, user, topicId))) return json({ error: 'locked' }, 403, h);
    let invited = null;
    if (b.to) {
      const f = await env.DB.prepare(`SELECT id FROM users WHERE code = ? AND role = 'student'`).bind(String(b.to).trim().toUpperCase()).first();
      if (!f) return json({ error: 'recipient_not_found' }, 404, h);
      if (f.id === user.id) return json({ error: 'cannot_send_to_self' }, 400, h);
      invited = f.id;
    }
    const open = await env.DB.prepare(`SELECT COUNT(*) AS n FROM duels WHERE creator_id = ? AND status = 'open'`).bind(user.id).first();
    if (open.n >= DUEL_MAX_OPEN) return json({ error: 'too_many_open' }, 409, h);
    const { results: qs } = await env.DB.prepare('SELECT id FROM questions WHERE topic_id = ? ORDER BY RANDOM() LIMIT ?').bind(topicId, DUEL_Q).all();
    if (qs.length < DUEL_MIN_Q) return json({ error: 'not_enough_questions' }, 409, h);
    const ref = randomCode(16);
    const paid = `EXISTS (SELECT 1 FROM duels WHERE ref = ? AND c_paid = 0)`;
    const st = [env.DB.prepare(`INSERT INTO duels (ref, topic_id, creator_id, invited_id, stake, qids, created_ms) SELECT ?, ?, ?, ?, ?, ?, ? WHERE (SELECT dinor FROM users WHERE id = ?) >= ?`)
      .bind(ref, topicId, user.id, invited, stake, JSON.stringify(qs.map((q) => q.id)), now, user.id, stake)];
    if (stake > 0) {
      st.push(env.DB.prepare(`UPDATE users SET dinor = dinor - ? WHERE id = ? AND ${paid}`).bind(stake, user.id, ref));
      st.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, 'duel:stake' WHERE ${paid}`).bind(user.id, -stake, ref));
    }
    st.push(env.DB.prepare(`UPDATE duels SET c_paid = 1 WHERE ref = ? AND c_paid = 0`).bind(ref));
    await env.DB.batch(st);
    const d = await env.DB.prepare('SELECT id FROM duels WHERE ref = ?').bind(ref).first();
    if (!d) return json({ error: 'insufficient_funds' }, 400, h);
    return json({ id: d.id }, 200, h);
  }

  const m = path.match(/^\/duels\/(\d+)(?:\/(join|questions|submit))?$/);
  if (!m) return json({ error: 'not_found' }, 404, h);
  const id = Number(m[1]), act = m[2];
  await settleStale(env, user.id);
  let d = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
  if (!d) return json({ error: 'not_found' }, 404, h);

  if (act === 'join' && req.method === 'POST') {
    if (!(await isUnlocked(env, user, d.topic_id))) return json({ error: 'locked' }, 403, h);
    const paid = `EXISTS (SELECT 1 FROM duels WHERE id = ? AND opponent_id = ? AND o_paid = 0 AND status = 'active')`;
    const st = [env.DB.prepare(
      `UPDATE duels SET opponent_id = ?, status = 'active', joined_ms = ? WHERE id = ? AND status = 'open' AND opponent_id IS NULL AND creator_id <> ? AND (invited_id IS NULL OR invited_id = ?) AND created_ms > ? AND (SELECT dinor FROM users WHERE id = ?) >= stake`
    ).bind(user.id, now, id, user.id, user.id, now - DUEL_TTL, user.id)];
    if (d.stake > 0) {
      st.push(env.DB.prepare(`UPDATE users SET dinor = dinor - ? WHERE id = ? AND ${paid}`).bind(d.stake, user.id, id, user.id));
      st.push(env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, 'duel:stake' WHERE ${paid}`).bind(user.id, -d.stake, id, user.id));
    }
    st.push(env.DB.prepare(`UPDATE duels SET o_paid = 1 WHERE id = ? AND opponent_id = ? AND o_paid = 0`).bind(id, user.id));
    await env.DB.batch(st);
    d = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
    if (d.opponent_id !== user.id) {
      if (d.creator_id === user.id) return json({ error: 'cannot_send_to_self' }, 400, h);
      if (d.status !== 'open' || d.opponent_id) return json({ error: 'taken' }, 409, h);
      if (d.invited_id && d.invited_id !== user.id) return json({ error: 'not_invited' }, 403, h);
      return json({ error: 'insufficient_funds' }, 400, h);
    }
    return json({ id }, 200, h);
  }

  const side = d.creator_id === user.id ? 'c' : d.opponent_id === user.id ? 'o' : null;
  if (!side) return json({ error: 'not_found' }, 404, h);

  if (!act && req.method === 'GET') return json(await duelView(env, d, user.id), 200, h);

  if (act === 'questions' && req.method === 'GET') {
    const v = await duelView(env, d, user.id);
    if (!v.can_play) return json({ error: 'cannot_play' }, 409, h);
    await env.DB.prepare(`UPDATE duels SET ${side}_start = ? WHERE id = ? AND ${side}_start IS NULL`).bind(now, id).run();
    const ids = JSON.parse(d.qids);
    const { results } = await env.DB.prepare(`SELECT id, text, options FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    const by = Object.fromEntries(results.map((q) => [q.id, q]));
    return json(ids.filter((q) => by[q]).map((q) => ({ id: q, text: by[q].text, options: JSON.parse(by[q].options) })), 200, h);
  }

  if (act === 'submit' && req.method === 'POST') {
    const v = await duelView(env, d, user.id);
    if (!v.can_play || !v.started) return json({ error: 'cannot_play' }, 409, h);
    const ans = dedupe((await req.json()).answers);
    const ids = JSON.parse(d.qids);
    if (!ans) return json({ error: 'bad_request' }, 400, h);
    const ok = ans.filter((a) => ids.includes(a.qid));
    const { results } = await env.DB.prepare(`SELECT id, correct FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    const corr = Object.fromEntries(results.map((q) => [q.id, q.correct]));
    const score = ok.filter((a) => a.choice === corr[a.qid]).length;
    const ms = Math.min(Math.max(now - d[side + '_start'], 0), 3600000);
    const w = await env.DB.prepare(`UPDATE duels SET ${side}_score = ?, ${side}_ms = ? WHERE id = ? AND ${side}_score IS NULL AND status IN ('open','active')`).bind(score, ms, id).run();
    if (!w.meta || w.meta.changes !== 1) return json({ error: 'cannot_play' }, 409, h);
    d = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
    if (d.status === 'active' && d.c_score != null && d.o_score != null) await finishDuel(env, id, duelWinner(d), 'done');
    d = await env.DB.prepare('SELECT * FROM duels WHERE id = ?').bind(id).first();
    return json({ score, total: ids.length, ms, duel: await duelView(env, d, user.id) }, 200, h);
  }
  return json({ error: 'not_found' }, 404, h);
}

// Oflayn navbatdan kelgan javoblar: bir xil X-Op-Id ikkinchi marta hisoblanmaydi (dinor ikki marta berilmaydi).
const ONCE = /^\/(topics\/\d+|tasks\/\d+|cert\/\d+|mistakes)\/submit\/?$/;
async function once(req, env) {
  const op = req.headers.get('X-Op-Id') || '';
  const path = new URL(req.url).pathname;
  if (req.method !== 'POST' || !/^[\w-]{8,64}$/.test(op) || !ONCE.test(path)) return handle(req, env);
  const h = cors(env, req);
  let user;
  try { user = await authUser(req, env); } catch (e) { return json({ error: 'server_error' }, 500, h); }
  if (!user) return handle(req, env);
  const key = [user.id, op];
  const claim = await env.DB.prepare('INSERT OR IGNORE INTO client_ops (user_id, op_id) VALUES (?, ?)').bind(...key).run();
  if (!claim.meta.changes) {
    const old = await env.DB.prepare('SELECT response FROM client_ops WHERE user_id = ? AND op_id = ?').bind(...key).first();
    if (old && old.response) return new Response(old.response, { status: 200, headers: { 'Content-Type': 'application/json', ...h } });
    return json({ error: 'in_progress' }, 409, h);
  }
  const res = await handle(req, env);
  if (res.status === 200) await env.DB.prepare('UPDATE client_ops SET response = ? WHERE user_id = ? AND op_id = ?').bind(await res.clone().text(), ...key).run();
  else await env.DB.prepare('DELETE FROM client_ops WHERE user_id = ? AND op_id = ?').bind(...key).run();
  if (Math.random() < 0.02) await env.DB.prepare(`DELETE FROM client_ops WHERE created_at < datetime('now','-60 days')`).run();
  return res;
}

export default { fetch: once };

async function handle(req, env) {
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      const cv = path.match(/^\/topics\/(\d+)\/cover$/);
      if (cv && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT image FROM topics WHERE id = ?').bind(Number(cv[1])).first();
        const mm = row && row.image && row.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!mm) return new Response('Not found', { status: 404, headers: h });
        const bin = Uint8Array.from(atob(mm[2]), (c) => c.charCodeAt(0));
        return new Response(bin, { status: 200, headers: { ...h, 'Content-Type': mm[1], 'Cache-Control': 'public, max-age=604800, immutable', 'Cross-Origin-Resource-Policy': 'cross-site', 'X-Content-Type-Options': 'nosniff' } });
      }
      const bf = path.match(/^\/library\/files\/(\d+)$/);
      if (bf && req.method === 'GET') return await serveFile(req, env, url, Number(bf[1]), h);
      if (path === '/auth/login' && req.method === 'POST') {
        const out = await loginPassword(env, req, await req.json());
        if (out.status !== 200) return json({ error: out.error }, out.status, h);
        return json({ token: out.token, user: out.user }, 200, h);
      }
      if (path === '/auth/telegram' && req.method === 'POST') {
        if (env.TG_LOGIN !== '1') return json({ error: 'disabled' }, 403, h); // hozircha o'chiq: foydalanuvchilarni admin yaratadi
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
      if (path === '/library' || path.startsWith('/library/')) return await library(req, env, url, path, user, rank[user.role] >= rank.teacher, (body, status = 200) => json(body, status, h));
      if (path === '/plan' || path.startsWith('/plan/')) return await plan(req, env, path, user, (body, status = 200) => json(body, status, h));
      if (path === '/mocks' || path.startsWith('/mocks/')) return await mockExam(req, env, path, user, (body, status = 200) => json(body, status, h),
        (system, prompt, lang) => askModel(env, user, [{ role: 'system', content: system + langNote(lang) }, { role: 'user', content: prompt }]));


      // ---------- Admin paneli: alohida parol bilan ochiladi (30 daqiqa) ----------
      if (path.startsWith('/admin')) {
        if (user.role !== 'admin') return json({ error: 'forbidden' }, 403, h);
        const tokHash = await sha256((req.headers.get('Authorization') || '').slice(7));
        if (path === '/admin/status') return json({ unlocked: user.admin_until > Date.now(), configured: !!env.ADMIN_PANEL_PASSWORD }, 200, h);
        if (path === '/admin/unlock' && req.method === 'POST') {
          if (!env.ADMIN_PANEL_PASSWORD) return json({ error: 'not_configured' }, 403, h);
          const k = 'a:' + user.id;
          if (await isLocked(env, k, 5)) return json({ error: 'too_many' }, 429, h);
          const { password } = await req.json();
          if (typeof password !== 'string' || !same(await sha256(password), await sha256(String(env.ADMIN_PANEL_PASSWORD)))) {
            await addFail(env, k);
            return json({ error: 'bad_panel_password' }, 400, h);
          }
          await env.DB.batch([
            env.DB.prepare('DELETE FROM login_fails WHERE k = ?').bind(k),
            env.DB.prepare('UPDATE sessions SET admin_until = ? WHERE token_hash = ?').bind(Date.now() + ADMIN_TTL, tokHash),
          ]);
          return json({ unlocked: true }, 200, h);
        }
        if (path === '/admin/lock' && req.method === 'POST') {
          await env.DB.prepare('UPDATE sessions SET admin_until = NULL WHERE token_hash = ?').bind(tokHash).run();
          return json({ unlocked: false }, 200, h);
        }
        if (!(user.admin_until > Date.now())) return json({ error: 'locked' }, 403, h);
        if (path === '/admin/mocks' || path.startsWith('/admin/mocks/')) return await mockAdmin(req, env, path, user, (body, status = 200) => json(body, status, h));
      }

      if (path === '/me') return json({ id: user.id, name: user.name, username: user.username, role: user.role, dinor: user.dinor, streak: user.streak }, 200, h);

      if (path === '/auth/logout' && req.method === 'POST') {
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256((req.headers.get('Authorization') || '').slice(7))).run();
        return json({ ok: true }, 200, h);
      }

      if (path === '/me/password' && req.method === 'POST') {
        const { old, next } = await req.json();
        if (!validPassword(next)) return json({ error: 'weak_password' }, 400, h);
        if (!user.pass_hash || !(await verifyPw(user.pass_hash, String(old || '')))) return json({ error: 'wrong_password' }, 400, h);
        const cur = await sha256((req.headers.get('Authorization') || '').slice(7));
        await env.DB.batch([
          env.DB.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').bind(await hashPw(env, next), user.id),
          env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(user.id, cur),
        ]);
        return json({ ok: true }, 200, h);
      }

      if (path === '/tutor' && req.method === 'POST') {
        const out = await tutorReply(env, await req.json(), user);
        if (out.status !== 200) return json({ error: out.error, limit: out.limit }, out.status, h);
        return json({ reply: out.reply, left: out.left }, 200, h);
      }
      if (path === '/tutor/left' && req.method === 'GET') {
        const limit = Number(env.TUTOR_DAILY_LIMIT) > 0 ? Number(env.TUTOR_DAILY_LIMIT) : TUTOR_LIMIT;
        const row = await env.DB.prepare("SELECT n FROM tutor_usage WHERE user_id = ? AND day = date('now','+5 hours')").bind(user.id).first();
        return json({ left: Math.max(limit - (row ? row.n : 0), 0), limit, voice: !!env.ELEVENLABS_API_KEY }, 200, h);
      }

      if (path === '/voice/stt' && req.method === 'POST') return voiceStt(env, req, user, h);
      if (path === '/voice/tts' && req.method === 'POST') return voiceTts(env, req, user, h);

      if (path === '/subjects') {
        const sec = url.searchParams.get('section');
        const { results } = await env.DB.prepare(`SELECT slug, title, icon, active, cert, uni, section FROM subjects ${sec === 'all' ? '' : 'WHERE section = ?'} ORDER BY sort, id`).bind(...(sec === 'all' ? [] : [['cert', 'uni'].includes(sec) ? sec : 'main'])).all();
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
        const list = results.map((q) => ({ id: q.id, text: q.text, options: JSON.parse(q.options) }));
        if (url.searchParams.get('meta') === '1') {
          const tp = await env.DB.prepare('SELECT minutes FROM topics WHERE id = ?').bind(m[1]).first();
          return json({ minutes: tp ? tp.minutes : null, questions: list }, 200, h);
        }
        return json(list, 200, h);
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



      // ---------- Fan ichi: videodarslar, tarix ----------
      m = path.match(/^\/subjects\/([\w-]+)\/(videos|history)$/);
      if (m && req.method === 'GET') {
        const s = await env.DB.prepare('SELECT id FROM subjects WHERE slug = ?').bind(m[1]).first();
        if (!s) return json({ error: 'not_found' }, 404, h);
        if (m[2] === 'videos') {
          const { results } = await env.DB.prepare(
            `SELECT v.id, v.title, v.url, EXISTS (SELECT 1 FROM video_views w WHERE w.video_id = v.id AND w.user_id = ?) AS seen
             FROM videos v WHERE v.subject_id = ? ORDER BY v.sort, v.id`).bind(user.id, s.id).all();
          return json(results.map((v) => ({ id: v.id, title: v.title, url: v.url, embed: ytEmbed(v.url), seen: !!v.seen })), 200, h);
        }
        const { results: att } = await env.DB.prepare(
          `SELECT t.title AS topic, a.score, a.total, a.created_at FROM attempts a JOIN topics t ON t.id = a.topic_id
           WHERE a.user_id = ? AND t.subject_id = ? ORDER BY a.id DESC LIMIT 30`).bind(user.id, s.id).all();
        const mis = await env.DB.prepare(
          `SELECT COUNT(*) AS total, SUM(CASE WHEN m.next_review <= datetime('now') THEN 1 ELSE 0 END) AS due
           FROM mistakes m JOIN questions q ON q.id = m.question_id JOIN topics t ON t.id = q.topic_id WHERE m.user_id = ? AND t.subject_id = ?`).bind(user.id, s.id).first();
        return json({ attempts: att, mistakes: { total: mis.total || 0, due: mis.due || 0 } }, 200, h);
      }
      m = path.match(/^\/videos\/(\d+)\/seen$/);
      if (m && req.method === 'POST') {
        const v = await env.DB.prepare('SELECT id FROM videos WHERE id = ?').bind(Number(m[1])).first();
        if (!v) return json({ error: 'not_found' }, 404, h);
        await env.DB.prepare('INSERT OR IGNORE INTO video_views (user_id, video_id) VALUES (?, ?)').bind(user.id, v.id).run();
        return json({ ok: true }, 200, h);
      }


      // ---------- Qo'shimcha topshiriq turlari: moslashtirish, krossvord, Eyler-Venn ----------
      m = path.match(/^\/topics\/(\d+)\/tasks$/);
      if (m && req.method === 'GET') {
        if (!(await isUnlocked(env, user, Number(m[1])))) return json({ error: 'locked' }, 403, h);
        const { results } = await env.DB.prepare(
          `SELECT k.id, k.type, k.name, k.rule, k.minutes, r.best_pct AS best FROM topic_tasks k LEFT JOIN task_results r ON r.task_id = k.id AND r.user_id = ?
           WHERE k.topic_id = ? ORDER BY k.sort, k.id`).bind(user.id, Number(m[1])).all();
        const tp = await env.DB.prepare(`SELECT t.id, t.title, t.minutes, s.slug AS subject_slug, s.section, (SELECT COUNT(*) FROM questions q WHERE q.topic_id = t.id) AS qcount FROM topics t JOIN subjects s ON s.id = t.subject_id WHERE t.id = ?`).bind(Number(m[1])).first();
        return json({ topic: tp, tasks: results }, 200, h);
      }
      m = path.match(/^\/tasks\/(\d+)$/);
      if (m && req.method === 'GET') {
        const k = await env.DB.prepare('SELECT id, topic_id, type, name, rule, minutes, data FROM topic_tasks WHERE id = ?').bind(Number(m[1])).first();
        if (!k) return json({ error: 'not_found' }, 404, h);
        if (!(await isUnlocked(env, user, k.topic_id))) return json({ error: 'locked' }, 403, h);
        return json({ id: k.id, type: k.type, name: k.name, rule: k.rule, minutes: k.minutes, ...taskPublic(k.type, JSON.parse(k.data)) }, 200, h);
      }
      m = path.match(/^\/tasks\/(\d+)\/submit$/);
      if (m && req.method === 'POST') {
        const k = await env.DB.prepare('SELECT id, topic_id, type, data FROM topic_tasks WHERE id = ?').bind(Number(m[1])).first();
        if (!k) return json({ error: 'not_found' }, 404, h);
        if (!(await isUnlocked(env, user, k.topic_id))) return json({ error: 'locked' }, 403, h);
        const d = await req.json();
        const g = gradeTask(k.type, JSON.parse(k.data), d.answers);
        const pct = g.total ? Math.round(100 * g.score / g.total) : 0;
        await env.DB.prepare(`INSERT INTO task_results (user_id, task_id, score, total, best_pct) VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(user_id, task_id) DO UPDATE SET score = CASE WHEN excluded.best_pct > best_pct THEN excluded.score ELSE score END,
          total = CASE WHEN excluded.best_pct > best_pct THEN excluded.total ELSE total END, best_pct = MAX(best_pct, excluded.best_pct), updated_at = datetime('now')`)
          .bind(user.id, k.id, g.score, g.total, pct).run();
        return json({ score: g.score, total: g.total, pct, review: g.review }, 200, h);
      }

      // ---------- Milliy sertifikatga tayyorlov (vaqtli sinov imtihoni) ----------
      const track = url.searchParams.get('track') === 'uni' ? 'uni' : 'cert';
      if (path === '/cert/subjects' && req.method === 'GET') {
        const col = track === 'uni' ? 'uni' : 'cert';
        const { results } = await env.DB.prepare(
          `SELECT s.slug, s.title, s.icon,
                  (SELECT COUNT(*) FROM questions q JOIN topics t ON t.id = q.topic_id WHERE t.subject_id = s.id) AS questions,
                  (SELECT MAX(ROUND(100.0 * e.score / e.total)) FROM cert_exams e WHERE e.subject_id = s.id AND e.user_id = ? AND e.track = ? AND e.submitted = 1 AND e.total > 0) AS best
           FROM subjects s WHERE s.active = 1 AND s.${col} = 1 ORDER BY s.sort, s.id`).bind(user.id, track).all();
        return json(results, 200, h);
      }
      if (path === '/cert/history' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT e.id, s.title AS subject, e.score, e.total, e.created_at FROM cert_exams e JOIN subjects s ON s.id = e.subject_id
           WHERE e.user_id = ? AND e.track = ? AND e.submitted = 1 ORDER BY e.id DESC LIMIT 10`).bind(user.id, track).all();
        return json(results, 200, h);
      }
      if (path === '/cert/start' && req.method === 'POST') {
        const d = await req.json();
        const count = Number(d.count);
        if (typeof d.slug !== 'string' || !Number.isInteger(count) || count < 5 || count > 60) return json({ error: 'bad_request' }, 400, h);
        const tr = d.track === 'uni' ? 'uni' : 'cert';
        const sub = await env.DB.prepare(`SELECT id FROM subjects WHERE slug = ? AND active = 1 AND ${tr} = 1`).bind(d.slug).first();
        if (!sub) return json({ error: 'not_found' }, 404, h);
        const today = await env.DB.prepare(`SELECT COUNT(*) AS c FROM cert_exams WHERE user_id = ? AND created_at > datetime('now','-1 day')`).bind(user.id).first();
        if (today.c >= 20) return json({ error: 'daily_limit' }, 429, h);
        const { results: qs } = await env.DB.prepare(
          `SELECT q.id, q.text, q.options FROM questions q JOIN topics t ON t.id = q.topic_id WHERE t.subject_id = ? ORDER BY RANDOM() LIMIT ?`).bind(sub.id, count).all();
        if (qs.length < 5) return json({ error: 'not_enough_questions' }, 409, h);
        const limit = qs.length * 90 * 1000;
        const r = await env.DB.prepare('INSERT INTO cert_exams (user_id, subject_id, qids, started_ms, limit_ms, track) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(user.id, sub.id, JSON.stringify(qs.map((q) => q.id)), Date.now(), limit, tr).run();
        return json({ id: r.meta.last_row_id, total: qs.length, limit_ms: limit, questions: qs.map((q) => ({ id: q.id, text: q.text, options: JSON.parse(q.options) })) }, 200, h);
      }
      m = path.match(/^\/cert\/(\d+)\/submit$/);
      if (m && req.method === 'POST') {
        const ex = await env.DB.prepare('SELECT * FROM cert_exams WHERE id = ? AND user_id = ?').bind(Number(m[1]), user.id).first();
        if (!ex) return json({ error: 'not_found' }, 404, h);
        if (ex.submitted) return json({ error: 'already_done' }, 409, h);
        const ids = JSON.parse(ex.qids);
        const given = dedupe((await req.json()).answers) || [];
        const chosen = new Map(given.filter((a) => ids.includes(a.qid)).map((a) => [a.qid, a.choice]));
        const claim = await env.DB.prepare('UPDATE cert_exams SET submitted = 1 WHERE id = ? AND submitted = 0').bind(ex.id).run();
        if (!claim.meta || claim.meta.changes !== 1) return json({ error: 'already_done' }, 409, h);
        const { results: qs } = await env.DB.prepare(`SELECT id, text, options, correct, explanation FROM questions WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
        const by = new Map(qs.map((q) => [q.id, q]));
        let score = 0;
        const review = [], stmts = [];
        for (const id of ids) {
          const q = by.get(id);
          if (!q) continue;
          const ch = chosen.has(id) ? chosen.get(id) : null;
          const ok = ch === q.correct;
          if (ok) score++;
          else stmts.push(env.DB.prepare(
            `INSERT INTO mistakes (user_id, question_id, box, next_review) VALUES (?, ?, 0, datetime('now','+1 day'))
             ON CONFLICT(user_id, question_id) DO UPDATE SET wrong_count = wrong_count + 1, box = 0, next_review = datetime('now','+1 day')`).bind(user.id, id));
          review.push({ qid: id, text: q.text, options: JSON.parse(q.options), chosen: ch, correct: q.correct, ok, explanation: q.explanation });
        }
        const total = review.length;
        stmts.push(env.DB.prepare('UPDATE cert_exams SET score = ?, total = ? WHERE id = ?').bind(score, total, ex.id));
        stmts.push(streakStmt(env, user.id));
        await env.DB.batch(stmts);
        const late = Date.now() > ex.started_ms + ex.limit_ms + 60000;
        return json({ score, total, pct: total ? Math.round((100 * score) / total) : 0, late, review }, 200, h);
      }

      // ---------- Iqtisod: hamyon, Pass Key, reyting ----------
      if (path === '/wallet' && req.method === 'GET') {
        const code = await ensureCode(env, user);
        const fresh = await env.DB.prepare('SELECT dinor FROM users WHERE id = ?').bind(user.id).first();
        const { results: tx } = await env.DB.prepare('SELECT amount, reason, created_at FROM wallet_tx WHERE user_id = ? ORDER BY id DESC LIMIT 20').bind(user.id).all();
        return json({ dinor: fresh.dinor, code, tx, keyPrice: KEY_PRICE, fee: FEE }, 200, h);
      }

      if (path === '/wallet/send' && req.method === 'POST') {
        const body = await req.json();
        const amount = body.amount;
        const to = String(body.to || '').trim().toUpperCase();
        if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > MAX_SEND) return json({ error: 'bad_amount' }, 400, h);
        const rcpt = await env.DB.prepare('SELECT id, name FROM users WHERE code = ?').bind(to).first();
        if (!rcpt) return json({ error: 'recipient_not_found' }, 404, h);
        if (rcpt.id === user.id) return json({ error: 'cannot_send_to_self' }, 400, h);
        const ref = randomCode(16), total = amount + FEE;
        // Bitta tranzaksiya: mablag' yetarli bo'lmasa hech narsa o'zgarmaydi; ikki marta bosilsa ham ikki marta yechilmaydi
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO transfers (ref, from_id, to_id, amount, fee) SELECT ?, ?, ?, ?, ? WHERE (SELECT dinor FROM users WHERE id = ?) >= ?`).bind(ref, user.id, rcpt.id, amount, FEE, user.id, total),
          env.DB.prepare(`UPDATE users SET dinor = dinor - ? WHERE id = ? AND EXISTS (SELECT 1 FROM transfers WHERE ref = ? AND status = 0)`).bind(total, user.id, ref),
          env.DB.prepare(`UPDATE users SET dinor = dinor + ? WHERE id = ? AND EXISTS (SELECT 1 FROM transfers WHERE ref = ? AND status = 0)`).bind(amount, rcpt.id, ref),
          env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM transfers WHERE ref = ? AND status = 0)`).bind(user.id, -amount, 'send:' + shortName(rcpt.name), ref),
          env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, 'fee' WHERE EXISTS (SELECT 1 FROM transfers WHERE ref = ? AND status = 0)`).bind(user.id, -FEE, ref),
          env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM transfers WHERE ref = ? AND status = 0)`).bind(rcpt.id, amount, 'recv:' + shortName(user.name), ref),
          env.DB.prepare(`UPDATE transfers SET status = 1 WHERE ref = ? AND status = 0`).bind(ref),
        ]);
        const done = await env.DB.prepare('SELECT status FROM transfers WHERE ref = ?').bind(ref).first();
        if (!done) return json({ error: 'insufficient_funds' }, 400, h);
        const fresh = await env.DB.prepare('SELECT dinor FROM users WHERE id = ?').bind(user.id).first();
        return json({ sent: amount, fee: FEE, to: shortName(rcpt.name), dinor: fresh.dinor }, 200, h);
      }

      // Pass Key: qulflangan mavzuni 70% natijasiz ochadi (bir mavzu uchun bir marta to'lanadi)
      m = path.match(/^\/topics\/(\d+)\/passkey$/);
      if (m && req.method === 'POST') {
        const topicId = Number(m[1]);
        if (!(await env.DB.prepare('SELECT id FROM topics WHERE id = ?').bind(topicId).first())) return json({ error: 'not_found' }, 404, h);
        if (await isUnlocked(env, user, topicId)) return json({ error: 'already_unlocked' }, 409, h);
        await env.DB.batch([
          env.DB.prepare(`INSERT OR IGNORE INTO topic_unlocks (user_id, topic_id, price, charged) SELECT ?, ?, ?, 0 WHERE (SELECT dinor FROM users WHERE id = ?) >= ?`).bind(user.id, topicId, KEY_PRICE, user.id, KEY_PRICE),
          env.DB.prepare(`UPDATE users SET dinor = dinor - ? WHERE id = ? AND EXISTS (SELECT 1 FROM topic_unlocks WHERE user_id = ? AND topic_id = ? AND charged = 0)`).bind(KEY_PRICE, user.id, user.id, topicId),
          env.DB.prepare(`INSERT INTO wallet_tx (user_id, amount, reason) SELECT ?, ?, 'passkey' WHERE EXISTS (SELECT 1 FROM topic_unlocks WHERE user_id = ? AND topic_id = ? AND charged = 0)`).bind(user.id, -KEY_PRICE, user.id, topicId),
          env.DB.prepare(`UPDATE topic_unlocks SET charged = 1 WHERE user_id = ? AND topic_id = ? AND charged = 0`).bind(user.id, topicId),
        ]);
        if (!(await isUnlocked(env, user, topicId))) return json({ error: 'insufficient_funds', price: KEY_PRICE }, 400, h);
        const fresh = await env.DB.prepare('SELECT dinor FROM users WHERE id = ?').bind(user.id).first();
        return json({ unlocked: true, price: KEY_PRICE, dinor: fresh.dinor }, 200, h);
      }

      if (path === '/duels' || path.startsWith('/duels/')) return duelsRoute(env, req, user, path, h);

      // Reyting: topilgan dinor bo'yicha (sarflash reytingni tushirmaydi). Boshqalarga faqat qisqartirilgan ism ko'rinadi.
      if (path === '/leaderboard' && req.method === 'GET') {
        const week = url.searchParams.get('period') !== 'all';
        const since = week ? `AND date(w.created_at,'+5 hours') >= date('now','+5 hours','weekday 0','-6 days')` : '';
        const earned = `SELECT w.user_id, SUM(w.amount) AS pts FROM wallet_tx w WHERE w.amount > 0 AND w.reason IN ('test','xatolar') ${since} GROUP BY w.user_id`;
        const { results: top } = await env.DB.prepare(
          `SELECT u.id, u.name, e.pts FROM (${earned}) e JOIN users u ON u.id = e.user_id WHERE u.role = 'student' ORDER BY e.pts DESC, u.id LIMIT 20`).all();
        const mine = await env.DB.prepare(`SELECT COALESCE((SELECT pts FROM (${earned}) WHERE user_id = ?), 0) AS pts`).bind(user.id).first();
        const better = await env.DB.prepare(
          `SELECT COUNT(*) AS n FROM (${earned}) e JOIN users u ON u.id = e.user_id WHERE u.role = 'student' AND e.pts > ?`).bind(mine.pts).first();
        let place = 0, prev = null, shown = 0;
        const rows = top.map((r, i) => { if (r.pts !== prev) { place = i + 1; prev = r.pts; } return { place, name: shortName(r.name), pts: r.pts, me: r.id === user.id }; });
        return json({ period: week ? 'week' : 'all', top: rows, me: { pts: mine.pts, place: user.role === 'student' && mine.pts > 0 ? better.n + 1 : null } }, 200, h);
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
          `SELECT t.id, t.title, t.minutes, CASE WHEN t.image IS NULL THEN 0 ELSE LENGTH(t.image) END AS cover, s.slug AS subject_slug, s.title AS subject,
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

      m = path.match(/^\/teacher\/topics\/(\d+)\/notes$/);
      if (m && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT notes FROM topics WHERE id = ?').bind(Number(m[1])).first();
        if (!row) return json({ error: 'not_found' }, 404, h);
        return json({ notes: row.notes || '' }, 200, h);
      }

      m = path.match(/^\/teacher\/topics\/(\d+)$/);
      if (m && req.method === 'POST') {
        const id = Number(m[1]), d = await req.json();
        const sets = [], vals = [];
        if (d.title !== undefined) { const t = String(d.title).trim().slice(0, 120); if (!t) return json({ error: 'bad_request' }, 400, h); sets.push('title = ?'); vals.push(t); }
        if (d.minutes !== undefined) {
          const mi = d.minutes === null || d.minutes === '' ? null : Number(d.minutes);
          if (mi !== null && !(Number.isInteger(mi) && mi >= 1 && mi <= 300)) return json({ error: 'bad_request' }, 400, h);
          sets.push('minutes = ?'); vals.push(mi);
        }
        if (d.image !== undefined) {
          if (d.image !== null && !(typeof d.image === 'string' && d.image.length <= 450000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d.image))) return json({ error: 'bad_image' }, 400, h);
          sets.push('image = ?'); vals.push(d.image);
        }
        if (d.notes !== undefined) {
          if (typeof d.notes !== 'string' || d.notes.length > NOTES_MAX) return json({ error: 'bad_request' }, 400, h);
          sets.push('notes = ?'); vals.push(d.notes.trim() || null);
        }
        if (!sets.length) return json({ error: 'bad_request' }, 400, h);
        const r = await env.DB.prepare(`UPDATE topics SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
        if (!r.meta || r.meta.changes !== 1) return json({ error: 'not_found' }, 404, h);
        return json({ ok: true }, 200, h);
      }
      if (m = path.match(/^\/teacher\/topics\/(\d+)\/delete$/), m && req.method === 'POST') {
        await env.DB.prepare('DELETE FROM topics WHERE id = ?').bind(Number(m[1])).run();
        return json({ ok: true }, 200, h);
      }
      if (path === '/teacher/videos' && req.method === 'POST') {
        const d = await req.json();
        const title = String(d.title || '').trim().slice(0, 120), url = String(d.url || '').trim();
        const s = await env.DB.prepare('SELECT id FROM subjects WHERE slug = ?').bind(String(d.subject_slug)).first();
        let ok = false;
        try { ok = new URL(url).protocol === 'https:' && url.length <= 400; } catch (e) {}
        if (!s || !title || !ok) return json({ error: 'bad_request' }, 400, h);
        const r = await env.DB.prepare('INSERT INTO videos (subject_id, title, url, sort) VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM videos WHERE subject_id = ?))').bind(s.id, title, url, s.id).run();
        return json({ id: r.meta.last_row_id, title, url, embed: ytEmbed(url), seen: false }, 200, h);
      }
      if (m = path.match(/^\/teacher\/videos\/(\d+)\/delete$/), m && req.method === 'POST') {
        await env.DB.prepare('DELETE FROM videos WHERE id = ?').bind(Number(m[1])).run();
        return json({ ok: true }, 200, h);
      }


      m = path.match(/^\/teacher\/topics\/(\d+)\/tasks$/);
      if (m && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, type, name, minutes FROM topic_tasks WHERE topic_id = ? ORDER BY sort, id').bind(Number(m[1])).all();
        return json(results, 200, h);
      }
      if (m && req.method === 'POST') {
        const t = await env.DB.prepare('SELECT id FROM topics WHERE id = ?').bind(Number(m[1])).first();
        if (!t) return json({ error: 'not_found' }, 404, h);
        const d = await req.json();
        const list = Array.isArray(d.tasks) ? d.tasks.slice(0, 10) : [];
        const clean = [];
        for (const x of list) {
          const c = cleanTask(x); if (!c) return json({ error: 'bad_task' }, 400, h); clean.push(c);
        }
        if (!clean.length) return json({ error: 'bad_task' }, 400, h);
        for (const c of clean) {
          await env.DB.prepare('DELETE FROM topic_tasks WHERE topic_id = ? AND type = ? AND name = ?').bind(t.id, c.type, c.name).run();
          await env.DB.prepare('INSERT INTO topic_tasks (topic_id, type, name, rule, minutes, data, sort) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort), 0) + 1 FROM topic_tasks WHERE topic_id = ?))')
            .bind(t.id, c.type, c.name, c.rule, c.minutes, JSON.stringify(c.data), t.id).run();
        }
        return json({ added: clean.length }, 200, h);
      }
      if (m = path.match(/^\/teacher\/tasks\/(\d+)\/delete$/), m && req.method === 'POST') {
        await env.DB.prepare('DELETE FROM topic_tasks WHERE id = ?').bind(Number(m[1])).run();
        return json({ ok: true }, 200, h);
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



      // ---------- Admin: fanlar ----------
      if (path === '/admin/subjects' && req.method === 'GET') {
        const { results } = await env.DB.prepare(
          `SELECT s.id, s.slug, s.title, s.icon, s.active, s.cert, s.uni, s.section,
                  (SELECT COUNT(*) FROM topics t WHERE t.subject_id = s.id) AS topics,
                  (SELECT COUNT(*) FROM questions q JOIN topics t ON t.id = q.topic_id WHERE t.subject_id = s.id) AS questions
           FROM subjects s ORDER BY s.sort, s.id`).all();
        return json(results, 200, h);
      }
      if (path === '/admin/subjects' && req.method === 'POST') {
        const d = await req.json();
        const title = typeof d.title === 'string' ? d.title.trim().slice(0, 60) : '';
        const icon = typeof d.icon === 'string' && d.icon.trim() ? [...d.icon.trim()].slice(0, 4).join('') : '📚';
        if (title.length < 2) return json({ error: 'bad_request' }, 400, h);
        let base = title.toLowerCase().replace(/[ʻʼ'‘’`´]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'fan';
        let slug = base;
        for (let i = 2; await env.DB.prepare('SELECT 1 FROM subjects WHERE slug = ?').bind(slug).first(); i++) slug = `${base}-${i}`;
        const section = ['cert', 'uni'].includes(d.section) ? d.section : 'main';
        const r = await env.DB.prepare('INSERT INTO subjects (slug, title, icon, active, sort, section, cert, uni) VALUES (?, ?, ?, 1, (SELECT COALESCE(MAX(sort), 0) + 1 FROM subjects), ?, ?, ?)').bind(slug, title, icon, section, section === 'cert' ? 1 : 0, section === 'uni' ? 1 : 0).run();
        return json({ id: r.meta.last_row_id, slug, title, icon, active: 1, cert: section === 'cert' ? 1 : 0, uni: section === 'uni' ? 1 : 0, section, topics: 0, questions: 0 }, 200, h);
      }
      m = path.match(/^\/admin\/subjects\/(\d+)$/);
      if (m && req.method === 'POST') {
        const id = Number(m[1]), d = await req.json();
        const sets = [], vals = [];
        if (d.title !== undefined) { const t = String(d.title).trim().slice(0, 60); if (t.length < 2) return json({ error: 'bad_request' }, 400, h); sets.push('title = ?'); vals.push(t); }
        if (d.icon !== undefined) { const ic = [...String(d.icon).trim()].slice(0, 4).join(''); if (!ic) return json({ error: 'bad_request' }, 400, h); sets.push('icon = ?'); vals.push(ic); }
        if (d.active !== undefined) { sets.push('active = ?'); vals.push(d.active ? 1 : 0); }
        if (d.cert !== undefined) { sets.push('cert = ?'); vals.push(d.cert ? 1 : 0); }
        if (d.uni !== undefined) { sets.push('uni = ?'); vals.push(d.uni ? 1 : 0); }
        if (!sets.length) return json({ error: 'bad_request' }, 400, h);
        const r = await env.DB.prepare(`UPDATE subjects SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
        if (!r.meta || r.meta.changes !== 1) return json({ error: 'not_found' }, 404, h);
        return json(await env.DB.prepare('SELECT id, slug, title, icon, active, cert, uni FROM subjects WHERE id = ?').bind(id).first(), 200, h);
      }

      // ---------- Admin: foydalanuvchilar ----------
      if (path.startsWith('/admin/users')) {
        if (user.role !== 'admin') return json({ error: 'forbidden' }, 403, h);
        if (path === '/admin/users' && req.method === 'GET') {
          const { results } = await env.DB.prepare(
            `SELECT id, name, username, role, grade, active, last_active, (pass_hash IS NOT NULL) AS has_password FROM users ORDER BY id DESC LIMIT 1000`
          ).all();
          return json(results, 200, h);
        }
        if (path === '/admin/users' && req.method === 'POST') {
          const d = await req.json();
          const name = typeof d.name === 'string' ? d.name.trim().slice(0, 80) : '';
          const role = d.role || 'student';
          const grade = d.grade == null || d.grade === '' ? null : Number(d.grade);
          const username = d.username ? String(d.username).trim().toLowerCase() : '';
          if (!name || !['student', 'teacher', 'admin'].includes(role)) return json({ error: 'bad_request' }, 400, h);
          if (grade != null && !(Number.isInteger(grade) && grade >= 1 && grade <= 11)) return json({ error: 'bad_request' }, 400, h);
          if (username && !validUsername(username)) return json({ error: 'bad_username' }, 400, h);
          if (d.password && !validPassword(d.password)) return json({ error: 'weak_password' }, 400, h);
          try { return json(await createUser(env, { name, username, role, grade, password: d.password }), 200, h); }
          catch (e) { return json({ error: /UNIQUE/i.test(String(e.message)) ? 'username_taken' : 'server_error' }, /UNIQUE/i.test(String(e.message)) ? 409 : 500, h); }
        }
        if (path === '/admin/users/bulk' && req.method === 'POST') {
          const d = await req.json();
          const names = Array.isArray(d.names) ? [...new Set(d.names.map((x) => String(x).trim().slice(0, 80)).filter(Boolean))] : [];
          const role = d.role || 'student';
          const grade = d.grade == null || d.grade === '' ? null : Number(d.grade);
          if (!names.length || names.length > 20 || !['student', 'teacher'].includes(role)) return json({ error: 'bad_request' }, 400, h);
          if (grade != null && !(Number.isInteger(grade) && grade >= 1 && grade <= 11)) return json({ error: 'bad_request' }, 400, h);
          const out = [];
          for (const name of names) out.push(await createUser(env, { name, username: '', role, grade }));
          return json(out, 200, h);
        }
        const m2 = path.match(/^\/admin\/users\/(\d+)(?:\/(password))?$/);
        if (m2 && req.method === 'POST') {
          const id = Number(m2[1]);
          const target = await env.DB.prepare('SELECT id, name, username, role FROM users WHERE id = ?').bind(id).first();
          if (!target) return json({ error: 'user_not_found' }, 404, h);
          const d = await req.json().catch(() => ({}));
          if (m2[2]) {
            if (d.password && !validPassword(d.password)) return json({ error: 'weak_password' }, 400, h);
            const pw = d.password || genPassword();
            if (!target.username) { // Telegram bilan kelgan eski foydalanuvchi: login ham beramiz
              const un = await freeUsername(env, slugUser(target.name));
              await env.DB.prepare('UPDATE users SET username = ? WHERE id = ? AND username IS NULL').bind(un, id).run();
            }
            await env.DB.batch([
              env.DB.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').bind(await hashPw(env, pw), id),
              env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
            ]);
            const u = await env.DB.prepare('SELECT username FROM users WHERE id = ?').bind(id).first();
            return json({ id, username: u.username, password: pw }, 200, h);
          }
          if (id === user.id && (d.role !== undefined || d.active !== undefined)) return json({ error: 'cannot_change_self' }, 400, h);
          const sets = [], vals = [];
          if (d.role !== undefined) { if (!['student', 'teacher', 'admin'].includes(d.role)) return json({ error: 'bad_request' }, 400, h); sets.push('role = ?'); vals.push(d.role); }
          if (d.active !== undefined) { sets.push('active = ?'); vals.push(d.active ? 1 : 0); }
          if (d.name !== undefined) { const n = String(d.name).trim().slice(0, 80); if (!n) return json({ error: 'bad_request' }, 400, h); sets.push('name = ?'); vals.push(n); }
          if (d.grade !== undefined) { const g = d.grade === null || d.grade === '' ? null : Number(d.grade); if (g != null && !(Number.isInteger(g) && g >= 1 && g <= 11)) return json({ error: 'bad_request' }, 400, h); sets.push('grade = ?'); vals.push(g); }
          if (!sets.length) return json({ error: 'bad_request' }, 400, h);
          await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
          if (d.active === false || d.active === 0) await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
          return json(await env.DB.prepare('SELECT id, name, username, role, grade, active FROM users WHERE id = ?').bind(id).first(), 200, h);
        }
        return json({ error: 'not_found' }, 404, h);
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
}
