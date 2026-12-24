import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac, createHash } from 'node:crypto';
import worker from '../src/index.js';
import { makeDB } from './d1shim.mjs';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');

function setup() {
  const DB = makeDB(schema);
  const env = { DB, BOT_TOKEN: '123:TEST', ADMIN_TG_ID: '999' };
  const r = DB.raw;
  r.exec(`INSERT INTO subjects (slug,title) VALUES ('uz','Tarix');
          INSERT INTO topics (subject_id,title,sort) VALUES (1,'T1',1),(1,'T2',2);
          INSERT INTO users (id,tg_id,name,role) VALUES (1,'1','Ali','student'),(2,'2','Ustoz','teacher');`);
  for (const [uid, tok] of [[1, 'tok1'], [2, 'tok2']])
    r.prepare(`INSERT INTO sessions VALUES (?,?,datetime('now','+1 day'))`).run(sha(tok), uid);
  const q = r.prepare('INSERT INTO questions (topic_id,text,options,correct,explanation) VALUES (?,?,?,?,?)');
  for (let i = 0; i < 4; i++) q.run(1, `Savol ${i}`, JSON.stringify(['a', 'b', 'c']), i % 3, `Izoh ${i}`);
  q.run(2, 'T2 savol', JSON.stringify(['a', 'b']), 0, null);
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request('https://x' + path, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, body: await res.json() };
  };
  return { env, r, call };
}
const correctAll = (r, topic) => r.prepare('SELECT id, correct FROM questions WHERE topic_id=?').all(topic).map((x) => ({ qid: x.id, choice: x.correct }));

test('auth: tokensiz so\'rov rad etiladi', async () => {
  const { call } = setup();
  assert.equal((await call('GET', '/subjects')).status, 401);
  assert.equal((await call('GET', '/subjects', 'yolgon')).status, 401);
});

test('Telegram kirish: to\'g\'ri imzo qabul, noto\'g\'ri rad, admin ID', async () => {
  const { call, r } = setup();
  const sign = (d) => {
    const check = Object.keys(d).sort().map((k) => `${k}=${d[k]}`).join('\n');
    const secret = createHash('sha256').update('123:TEST').digest();
    return createHmac('sha256', secret).update(check).digest('hex');
  };
  const d = { id: 999, first_name: 'Admin', auth_date: Math.floor(Date.now() / 1000) };
  const ok = await call('POST', '/auth/telegram', null, { ...d, hash: sign(d) });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'admin');
  assert.equal((await call('GET', '/me', ok.body.token)).status, 200);
  assert.equal((await call('POST', '/auth/telegram', null, { ...d, hash: 'x'.repeat(64) })).status, 401);
  const old = { ...d, auth_date: 1000 };
  assert.equal((await call('POST', '/auth/telegram', null, { ...old, hash: sign(old) })).status, 401);
  // oddiy foydalanuvchi admin bo'lib qolmaydi
  const u = { id: 5, first_name: 'Vali', auth_date: d.auth_date };
  assert.equal((await call('POST', '/auth/telegram', null, { ...u, hash: sign(u) })).body.user.role, 'student');
});

test('savollar javobsiz keladi', async () => {
  const { call } = setup();
  const res = await call('GET', '/topics/1/questions', 'tok1');
  assert.equal(res.status, 200);
  assert.ok(res.body.length === 4);
  assert.ok(res.body.every((q) => !('correct' in q) && !('explanation' in q)));
});

test('mavzu qulfi: 2-mavzu 70% dan keyin ochiladi (server tekshiradi)', async () => {
  const { call, r } = setup();
  assert.equal((await call('GET', '/topics/2/questions', 'tok1')).status, 403);
  assert.equal((await call('POST', '/topics/2/submit', 'tok1', { answers: [{ qid: 5, choice: 0 }] })).status, 403);
  const bad = correctAll(r, 1).map((a) => ({ ...a, choice: (a.choice + 1) % 3 }));
  const fail = await call('POST', '/topics/1/submit', 'tok1', { answers: bad });
  assert.equal(fail.body.pct, 0);
  assert.equal((await call('GET', '/topics/2/questions', 'tok1')).status, 403);
  const good = await call('POST', '/topics/1/submit', 'tok1', { answers: correctAll(r, 1) });
  assert.equal(good.body.pct, 100);
  assert.equal((await call('GET', '/topics/2/questions', 'tok1')).status, 200);
  const list = await call('GET', '/subjects/uz/topics', 'tok1');
  assert.deepEqual(list.body.map((t) => t.unlocked), [true, true]);
  assert.equal(list.body[0].best, 100);
});

