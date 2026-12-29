// CameraVault offline support: keeps the app's own files on the phone.
// Camera data is not handled here; the app stores that in IndexedDB.
const CACHE = 'cv-shell-v1';
const CDN = [
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-database-compat.js',
  'https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js',
];
const SHELL = ['./', './index.html', './manifest.json', ...CDN];
const EXTRAS = ['./icon-192.png', './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Playfair+Display:wght@400;600&family=DM+Sans:wght@300;400;500&display=swap'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  await Promise.allSettled(EXTRAS.map(u => c.add(u)));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cv-shell-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const keep = async (req, res) => {
  if (res.ok || res.type === 'opaque') (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Network first so app updates arrive; saved copy if offline or very slow
    e.respondWith((async () => {
      const saved = await caches.match(req, { ignoreSearch: true });
      const net = fetch(req, { cache: 'no-cache' }).then(r => keep(req, r));
      if (!saved) return net;
      const slow = new Promise(r => setTimeout(() => r(saved), 4000));
      return Promise.race([net.then(r => r.ok ? r : saved).catch(() => saved), slow]);
    })());
  } else if (CDN.includes(req.url) || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => keep(req, r))));
  }
  // Database, sign-in and transcription requests always go straight to the network
});
