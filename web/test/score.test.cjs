const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/score.js');
const M = globalThis.MockScore;
const { sample } = require('./mock-sample.cjs');

test('tuzilma: 45 topshiriq, 55 band, bo‘limlar raqam bo‘yicha', () => {
  const v = M.validate(sample());
  assert.equal(v.error, undefined);
  const keys = M.keys(v.mock);
  assert.equal(keys.length, 55);
  assert.equal(M.section(1), 'siyosiy'); assert.equal(M.section(21), 'iqtisod'); assert.equal(M.section(27), 'madaniy');
  assert.equal(M.section(33), 'moslik'); assert.equal(M.section(36), 'siyosiy'); assert.equal(M.section(45), 'iqtisod');
});

test('tuzilma xatolari aniq xabar bilan rad etiladi', () => {
  const bad = (f) => { const s = sample(); f(s); return M.validate(s).error; };
  assert.match(bad((s) => s.items.pop()), /45/);
  assert.match(bad((s) => { s.items[0].correct = 7; }), /1-topshiriq/);
  assert.match(bad((s) => { s.items[35].parts.pop(); }), /36-topshiriq/);
  assert.match(bad((s) => { s.items[35].parts[0].answers = []; }), /36-topshiriq/);
  assert.match(bad((s) => { s.matching = ['x']; }), /oslashtirish/);
  assert.match(bad((s) => { s.items[1].n = 1; }), /2-topshiriq|takror/);
});

test('ochiq javob: muqobil yozilishlar', () => {
  const ok = (u, a) => assert.equal(M.check(u, a), 'ok', `${u} ~ ${a}`);
  const no = (u, a) => assert.notEqual(M.check(u, a), 'ok', `${u} !~ ${a}`);
  ok('  AMIR   temur ', ['Amir Temur']);
  ok('Ulugʻbek', ["Ulug'bek"]); ok('Ulug`bek', ['Ulug‘bek']);
  ok('Амир Темур', ['Amir Temur']); ok('Улуғбек', ["Ulug'bek"]);
  ok('14-asr', ['XIV asr']); ok('XIV', ['14-asr']);
  ok('1370-yilda', ['1370']); ok('1370 yil', ['1370-yil']);
  ok('Sohibqiron', ['Amir Temur', 'Sohibqiron']);
  no('1371', ['1370']); no('15-asr', ['XIV asr']); no('', ['a']);
  assert.equal(M.check('Samarqant', ['Samarqand']), 'near');
  assert.equal(M.check('1375', ['1370']), 'no');
});

test('Rasch: monoton, chekka holatlar, shkala va daraja', () => {
  const b = Array(55).fill(0);
  let prev = -1;
  for (let r = 0; r <= 55; r++) { const s = M.rasch(b, r); assert.ok(Number.isFinite(s.theta)); assert.ok(s.score >= prev && s.score >= 0 && s.score <= 75); prev = s.score; }
  // 55 bandning yarmi -> theta 0 -> 50 ball
  assert.equal(M.rasch(Array(54).fill(0), 27).score, 50);
  assert.ok(M.rasch(Array(55).fill(1), 30).score > M.rasch(Array(55).fill(-1), 30).score);
  assert.deepEqual([75, 70, 69.9, 65, 60, 55, 50, 46, 45.9].map(M.grade), ['A+', 'A+', 'A', 'A', 'B+', 'B', 'C+', 'C', null]);
});

test('baholash: to‘g‘ri, xato, bo‘sh alohida; zaif mavzular', () => {
  const mock = M.validate(sample()).mock;
  const r = M.grade_attempt(mock, { 1: 0, 2: 1, '36a': 'javob36a', '36b': 'boshqa' });
  assert.equal(r.total, 55); assert.equal(r.correct, 2); assert.equal(r.wrong, 2); assert.equal(r.blank, 51);
  assert.equal(r.review.find((x) => x.key === '36a').status, 'ok');
  assert.equal(r.review.find((x) => x.key === '2').status, 'wrong');
  assert.equal(r.review.find((x) => x.key === '3').status, 'blank');
  assert.ok(r.weak.length && r.weak[0].pct <= r.weak[r.weak.length - 1].pct);
});

test('Excel/CSV jadvalidan variant yig‘iladi', () => {
  const grid = M.template();
  assert.equal(grid.length, 56);
  const s = sample();
  for (const row of grid.slice(1)) {
    const n = Number(row[0]);
    row[2] = `S${n}`;
    if (n <= 32) { row.splice(3, 4, 'a', 'b', 'c', 'd'); row[9] = 'B'; }
    else if (n <= 35) { if (n === 33) row.splice(3, 6, ...s.matching); row[9] = 'C'; }
    else row[9] = 'javob; boshqa javob';
  }
  const v = M.validate(M.fromGrid(grid, 'Variant'));
  assert.equal(v.error, undefined);
  assert.equal(v.mock.items[0].correct, 1);
  assert.equal(v.mock.items[33].correct, 2);
  assert.deepEqual(v.mock.items[35].parts[1].answers, ['javob', 'boshqa javob']);
});
