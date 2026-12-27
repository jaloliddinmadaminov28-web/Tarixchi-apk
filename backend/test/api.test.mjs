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
  const env = { DB, BOT_TOKEN: '123:TEST', ADMIN_TG_ID: '999', TG_LOGIN: '1', PBKDF2_ITER: '1000', ADMIN_PASSWORD: 'Sup3r-Secret', ADMIN_PANEL_PASSWORD: 'panel-pass' };
  const r = DB.raw;
  r.exec(`INSERT INTO subjects (slug,title) VALUES ('uz','Tarix');
          INSERT INTO topics (subject_id,title,sort) VALUES (1,'T1',1),(1,'T2',2);
          INSERT INTO users (id,tg_id,name,role) VALUES (1,'1','Ali','student'),(2,'2','Ustoz','teacher');`);
  for (const [uid, tok] of [[1, 'tok1'], [2, 'tok2']])
    r.prepare(`INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now','+1 day'))`).run(sha(tok), uid);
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
  r.prepare(`INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,3,datetime('now','+1 day'))`).run(sha('tok3'));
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
  r.prepare(`INSERT INTO sessions (token_hash,user_id,expires_at,admin_until) VALUES (?,9,datetime('now','+1 day'),?)`).run(sha('tokA'), Date.now() + 600000);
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
          INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ('${sha('tok3')}',3,datetime('now','+1 day')),('${sha('tok4')}',4,datetime('now','+1 day'));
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

// ---- AI ustoz (Workers AI) ----
function mockAI(env, handler) {
  const calls = [];
  env.AI = { run: async (model, input) => { calls.push({ model, input }); return handler(); } };
  return { calls };
}
const okReply = (text) => ({ choices: [{ message: { role: 'assistant', content: text } }] });

test('AI ustoz: javob qaytadi, kontekstga mavzu va xatolar kiradi, shaxsiy ma\'lumot kirmaydi, model server tomonda', async () => {
  const { call, env, r } = setup();
  r.exec(`INSERT INTO mistakes (user_id,question_id,box,next_review,wrong_count) VALUES (1,1,0,datetime('now'),3)`);
  const g = mockAI(env, () => okReply('Salom! Keling, birga o\'ylaymiz.'));
  {
    const out = await call('POST', '/tutor', 'tok1', { topic_id: 1, message: '  Bu mavzuni tushunmadim  ', history: [
      { role: 'model', text: 'eski' }, { role: 'user', text: 'savol1' }, { role: 'user', text: 'savol2' }, { role: 'model', text: 'javob' }, { role: 'x', text: 'zararli' }] });
    assert.equal(out.status, 200);
    assert.equal(out.body.reply, 'Salom! Keling, birga o\'ylaymiz.');
    assert.equal(out.body.left, 19);
    assert.equal(g.calls[0].model, '@cf/google/gemma-4-26b-a4b-it');
    const sent = JSON.stringify(g.calls[0].input);
    assert.ok(sent.includes('Mavzu: T1') && sent.includes('Savol 0'));
    assert.ok(!sent.includes('Ali'));
    const roles = g.calls[0].input.messages.map((c) => c.role);
    assert.equal(roles.shift(), 'system');
    assert.equal(roles[0], 'user'); assert.equal(roles.at(-1), 'user');
    for (let i = 1; i < roles.length; i++) assert.notEqual(roles[i], roles[i - 1]);
    assert.equal(g.calls[0].input.messages.at(-1).content, 'Bu mavzuni tushunmadim');
    assert.ok(!sent.includes('zararli'));
    assert.deepEqual((await call('GET', '/tutor/left', 'tok1')).body, { left: 19, limit: 20, voice: false });
  }
});

test('AI ustoz: kunlik limit, xatoda limit qaytariladi, AI ulanmagan bo\'lsa 503, bo\'sh xabar 400, tokensiz 401', async () => {
  const { call, env } = setup();
  assert.equal((await call('POST', '/tutor', null, { message: 'a' })).status, 401);
  assert.equal((await call('POST', '/tutor', 'tok1', { message: '   ' })).status, 400);
  const noKey = await call('POST', '/tutor', 'tok1', { message: 'salom' });
  assert.equal(noKey.status, 503);
  assert.equal((await call('GET', '/tutor/left', 'tok1')).body.left, 20); // band qilingan joy qaytarildi
  env.TUTOR_DAILY_LIMIT = '2';
  let fail = true;
  const g = mockAI(env, () => { if (fail) throw new Error('boom'); return okReply('ok'); });
  {
    assert.equal((await call('POST', '/tutor', 'tok1', { message: 'salom' })).status, 502);
    assert.equal((await call('GET', '/tutor/left', 'tok1')).body.left, 2);
    fail = false;
    assert.equal((await call('POST', '/tutor', 'tok1', { message: '1' })).body.left, 1);
    assert.equal((await call('POST', '/tutor', 'tok1', { message: '2' })).body.left, 0);
    const over = await call('POST', '/tutor', 'tok1', { message: '3' });
    assert.equal(over.status, 429); assert.equal(over.body.error, 'daily_limit');
    assert.equal(g.calls.length, 3); // limitdan keyin modelga murojaat yo'q
    assert.equal((await call('POST', '/tutor', 'tok2', { message: 'ustoz' })).status, 200); // boshqa foydalanuvchiga ta'sir qilmaydi
  }
});

