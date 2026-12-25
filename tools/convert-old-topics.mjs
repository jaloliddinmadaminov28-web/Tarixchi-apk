// Eski Tarixchi /topics JSON faylini yangi ilovaning "Savol yuklash" formatidagi CSV fayllarga aylantiradi.
// Ishlatish:  node tools/convert-old-topics.mjs topics.json chiqish_papkasi
// Har bir mavzu uchun bitta (yoki 500 tadan oshsa bir nechta) CSV chiqadi: Savol, A, B, C, D, To'g'ri javob, Tushuntirish.
// QZ (4 variantli test) va TF (to'g'ri/noto'g'ri) savollari olinadi; krossvord va rasmlar olinmaydi.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export function convert(topics) {
  const out = [];
  for (const t of Array.isArray(topics) ? topics : []) {
    const rows = [];
    for (const q of Array.isArray(t.QZ) ? t.QZ : []) {
      if (!Array.isArray(q) || typeof q[0] !== 'string' || !Array.isArray(q[1]) || !Number.isInteger(q[2])) continue;
      const opts = q[1].map((x) => String(x).trim()).filter(Boolean);
      if (opts.length < 2 || q[2] < 0 || q[2] >= q[1].length) continue;
      const correct = q[1].slice(0, q[2]).filter((x) => String(x).trim()).length; // bo'sh variantlar chiqarib tashlansa indeks siljiydi
      rows.push([q[0].trim(), ...opts.slice(0, 4), ...Array(Math.max(4 - opts.length, 0)).fill(''), 'ABCD'[correct], '']);
    }
    for (const q of Array.isArray(t.TF) ? t.TF : []) {
      if (!Array.isArray(q) || typeof q[0] !== 'string' || (q[1] !== 0 && q[1] !== 1)) continue;
      rows.push(["To'g'ri yoki noto'g'ri: " + q[0].trim(), "To'g'ri", "Noto'g'ri", '', '', q[1] === 1 ? 'A' : 'B', '']);
    }
    out.push({ id: String(t.id || t.short || 'mavzu'), name: String(t.short || t.name || t.id || 'Mavzu'), rows });
  }
  return out;
}
const esc = (v) => (/[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
export function toCsv(rows) {
  return '\ufeff' + ["Savol,A,B,C,D,To'g'ri javob,Tushuntirish", ...rows.map((r) => r.map((c) => esc(String(c))).join(','))].join('\r\n') + '\r\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [src, dir] = process.argv.slice(2);
  if (!src || !dir) { console.error('Ishlatish: node tools/convert-old-topics.mjs topics.json chiqish_papkasi'); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  let files = 0, total = 0;
  for (const t of convert(JSON.parse(readFileSync(src, 'utf8')))) {
    for (let i = 0; i * 500 < t.rows.length; i++) {
      const name = `${t.id.replace(/[^\w-]/g, '_')}${t.rows.length > 500 ? '-' + (i + 1) : ''}.csv`;
      writeFileSync(join(dir, name), toCsv(t.rows.slice(i * 500, (i + 1) * 500)));
      files++;
    }
    total += t.rows.length;
    console.log(`${t.id}: ${t.rows.length} ta savol (${t.name})`);
  }
  console.log(`Jami: ${total} ta savol, ${files} ta fayl -> ${dir}`);
}
