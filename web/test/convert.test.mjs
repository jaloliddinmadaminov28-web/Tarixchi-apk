import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, toCsv } from '../../tools/convert-old-topics.mjs';
test('eski mavzular CSV ga: QZ va TF, noto\'g\'ri yozuvlar o\'tkazib yuboriladi, vergul va qo\'shtirnoq himoyalanadi', () => {
  const [t] = convert([{ id: 'bloklar', short: 'Bloklar', img: 'data:...', QZ: [['NATO qachon tuzilgan, "1949"?', ['1945', '1949', '1955', '1991'], 1], ['Buzuq', ['a'], 0], ['Indeks xato', ['a', 'b'], 5], 'x'], TF: [['Yer yumaloq', 1], ['Quyosh Yer atrofida aylanadi', 0], ['x', 7]] }]);
  assert.equal(t.rows.length, 3);
  assert.deepEqual(t.rows[0].slice(1, 6), ['1945', '1949', '1955', '1991', 'B']);
  assert.deepEqual(t.rows[2].slice(5, 6), ['B']);
  const csv = toCsv(t.rows);
  assert.ok(csv.startsWith('\ufeffSavol,A,B,C,D'));
  assert.ok(csv.includes('"NATO qachon tuzilgan, ""1949""?"'));
});