test('AI ustoz: bo\'sh javob 502; yopiq mavzu kontekstga olinmaydi', async () => {
  const { call, env, r } = setup();
  let reply = '';
  mockAI(env, () => okReply(reply));
  assert.equal((await call('POST', '/tutor', 'tok1', { message: 'salom' })).status, 502);
  reply = 'ok';
  assert.equal((await call('POST', '/tutor', 'tok1', { message: 'salom' })).status, 200);
  const locked = await call('POST', '/tutor', 'tok1', { message: 'salom', topic_id: 2 });
  assert.equal(locked.status, 403); assert.equal(locked.body.error, 'locked');
  assert.equal(r.prepare("SELECT n FROM tutor_usage WHERE user_id=1").get().n, 1); // 403 limitni yemadi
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

// ---- Bellashuv (duel) ----
function duelSetup() {
  const s = setup();
  s.r.exec(`INSERT INTO users (id,tg_id,name,role,dinor,code) VALUES (3,'3','Vali Karimov','student',100,'VALI33'),(4,'4','Gul','student',100,'GUL444'),(5,'5','Sher','student',100,'SHER55');
            UPDATE users SET dinor = 100, code = 'ALI111' WHERE id = 1;
            INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ('${sha('tok3')}',3,datetime('now','+1 day')),('${sha('tok4')}',4,datetime('now','+1 day')),('${sha('tok5')}',5,datetime('now','+1 day'));`);
  const bal = (id) => s.r.prepare('SELECT dinor FROM users WHERE id=?').get(id).dinor;
  const corrOf = (duelId) => { const ids = JSON.parse(s.r.prepare('SELECT qids FROM duels WHERE id=?').get(duelId).qids); return Object.fromEntries(ids.map((q) => [q, s.r.prepare('SELECT correct FROM questions WHERE id=?').get(q).correct])); };
  // o'yin: n ta to'g'ri javob beradi
  const play = async (tok, duelId, nCorrect) => {
    const qs = await s.call('GET', `/duels/${duelId}/questions`, tok);
    if (qs.status !== 200) return qs;
    const c = corrOf(duelId);
    return s.call('POST', `/duels/${duelId}/submit`, tok, { answers: qs.body.map((q, i) => ({ qid: q.id, choice: i < nCorrect ? c[q.id] : (c[q.id] + 1) % q.options.length })) });
  };
  return { ...s, bal, corrOf, play };
}

test('bellashuv: tekin duel — savollarda to\'g\'ri javob yo\'q, g\'olib ball bo\'yicha, raqib natijasi tugamaguncha yashirin, dinor o\'zgarmaydi', async () => {
  const { call, play, bal } = duelSetup();
  const c = await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 0 });
  assert.equal(c.status, 200);
  const id = c.body.id;
  const qs = await call('GET', `/duels/${id}/questions`, 'tok1');
  assert.equal(qs.body.length, 4); assert.ok(!JSON.stringify(qs.body).includes('correct'));
  assert.equal((await play('tok1', id, 4)).body.score, 4);
  assert.equal((await call('GET', `/duels/${id}`, 'tok1')).body.status, 'open');
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok3')).status, 200);
  let v = (await call('GET', `/duels/${id}`, 'tok1')).body;
  assert.equal(v.status, 'active'); assert.equal(v.theirs.done, false); assert.equal(v.opponent, 'Vali K.');
  const last = await play('tok3', id, 1);
  assert.equal(last.body.score, 1); assert.equal(last.body.duel.result, 'lose');
  v = (await call('GET', `/duels/${id}`, 'tok1')).body;
  assert.equal(v.result, 'win'); assert.equal(v.theirs.score, 1); assert.equal(v.mine.score, 4);
  assert.equal(bal(1), 100); assert.equal(bal(3), 100);
});

test('bellashuv: stavka bilan — escrow, g\'olib 2x-1 oladi, pul saqlanadi (faqat komissiya yo\'qoladi), durangda qaytadi', async () => {
  const { call, play, bal, r } = duelSetup();
  const id = (await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 25 })).body.id;
  assert.equal(bal(1), 75);
  await call('POST', `/duels/${id}/join`, 'tok3'); assert.equal(bal(3), 75);
  await play('tok1', id, 2); await play('tok3', id, 3);
  assert.equal(bal(3), 75 + 49); assert.equal(bal(1), 75);
  assert.equal(200 - (bal(1) + bal(3)), 1);
  const txs = r.prepare("SELECT reason, amount FROM wallet_tx WHERE reason LIKE 'duel:%' ORDER BY id").all().map((x) => `${x.reason}:${x.amount}`);
  assert.deepEqual(txs, ['duel:stake:-25', 'duel:stake:-25', 'duel:win:49']);
  // dinor reytingga ta'sir qilmaydi
  assert.equal((await call('GET', '/leaderboard?period=all', 'tok3')).body.me.pts, 0);
  // durang: vaqt ham teng bo'lsa stavkalar qaytadi
  const realNow = Date.now; Date.now = () => 1_800_000_000_000;
  try {
    const d2 = (await call('POST', '/duels', 'tok4', { topic_id: 1, stake: 10 })).body.id;
    await call('POST', `/duels/${d2}/join`, 'tok5');
    await play('tok4', d2, 2); const fin = await play('tok5', d2, 2);
    assert.equal(fin.body.duel.result, 'draw');
    assert.equal(bal(4), 100); assert.equal(bal(5), 100);
  } finally { Date.now = realNow; }
});

