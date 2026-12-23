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