test('mukofot, kunlik limit (3 urinish), takroriy javoblar hisoblanmaydi', async () => {
  const { call, r } = setup();
  const answers = correctAll(r, 1);
  const rewards = [];
  for (let i = 0; i < 4; i++) rewards.push((await call('POST', '/topics/1/submit', 'tok1', { answers })).body.reward);
  assert.deepEqual(rewards, [20, 20, 20, 0]);
  // bitta savolni 10 marta yuborib ball yig'ib bo'lmaydi
  const spam = await call('POST', '/topics/1/submit', 'tok1', { answers: Array(10).fill(answers[0]) });
  assert.equal(spam.body.total, 1);
  assert.equal(r.prepare('SELECT dinor FROM users WHERE id=1').get().dinor, 60);
  assert.equal((await call('POST', '/topics/1/submit', 'tok1', { answers: [] })).status, 400);
  assert.equal((await call('POST', '/topics/1/submit', 'tok1', { answers: [{ qid: 'x', choice: 'y' }] })).status, 400);
});

test('xatolar daftari: xato yoziladi, takrorlash qutilari, to\'g\'ri javobdan keyin o\'chadi', async () => {
  const { call, r } = setup();
  const wrong = correctAll(r, 1).map((a) => ({ ...a, choice: (a.choice + 1) % 3 }));
  await call('POST', '/topics/1/submit', 'tok1', { answers: wrong });
  assert.equal(r.prepare('SELECT COUNT(*) c FROM mistakes').get().c, 4);
  assert.deepEqual((await call('GET', '/mistakes', 'tok1')).body, []); // ertaga takrorlanadi
  r.exec(`UPDATE mistakes SET next_review = datetime('now','-1 minute')`);
  const due = await call('GET', '/mistakes', 'tok1');
  assert.equal(due.body.length, 4);
  assert.ok(due.body.every((q) => !('correct' in q)));
  const right = correctAll(r, 1);
  const res = await call('POST', '/mistakes/submit', 'tok1', { answers: right });
  assert.equal(res.body.score, 4);
  assert.equal(res.body.reward, 8);
  assert.equal(r.prepare('SELECT MIN(box) b FROM mistakes').get().b, 1);
  for (const days of [3, 7]) { // yana to'g'ri javoblar: 2-quti, 3-quti
    r.exec(`UPDATE mistakes SET next_review = datetime('now','-1 minute')`);
    await call('POST', '/mistakes/submit', 'tok1', { answers: right });
  }
  r.exec(`UPDATE mistakes SET next_review = datetime('now','-1 minute')`);
  await call('POST', '/mistakes/submit', 'tok1', { answers: right });
  assert.equal(r.prepare('SELECT COUNT(*) c FROM mistakes').get().c, 0); // o'zlashtirildi
  // muddati kelmagan savolni topshirib bo'lmaydi
  const wrong2 = await call('POST', '/topics/1/submit', 'tok1', { answers: wrong });
  const early = await call('POST', '/mistakes/submit', 'tok1', { answers: right });
  assert.equal(early.status, 400);
  assert.ok(wrong2.status === 200);
});

test('xato javob qutini 0 ga qaytaradi', async () => {
  const { call, r } = setup();
  const right = correctAll(r, 1);
  const wrong = right.map((a) => ({ ...a, choice: (a.choice + 1) % 3 }));
  await call('POST', '/topics/1/submit', 'tok1', { answers: wrong });
  r.exec(`UPDATE mistakes SET box = 2, next_review = datetime('now','-1 minute')`);
  await call('POST', '/mistakes/submit', 'tok1', { answers: wrong });
  const row = r.prepare('SELECT box, wrong_count FROM mistakes LIMIT 1').get();
  assert.equal(row.box, 0);
  assert.equal(row.wrong_count, 2); // 1 (testda) + 1 (takrorlashda)
});