test('bellashuv: mablag\' yetmasa, ikki marta qo\'shilish, o\'z duelini olish, taklif, to\'liq bo\'lmagan holatlar', async () => {
  const { call, play, bal, r } = duelSetup();
  r.exec('UPDATE users SET dinor = 5 WHERE id = 4');
  assert.equal((await call('POST', '/duels', 'tok4', { topic_id: 1, stake: 10 })).body.error, 'insufficient_funds');
  assert.equal(r.prepare('SELECT COUNT(*) n FROM duels').get().n, 0); assert.equal(bal(4), 5);
  assert.equal((await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 7 })).status, 400);
  assert.equal((await call('POST', '/duels', 'tok1', { topic_id: 2, stake: 0 })).status, 403); // yopiq mavzu
  assert.equal((await call('POST', '/duels', 'tok2', { topic_id: 1 })).status, 403); // ustoz
  assert.equal((await call('POST', '/duels', null, { topic_id: 1 })).status, 401);
  const id = (await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 10, to: 'vali33' })).body.id;
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok1')).body.error, 'cannot_send_to_self');
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok5')).body.error, 'not_invited');
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok4')).body.error, 'not_invited'); // 4-foydalanuvchi ham taklif qilinmagan
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok3')).status, 200);
  assert.equal((await call('POST', `/duels/${id}/join`, 'tok3')).status, 200); // takroriy bosish: xato emas, qayta yechilmaydi
  assert.equal(bal(3), 90); // ikki marta yechilmadi
  assert.equal((await call('GET', `/duels/${id}`, 'tok5')).status, 404); // begona ko'ra olmaydi
  assert.equal((await call('POST', `/duels/${id}/submit`, 'tok1', { answers: [{ qid: 1, choice: 0 }] })).status, 409); // savol olinmagan
  assert.equal((await play('tok1', id, 4)).status, 200);
  assert.equal((await play('tok1', id, 4)).status, 409); // ikkinchi marta o'ynab bo'lmaydi
  assert.equal((await call('GET', `/duels/${id}/questions`, 'tok1')).status, 409);
  // qo'shilishga mablag' yetmaydi
  const id2 = (await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 50 })).body.id;
  assert.equal((await call('POST', `/duels/${id2}/join`, 'tok4')).body.error, 'insufficient_funds');
  assert.equal(r.prepare('SELECT status FROM duels WHERE id=?').get(id2).status, 'open'); assert.equal(bal(4), 5);
  // 3 tadan ortiq ochiq duel yaratib bo'lmaydi
  await call('POST', '/duels', 'tok1', { topic_id: 1 }); await call('POST', '/duels', 'tok1', { topic_id: 1 });
  assert.equal((await call('POST', '/duels', 'tok1', { topic_id: 1 })).body.error, 'too_many_open');
});

test('bellashuv: ro\'yxat va muddat — ochiq chaqiriqlar, 24 soatdan keyin bekor/stavka qaytishi, o\'ynamagan texnik mag\'lub', async () => {
  const { call, play, bal, r } = duelSetup();
  const a = (await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 10 })).body.id;
  const b = (await call('POST', '/duels', 'tok3', { topic_id: 1, stake: 0, to: 'GUL444' })).body.id;
  const l1 = (await call('GET', '/duels', 'tok4')).body;
  assert.deepEqual(l1.open.map((x) => [x.id, x.creator, x.stake]).sort(), [[a, 'Ali', 10], [b, 'Vali K.', 0]].sort());
  const l5 = (await call('GET', '/duels', 'tok5')).body;
  assert.deepEqual(l5.open.map((x) => x.id), [a]); // b faqat Gul uchun
  assert.deepEqual((await call('GET', '/duels', 'tok1')).body.open, []); // o'z duellari va boshqaga taklif qilinganlari ko'rinmaydi
  // muddat: 24 soatdan oshgan ochiq duel bekor bo'ladi, stavka qaytadi
  r.exec(`UPDATE duels SET created_ms = created_ms - 90000000 WHERE id = ${a}`);
  assert.equal(bal(1), 90);
  const after = (await call('GET', '/duels', 'tok1')).body;
  assert.equal(after.mine.find((x) => x.id === a).result, 'expired'); assert.equal(bal(1), 100);
  assert.deepEqual((await call('GET', '/duels', 'tok5')).body.open.map((x) => x.id), []);
  assert.equal((await call('POST', `/duels/${a}/join`, 'tok5')).status, 409);
  // faol duelda faqat bittasi o'ynagan: 24 soatdan keyin o'ynagan g'olib, o'ynamagan stavkasini yo'qotadi
  const c = (await call('POST', '/duels', 'tok4', { topic_id: 1, stake: 25 })).body.id;
  await call('POST', `/duels/${c}/join`, 'tok5'); await play('tok4', c, 1);
  r.exec(`UPDATE duels SET joined_ms = joined_ms - 90000000 WHERE id = ${c}`);
  const res = (await call('GET', '/duels', 'tok5')).body.mine.find((x) => x.id === c);
  assert.equal(res.result, 'lose'); assert.equal(bal(5), 75); assert.equal(bal(4), 75 + 49);
  // ikkalasi ham o'ynamasa — qaytariladi
  const d = (await call('POST', '/duels', 'tok3', { topic_id: 1, stake: 10 })).body.id;
  await call('POST', `/duels/${d}/join`, 'tok1');
  r.exec(`UPDATE duels SET joined_ms = joined_ms - 90000000 WHERE id = ${d}`);
  const bothNo = (await call('GET', '/duels', 'tok1')).body.mine.find((x) => x.id === d);
  assert.equal(bothNo.result, 'draw'); assert.equal(bal(1), 100); assert.equal(bal(3), 100 - 0 + 0);
});

