// Ilova qobig'i oflayn ochilishi uchun. Avval internetdan olinadi (yangilanish darrov keladi),
// internet bo'lmasa saqlangan nusxa beriladi. Server (API) so'rovlariga tegilmaydi.
const CACHE = 'tarixchi-shell-15';
const FILES = ['./', 'css/app.css', 'img/blackhole.webp',
  'js/i18n.js', 'js/i18n-ui.js', 'js/config.js', 'js/mock.js', 'js/import.js', 'js/score.js', 'js/api.js', 'js/exam.js', 'js/offline.js', 'js/sections.js', 'js/plan.js', 'js/library.js', 'js/app.js',
  'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.status === 200) await cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('./'));
      if (hit) return hit;
      throw err;
    }
  })());
});
