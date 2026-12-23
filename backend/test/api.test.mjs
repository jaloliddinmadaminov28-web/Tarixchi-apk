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