test('bellashuv: bir vaqtda ikki kishi qo\'shilsa — faqat bittasi, pul ikki marta yechilmaydi', async () => {
  const { call, bal } = duelSetup();
  const id = (await call('POST', '/duels', 'tok1', { topic_id: 1, stake: 10 })).body.id;
  const res = await Promise.all([call('POST', `/duels/${id}/join`, 'tok3'), call('POST', `/duels/${id}/join`, 'tok4')]);
  assert.deepEqual(res.map((x) => x.status).sort(), [200, 409]);
  assert.equal(bal(3) + bal(4), 190); assert.equal(bal(1), 90);
});

test('parol bilan kirish: admin bootstrap, yaratish, bloklash, parol almashtirish', async () => {
  const { env, call } = setup();
  const noTg = { ...env, TG_LOGIN: undefined };
  const d = { id: 5, first_name: 'X', auth_date: Math.floor(Date.now() / 1000) };
  const res = await worker.fetch(new Request('https://x/auth/telegram', { method: 'POST', body: JSON.stringify({ ...d, hash: 'a' }) }), noTg);
  assert.equal(res.status, 403); // Telegram orqali o'z-o'zini ro'yxatdan o'tkazish o'chiq

  assert.equal((await call('POST', '/auth/login', null, { username: 'admin', password: 'yolgon' })).status, 400);
  const a = await call('POST', '/auth/login', null, { username: 'Admin', password: 'Sup3r-Secret' });
  assert.equal(a.status, 200);
  assert.equal(a.body.user.role, 'admin');
  const tokA = a.body.token;
  assert.equal((await call('GET', '/admin/users', tokA)).body.error, 'locked'); // alohida parolsiz ochilmaydi
  assert.equal((await call('POST', '/admin/unlock', tokA, { password: 'xato' })).status, 400);
  assert.equal((await call('POST', '/admin/unlock', tokA, { password: 'panel-pass' })).status, 200);

  // admin bo'lmaganlar yarata olmaydi
  assert.equal((await call('POST', '/admin/users', 'tok2', { name: 'Zzz' })).status, 403);
  assert.equal((await call('GET', '/admin/users', 'tok1')).status, 403);

  const c = await call('POST', '/admin/users', tokA, { name: "Vali Karimov", role: 'student', grade: 7 });
  assert.equal(c.status, 200);
  assert.equal(c.body.username, 'vali.karimov');
  assert.match(c.body.password, /^[a-z2-9]{8}$/);
  const lg = await call('POST', '/auth/login', null, { username: 'vali.karimov', password: c.body.password });
  assert.equal(lg.status, 200);
  assert.equal(lg.body.user.role, 'student');
  assert.equal((await call('GET', '/me', lg.body.token)).body.username, 'vali.karimov');

  // takroriy username
  assert.equal((await call('POST', '/admin/users', tokA, { name: 'Boshqa', username: 'vali.karimov' })).status, 409);
  assert.equal((await call('POST', '/admin/users', tokA, { name: 'Boshqa', username: 'a b' })).status, 400);
  // ism bir xil bo'lsa username raqam bilan farqlanadi
  const c2 = await call('POST', '/admin/users', tokA, { name: 'Vali Karimov' });
  assert.notEqual(c2.body.username, 'vali.karimov');
  assert.match(c2.body.username, /^vali\.karimov\d+/);

  // ommaviy
  const b = await call('POST', '/admin/users/bulk', tokA, { names: ['Gulnora A', 'Gulnora A', "Oʻtkir B"], grade: 8 });
  assert.equal(b.body.length, 2);
  assert.equal((await call('POST', '/admin/users/bulk', tokA, { names: Array.from({ length: 21 }, (_, i) => 'N' + i) })).status, 400);

  // o'z parolini almashtirish
  assert.equal((await call('POST', '/me/password', lg.body.token, { old: 'x', next: 'yangi-parol' })).body.error, 'wrong_password');
  assert.equal((await call('POST', '/me/password', lg.body.token, { old: c.body.password, next: '123' })).body.error, 'weak_password');
  assert.equal((await call('POST', '/me/password', lg.body.token, { old: c.body.password, next: 'yangi-parol' })).status, 200);
  assert.equal((await call('POST', '/auth/login', null, { username: 'vali.karimov', password: c.body.password })).status, 400);
  assert.equal((await call('POST', '/auth/login', null, { username: 'vali.karimov', password: 'yangi-parol' })).status, 200);

  const lo = await call('POST', '/auth/login', null, { username: 'vali.karimov', password: 'yangi-parol' });
  assert.equal((await call('POST', '/auth/logout', lo.body.token)).status, 200);
  assert.equal((await call('GET', '/me', lo.body.token)).status, 401);

  // admin parolni tiklaydi: eski sessiyalar o'chadi
  const rp = await call('POST', `/admin/users/${c.body.id}/password`, tokA, {});
  assert.match(rp.body.password, /^[a-z2-9]{8}$/);
  assert.equal((await call('GET', '/me', lg.body.token)).status, 401);
  assert.equal((await call('POST', '/auth/login', null, { username: 'vali.karimov', password: rp.body.password })).status, 200);

  // bloklash
  const off = await call('POST', `/admin/users/${c.body.id}`, tokA, { active: false });
  assert.equal(off.body.active, 0);
  const bl = await call('POST', '/auth/login', null, { username: 'vali.karimov', password: rp.body.password });
  assert.equal(bl.body.error, 'disabled');
  await call('POST', `/admin/users/${c.body.id}`, tokA, { active: true, role: 'teacher' });
  assert.equal((await call('POST', '/auth/login', null, { username: 'vali.karimov', password: rp.body.password })).body.user.role, 'teacher');
  // o'zini bloklay olmaydi
  assert.equal((await call('POST', `/admin/users/${a.body.user.id}`, tokA, { active: false })).status, 400);

  // bootstrap: admin bor bo'lgach ADMIN_PASSWORD endi ishlamaydi, DB paroli hal qiladi
  await call('POST', `/admin/users/${a.body.user.id}/password`, tokA, { password: 'yangi-admin-1' });
  assert.equal((await call('POST', '/auth/login', null, { username: 'admin', password: 'Sup3r-Secret' })).status, 400);
  assert.equal((await call('POST', '/auth/login', null, { username: 'admin', password: 'yangi-admin-1' })).status, 200);

  const tokA2 = (await call('POST', '/auth/login', null, { username: 'admin', password: 'yangi-admin-1' })).body.token;
  await call('POST', '/admin/unlock', tokA2, { password: 'panel-pass' });
  const list = await call('GET', '/admin/users', tokA2);
  assert.ok(list.body.length >= 6);
  assert.equal(JSON.stringify(list.body).includes('pass_hash'), false);
});