test('seriya: bir kunda ikki marta oshmaydi, kecha bo\'lsa +1, uzilsa 1', async () => {
  const { call, r } = setup();
  const a = correctAll(r, 1);
  await call('POST', '/topics/1/submit', 'tok1', { answers: a });
  assert.equal(r.prepare('SELECT streak FROM users WHERE id=1').get().streak, 1);
  await call('POST', '/topics/1/submit', 'tok1', { answers: a });
  assert.equal(r.prepare('SELECT streak FROM users WHERE id=1').get().streak, 1);
  r.exec(`UPDATE users SET streak=5, last_active=date('now','+5 hours','-1 day') WHERE id=1`);
  await call('POST', '/topics/1/submit', 'tok1', { answers: a });
  assert.equal(r.prepare('SELECT streak FROM users WHERE id=1').get().streak, 6);
  r.exec(`UPDATE users SET last_active=date('now','+5 hours','-3 day') WHERE id=1`);
  await call('POST', '/topics/1/submit', 'tok1', { answers: a });
  assert.equal(r.prepare('SELECT streak FROM users WHERE id=1').get().streak, 1);
});

test('statistika', async () => {
  const { call, r } = setup();
  const right = correctAll(r, 1);
  await call('POST', '/topics/1/submit', 'tok1', { answers: right });
  await call('POST', '/topics/1/submit', 'tok1', { answers: right.map((a, i) => (i < 2 ? { ...a, choice: (a.choice + 1) % 3 } : a)) });
  const s = (await call('GET', '/me/stats', 'tok1')).body;
  assert.equal(s.tests, 2);
  assert.equal(s.accuracy, 75);
  assert.equal(s.mistakes.total, 2);
  assert.equal(s.recent.length, 2);
  assert.equal(s.dinor, 20 + 10);
  assert.equal(s.streak, 1);
  assert.equal(s.weak.length, 0); // eng yaxshi natija 100%
});

test('ustoz savol yuklaydi, o\'quvchi yuklay olmaydi, noto\'g\'ri savol rad etiladi', async () => {
  const { call, r } = setup();
  const body = { topic_id: 2, questions: [{ text: 'Yangi?', options: ['a', 'b'], correct: 1, explanation: 'Sababi' }] };
  assert.equal((await call('POST', '/questions/import', 'tok1', body)).status, 403);
  assert.equal((await call('POST', '/questions/import', 'tok2', body)).body.added, 1);
  const bad = await call('POST', '/questions/import', 'tok2', { topic_id: 2, questions: [{ text: 'x', options: ['a', 'b'], correct: 5 }] });
  assert.equal(bad.status, 400);
  assert.equal(r.prepare('SELECT COUNT(*) c FROM questions WHERE topic_id=2').get().c, 2);
});

test('ustoz paneli: umumiy ko\'rsatkichlar, e\'tibor talab qiluvchilar, zaif mavzular', async () => {
  const { call, r } = setup();
  r.exec(`INSERT INTO users (id,tg_id,name,role) VALUES (3,'3','Sust','student'),(4,'4','Yangi','student');
          UPDATE users SET last_active = date('now','+5 hours') WHERE id=1;`);
  const wrong = correctAll(r, 1).map((a) => ({ ...a, choice: (a.choice + 1) % 3 }));
  r.prepare(`INSERT INTO sessions VALUES (?,3,datetime('now','+1 day'))`).run(sha('tok3'));
  for (let i = 0; i < 3; i++) await call('POST', '/topics/1/submit', 'tok1', { answers: wrong });
  await call('POST', '/topics/1/submit', 'tok3', { answers: correctAll(r, 1) });
  assert.equal((await call('GET', '/teacher/overview', 'tok1')).status, 403);
  const o = (await call('GET', '/teacher/overview', 'tok2')).body;
  assert.equal(o.students, 3);
  assert.equal(o.active7, 2);
  assert.equal(o.accuracy, Math.round((100 * 4) / 16));
  assert.equal(o.weak[0].title, 'T1');
  const names = o.attention.map((x) => x.name).sort();
  assert.deepEqual(names, ['Ali', 'Yangi']); // Ali: past natija; Yangi: hech qachon faol bo'lmagan
  assert.equal(o.attention.find((x) => x.name === 'Ali').reason, 'low');
});

