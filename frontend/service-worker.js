// Cache app shell agar aplikasi bisa dibuka offline.
// GitHub Actions mengganti "dev" dengan SHA commit sehingga versi baru terpasang.
const VERSION = 'neo-wifi-dev';
const ASSETS = [
  './',
  'index.html',
  'offline.html',
  'config.js',
  'manifest.json',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'dashboard.html',
  'scanner.html',
  'networks.html',
  'channels.html',
  'recommendations.html',
  'device.html',
  'history.html',
  'reports.html',
  'settings.html',
  'about.html',
  'css/app.css',
  'css/dashboard.css',
  'css/scanner.css',
  'css/responsive.css',
  'js/app.js',
  'js/api.js',
  'js/scanner.js',
  'js/wifi-analyzer.js',
  'js/channel-engine.js',
  'js/recommendation-engine.js',
  'js/charts.js',
  'js/pdf.js',
  'js/report.js',
  'js/storage.js',
  'js/device.js',
  'js/settings.js',
  'js/utils.js',
  'js/parsers.js',
  'js/i18n.js',
  'js/ui.js',
  'js/details.js',
  'js/actions.js',
  'js/pages/dashboard.js',
  'js/pages/scanner.js',
  'js/pages/networks.js',
  'js/pages/channels.js',
  'js/pages/recommendations.js',
  'js/pages/device.js',
  'js/pages/history.js',
  'js/pages/reports.js',
  'js/pages/settings.js',
  'js/pages/about.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('neo-wifi-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Panggilan API (beda origin) dan POST tidak pernah di-cache.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const fromNetwork = () => fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(VERSION).then((cache) => cache.put(request, copy));
    }
    return response;
  });
  const cached = () => caches.match(request, { ignoreSearch: true });
  // config.js dan halaman: jaringan dulu. Aset lain: cache dulu.
  const networkFirst = request.mode === 'navigate' || url.pathname.endsWith('/config.js');
  event.respondWith(networkFirst
    ? fromNetwork().catch(async () => (await cached()) || (request.mode === 'navigate' ? caches.match('offline.html') : Response.error()))
    : cached().then((hit) => hit || fromNetwork()));
});
