// Service worker: lưu app + ảnh để mở được cả khi phòng gym mất mạng.
// Mỗi lần đưa bản mới lên mạng đều phải tăng số phiên bản CACHE: app đang mở nhờ đó mới biết để đổi.
const CACHE = 'lichtap-v13';
// Video nằm kho riêng để bản mới không phải tải lại. Dựng lại video nào thì: OLD_MEDIA lấy tên MEDIA cũ, tăng số MEDIA,
// ghi tên các bài đó vào REDONE. Video của những bài khác được chép từ kho cũ sang, không tải lại.
const MEDIA = 'lichtap-video-2', OLD_MEDIA = 'lichtap-video-1';
const REDONE = ['legpress', 'hipthrust', 'seatedrow', 'chest', 'facepull', 'salat', 'revfly', 'rdl', 'sideplank', 'split', 'goblet', 'bwsquat'];
const NAV_WAIT = 3000;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './fonts/bvp-400-viet.woff2', './fonts/bvp-400-latin.woff2',
  './fonts/bvp-600-viet.woff2', './fonts/bvp-600-latin.woff2',
  './fonts/bvp-700-viet.woff2', './fonts/bvp-700-latin.woff2',
];
// mỗi bài: ảnh vuông nhỏ, hai video (hai góc quay) và ảnh chờ của chúng
const EXS = [
  'treadmill', 'catcow', 'thoracic', 'glutebridge', 'bwsquat', 'abduct', 'cablelat',
  'calf', 'chest', 'deadbug', 'facepull', 'goblet', 'hipthrust', 'incline',
  'latpd', 'latraise', 'legcurl', 'legpress', 'pallof', 'rdl', 'revfly',
  'sacr', 'salat', 'seatedrow', 'sideplank', 'split',
];
const PICS = EXS.flatMap(id => [`./img/${id}-t.webp`, `./vid/${id}-1.webp`, `./vid/${id}-2.webp`]);
const CLIPS = EXS.flatMap(id => [`./vid/${id}-1.mp4`, `./vid/${id}-2.mp4`]);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // GitHub Pages cho trình duyệt giữ file 10 phút: phải hỏi lại máy chủ, nếu không sẽ cất nhầm bản cũ
    await c.addAll(CORE.map(u => new Request(u, {cache:'reload'})));
    await Promise.all(PICS.map(u => c.add(new Request(u, {cache:'no-cache'})).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await keepClips();
    for (const k of await caches.keys()) if (k !== CACHE && k !== MEDIA) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Lời nhắn 'clips' có thể tới trước cả lúc 'activate' chạy, nên hai bên dùng chung một lần chép
let keeping = null;
const keepClips = () => keeping = keeping || copyClips().catch(() => {});
async function copyClips(){
  if (!await caches.has(OLD_MEDIA)) return;
  const from = await caches.open(OLD_MEDIA), to = await caches.open(MEDIA);
  for (const id of EXS) if (!REDONE.includes(id)) for (const u of [`./vid/${id}-1.mp4`, `./vid/${id}-2.mp4`]) {
    const res = await from.match(u);
    if (res && !await to.match(u)) await to.put(u, res);
  }
}

// App mở xong thì nhắn 'clips': tải dần từng video còn thiếu (tất cả khoảng 17 MB) để dùng khi mất mạng.
// Không tải lúc cài, để mạng yếu không làm chậm việc đổi sang bản mới. Đứt giữa chừng thì lần mở sau tải tiếp.
let filling = null;
self.addEventListener('message', e => {
  if (e.data === 'clips') e.waitUntil(filling = filling || fillClips().catch(() => {}).finally(() => { filling = null; }));
});
async function fillClips(){
  await keepClips();
  const m = await caches.open(MEDIA);
  for (const u of CLIPS) {
    if (await m.match(u)) continue;
    const res = await fetch(new Request(u, {cache:'no-cache'}));
    if (res.status === 200) await m.put(u, res);
  }
}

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
  if (url.pathname.endsWith('.mp4')) { e.respondWith(clip(req)); return; }
  // Ảnh, icon: ưu tiên bản đã lưu
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});

// Video: iPhone luôn hỏi từng đoạn (Range) và không phát nếu nhận nguyên file, nên phải tự cắt từ bản đã lưu
async function clip(req){
  const c = await caches.open(MEDIA), key = req.url.split('?')[0];
  let res = await c.match(key);
  if (!res) {
    const net = await fetch(key, {cache:'no-cache'}); // không lấy bản cũ trình duyệt còn giữ 10 phút
    if (net.status !== 200) return net;
    res = net.clone();
    await c.put(key, net).catch(() => {}); // máy đầy bộ nhớ vẫn phát được
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (!m || (!m[1] && !m[2])) return res;
  const blob = await res.blob(), size = blob.size;
  const from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, {status:416, headers:{'Content-Range':`bytes */${size}`}});
  return new Response(blob.slice(from, to + 1), {status:206, headers:{'Content-Type':'video/mp4', 'Accept-Ranges':'bytes',
    'Content-Range':`bytes ${from}-${to}/${size}`, 'Content-Length':String(to - from + 1)}});
}