test('mavzu yaratish va ommaviy import: takrorlar o\'tkazib yuboriladi', async () => {
  const { call, r } = setup();
  assert.equal((await call('POST', '/teacher/topics', 'tok1', { subject_slug: 'uz', title: 'X' })).status, 403);
  const t = (await call('POST', '/teacher/topics', 'tok2', { subject_slug: 'uz', title: '  Yangi mavzu ' })).body;
  assert.equal(t.existed, false);
  assert.equal((await call('POST', '/teacher/topics', 'tok2', { subject_slug: 'uz', title: 'Yangi mavzu' })).body.existed, true);
  assert.equal((await call('POST', '/teacher/topics', 'tok2', { subject_slug: 'yoq', title: 'X' })).status, 400);
  const qs = [
    { text: 'Birinchi?', options: ['a', 'b', 'c'], correct: 2, explanation: 'Izoh' },
    { text: ' birinchi? ', options: ['a', 'b'], correct: 0 },   // takror (bo'sh joy va harf farqi)
    { text: 'Ikkinchi?', options: ['a', 'b'], correct: 1 },
  ];
  const res = await call('POST', '/questions/import', 'tok2', { topic_id: t.id, questions: qs });
  assert.deepEqual(res.body, { added: 2, skipped: 1 });
  assert.deepEqual((await call('POST', '/questions/import', 'tok2', { topic_id: t.id, questions: qs })).body, { added: 0, skipped: 3 });
  assert.equal((await call('POST', '/questions/import', 'tok2', { topic_id: 999, questions: qs })).status, 404);
  for (const bad of [{ text: '', options: ['a', 'b'], correct: 0 }, { text: 'x', options: ['a'], correct: 0 }, { text: 'x', options: ['a', ''], correct: 0 }, { text: 'x', options: ['a', 'b'], correct: '1' }])
    assert.equal((await call('POST', '/questions/import', 'tok2', { topic_id: t.id, questions: [bad] })).status, 400);
  const list = (await call('GET', `/teacher/topics/${t.id}/questions`, 'tok2')).body;
  assert.equal(list.length, 2);
  assert.equal(list[0].correct, 2);
  const topics = (await call('GET', '/teacher/topics', 'tok2')).body;
  assert.equal(topics.find((x) => x.id === t.id).questions, 2);
  assert.equal((await call('POST', '/teacher/questions/delete', 'tok2', { ids: [list[0].id] })).body.deleted, 1);
  assert.equal(r.prepare('SELECT COUNT(*) c FROM questions WHERE topic_id=?').get(t.id).c, 1);
});

test('admin rol beradi; ustoz bera olmaydi; o\'zini o\'zgartira olmaydi', async () => {
  const { call, r } = setup();
  r.exec(`INSERT INTO users (id,tg_id,name,role) VALUES (9,'900','Admin','admin')`);
  r.prepare(`INSERT INTO sessions VALUES (?,9,datetime('now','+1 day'))`).run(sha('tokA'));
  assert.equal((await call('POST', '/admin/role', 'tok2', { tg_id: '1', role: 'teacher' })).status, 403);
  assert.equal((await call('POST', '/admin/role', 'tokA', { tg_id: '1', role: 'teacher' })).body.role, 'teacher');
  assert.equal((await call('POST', '/admin/role', 'tokA', { tg_id: '1', role: 'boss' })).status, 400);
  assert.equal((await call('POST', '/admin/role', 'tokA', { tg_id: '900', role: 'student' })).status, 400);
  assert.equal((await call('POST', '/admin/role', 'tokA', { tg_id: '777', role: 'teacher' })).status, 404);
  assert.equal((await call('GET', '/teacher/overview', 'tok1')).status, 200); // endi ustoz
});

