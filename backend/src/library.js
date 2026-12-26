// Kutubxona: javon va kitoblarni ustoz/admin boshqaradi, fayllar R2 da (FILES bog'lanishi) saqlanadi.
const SECTIONS = ['textbook', 'fiction', 'audio'];
const TYPES = { pdf: 'application/pdf', epub: 'application/epub+zip', mp3: 'audio/mpeg', m4a: 'audio/mp4', m4b: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg' };
const MAX_FILE = 95 * 1024 * 1024; // Workers bitta so'rovda 100 MB gacha qabul qiladi
const MAX_TOTAL = 9.5 * 1024 ** 3; // R2 bepul limiti 10 GB: undan oshirmaymiz, karta puli yechilmasin
const TICKET_HOURS = 6;

const text = (x, n) => String(x ?? '').trim().slice(0, n);
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

async function removeFiles(env, where, id) {
  const { results } = await env.DB.prepare(`SELECT f.id, f.r2_key FROM book_files f JOIN books b ON b.id = f.book_id WHERE ${where} = ?`).bind(id).all();
  for (const f of results) {
    if (env.FILES) await env.FILES.delete(f.r2_key);
    await env.DB.prepare('DELETE FROM file_tickets WHERE file_id = ?').bind(f.id).run();
    await env.DB.prepare('DELETE FROM book_files WHERE id = ?').bind(f.id).run();
  }
}

// Fayl berish: <audio> va PDF ochish sarlavha yubora olmaydi, shuning uchun muddatli chipta (?t=) ishlatiladi
export async function serveFile(req, env, url, id, h) {
  const t = url.searchParams.get('t') || '';
  const f = t && await env.DB.prepare(
    `SELECT f.* FROM file_tickets k JOIN book_files f ON f.id = k.file_id WHERE k.token_hash = ? AND k.file_id = ? AND k.expires_at > datetime('now')`
  ).bind(await sha256(t), id).first();
  if (!f || !env.FILES) return new Response('Not found', { status: 404, headers: h });
  const headers = { ...h, 'Content-Type': f.mime, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=3600',
    'Cross-Origin-Resource-Policy': 'cross-site', 'Content-Disposition': `${url.searchParams.get('dl') === '1' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.title)}.${f.r2_key.split('.').pop()}` };
  const m = (req.headers.get('Range') || '').match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = f.size - 1, partial = false;
  if (m && (m[1] || m[2])) {
    partial = true;
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(Number(m[2]), end); }
    else start = Math.max(0, f.size - Number(m[2]));
    if (start > end) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': `bytes */${f.size}` } });
  }
  const obj = await env.FILES.get(f.r2_key, partial ? { range: { offset: start, length: end - start + 1 } } : undefined);
  if (!obj) return new Response('Not found', { status: 404, headers: h });
  headers['Content-Length'] = String(end - start + 1);
  if (partial) headers['Content-Range'] = `bytes ${start}-${end}/${f.size}`;
  return new Response(obj.body, { status: partial ? 206 : 200, headers });
}

