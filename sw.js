// Service worker: lưu app + ảnh để mở được cả khi phòng gym mất mạng.
// Mỗi lần đưa bản mới lên mạng đều phải tăng số phiên bản CACHE: app đang mở nhờ đó mới biết để đổi.
const CACHE = 'lichtap-v10';
const NAV_WAIT = 3000;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './fonts/bvp-400-viet.woff2', './fonts/bvp-400-latin.woff2',
  './fonts/bvp-600-viet.woff2', './fonts/bvp-600-latin.woff2',
  './fonts/bvp-700-viet.woff2', './fonts/bvp-700-latin.woff2',
];
const IMAGES = [
  './img/treadmill-0.jpg',
  './img/treadmill-1.jpg',
  './img/catcow-0.jpg',
  './img/catcow-1.jpg',
  './img/thoracic-0.jpg',
  './img/thoracic-1.jpg',
  './img/glutebridge-0.jpg',
  './img/glutebridge-1.jpg',
  './img/bwsquat-0.jpg',
  './img/bwsquat-1.jpg',
  './img/abduct-0.jpg',
  './img/abduct-1.jpg',
  './img/cablelat-0.jpg',
  './img/cablelat-1.jpg',
  './img/calf-0.jpg',
  './img/calf-1.jpg',
  './img/chest-0.jpg',
  './img/chest-1.jpg',
  './img/deadbug-0.jpg',
  './img/deadbug-1.jpg',
  './img/facepull-0.jpg',
  './img/facepull-1.jpg',
  './img/goblet-0.jpg',
  './img/goblet-1.jpg',
  './img/hipthrust-0.jpg',
  './img/hipthrust-1.jpg',
  './img/incline-0.jpg',
  './img/incline-1.jpg',
  './img/latpd-0.jpg',
  './img/latpd-1.jpg',
  './img/latraise-0.jpg',
  './img/latraise-1.jpg',
  './img/legcurl-0.jpg',
  './img/legcurl-1.jpg',
  './img/legpress-0.jpg',
  './img/legpress-1.jpg',
  './img/pallof-0.jpg',
  './img/pallof-1.jpg',
  './img/rdl-0.jpg',
  './img/rdl-1.jpg',
  './img/revfly-0.jpg',
  './img/revfly-1.jpg',
  './img/sacr-0.jpg',
  './img/sacr-1.jpg',
  './img/salat-0.jpg',
  './img/salat-1.jpg',
  './img/seatedrow-0.jpg',
  './img/seatedrow-1.jpg',
  './img/sideplank-0.jpg',
  './img/sideplank-1.jpg',
  './img/split-0.jpg',
  './img/split-1.jpg',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // GitHub Pages cho trình duyệt giữ file 10 phút: phải hỏi lại máy chủ, nếu không sẽ cất nhầm bản cũ
    await c.addAll(CORE.map(u => new Request(u, {cache:'reload'})));
    await Promise.all(IMAGES.map(u => c.add(new Request(u, {cache:'no-cache'})).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Google Sheet đi thẳng ra mạng

  // Trang chính: ưu tiên mạng để luôn có bản mới, mất mạng thì dùng bản đã lưu
  if (req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html')) {
    // mạng yếu: chờ tối đa NAV_WAIT rồi mở bản đã lưu; bản mới tải xong sau đó được cất cho lần mở sau
    const net = fetch(req, {cache:'no-cache'}).then(async res => {
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('text/html')) await caches.open(CACHE).then(c => c.put('./index.html', res.clone())).catch(() => {}); // máy đầy bộ nhớ vẫn mở bản mới
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const saved = await caches.match('./index.html');
      if (!saved) return net;
      return Promise.race([net.catch(() => saved), new Promise(ok => setTimeout(() => ok(saved), NAV_WAIT))]);
    })());
    return;
  }
  // Ảnh, icon: ưu tiên bản đã lưu
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
