/* Saarthi service worker. It keeps only the public app shell (HTML, CSS, JS, icons) so the app opens fast.
   It never stores a server answer: requests to the server are POST and cross-origin, and are not touched here. */
const VERSION = 'saarthi-shell-1.0.0';
const SHELL = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'today.js', 'views.js', 'settings.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // server calls pass straight through, never cached
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net; if (res) return res;
    if (req.mode === 'navigate') return (await cache.match('index.html')) || new Response('Saarthi is offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    return new Response('', { status: 504 });
  }));
});