// /library/... yo'llari (foydalanuvchi allaqachon tekshirilgan). canEdit = ustoz yoki admin.
export async function library(req, env, url, path, user, canEdit, json) {
  const get = req.method === 'GET', post = req.method === 'POST';
  let m;
  if (path === '/library' && get) {
    const { results: shelves } = await env.DB.prepare(
      `SELECT s.id, s.section, s.title, s.grade, (SELECT COUNT(*) FROM books b WHERE b.shelf_id = s.id) AS books FROM shelves s ORDER BY s.section, s.grade, s.title`).all();
    return json({ shelves, storage: !!env.FILES });
  }
  if ((m = path.match(/^\/library\/shelves\/(\d+)$/)) && get) {
    const shelf = await env.DB.prepare('SELECT id, section, title, grade FROM shelves WHERE id = ?').bind(Number(m[1])).first();
    if (!shelf) return json({ error: 'not_found' }, 404);
    const { results: books } = await env.DB.prepare('SELECT id, title, author FROM books WHERE shelf_id = ? ORDER BY title').bind(shelf.id).all();
    return json({ shelf, books });
  }
  if ((m = path.match(/^\/library\/books\/(\d+)$/)) && get) {
    const book = await env.DB.prepare(`SELECT b.id, b.title, b.author, b.shelf_id, s.section FROM books b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?`).bind(Number(m[1])).first();
    if (!book) return json({ error: 'not_found' }, 404);
    const { results } = await env.DB.prepare('SELECT id, title, mime, size FROM book_files WHERE book_id = ?').bind(book.id).all();
    results.sort((a, b) => a.title.localeCompare(b.title, 'uz', { numeric: true }) || a.id - b.id);
    await env.DB.prepare(`DELETE FROM file_tickets WHERE expires_at <= datetime('now')`).run();
    const files = [];
    for (const f of results) {
      const t = hex(crypto.getRandomValues(new Uint8Array(24)));
      await env.DB.prepare(`INSERT INTO file_tickets (token_hash, file_id, expires_at) VALUES (?, ?, datetime('now','+${TICKET_HOURS} hours'))`).bind(await sha256(t), f.id).run();
      files.push({ ...f, url: `/library/files/${f.id}?t=${t}` });
    }
    return json({ book, files, storage: !!env.FILES });
  }

  if (!canEdit) return json({ error: 'forbidden' }, 403);

  if (path === '/library/shelves' && post) {
    const d = await req.json();
    const grade = d.section === 'textbook' ? Number(d.grade) : null;
    if (!SECTIONS.includes(d.section) || (grade !== null && !(Number.isInteger(grade) && grade >= 1 && grade <= 11))) return json({ error: 'bad_request' }, 400);
    const title = text(d.title, 80) || (grade ? `${grade}-sinf` : '');
    if (!title) return json({ error: 'bad_request' }, 400);
    const r = await env.DB.prepare('INSERT INTO shelves (section, title, grade) VALUES (?, ?, ?)').bind(d.section, title, grade).run();
    return json({ id: r.meta.last_row_id });
  }
  if (path === '/library/books' && post) {
    const d = await req.json();
    const title = text(d.title, 160);
    if (!title || !(await env.DB.prepare('SELECT id FROM shelves WHERE id = ?').bind(Number(d.shelf_id)).first())) return json({ error: 'bad_request' }, 400);
    const r = await env.DB.prepare('INSERT INTO books (shelf_id, title, author) VALUES (?, ?, ?)').bind(Number(d.shelf_id), title, text(d.author, 120) || null).run();
    return json({ id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/library\/books\/(\d+)\/files$/)) && post) {
    if (!env.FILES) return json({ error: 'storage_unavailable' }, 503);
    const book = await env.DB.prepare('SELECT b.id, s.section FROM books b JOIN shelves s ON s.id = b.shelf_id WHERE b.id = ?').bind(Number(m[1])).first();
    if (!book) return json({ error: 'not_found' }, 404);
    const name = url.searchParams.get('name') || '';
    const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    const mime = Object.hasOwn(TYPES, ext) ? TYPES[ext] : null;
    if (!mime || mime.startsWith('audio/') !== (book.section === 'audio')) return json({ error: 'bad_type' }, 415);
    const size = Number(req.headers.get('Content-Length'));
    if (!size || !req.body) return json({ error: 'bad_request' }, 400);
    if (size > MAX_FILE) return json({ error: 'too_large' }, 413);
    const used = await env.DB.prepare('SELECT COALESCE(SUM(size),0) AS n FROM book_files').first();
    if (used.n + size > MAX_TOTAL) return json({ error: 'storage_full' }, 507);
    const key = `books/${book.id}/${hex(crypto.getRandomValues(new Uint8Array(12)))}.${ext}`;
    const obj = await env.FILES.put(key, req.body, { httpMetadata: { contentType: mime } });
    const title = text(name.replace(/\.[a-z0-9]+$/i, ''), 160) || 'Fayl';
    const r = await env.DB.prepare('INSERT INTO book_files (book_id, title, r2_key, mime, size) VALUES (?, ?, ?, ?, ?)').bind(book.id, title, key, mime, (obj && obj.size) || size).run();
    return json({ id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/library\/files\/(\d+)\/delete$/)) && post) {
    await removeFiles(env, 'f.id', Number(m[1]));
    return json({ ok: true });
  }
  if ((m = path.match(/^\/library\/books\/(\d+)\/delete$/)) && post) {
    await removeFiles(env, 'b.id', Number(m[1]));
    await env.DB.prepare('DELETE FROM books WHERE id = ?').bind(Number(m[1])).run();
    return json({ ok: true });
  }
  if ((m = path.match(/^\/library\/shelves\/(\d+)\/delete$/)) && post) {
    await removeFiles(env, 'b.shelf_id', Number(m[1]));
    await env.DB.prepare('DELETE FROM books WHERE shelf_id = ?').bind(Number(m[1])).run();
    await env.DB.prepare('DELETE FROM shelves WHERE id = ?').bind(Number(m[1])).run();
    return json({ ok: true });
  }
  return json({ error: 'not_found' }, 404);
}
