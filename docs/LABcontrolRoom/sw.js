// בקרת מעבדות: שומר את האפליקציה במכשיר ומציג הודעות פוש
const CACHE = 'labctl-v6';
const CORE = ['./', './index.html', './app.js', './data.js', './config.js', './push.js', './manifest.webmanifest',
  './vendor/three.min.js', './vendor/OrbitControls.js', './vendor/qrcode.js', './icon-192.png', './apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API calls and CDNs go straight to the network
  const nav = req.mode === 'navigate';
  // Always ask the server first (bypassing the browser's 10-minute cache), so updates show up at once; fall back to the saved copy offline.
  e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    .then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(nav ? './index.html' : req, cp)); } return r; })
    .catch(() => caches.match(nav ? './index.html' : req, { ignoreSearch: true })));
});
self.addEventListener('push', e => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch (_) { p = { data: { body: e.data && e.data.text() } }; }
  const d = p.data || {}, n = p.notification || {};
  const title = d.title || n.title || 'בקרת מעבדות';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || n.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.tag || undefined,
    lang: 'he', dir: 'rtl', data: { link: d.link || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = new URL((e.notification.data && e.notification.data.link) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.navigate(link).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(link);
  }));
});