test('Pass Key: 75 dinor evaziga qulfni ochadi, bir marta to\'lanadi, mablag\' yetmasa rad', async () => {
  const { call, r } = setup();
  assert.equal((await call('GET', '/topics/2/questions', 'tok1')).status, 403);
  let res = await call('POST', '/topics/2/passkey', 'tok1');
  assert.equal(res.status, 400); assert.equal(res.body.error, 'insufficient_funds');
  assert.equal(r.prepare('SELECT COUNT(*) c FROM topic_unlocks').get().c, 0);
  assert.equal(r.prepare('SELECT dinor FROM users WHERE id=1').get().dinor, 0);
  r.exec('UPDATE users SET dinor = 100 WHERE id = 1');
  res = await call('POST', '/topics/2/passkey', 'tok1');
  assert.equal(res.status, 200); assert.equal(res.body.dinor, 25);
  assert.equal((await call('GET', '/topics/2/questions', 'tok1')).status, 200);
  assert.equal((await call('POST', '/topics/2/passkey', 'tok1')).status, 409); // qayta to'lamaydi
  assert.equal(r.prepare('SELECT dinor FROM users WHERE id=1').get().dinor, 25);
  assert.equal(r.prepare(`SELECT COUNT(*) c FROM wallet_tx WHERE reason='passkey'`).get().c, 1);
  const list = (await call('GET', '/subjects/uz/topics', 'tok1')).body;
  assert.deepEqual(list.map((t) => [t.unlocked, t.keyed]), [[true, false], [true, true]]);
  assert.equal((await call('POST', '/topics/1/passkey', 'tok1')).status, 409); // 1-mavzu doim ochiq
  assert.equal((await call('POST', '/topics/99/passkey', 'tok1')).status, 404);
});

test('o\'tkazma: komissiya, kod bo\'yicha qidirish, yetarli mablag\' va o\'ziga yuborish tekshiruvi', async () => {
  const { call, r } = setup();
  r.exec('UPDATE users SET dinor = 50 WHERE id = 1');
  const w1 = (await call('GET', '/wallet', 'tok1')).body, w2 = (await call('GET', '/wallet', 'tok2')).body;
  assert.match(w1.code, /^[A-Z2-9]{6}$/);
  assert.equal(w1.code, (await call('GET', '/wallet', 'tok1')).body.code); // kod o'zgarmaydi
  assert.notEqual(w1.code, w2.code);
  assert.equal((await call('POST', '/wallet/send', 'tok1', { to: w1.code, amount: 5 })).status, 400);
  assert.equal((await call('POST', '/wallet/send', 'tok1', { to: 'NOPE22', amount: 5 })).status, 404);
  for (const amount of [0, -3, 1.5, '5', 1001]) assert.equal((await call('POST', '/wallet/send', 'tok1', { to: w2.code, amount })).status, 400);
  const ok = await call('POST', '/wallet/send', 'tok1', { to: w2.code.toLowerCase(), amount: 20 });
  assert.equal(ok.status, 200); assert.equal(ok.body.dinor, 29);
  const bal = (id) => r.prepare('SELECT dinor FROM users WHERE id=?').get(id).dinor;
  assert.equal(bal(1), 29); assert.equal(bal(2), 20);
  const over = await call('POST', '/wallet/send', 'tok1', { to: w2.code, amount: 29 }); // 29 + komissiya 1 > 29
  assert.equal(over.status, 400); assert.equal(over.body.error, 'insufficient_funds');
  assert.equal(bal(1), 29); assert.equal(bal(2), 20);
  assert.equal((await call('POST', '/wallet/send', 'tok1', { to: w2.code, amount: 28 })).status, 200);
  assert.equal(bal(1), 0); assert.equal(bal(2), 48);
  assert.equal(r.prepare('SELECT SUM(dinor) s FROM users').get().s, 48 + 0 - 0); // 2 dinor komissiya yo'qoldi (50 -> 48)
  const hist = (await call('GET', '/wallet', 'tok2')).body.tx.map((x) => x.amount);
  assert.deepEqual(hist, [28, 20]);
});

