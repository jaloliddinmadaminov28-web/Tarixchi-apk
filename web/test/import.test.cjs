const test = require('node:test'), assert = require('node:assert/strict');
global.window = {};
const I = require('../js/import.js');

test('qatorlarni tekshirish: to\'g\'ri va xato holatlar', () => {
  const g = [['Savol', 'A', 'B', 'C', 'D', "To'g'ri", 'Izoh'],
    ['Q1', 'a', 'b', 'c', 'd', 'C', 'x'], ['Q2', 'a', 'b', '', '', '2', ''], ['Q3', 'a', '', 'c', '', 'C', ''],
    ['Q4', 'a', 'b', '', '', 'C', ''], ['', 'a', 'b', '', '', 'A', ''], ['Q6', 'a', 'a', '', '', 'A', ''],
    ['Q7', 'a', 'b', 'c', 'd', 'E', ''], ['Q8', 'a', 'b', '', '', 'a', '']];
  const r = I.parseGrid(g);
  assert.deepEqual(r.questions.map((q) => [q.text, q.correct]), [['Q1', 2], ['Q2', 1], ['Q3', 1], ['Q8', 0]]);
  assert.deepEqual(r.errors.map((e) => e.line), [5, 6, 7, 8]);
});
test('sarlavhasiz fayl, bo\'sh qatorlar o\'tkazib yuboriladi', () => {
  const r = I.parseGrid([['Q', 'a', 'b', '', '', 'B', ''], [], ['', '', ''], ['R', 'x', 'y', '', '', '1', '']]);
  assert.equal(r.questions.length, 2); assert.equal(r.errors.length, 0);
});
test('500 qatordan ortig\'i rad etiladi', () => {
  const rows = Array.from({ length: 520 }, (_, i) => ['Q' + i, 'a', 'b', '', '', 'A', '']);
  const r = I.parseGrid(rows);
  assert.equal(r.questions.length, 500); assert.equal(r.errors.length, 1);
});
test('CSV: qo\'shtirnoq, nuqtali vergul, ko\'p qatorli katak, BOM', () => {
  const rows = I.parseDelimited('\uFEFFSavol;A;B;C;D;To\'g\'ri javob;Tushuntirish\n"Q ""x""; y?";1;2;;;B;"ko\'p\nqatorli"\r\n');
  assert.deepEqual(rows[1].slice(0, 3), ['Q "x"; y?', '1', '2']);
  assert.equal(rows[1][6], "ko'p\nqatorli");
  assert.equal(I.parseGrid(I.parseDelimited(I.template())).questions.length, 1);
});
test('Excel\'dan nusxa (tab bilan ajratilgan)', () => {
  const r = I.parseGrid(I.parseDelimited("Q1\tx\ty\t\t\tA\nQ2\tx\t\t\t\tA"));
  assert.equal(r.questions.length, 1); assert.equal(r.errors[0].line, 2);
});

test('eski Tarixchi JSON: test va to\'g\'ri/noto\'g\'ri yuklanadi, krossvord o\'tkazib yuboriladi', () => {
  const j = JSON.stringify({ name: 'Mavzu', tasks: [{ type: 'q', min: 10 }, { type: 'tf', min: 5 }, { type: 'cw', min: 10 }], QZ: [['Savol?', ['a', 'b', 'c', 'd'], 2]], TF: [['Fikr', 0]], CW: { words: [] } });
  const g = I.fromJson(j), r = I.parseGrid(g);
  assert.equal(r.questions.length, 2); assert.equal(r.errors.length, 0);
  assert.equal(r.questions[0].correct, 2); assert.equal(r.questions[1].correct, 1);
  assert.equal(g.meta.minutes, 15); assert.deepEqual(g.meta.skipped, []); assert.equal(g.meta.tasks.length, 0);
  assert.throws(() => I.fromJson('{"a":1}'));
});

test('JSON: moslashtirish, krossvord va Eyler-Venn topshiriqlari ajratiladi', () => {
  const j = JSON.stringify({ name: 'M', tasks: [{ type: 'm', name: 'Juftlik', min: 7 }, { type: 'cw', min: 9 }], D: [['a', 'b'], ['c', 'd'], ['e', 'f']], CW: { words: [{ n: 1, a: 'AB', r: 0, c: 0, d: 'A' }] }, CL: ['Ta\'rif'], EV: { sets: ['X', 'Y'], items: [['p', [0]], ['q', [1]], ['r', []]] } });
  const g = I.fromJson(j);
  assert.deepEqual(g.meta.tasks.map((t) => t.type), ['match', 'cw', 'venn']);
  assert.equal(g.meta.tasks[0].minutes, 7); assert.equal(g.meta.tasks[1].data.clues[0], "Ta'rif");
  assert.equal(I.parseGrid(g).questions.length, 0);
});