test('parol bilan kirish: ketma-ket xato urinishlar bloklanadi', async () => {
  const { call } = setup();
  for (let i = 0; i < 8; i++) assert.equal((await call('POST', '/auth/login', null, { username: 'ali', password: 'x' + i })).status, 400);
  const r = await call('POST', '/auth/login', null, { username: 'ali', password: 'yana' });
  assert.equal(r.status, 429);
});

test('admin paneli: alohida parol, qulflash, bloklash', async () => {
  const { env, call } = setup();
  const a = (await call('POST', '/auth/login', null, { username: 'admin', password: 'Sup3r-Secret' })).body.token;
  assert.equal((await call('GET', '/admin/status', a)).body.unlocked, false);
  assert.equal((await call('GET', '/admin/subjects', a)).status, 403);
  assert.equal((await call('POST', '/admin/unlock', 'tok1', { password: 'panel-pass' })).status, 403); // admin emas
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/admin/unlock', a, { password: 'x' + i })).status, 400);
  assert.equal((await call('POST', '/admin/unlock', a, { password: 'panel-pass' })).status, 429); // 5 xatodan keyin qulf
  const noCfg = await worker.fetch(new Request('https://x/admin/unlock', { method: 'POST', headers: { Authorization: 'Bearer ' + a }, body: JSON.stringify({ password: 'panel-pass' }) }), { ...env, ADMIN_PANEL_PASSWORD: undefined });
  assert.equal(noCfg.status, 403);
});

test('admin fan qo\'shadi va sertifikat imtihoni ishlaydi', async () => {
  const { call, r } = setup();
  const a = (await call('POST', '/auth/login', null, { username: 'admin', password: 'Sup3r-Secret' })).body.token;
  await call('POST', '/admin/unlock', a, { password: 'panel-pass' });
  const s1 = await call('POST', '/admin/subjects', a, { title: "Ona tili va adabiyot", icon: '📖' });
  assert.equal(s1.body.slug, 'ona-tili-va-adabiyot');
  const s2 = await call('POST', '/admin/subjects', a, { title: "Ona tili va adabiyot" });
  assert.equal(s2.body.slug, 'ona-tili-va-adabiyot-2');
  assert.equal((await call('POST', '/admin/subjects', a, { title: 'x' })).status, 400);
  assert.ok((await call('GET', '/subjects', 'tok1')).body.some((s) => s.slug === 'ona-tili-va-adabiyot' && s.icon === '📖'));
  // mavzu va savollar (seed: 'uz' fani, 2 mavzu, 5 savol)
  assert.equal((await call('GET', '/cert/subjects', 'tok1')).body.length, 0); // hali sertifikat bo'limiga qo'shilmagan
  assert.equal((await call('POST', '/cert/start', 'tok1', { slug: 'uz', count: 10 })).status, 404);
  assert.equal((await call('POST', '/admin/subjects/1', a, { cert: true })).body.cert, 1);
  const list = await call('GET', '/cert/subjects', 'tok1');
  assert.equal(list.body[0].questions, 5);
  assert.equal(list.body[0].best, null);
  assert.equal((await call('POST', '/cert/start', 'tok1', { slug: 'uz', count: 3 })).status, 400);
  const st = await call('POST', '/cert/start', 'tok1', { slug: 'uz', count: 20 });
  assert.equal(st.status, 200);
  assert.equal(st.body.total, 5);
  assert.equal(JSON.stringify(st.body).includes('correct'), false); // to'g'ri javob yashirin
  const ans = st.body.questions.map((q) => ({ qid: q.id, choice: r.prepare('SELECT correct FROM questions WHERE id=?').get(q.id).correct }));
  ans.pop(); // bittasini javobsiz qoldiramiz
  const done = await call('POST', `/cert/${st.body.id}/submit`, 'tok1', { answers: ans });
  assert.equal(done.body.score, 4);
  assert.equal(done.body.total, 5);
  assert.equal(done.body.pct, 80);
  assert.equal(done.body.review.filter((x) => !x.ok).length, 1);
  assert.equal(r.prepare('SELECT COUNT(*) c FROM mistakes WHERE user_id=1').get().c, 1); // javobsiz savol xatolar daftariga tushadi
  assert.equal((await call('POST', `/cert/${st.body.id}/submit`, 'tok1', { answers: ans })).status, 409); // qayta topshirib bo'lmaydi
  assert.equal((await call('POST', `/cert/${st.body.id}/submit`, 'tok2', { answers: ans })).status, 404); // boshqa foydalanuvchi
  assert.equal((await call('GET', '/cert/subjects', 'tok1')).body[0].best, 80);
  assert.equal((await call('GET', '/cert/history', 'tok1')).body.length, 1);
});