test('reyting: topilgan dinor bo\'yicha, ustozlar chiqmaydi, ism qisqartiriladi, o\'rin teng ball uchun bir xil', async () => {
  const { call, r } = setup();
  r.exec(`INSERT INTO users (id,tg_id,name,role) VALUES (3,'3','Vali Karimov','student'),(4,'4','Gul','student');
          INSERT INTO sessions VALUES ('${sha('tok3')}',3,datetime('now','+1 day')),('${sha('tok4')}',4,datetime('now','+1 day'));
          INSERT INTO wallet_tx (user_id,amount,reason) VALUES (1,50,'test'),(1,-30,'passkey'),(3,50,'test'),(3,10,'xatolar'),(4,20,'test'),(2,999,'test'),(4,500,'recv:Ali A.');`);
  const lb = (await call('GET', '/leaderboard?period=all', 'tok4')).body;
  assert.deepEqual(lb.top.map((x) => [x.place, x.name, x.pts]), [[1, 'Vali K.', 60], [2, 'Ali', 50], [3, 'Gul', 20]]);
  assert.deepEqual(lb.me, { pts: 20, place: 3 });
  assert.equal(lb.top.find((x) => x.me).name, 'Gul');
  r.exec(`INSERT INTO wallet_tx (user_id,amount,reason) VALUES (4,40,'test')`);
  const tie = (await call('GET', '/leaderboard?period=all', 'tok4')).body;
  assert.deepEqual(tie.top.map((x) => x.place), [1, 1, 3]); // Vali 60, Gul 60, Ali 50
  r.exec(`UPDATE wallet_tx SET created_at = datetime('now','-30 days') WHERE user_id = 3`);
  const week = (await call('GET', '/leaderboard', 'tok1')).body;
  assert.equal(week.period, 'week');
  assert.ok(!week.top.some((x) => x.name === 'Vali K.'));
  assert.deepEqual(week.me, { pts: 50, place: 2 });
  const none = (await call('GET', '/leaderboard', 'tok2')).body; // ustoz reytingda yo'q
  assert.equal(none.me.place, null);
});

// ---- AI ustoz (Gemini) ----
function mockGemini(handler) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return orig(url, init);
    const body = JSON.parse(init.body);
    calls.push({ url: String(url), key: init.headers['x-goog-api-key'], body });
    return handler(String(url), body, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}
const okReply = (text) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });

test('AI ustoz: javob qaytadi, kontekstga mavzu va xatolar kiradi, shaxsiy ma\'lumot kirmaydi, kalit faqat serverda', async () => {
  const { call, env, r } = setup();
  env.GEMINI_API_KEY = 'SECRET-KEY';
  r.exec(`INSERT INTO mistakes (user_id,question_id,box,next_review,wrong_count) VALUES (1,1,0,datetime('now'),3)`);
  const g = mockGemini(() => okReply('Salom! Keling, birga o\'ylaymiz.'));
  try {
    const out = await call('POST', '/tutor', 'tok1', { topic_id: 1, message: '  Bu mavzuni tushunmadim  ', history: [
      { role: 'model', text: 'eski' }, { role: 'user', text: 'savol1' }, { role: 'user', text: 'savol2' }, { role: 'model', text: 'javob' }, { role: 'x', text: 'zararli' }] });
    assert.equal(out.status, 200);
    assert.equal(out.body.reply, 'Salom! Keling, birga o\'ylaymiz.');
    assert.equal(out.body.left, 19);
    assert.equal(g.calls[0].key, 'SECRET-KEY');
    const sent = JSON.stringify(g.calls[0].body);
    assert.ok(sent.includes('Mavzu: T1') && sent.includes('Savol 0'));
    assert.ok(!sent.includes('Ali') && !sent.includes('SECRET-KEY'));
    const roles = g.calls[0].body.contents.map((c) => c.role);
    assert.equal(roles[0], 'user'); assert.equal(roles.at(-1), 'user');
    for (let i = 1; i < roles.length; i++) assert.notEqual(roles[i], roles[i - 1]);
    assert.equal(g.calls[0].body.contents.at(-1).parts[0].text, 'Bu mavzuni tushunmadim');
    assert.ok(!sent.includes('zararli'));
    assert.deepEqual((await call('GET', '/tutor/left', 'tok1')).body, { left: 19, limit: 20, voice: false });
  } finally { g.restore(); }
});

