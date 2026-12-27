// Oflayn kutubxona: yuklab olingan kitob fayllari telefonning o'zida (IndexedDB) saqlanadi,
// ilova sahifalari esa service worker orqali internetsiz ham ochiladi.
window.Offline = (function () {
  let opening = null;
  const open = () => (opening = opening || new Promise((resolve, reject) => {
    const r = indexedDB.open('tarixchi-offline', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('blobs'); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { opening = null; reject(r.error); };
  }));
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(['meta', 'blobs'], mode);
      const req = fn(t.objectStore('meta'), t.objectStore('blobs'));
      t.oncomplete = () => resolve(req && req.result);
      t.onerror = t.onabort = () => reject(t.error);
    });
  }
  async function download(url, onProgress) {
    let res;
    try { res = await fetch(url); } catch (e) { throw new Error('network'); }
    if (!res.ok) throw new Error('http_' + res.status);
    const total = Number(res.headers.get('Content-Length')) || 0;
    if (!res.body) return res.blob();
    const reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      let step;
      try { step = await reader.read(); } catch (e) { throw new Error('network'); }
      if (step.done) break;
      parts.push(step.value); got += step.value.length;
      if (total) onProgress(Math.min(99, Math.round(100 * got / total)));
    }
    if (total && got < total) throw new Error('network');
    return new Blob(parts);
  }
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  return {
    // IndexedDB yo'q yoki yopiq bo'lsa ham ilova ishlayveradi (faqat saqlanganlar ko'rinmaydi)
    list: () => tx('readonly', (m) => m.getAll()).then((x) => x || []).catch(() => []),
    get: (id) => tx('readonly', (m) => m.get(id)).catch(() => undefined),
    blob: (id) => tx('readonly', (m, b) => b.get(id)).then(async (data) => {
      if (!data) return undefined;
      const info = await tx('readonly', (m) => m.get(id));
      return new Blob([data], { type: (info && info.mime) || '' });
    }).catch(() => undefined),
    async save(meta, url, onProgress) {
      const data = await download(url, onProgress);
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      try { await tx('readwrite', (m, b) => { b.put(data, meta.id); m.put(meta); }); } catch (e) { throw new Error('no_space'); }
    },
    remove: (id) => tx('readwrite', (m, b) => { b.delete(id); m.delete(id); }),
  };
})();
