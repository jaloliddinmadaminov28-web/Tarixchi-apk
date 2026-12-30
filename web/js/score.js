// Milliy sertifikat MOCK: tuzilma tekshiruvi, ochiq javoblar va Rasch bali.
// Bitta manba: telefon (oflayn natija) va server (backend/src/mockexam.js) ayni shu faylni ishlatadi.
(function () {
  const MINUTES = 90;
  const SECTIONS = { siyosiy: 'Siyosiy tarix', iqtisod: 'Ijtimoiy-iqtisodiy tarix', madaniy: 'Madaniy tarix', moslik: 'Moslashtirish' };
  const section = (n) => (n <= 20 ? 'siyosiy' : n <= 26 ? 'iqtisod' : n <= 32 ? 'madaniy' : n <= 35 ? 'moslik' : n <= 44 ? 'siyosiy' : 'iqtisod');
  const LEVEL = { oson: -1, orta: 0, "o'rta": 0, qiyin: 1 };
  const apos = (s) => String(s).replace(/[\u2018\u2019\u02BB\u02BC\u00B4\u0060]/g, "'");

  // ---------- Ochiq javob ----------
  const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', ъ: "'", ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: "o'", қ: 'q', ғ: "g'", ҳ: 'h' };
  const ROMAN = /^(x{0,3})(ix|iv|v?i{0,3})$/;
  const roman = (w) => { const v = { i: 1, v: 5, x: 10 }; let n = 0; for (let i = 0; i < w.length; i++) n += v[w[i]] < v[w[i + 1]] ? -v[w[i]] : v[w[i]]; return n; };
  function norm(s) {
    let t = apos(String(s == null ? '' : s).normalize('NFKC').toLowerCase());
    t = t.replace(/[\u0400-\u04FF]/g, (c) => (CYR[c] !== undefined ? CYR[c] : c));
    const words = t.replace(/[^\p{L}\p{N}']+/gu, ' ').trim().split(' ').map((w) => (w && ROMAN.test(w) ? String(roman(w)) : w));
    // "1370-yilda", "14-asr" -> sonning o'zi
    return words.filter((w, i) => !(i > 0 && /^\d+$/.test(words[i - 1]) && /^(yil|yili|yilda|yillar|yillarda|asr|asrda|asrlar|asrlarda)$/.test(w))).join(' ');
  }
  function oneEdit(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1;
  }
  // 'ok' | 'near' (imlosi yaqin: admin ko'rib tasdiqlaydi) | 'no'
  function check(given, answers) {
    const g = norm(given);
    if (!g) return 'no';
    let near = false;
    for (const a of answers || []) {
      const n = norm(a);
      if (!n) continue;
      if (n === g) return 'ok';
      if (n.length >= 5 && !/\d/.test(n + g) && oneEdit(g, n)) near = true;
    }
    return near ? 'near' : 'no';
  }

  // ---------- Rasch ----------
  // Qobiliyat (theta): kutilgan to'g'ri javoblar soni haqiqiysiga teng bo'ladigan qiymat.
  function rasch(difficulties, raw, scale) {
    const n = difficulties.length, mean = (scale && scale.mean) || 0, sd = (scale && scale.sd) || 1;
    const target = Math.min(Math.max(raw, 0.3), n - 0.3); // 0 yoki hammasi to'g'ri bo'lsa theta cheksiz bo'lib ketmasin
    let lo = -10, hi = 10;
    for (let k = 0; k < 60; k++) {
      const mid = (lo + hi) / 2;
      const expected = difficulties.reduce((s, b) => s + 1 / (1 + Math.exp(b - mid)), 0);
      if (expected < target) lo = mid; else hi = mid;
    }
    const theta = Math.round(((lo + hi) / 2) * 1000) / 1000;
    const score = Math.round(Math.min(75, Math.max(0, 50 + 10 * (theta - mean) / sd)) * 10) / 10;
    return { theta, score };
  }
  const grade = (s) => (s >= 70 ? 'A+' : s >= 65 ? 'A' : s >= 60 ? 'B+' : s >= 55 ? 'B' : s >= 50 ? 'C+' : s >= 46 ? 'C' : null);

  // ---------- Variant ----------
  const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
  const letter = (v, count) => {
    if (Number.isInteger(v)) return v >= 0 && v < count ? v : -1;
    const i = 'ABCDEF'.indexOf(String(v || '').trim().toUpperCase());
    return String(v || '').trim().length === 1 && i < count ? i : -1;
  };
  const difficulty = (v) => {
    if (v == null || v === '') return 0;
    const k = apos(v).trim().toLowerCase();
    if (k in LEVEL) return LEVEL[k];
    const n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) && Math.abs(n) <= 5 ? n : null;
  };
  const image = (v) => (typeof v === 'string' && v.length <= 300000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);

  function validate(x) {
    const err = (m) => ({ error: m });
    if (!x || typeof x !== 'object') return err("Fayl tuzilishi noto'g'ri");
    const title = str(x.title, 100);
    if (!title) return err('Variant nomi kiritilmagan');
    if (!Array.isArray(x.items) || x.items.length !== 45) return err(`Variantda 45 ta topshiriq bo'lishi kerak (hozir ${Array.isArray(x.items) ? x.items.length : 0})`);
    const matching = (Array.isArray(x.matching) ? x.matching : []).map((v) => str(v, 300)).filter(Boolean);
    if (matching.length < 3 || matching.length > 6) return err("Moslashtirish (33–35) uchun 3–6 ta umumiy javob varianti kerak");
    const items = [];
    for (let n = 1; n <= 45; n++) {
      const it = x.items.find((i) => i && Number(i.n) === n);
      if (!it) return err(`${n}-topshiriq topilmadi yoki raqam takrorlangan`);
      const q = str(it.q, 2000);
      if (!q) return err(`${n}-topshiriq: savol matni bo'sh`);
      const part = (p, label) => {
        const d = difficulty(p.difficulty);
        if (d === null) throw new Error(`${label}: qiyinlik "oson", "o'rta", "qiyin" yoki -5…5 son bo'lsin`);
        return { difficulty: d, topic: str(p.topic, 100) || SECTIONS[section(n)], explanation: str(p.explanation, 2000) };
      };
      try {
        const out = { n, q };
        if (image(it.image)) out.image = it.image;
        else if (it.image) return err(`${n}-topshiriq: rasm JPG/PNG/WebP (data:) va 200 KB gacha bo'lsin`);
        const table = Array.isArray(it.table) && it.table.length <= 15 && it.table.every((r) => Array.isArray(r) && r.length >= 2 && r.length <= 4) ? it.table.map((r) => r.map((v) => str(v, 300))) : null;
        if (table) out.table = table;
        else if (it.table) return err(`${n}-topshiriq: jadval 2–4 ustun va 15 qatorgacha bo'lsin`);
        if (n <= 32) {
          const options = (Array.isArray(it.options) ? it.options : []).map((v) => str(v, 500));
          if (options.length !== 4 || options.some((o) => !o)) return err(`${n}-topshiriq: 4 ta javob varianti kerak`);
          const correct = letter(it.correct, 4);
          if (correct < 0) return err(`${n}-topshiriq: to'g'ri javob A–D bo'lsin`);
          Object.assign(out, { options, correct }, part(it, `${n}-topshiriq`));
        } else if (n <= 35) {
          const correct = letter(it.correct, matching.length);
          if (correct < 0) return err(`${n}-topshiriq: to'g'ri javob A–${'ABCDEF'[matching.length - 1]} bo'lsin`);
          Object.assign(out, { correct }, part(it, `${n}-topshiriq`));
        } else {
          if (!Array.isArray(it.parts) || it.parts.length !== 2) return err(`${n}-topshiriq: a) va b) bandlari kerak`);
          out.parts = [];
          for (const [i, p] of it.parts.entries()) {
            const answers = (Array.isArray(p && p.answers) ? p.answers : []).map((v) => str(v, 200)).filter(Boolean).slice(0, 30);
            const pq = str(p && p.q, 1000);
            if (!pq || !answers.length) return err(`${n}-topshiriq ${'ab'[i]}) band: savol va kamida bitta javob kerak`);
            out.parts.push({ q: pq, answers, ...part(p, `${n}${'ab'[i]}`) });
          }
        }
        items.push(out);
      } catch (e) { return err(e.message); }
    }
    const mock = { title, matching, items };
    const s = x.scale;
    if (s && Number.isFinite(Number(s.mean)) && Number(s.sd) > 0) mock.scale = { mean: Number(s.mean), sd: Number(s.sd) };
    return { mock };
  }

  // Baholanadigan bandlar: 1..35 va 36a, 36b, …
  const bands = (mock) => mock.items.flatMap((it) => (it.parts
    ? it.parts.map((p, i) => ({ ...p, key: it.n + 'ab'[i], n: it.n, stem: it.q, image: it.image, table: it.table }))
    : [{ ...it, key: String(it.n) }]));
  const keys = (mock) => bands(mock).map((b) => b.key);

  function weakTopics(review) {
    const by = new Map();
    for (const r of review) { const t = by.get(r.topic) || { topic: r.topic, ok: 0, total: 0 }; t.total++; if (r.status === 'ok') t.ok++; by.set(r.topic, t); }
    return [...by.values()].map((t) => ({ ...t, pct: Math.round(100 * t.ok / t.total) })).filter((t) => t.pct < 60).sort((a, b) => a.pct - b.pct || b.total - a.total);
  }

  function gradeAttempt(mock, answers) {
    const a = answers || {};
    const review = bands(mock).map((b) => {
      const v = a[b.key], open = !!b.answers;
      const blank = open ? !String(v == null ? '' : v).trim() : !Number.isInteger(v);
      const opts = b.options || (open ? null : mock.matching);
      let status = 'blank', near = false;
      if (!blank) {
        if (open) { const c = check(v, b.answers); status = c === 'ok' ? 'ok' : 'wrong'; near = c === 'near'; } else status = v === b.correct ? 'ok' : 'wrong';
      }
      const show = (i) => (opts && Number.isInteger(i) && opts[i] !== undefined ? `${'ABCDEF'[i]}) ${opts[i]}` : null);
      return { key: b.key, n: b.n, section: section(b.n), topic: b.topic, question: b.stem ? `${b.stem}\n${b.q}` : b.q, image: b.image, table: b.table, status, near,
        chosen: blank ? null : open ? String(v).slice(0, 200) : show(v), answer: open ? b.answers.join(' / ') : show(b.correct), explanation: b.explanation };
    });
    const count = (s) => review.filter((r) => r.status === s).length;
    const correct = count('ok');
    const r = rasch(bands(mock).map((b) => b.difficulty), correct, mock.scale);
    const sections = Object.keys(SECTIONS).map((id) => { const list = review.filter((x) => x.section === id); return { id, title: SECTIONS[id], ok: list.filter((x) => x.status === 'ok').length, total: list.length }; });
    return { title: mock.title, total: review.length, correct, wrong: count('wrong'), blank: count('blank'), theta: r.theta, score: r.score, grade: grade(r.score), sections, weak: weakTopics(review), review };
  }

  // ---------- Excel / CSV ----------
  const HEAD = ['№', 'Band', 'Savol', 'A', 'B', 'C', 'D', 'E', 'F', 'Javob', 'Izoh', 'Mavzu', 'Qiyinlik'];
  function template() {
    const rows = [HEAD.slice()];
    for (let n = 1; n <= 45; n++) for (const band of n >= 36 ? ['a', 'b'] : ['']) rows.push([String(n), band, ...Array(11).fill('')]);
    return rows;
  }
  // Ochiq topshiriq: a) qatorida "Savol" = umumiy matn | a bandi savoli (yoki faqat band savoli)
  function fromGrid(grid, title) {
    const items = new Map(); let matching = [];
    for (const row of grid || []) {
      const [no, band, text, A, B, C, D, E, F, answer, explanation, topic, level] = HEAD.map((_, i) => String(row && row[i] != null ? row[i] : '').trim());
      const n = Number(no);
      if (!Number.isInteger(n) || n < 1) continue;
      const meta = { explanation, topic, difficulty: level };
      if (n >= 36) {
        const cut = text.indexOf('|'), stem = cut >= 0 ? text.slice(0, cut).trim() : '', q = cut >= 0 ? text.slice(cut + 1).trim() : text;
        const it = items.get(n) || { n, q: stem || `${n}-topshiriq`, parts: [] };
        if (stem) it.q = stem;
        it.parts[band.toLowerCase().startsWith('b') || band.toLowerCase().startsWith('б') ? 1 : 0] = { q, answers: answer.split(';').map((s) => s.trim()).filter(Boolean), ...meta };
        items.set(n, it);
      } else if (n >= 33) {
        const opts = [A, B, C, D, E, F].filter(Boolean);
        if (opts.length && !matching.length) matching = opts;
        items.set(n, { n, q: text, correct: answer, ...meta });
      } else items.set(n, { n, q: text, options: [A, B, C, D], correct: answer, ...meta });
    }
    return { title, matching, items: [...items.values()] };
  }

  globalThis.MockScore = { MINUTES, SECTIONS, section, norm, check, rasch, grade, validate, keys, bands, grade_attempt: gradeAttempt, weakTopics, template, fromGrid };
})();
