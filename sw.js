const CACHE = 'nagaty-v151';
const SHELL = [
  './', './index.html', './css/fonts.css', './css/app.css', './js/app.js', './js/fb.js', './js/rtc.js', './js/store.js', './js/games.js', './js/ui.js', './js/chat.js', './js/call.js', './js/media.js', './js/stories.js', './js/stickpacks.js', './js/theme.js', './js/room.js', './js/xo.js', './js/snakes.js', './js/ludo.js', './js/ludoboard.js', './js/tawla.js', './js/tawlaboard.js', './js/tarneeb.js', './js/tarneebboard.js', './js/autobus.js', './js/autobusboard.js', './js/jasees.js', './js/jaseesboard.js', './js/gamesview.js', './js/estmish.js', './js/categoriesboard.js', './js/estmishboard.js', './js/private-room-config.js', './js/private-lobby-view.js', './js/private-table-view.js', './js/private-room-audio.js', './js/room-audio-mesh.js',
  './js/games/xo.js', './js/games/dominoes.js', './js/games/snakes.js', './js/games/ludo.js', './js/games/chess.js',
  './fonts/BalooBhaijaan2-800-arabic.woff2', './fonts/BalooBhaijaan2-800-latin.woff2', './fonts/BalooBhaijaan2-600-arabic.woff2', './fonts/Tajawal-400-arabic.woff2', './fonts/Tajawal-700-arabic.woff2', './fonts/Tajawal-400-latin.woff2', './fonts/Tajawal-700-latin.woff2', './fonts/BalooBhaijaan2-600-latin.woff2', './vendor/chess.js', './manifest.webmanifest', './sounds/laugh.wav', './sounds/clap.wav', './sounds/drums.wav', './sounds/alert.wav', './sounds/whoosh.wav', './sounds/boom.wav', './js/stickers.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-48.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request))
  );
});
