/* Each release has its own complete shell. The browser keeps the old worker
   alive until its last tab closes, so a session never mixes two releases. */
const root = self.registration.scope;
const prefix = 'levelink:' + root + ':';
const release = '18.0';
const cacheName = prefix + release;
const files = [
  'index.html', 'app.webmanifest',
  ...['shared.css', 'journal.css', 'atlas.css', 'legendary.css',
    'legendary-motion.js', 'journey.js', 'levelink.js'].map(file => file + '?v=' + release),
  'assets/icon-192.png', 'assets/icon-512.png', 'assets/levelink.svg', 'assets/crest.svg',
  'assets/archipel.webp', 'assets/solo.webp', 'assets/aincrad.webp',
  'assets/faille.webp', 'assets/carnet.webp',
  'assets/fonts/Inter_400Regular.woff', 'assets/fonts/Inter_700Bold.woff',
  'assets/fonts/SpaceGrotesk_700Bold.woff', 'assets/fonts/orbitron.woff2'
];
const urls = new Set(files.map(path => new URL(path, root).href));
const index = new URL('index.html', root).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(Array.from(urls, url => new Request(url, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    url.hash = '';
    url.search = '';
  }
  const key = url.href === root ? index : url.href;
  if (!urls.has(key)) return;
  event.respondWith(caches.open(cacheName)
    .then(cache => cache.match(key))
    .then(hit => hit || fetch(request)));
});