test('mavzu muqovasi/daqiqa, videodarslar, tarix va Universitet yo\'nalishi', async () => {
  const { env, call, r } = setup();
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const tid = r.prepare('SELECT id FROM topics LIMIT 1').get().id;
  // faqat ustoz o'zgartira oladi
  assert.equal((await call('POST', `/teacher/topics/${tid}`, 'tok1', { minutes: 40 })).status, 403);
  assert.equal((await call('POST', `/teacher/topics/${tid}`, 'tok2', { minutes: 0 })).status, 400);
  assert.equal((await call('POST', `/teacher/topics/${tid}`, 'tok2', { image: 'data:text/html;base64,AAAA' })).status, 400);
  assert.equal((await call('POST', `/teacher/topics/${tid}`, 'tok2', { minutes: 40, image: PNG, title: 'Yangi nom' })).status, 200);
  const tl = await call('GET', '/subjects/uz/topics', 'tok1');
  const t0 = tl.body[0];
  assert.equal(t0.minutes, 40);
  assert.equal(t0.title, 'Yangi nom');
  assert.ok(t0.cover > 0);
  assert.equal(JSON.stringify(tl.body).includes('base64'), false); // ro'yxatda rasm yuborilmaydi
  const cov = await worker.fetch(new Request(`https://x/topics/${tid}/cover`), env);
  assert.equal(cov.status, 200);
  assert.equal(cov.headers.get('Content-Type'), 'image/png');
  assert.equal((await cov.arrayBuffer()).byteLength > 20, true);
  assert.equal((await worker.fetch(new Request('https://x/topics/9999/cover'), env)).status, 404);
  const qm = await call('GET', `/topics/${tid}/questions?meta=1`, 'tok1');
  assert.equal(qm.body.minutes, 40);
  assert.ok(Array.isArray(qm.body.questions));

  // videolar
  assert.equal((await call('POST', '/teacher/videos', 'tok1', { subject_slug: 'uz', title: 'x', url: 'https://youtu.be/dQw4w9WgXcQ' })).status, 403);
  assert.equal((await call('POST', '/teacher/videos', 'tok2', { subject_slug: 'uz', title: 'x', url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('POST', '/teacher/videos', 'tok2', { subject_slug: 'uz', title: 'x', url: 'http://a.uz/v' })).status, 400);
  const v1 = await call('POST', '/teacher/videos', 'tok2', { subject_slug: 'uz', title: 'Amir Temur', url: 'https://youtu.be/dQw4w9WgXcQ' });
  assert.equal(v1.body.embed, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  const v2 = await call('POST', '/teacher/videos', 'tok2', { subject_slug: 'uz', title: 'Boshqa', url: 'https://example.com/lesson.mp4' });
  assert.equal(v2.body.embed, null);
  let vs = await call('GET', '/subjects/uz/videos', 'tok1');
  assert.equal(vs.body.length, 2);
  assert.equal(vs.body[0].seen, false);
  assert.equal((await call('POST', `/videos/${v1.body.id}/seen`, 'tok1')).status, 200);
  assert.equal((await call('POST', `/videos/${v1.body.id}/seen`, 'tok1')).status, 200); // takror xavfsiz
  vs = await call('GET', '/subjects/uz/videos', 'tok1');
  assert.equal(vs.body[0].seen, true);
  assert.equal((await call('GET', '/subjects/uz/videos', 'tok2')).body[0].seen, false); // boshqa foydalanuvchiniki emas
  assert.equal((await call('POST', `/teacher/videos/${v2.body.id}/delete`, 'tok2')).status, 200);
  assert.equal((await call('GET', '/subjects/uz/videos', 'tok1')).body.length, 1);

  // tarix
  const qs = (await call('GET', `/topics/${tid}/questions`, 'tok1')).body;
  await call('POST', `/topics/${tid}/submit`, 'tok1', { answers: qs.map((q) => ({ qid: q.id, choice: 2 })) });
  const hist = await call('GET', '/subjects/uz/history', 'tok1');
  assert.equal(hist.body.attempts.length, 1);
  assert.equal(hist.body.attempts[0].topic, 'Yangi nom');
  assert.ok(hist.body.mistakes.total >= 1);
  assert.equal((await call('GET', '/subjects/yoq/history', 'tok1')).status, 404);

  // Universitet yo'nalishi sertifikatdan alohida
  const a = (await call('POST', '/auth/login', null, { username: 'admin', password: 'Sup3r-Secret' })).body.token;
  await call('POST', '/admin/unlock', a, { password: 'panel-pass' });
  assert.equal((await call('POST', '/admin/subjects/1', a, { uni: true })).body.uni, 1);
  assert.equal((await call('GET', '/cert/subjects', 'tok1')).body.length, 0);
  assert.equal((await call('GET', '/cert/subjects?track=uni', 'tok1')).body.length, 1);
  assert.equal((await call('POST', '/cert/start', 'tok1', { slug: 'uz', count: 10 })).status, 404);
  const ex = await call('POST', '/cert/start', 'tok1', { slug: 'uz', count: 10, track: 'uni' });
  assert.equal(ex.status, 200);
  await call('POST', `/cert/${ex.body.id}/submit`, 'tok1', { answers: [] });
  assert.equal((await call('GET', '/cert/history?track=uni', 'tok1')).body.length, 1);
  assert.equal((await call('GET', '/cert/history', 'tok1')).body.length, 0);
  assert.equal((await call('GET', '/subjects', 'tok1')).body[0].uni, 1);
});

test('qo\'shimcha topshiriqlar: moslashtirish, krossvord, Eyler-Venn — javoblar serverda tekshiriladi', async () => {
  const { call, r } = setup();
  const tid = r.prepare('SELECT id FROM topics LIMIT 1').get().id;
  const tasks = [
    { type: 'match', name: 'Shaxslar', data: { pairs: [['Temur', 'Sohibqiron'], ['Navoiy', 'Shoir'], ['Ulugbek', 'Astronom']] } },
    { type: 'cw', name: 'Krossvord', data: { words: [{ n: 1, a: 'DARGOH', r: 0, c: 0, d: 'A' }, { n: 2, a: 'DEVON', r: 0, c: 0, d: 'D' }], clues: ['Saroy', 'Idora'] } },
    { type: 'venn', name: 'Diagramma', minutes: 5, data: { sets: ['Sut emizuvchi', 'Uchuvchi'], items: [['Sher', [0]], ['Qaldirgoch', [1]], ['Ko\'rshapalak', [0, 1]], ['Baliq', []]] } },
  ];
  assert.equal((await call('POST', `/teacher/topics/${tid}/tasks`, 'tok1', { tasks })).status, 403);
  assert.equal((await call('POST', `/teacher/topics/${tid}/tasks`, 'tok2', { tasks: [{ type: 'cw', data: { words: [{ n: 1, a: 'AB', r: 0, c: 0, d: 'A' }, { n: 2, a: 'CD', r: 0, c: 0, d: 'D' }] } }] })).status, 400); // kesishma mos emas
  assert.equal((await call('POST', `/teacher/topics/${tid}/tasks`, 'tok2', { tasks })).body.added, 3);
  assert.equal((await call('POST', `/teacher/topics/${tid}/tasks`, 'tok2', { tasks: [tasks[0]] })).body.added, 1); // qayta yuklash almashtiradi
  const list = await call('GET', `/topics/${tid}/tasks`, 'tok1');
  assert.equal(list.body.tasks.length, 3); assert.equal(list.body.topic.subject_slug, 'uz');
  assert.equal((await call('GET', '/subjects/uz/topics', 'tok1')).body[0].extras, 3);
  const id = (type) => list.body.tasks.find((x) => x.type === type).id;
  // ochiq ma'lumotda javoblar yo'q
  const m = await call('GET', `/tasks/${id('match')}`, 'tok1');
  assert.deepEqual([...m.body.lefts].sort(), ['Navoiy', 'Temur', 'Ulugbek']);
  const cw = await call('GET', `/tasks/${id('cw')}`, 'tok1');
  assert.equal(JSON.stringify(cw.body).includes('DARGOH'), false);
  assert.equal(cw.body.words[0].len, 6);
  const ev = await call('GET', `/tasks/${id('venn')}`, 'tok1');
  assert.equal(ev.body.items.length, 4);
  // baholash
  const sm = await call('POST', `/tasks/${id('match')}/submit`, 'tok1', { answers: [{ left: 'Temur', right: 'Sohibqiron' }, { left: 'Navoiy', right: 'Astronom' }] });
  assert.equal(sm.body.score, 1); assert.equal(sm.body.total, 3);
  const sc = await call('POST', `/tasks/${id('cw')}/submit`, 'tok1', { answers: { '1A': 'dargoh', '2D': 'xxxxx' } });
  assert.equal(sc.body.score, 1);
  const sv = await call('POST', `/tasks/${id('venn')}/submit`, 'tok1', { answers: [{ text: 'Sher', region: 1 }, { text: 'Qaldirgoch', region: 2 }, { text: "Ko'rshapalak", region: 3 }, { text: 'Baliq', region: 0 }] });
  assert.equal(sv.body.score, 4); assert.equal(sv.body.pct, 100);
  // eng yaxshi natija saqlanadi
  await call('POST', `/tasks/${id('venn')}/submit`, 'tok1', { answers: [] });
  assert.equal((await call('GET', `/topics/${tid}/tasks`, 'tok1')).body.tasks.find((x) => x.type === 'venn').best, 100);
  // qulflangan mavzu topshiriqlari berilmaydi
  const t2 = r.prepare('SELECT id FROM topics WHERE id != ? LIMIT 1').get(tid).id;
  assert.equal((await call('GET', `/topics/${t2}/tasks`, 'tok1')).status, 403);
});

test('alohida bo\'limlar: Universitet va Sertifikat fanlari asosiy ro\'yxatda ko\'rinmaydi', async () => {
  const { call } = setup();
  await call('POST', '/auth/login', null, { username: 'admin', password: 'Sup3r-Secret' }).then(async (l) => {
    const t = l.body.token; await call('POST', '/admin/unlock', t, { password: 'panel-pass' });
    const u = await call('POST', '/admin/subjects', t, { title: 'Fizika (DTM)', icon: '⚛️', section: 'uni' });
    assert.equal(u.body.uni, 1); assert.equal(u.body.section, 'uni');
    await call('POST', '/admin/subjects', t, { title: 'Matematika', icon: '📐', section: 'cert' });
    const main = await call('GET', '/subjects', t); assert.equal(main.body.some((s) => s.section !== 'main'), false);
    assert.equal((await call('GET', '/subjects?section=uni', t)).body.length, 1);
    assert.equal((await call('GET', '/subjects?section=cert', t)).body[0].cert, 1);
    assert.equal((await call('GET', '/subjects?section=all', t)).body.length >= 3, true);
    assert.equal((await call('GET', '/cert/subjects?track=uni', t)).body.length, 1);
  });
});

test('konspekt: faqat ustoz yozadi, AI kontekstiga mavzu bilan ham, mavzusiz ham kiradi', async () => {
  const { call, env } = setup();
  const notes = 'Amir Temur 1336-yil 9-aprelda tug\'ilgan.';
  assert.equal((await call('POST', '/teacher/topics/1', 'tok1', { notes })).status, 403);
  assert.equal((await call('POST', '/teacher/topics/1', 'tok2', { notes: 'x'.repeat(6001) })).status, 400);
  assert.equal((await call('POST', '/teacher/topics/1', 'tok2', { notes })).status, 200);
  assert.equal((await call('GET', '/teacher/topics/1/notes', 'tok2')).body.notes, notes);
  const g = mockAI(env, () => okReply('ok'));
  const sys = () => g.calls.at(-1).input.messages[0].content;
  await call('POST', '/tutor', 'tok1', { message: 'salom', topic_id: 1 });
  assert.ok(sys().includes('1336-yil 9-aprelda'));
  await call('POST', '/tutor', 'tok1', { message: 'Amir Temur qachon tug\'ilgan' });
  assert.ok(sys().includes('1336-yil 9-aprelda'));
  await call('POST', '/tutor', 'tok1', { message: 'fotosintez nima' });
  assert.ok(!sys().includes('1336-yil 9-aprelda'));
});

function fakeR2() {
  const m = new Map();
  return { m, put: async (k, body) => { const b = new Uint8Array(await new Response(body).arrayBuffer()); m.set(k, b); return { size: b.length }; },
    get: async (k, o) => { const b = m.get(k); if (!b) return null; const r = o && o.range; return { body: r ? b.slice(r.offset, r.offset + r.length) : b }; },
    delete: async (k) => { m.delete(k); } };
}

test('kutubxona: o\'quvchi faqat o\'qiydi; ustoz javon, kitob, audio yuklaydi; chipta bilan Range ishlaydi', async () => {
  const { call, env, r } = setup();
  assert.equal((await call('POST', '/library/shelves', 'tok1', { section: 'audio', title: 'Qissa' })).status, 403);
  const shelf = (await call('POST', '/library/shelves', 'tok2', { section: 'audio', title: 'Qissa' })).body.id;
  const grade = (await call('POST', '/library/shelves', 'tok2', { section: 'textbook', grade: 7 })).body.id;
  assert.equal(r.prepare('SELECT title FROM shelves WHERE id=?').get(grade).title, '7-sinf');
  const book = (await call('POST', '/library/books', 'tok2', { shelf_id: shelf, title: 'Kitob' })).body.id;
  const up = (token, name, bytes = [1, 2, 3, 4, 5]) => worker.fetch(new Request(`https://x/library/books/${book}/files?name=${name}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Length': String(bytes.length) }, body: new Uint8Array(bytes) }), env);
  assert.equal((await up('tok2', '1.mp3')).status, 503);
  env.FILES = fakeR2();
  assert.equal((await up('tok1', '1.mp3')).status, 403);
  assert.equal((await up('tok2', 'virus.html')).status, 415);
  assert.equal((await up('tok2', 'kitob.pdf')).status, 415);
  assert.equal((await up('tok2', '1-qism.mp3')).status, 200);
  const info = (await call('GET', `/library/books/${book}`, 'tok1')).body;
  assert.equal(info.files[0].title, '1-qism');
  const url = 'https://x' + info.files[0].url;
  const part = await worker.fetch(new Request(url, { headers: { Range: 'bytes=1-2' } }), env);
  assert.equal(part.status, 206); assert.equal(part.headers.get('Content-Range'), 'bytes 1-2/5');
  assert.deepEqual([...new Uint8Array(await part.arrayBuffer())], [2, 3]);
  assert.match((await worker.fetch(new Request(url + '&dl=1'), env)).headers.get('Content-Disposition'), /^attachment;/);
  assert.equal((await worker.fetch(new Request(url.replace(/t=.*/, 't=soxta')), env)).status, 404);
  assert.equal((await call('POST', `/library/shelves/${shelf}/delete`, 'tok2', {})).status, 200);
  assert.equal(env.FILES.m.size, 0);
  assert.equal((await worker.fetch(new Request(url), env)).status, 404);
});

test('oflayn navbat: bir xil X-Op-Id bilan qayta yuborilgan javob ikki marta hisoblanmaydi', async () => {
  const { env, r } = setup();
  const send = () => worker.fetch(new Request('https://x/topics/1/submit', { method: 'POST', headers: { Authorization: 'Bearer tok1', 'Content-Type': 'application/json', 'X-Op-Id': 'op-12345678' }, body: JSON.stringify({ answers: correctAll(r, 1) }) }), env);
  const a = await (await send()).json(), b = await (await send()).json();
  assert.deepEqual(a, b);
  assert.equal(r.prepare('SELECT COUNT(*) AS c FROM attempts').get().c, 1);
  assert.equal(r.prepare('SELECT dinor FROM users WHERE id = 1').get().dinor, a.reward);
  const pre = await worker.fetch(new Request('https://x/me', { method: 'OPTIONS' }), env);
  assert.equal(pre.headers.get('Access-Control-Max-Age'), '86400');
});
