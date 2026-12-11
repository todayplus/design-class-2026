const CACHE = 'dsc27-v4';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './data-2026.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => {
      const cp = r.clone();
      caches.open(CACHE).then(c => c.put('./index.html', cp));
      return r;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // 앱 이름이 든 매니페스트는 늘 네트워크 먼저(설치된 앱 이름 갱신용), 나머지는 캐시를 보여 주며 뒤에서 갱신
  const fresh = fetch(e.request).then(r => {
    if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  });
  if (url.pathname.endsWith('.webmanifest')) { e.respondWith(fresh.catch(() => caches.match(e.request))); return; }
  e.respondWith(caches.match(e.request).then(hit => { if (hit) { fresh.catch(() => {}); return hit; } return fresh; }));
});
