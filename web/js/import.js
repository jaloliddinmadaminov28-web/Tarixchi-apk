// Savollarni Excel (.xlsx), CSV yoki Excel'dan nusxalangan matndan o'qish.
// Ustunlar: Savol | A | B | C | D | To'g'ri javob (A-D yoki 1-4) | Tushuntirish
(function () {
  const MAX_ROWS = 500, MAX_FILE = 2 * 1024 * 1024, MAX_XML = 8 * 1024 * 1024;

  function parseGrid(grid) {
    const questions = [], errors = [];
    let start = 0;
    const first = (grid[0] || [])[0] || '';
    if (/^\s*(savol|question|#|№)/i.test(first)) start = 1;
    for (let i = start; i < grid.length; i++) {
      const row = (grid[i] || []).map((c) => String(c == null ? '' : c).trim());
      if (row.every((c) => !c)) continue;
      const line = i + 1;
      if (questions.length + errors.length >= MAX_ROWS) { errors.push({ line, msg: `Bir vaqtda ${MAX_ROWS} tadan ortiq qator yuklab bo'lmaydi` }); break; }
      const [text, ...rest] = row;
      const raw = rest.slice(0, 4), key = (rest[4] || '').toUpperCase(), explanation = rest[5] || '';
      if (!text) { errors.push({ line, msg: 'Savol matni bo\'sh' }); continue; }
      if (text.length > 1000) { errors.push({ line, msg: 'Savol 1000 belgidan uzun' }); continue; }
      const idx = 'ABCD'.indexOf(key) >= 0 && key.length === 1 ? 'ABCD'.indexOf(key) : /^[1-4]$/.test(key) ? Number(key) - 1 : -1;
      if (idx < 0) { errors.push({ line, msg: "To'g'ri javob A, B, C, D yoki 1-4 bo'lishi kerak" }); continue; }
      if (!raw[idx]) { errors.push({ line, msg: "To'g'ri javob ko'rsatgan variant bo'sh" }); continue; }
      const options = raw.filter(Boolean);
      if (options.length < 2) { errors.push({ line, msg: 'Kamida 2 ta variant kerak' }); continue; }
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) { errors.push({ line, msg: 'Variantlar bir xil' }); continue; }
      if (options.some((o) => o.length > 300)) { errors.push({ line, msg: 'Variant 300 belgidan uzun' }); continue; }
      questions.push({ text, options, correct: raw.slice(0, idx).filter(Boolean).length, explanation: explanation.slice(0, 2000) || undefined, line });
    }
    return { questions, errors };
  }

  function parseDelimited(text) {
    text = text.replace(/^\uFEFF/, '');
    const head = text.split('\n', 1)[0];
    const delim = [['\t', 0], [';', 0], [',', 0]].map(([d]) => [d, head.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  // ---- .xlsx = ZIP ichida XML. Faqat kerakli qismini o'qiymiz.
  async function inflate(bytes) {
    const ds = new DecompressionStream('deflate-raw');
    const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
    const buf = await out.arrayBuffer();
    if (buf.byteLength > MAX_XML) throw new Error('Fayl juda katta');
    return new TextDecoder().decode(buf);
  }
  async function unzip(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Bu Excel (.xlsx) fayl emas');
    const count = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
    const files = {};
    for (let n = 0; n < count; n++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
      const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { method, csize, usize, off };
      p += 46 + nl + el + cl;
    }
    return {
      async text(name) {
        const f = files[name]; if (!f) return null;
        if (f.usize > MAX_XML) throw new Error('Fayl juda katta');
        const lh = f.off, data = lh + 30 + v.getUint16(lh + 26, true) + v.getUint16(lh + 28, true);
        const bytes = u8.subarray(data, data + f.csize);
        return f.method === 0 ? new TextDecoder().decode(bytes) : inflate(bytes);
      },
      names: Object.keys(files),
    };
  }
  const colIndex = (ref) => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  async function readXlsx(buf) {
    const z = await unzip(buf), dom = (s) => new DOMParser().parseFromString(s, 'application/xml');
    const sstXml = await z.text('xl/sharedStrings.xml'), shared = [];
    if (sstXml) for (const si of dom(sstXml).getElementsByTagName('si')) shared.push([...si.getElementsByTagName('t')].map((t) => t.textContent).join(''));
    const sheet = z.names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
    if (!sheet) throw new Error('Excel faylda varaq topilmadi');
    const grid = [];
    for (const r of dom(await z.text(sheet)).getElementsByTagName('row')) {
      const rowIdx = Number(r.getAttribute('r')) - 1, row = [];
      for (const c of r.getElementsByTagName('c')) {
        const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0];
        let val = '';
        if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map((x) => x.textContent).join('');
        else if (vEl) val = t === 's' ? (shared[Number(vEl.textContent)] ?? '') : vEl.textContent;
        row[colIndex(c.getAttribute('r'))] = val;
      }
      grid[rowIdx] = Array.from(row, (x) => x ?? '');
    }
    return Array.from(grid, (r) => r || []);
  }

  // Eski Tarixchi mavzu fayli (JSON): QZ = test, TF = to'g'ri/noto'g'ri. Moslashtirish va krossvord hozircha yuklanmaydi.
  function fromJson(text) {
    let o; try { o = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new Error("JSON fayl noto'g'ri tuzilgan"); }
    const hasCw = o && o.CW && Array.isArray(o.CW.words) && o.CW.words.length, hasD = o && Array.isArray(o.D) && o.D.length, hasEv = o && o.EV && Array.isArray(o.EV.items);
    if (!o || typeof o !== 'object' || (!Array.isArray(o.QZ) && !Array.isArray(o.TF) && !hasCw && !hasD && !hasEv)) throw new Error('JSON ichida savol yoki topshiriq topilmadi (QZ, TF, D, CW, EV)');
    const grid = [['Savol', 'A', 'B', 'C', 'D', "To'g'ri javob", 'Tushuntirish']];
    for (const q of Array.isArray(o.QZ) ? o.QZ : []) {
      if (!Array.isArray(q) || !Array.isArray(q[1])) { grid.push(['']); continue; }
      grid.push([q[0], q[1][0], q[1][1], q[1][2], q[1][3], 'ABCD'[q[2]] || '']);
    }
    for (const q of Array.isArray(o.TF) ? o.TF : []) {
      if (!Array.isArray(q)) { grid.push(['']); continue; }
      grid.push(["To'g'ri yoki noto'g'ri? " + q[0], "To'g'ri", "Noto'g'ri", '', '', q[1] ? 'A' : 'B']);
    }
    const tasks = Array.isArray(o.tasks) ? o.tasks : [];
    const used = tasks.filter((t) => t && (t.type === 'q' || t.type === 'tf')), minutes = used.reduce((n, t) => n + (Number(t.min) > 0 ? Number(t.min) : 0), 0);
    // Qo'shimcha topshiriqlar: moslashtirish (D), krossvord (CW + CL), Eyler-Venn (EV)
    const meta0 = (type) => tasks.find((t) => t && t.type === type) || {};
    const extra = [], skipped = [];
    if (hasD) { const t = meta0('m'); extra.push({ type: 'match', name: t.name || 'Moslashtiring', rule: t.rule, minutes: Number(t.min) || null, data: { pairs: o.D } }); }
    if (hasCw) { const t = meta0('cw'); extra.push({ type: 'cw', name: t.name || 'Krossvord', rule: t.rule, minutes: Number(t.min) || null, data: { words: o.CW.words.map((w) => ({ n: w.n, a: w.a, r: w.r, c: w.c, d: w.d })), clues: Array.isArray(o.CL) ? o.CL : [] } }); }
    if (hasEv) { const t = meta0('ev'); extra.push({ type: 'venn', name: t.name || o.EV.name || 'Eyler-Venn diagrammasi', rule: t.rule || o.EV.rule, minutes: Number(t.min) || null, data: { sets: o.EV.sets, items: o.EV.items } }); }
    const img = typeof o.img === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(o.img) && o.img.length <= 450000 ? o.img : undefined;
    grid.meta = { title: String(o.name || o.short || '').slice(0, 120), minutes: Math.min(240, minutes) || null, skipped, image: img, tasks: extra };
    return grid;
  }
  async function readFile(file) {
    if (file.size > MAX_FILE) throw new Error('Fayl 2 MB dan katta');
    const buf = await file.arrayBuffer();
    if (/\.json$/i.test(file.name)) return fromJson(new TextDecoder('utf-8').decode(buf));
    return /\.xlsx$/i.test(file.name) ? readXlsx(buf) : parseDelimited(new TextDecoder('utf-8').decode(buf));
  }
  const vennTemplate = () => JSON.stringify({ id: 'namuna', name: 'Namuna mavzu',
    tasks: [{ type: 'm', name: 'Shaxs va faoliyati', rule: "Chapdagini bosing, keyin o'ngdagi mosini.", min: 5 }, { type: 'cw', name: 'Krossvord', min: 5 }, { type: 'ev', name: 'Eyler-Venn: jonzotlar', rule: "Har bir jonzotni to'g'ri sohaga joylang.", min: 5 }],
    D: [['Amir Temur', 'Sohibqiron'], ['Navoiy', 'Shoir'], ["Ulug'bek", 'Astronom']],
    CW: { words: [{ n: 1, a: 'TEMUR', r: 0, c: 0, d: 'A' }, { n: 2, a: 'TURON', r: 0, c: 0, d: 'D' }] }, CL: ['Sohibqiron ismi', 'Qadimiy Markaziy Osiyo nomi'],
    EV: { sets: ['Sut emizuvchilar', 'Uchuvchilar'], items: [['Sher', [0]], ["Qaldirg'och", [1]], ["Ko'rshapalak", [0, 1]], ['Baliq', []]] } }, null, 1);
  const template = () => '\uFEFFSavol;A;B;C;D;To\'g\'ri javob;Tushuntirish\n"Amir Temur qaysi yilda tug\'ilgan?";1336-yil;1370-yil;1405-yil;1219-yil;A;"Amir Temur 1336-yil 9-aprelda Kesh yaqinida tug\'ilgan."\n';

  window.QImport = { parseGrid, parseDelimited, readXlsx, readFile, fromJson, template, vennTemplate };
  if (typeof module !== 'undefined') module.exports = window.QImport;
})();