test('AI ustoz: kunlik limit, xatoda limit qaytariladi, kalitsiz 503, bo\'sh xabar 400, tokensiz 401', async () => {
  const { call, env } = setup();
  assert.equal((await call('POST', '/tutor', null, { message: 'a' })).status, 401);
  assert.equal((await call('POST', '/tutor', 'tok1', { message: '   ' })).status, 400);
  const noKey = await call('POST', '/tutor', 'tok1', { message: 'salom' });
  assert.equal(noKey.status, 503);
  assert.equal((await call('GET', '/tutor/left', 'tok1')).body.left, 20); // band qilingan joy qaytarildi
  env.GEMINI_API_KEY = 'k'; env.TUTOR_DAILY_LIMIT = '2';
  let fail = true;
  const g = mockGemini(() => (fail ? new Response('boom', { status: 500 }) : okReply('ok')));
  try {
    assert.equal((await call('POST', '/tutor', 'tok1', { message: 'salom' })).status, 502);
    assert.equal((await call('GET', '/tutor/left', 'tok1')).body.left, 2);
    fail = false;
    assert.equal((await call('POST', '/tutor', 'tok1', { message: '1' })).body.left, 1);
    assert.equal((await call('POST', '/tutor', 'tok1', { message: '2' })).body.left, 0);
    const over = await call('POST', '/tutor', 'tok1', { message: '3' });
    assert.equal(over.status, 429); assert.equal(over.body.error, 'daily_limit');
    assert.equal(g.calls.length, 3); // limitdan keyin Gemini'ga murojaat yo'q
    assert.equal((await call('POST', '/tutor', 'tok2', { message: 'ustoz' })).status, 200); // boshqa foydalanuvchiga ta'sir qilmaydi
  } finally { g.restore(); }
});

test('AI ustoz: model topilmasa (404) zaxira modelga o\'tadi; yopiq mavzu kontekstga olinmaydi', async () => {
  const { call, env, r } = setup();
  env.GEMINI_API_KEY = 'k'; env.GEMINI_MODEL = 'yoq-model';
  const g = mockGemini((url) => (url.includes('/yoq-model:') ? new Response('nf', { status: 404 }) : okReply('zaxira')));
  try {
    const out = await call('POST', '/tutor', 'tok1', { message: 'salom' });
    assert.equal(out.status, 200); assert.equal(out.body.reply, 'zaxira');
    assert.ok(g.calls[0].url.includes('/yoq-model:') && !g.calls[1].url.includes('/yoq-model:'));
    const locked = await call('POST', '/tutor', 'tok1', { message: 'salom', topic_id: 2 });
    assert.equal(locked.status, 403); assert.equal(locked.body.error, 'locked');
    assert.equal(r.prepare("SELECT n FROM tutor_usage WHERE user_id=1").get().n, 1); // 403 limitni yemadi
  } finally { g.restore(); }
});

