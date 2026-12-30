import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import worker from '../src/index.js';
import { makeDB } from './d1shim.mjs';

const { sample } = createRequire(import.meta.url)('../../web/test/mock-sample.cjs');
const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../migrations_013_mock.sql', import.meta.url), 'utf8');
const sha = (s) => createHash('sha256').update(s).digest('hex');

function setup(extra = {}) {
  const DB = makeDB(schema);
  const env = { DB, ...extra };
  const r = DB.raw;
  r.exec(`INSERT INTO users (id,tg_id,name,role) VALUES (1,'1','Ali','student'),(2,'2','Vali','student'),(3,'3','Admin','admin');`);
  for (const [uid, tok] of [[1, 'tok1'], [2, 'tok2'], [3, 'adm'], [3, 'locked']])
    r.prepare(`INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now','+1 day'))`).run(sha(tok), uid);
  r.prepare('UPDATE sessions SET admin_until=? WHERE token_hash=?').run(Date.now() + 600000, sha('adm'));
  const call = async (method, path, token, body) => {
    const res = await worker.fetch(new Request('https://x' + path, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, body: await res.json() };
  };
  return { env, r, call };
}
const upload = async (call, m = sample()) => (await call('POST', '/admin/mocks', 'adm', { mock: m })).body.id;
const send = (call, id, token, answers, client_id = 'urinish-0001') =>
  call('POST', `/mocks/${id}/submit`, token, { client_id, answers, started: Date.now() - 600000, finished: Date.now() });

test('migratsiya schema.sql ustida ham xavfsiz qayta ishlaydi', () => {
  const { r } = setup();
  r.exec(migration); r.exec(migration);
});

test('yuklash faqat ochilgan admin paneli orqali; noto‘g‘ri variant rad etiladi', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/admin/mocks', 'tok1', { mock: sample() })).status, 403);
  assert.equal((await call('POST', '/admin/mocks', 'locked', { mock: sample() })).status, 403);
  const bad = sample(); bad.items.pop();
  const res = await call('POST', '/admin/mocks', 'adm', { mock: bad });
  assert.equal(res.status, 400);
  assert.match(res.body.message, /45/);
  assert.ok(await upload(call));
});

test('ro‘yxat, yuklab olish, topshirish, tarix, boshqa foydalanuvchi ko‘rmaydi', async () => {
  const { call } = setup();
  const id = await upload(call);
  const list = await call('GET', '/mocks', 'tok1');
  assert.equal(list.body.length, 1);
  assert.equal(list.body[0].title, 'Sinov varianti');
  const dl = await call('GET', `/mocks/${id}`, 'tok1');
  assert.equal(dl.body.mock.items.length, 45);

  const res = await send(call, id, 'tok1', { 1: 0, 2: 3, '36a': 'javob36a', 99: 1, 3: 'matn' });
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.correct, res.body.wrong, res.body.blank], [2, 1, 52]);
  assert.ok(res.body.id && res.body.review.length === 55);

  // qayta yuborilsa takror yozilmaydi
  const again = await send(call, id, 'tok1', { 1: 1 });
  assert.equal(again.body.id, res.body.id);
  assert.equal(again.body.correct, 2);

  const hist = await call('GET', '/mocks/history', 'tok1');
  assert.equal(hist.body.attempts.length, 1);
  assert.equal(hist.body.stats.count, 1);
  assert.equal(hist.body.stats.best, res.body.score);
  assert.ok(hist.body.stats.weak.length);
  assert.equal((await call('GET', '/mocks/history', 'tok2')).body.attempts.length, 0);
  assert.equal((await call('GET', `/mocks/attempts/${res.body.id}`, 'tok1')).body.correct, 2);
  assert.equal((await call('GET', `/mocks/attempts/${res.body.id}`, 'tok2')).status, 404);
});

test('o‘chirilgan variant ro‘yxatda yo‘q, lekin oflayn yechilgani qabul qilinadi', async () => {
  const { call } = setup();
  const id = await upload(call);
  assert.equal((await call('POST', `/admin/mocks/${id}/active`, 'adm', { active: false })).status, 200);
  assert.equal((await call('GET', '/mocks', 'tok1')).body.length, 0);
  assert.equal((await call('GET', `/mocks/${id}`, 'tok1')).status, 404);
  assert.equal((await send(call, id, 'tok1', { 1: 0 })).status, 200);
  assert.equal((await call('GET', '/admin/mocks', 'adm')).body[0].attempts, 1);
});

test('admin yaqin javobni qabul qilsa ball qayta hisoblanadi', async () => {
  const { call } = setup();
  const m = sample(); m.items[35].parts[0].answers = ['Samarqand'];
  const id = await upload(call, m);
  const res = await send(call, id, 'tok1', { '36a': 'Samarqant' });
  assert.equal(res.body.correct, 0);
  const near = await call('GET', `/admin/mocks/${id}/answers`, 'adm');
  assert.deepEqual(near.body.map((x) => [x.key, x.given, x.near]), [['36a', 'Samarqant', true]]);
  assert.equal((await call('POST', `/admin/mocks/${id}/accept`, 'adm', { key: '36a', answer: 'Samarqant' })).status, 200);
  const after = await call('GET', '/mocks/history', 'tok1');
  assert.equal(after.body.attempts[0].correct, 1);
  assert.ok(after.body.attempts[0].score > res.body.score);
});

test('AI izoh: faqat o‘z urinishi, kunlik limit ustoz bilan umumiy', async () => {
  const seen = [];
  const { call } = setup({ TUTOR_DAILY_LIMIT: 1, AI: { run: async (model, x) => { seen.push(x); return { response: 'Tushuntirish matni' }; } } });
  const id = await upload(call);
  const res = await send(call, id, 'tok1', { 1: 2 });
  assert.equal((await call('POST', '/mocks/explain', 'tok2', { attempt_id: res.body.id, key: '1' })).status, 404);
  const ex = await call('POST', '/mocks/explain', 'tok1', { attempt_id: res.body.id, key: '1' });
  assert.equal(ex.body.reply, 'Tushuntirish matni');
  assert.equal(ex.body.left, 0);
  assert.match(seen[0].messages[1].content, /Izoh 1/);
  assert.equal((await call('POST', '/mocks/explain', 'tok1', { attempt_id: res.body.id, key: '2' })).status, 429);
});
