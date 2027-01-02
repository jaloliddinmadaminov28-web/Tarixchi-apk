import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import worker from '../src/index.js';
import DATA from '../src/plan/index.js';
import { makeDB } from './d1shim.mjs';

test('savollar: 4 xil variant, izoh bor, takror yo\'q', () => {
  const seen = new Set();
  for (const t of DATA) {
    assert.ok(t.q.length <= 50, t.title);
    for (const q of t.q) {
      assert.equal(q.length, 6, q[0]);
      assert.equal(new Set(q.slice(1, 5)).size, 4, q[0]);
      assert.ok(q[5] && !seen.has(q[0]), q[0]);
      seen.add(q[0]);
    }
  }
});

test('reja: bir marta yoziladi, javob topshirilsa kun yuritiladi', async () => {
  const DB = makeDB(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  DB.raw.exec(`INSERT INTO subjects (slug,title) VALUES ('uz-tarix','U'),('jahon-tarix','J');
               INSERT INTO users (id,tg_id,name,role) VALUES (1,'1','Ali','student');`);
  DB.raw.prepare(`INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,1,datetime('now','+1 day'))`).run(createHash('sha256').update('t').digest('hex'));
  const call = async (path, body) => {
    const res = await worker.fetch(new Request('https://x' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer t', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), { DB });
    return { status: res.status, body: await res.json() };
  };
  const total = DATA.reduce((n, t) => n + t.q.length, 0);
  const first = await call('/plan');
  assert.equal(first.status, 200);
  assert.equal(first.body.current, 1);
  assert.equal(first.body.days[0].jh.length, 4);
  assert.equal(first.body.days[0].uz.length, 4);
  await call('/plan');
  assert.equal(DB.raw.prepare('SELECT COUNT(*) c FROM questions').get().c, total);
  const id = first.body.days[0].uz[3].id; // oxirgi mavzu ham qulflanmagan
  const t = (await call('/plan/topics/' + id)).body;
  const answers = t.questions.map((q) => ({ qid: q.id, choice: DB.raw.prepare('SELECT correct FROM questions WHERE id=?').get(q.id).correct }));
  const r = await call(`/topics/${id}/submit`, { answers });
  assert.equal(r.status, 200);
  assert.equal(r.body.pct, 100);
  assert.equal((await call('/plan')).body.days[0].uz[3].best, 100);
});