// ---- Ovoz (ElevenLabs) ----
function mockEleven(handler) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.elevenlabs.io/')) return orig(url, init);
    calls.push({ url: String(url), init });
    return handler(String(url), init, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = orig; } };
}
const rawCall = (env, path, token, body, type) => worker.fetch(new Request('https://x' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': type }, body }), env);

test('ovoz: kalitsiz 503, tokensiz 401, /tutor/left voice bayrog\'ini beradi', async () => {
  const { call, env } = setup();
  assert.equal((await rawCall(env, '/voice/tts', 'tok1', JSON.stringify({ text: 'a' }), 'application/json')).status, 503);
  assert.equal((await call('GET', '/tutor/left', 'tok1')).body.voice, false);
  env.ELEVENLABS_API_KEY = 'EL-KEY';
  assert.equal((await call('GET', '/tutor/left', 'tok1')).body.voice, true);
  const res = await worker.fetch(new Request('https://x/voice/tts', { method: 'POST', body: '{}' }), env);
  assert.equal(res.status, 401);
});

test('ovoz: nutq->matn (uzb), noto\'g\'ri tur/katta fayl rad, limit va xatoda qaytarish', async () => {
  const { env, r } = setup();
  env.ELEVENLABS_API_KEY = 'EL-KEY'; env.VOICE_DAILY_LIMIT = '2';
  let mode = 'ok';
  const g = mockEleven(() => (mode === 'ok' ? new Response(JSON.stringify({ text: ' Salom  ustoz ' }), { status: 200 }) : mode === 'empty' ? new Response(JSON.stringify({ text: '' }), { status: 200 }) : new Response('x', { status: 500 })));
  try {
    const audio = new Uint8Array([1, 2, 3, 4]);
    assert.equal((await rawCall(env, '/voice/stt', 'tok1', audio, 'text/plain')).status, 415);
    assert.equal((await rawCall(env, '/voice/stt', 'tok1', new Uint8Array(1_600_000), 'audio/webm')).status, 413);
    const ok = await rawCall(env, '/voice/stt', 'tok1', audio, 'audio/webm;codecs=opus');
    assert.equal(ok.status, 200); assert.deepEqual(await ok.json(), { text: 'Salom ustoz' });
    assert.equal(g.calls[0].init.headers['xi-api-key'], 'EL-KEY');
    assert.equal(g.calls[0].init.body.get('language_code'), 'uzb');
    mode = 'empty';
    assert.equal((await rawCall(env, '/voice/stt', 'tok1', audio, 'audio/webm')).status, 422);
    mode = 'fail';
    assert.equal((await rawCall(env, '/voice/stt', 'tok1', audio, 'audio/webm')).status, 502);
    assert.equal(r.prepare("SELECT n FROM voice_usage WHERE user_id=1 AND kind='stt'").get().n, 1); // faqat muvaffaqiyatli urinish hisoblandi
    mode = 'ok';
    assert.equal((await rawCall(env, '/voice/stt', 'tok1', audio, 'audio/webm')).status, 200);
    const over = await rawCall(env, '/voice/stt', 'tok1', audio, 'audio/webm');
    assert.equal(over.status, 429); assert.equal((await over.json()).error, 'daily_limit');
  } finally { g.restore(); }
});

test('ovoz: matn->nutq audio/mpeg qaytaradi, matn tozalanadi va qisqartiriladi, limit alohida', async () => {
  const { env } = setup();
  env.ELEVENLABS_API_KEY = 'EL-KEY'; env.VOICE_DAILY_LIMIT = '1'; env.ELEVENLABS_VOICE_ID = 'voice/../x';
  const g = mockEleven(() => new Response(new Uint8Array([7, 7, 7]), { status: 200 }));
  try {
    assert.equal((await rawCall(env, '/voice/tts', 'tok1', JSON.stringify({ text: '  ' }), 'application/json')).status, 400);
    const res = await rawCall(env, '/voice/tts', 'tok1', JSON.stringify({ text: '**Salom** ' + 'a'.repeat(900) }), 'application/json');
    assert.equal(res.status, 200); assert.equal(res.headers.get('Content-Type'), 'audio/mpeg');
    assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [7, 7, 7]);
    const sent = JSON.parse(g.calls[0].init.body);
    assert.ok(!sent.text.includes('*') && sent.text.length <= 700 && sent.model_id === 'eleven_v3');
    assert.ok(g.calls[0].url.includes('/text-to-speech/voicex?')); // voice id tozalangan
    assert.equal((await rawCall(env, '/voice/tts', 'tok1', JSON.stringify({ text: 'yana' }), 'application/json')).status, 429);
    assert.equal((await rawCall(env, '/voice/tts', 'tok2', JSON.stringify({ text: 'ustoz' }), 'application/json')).status, 200);
  } finally { g.restore(); }
});
