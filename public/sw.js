// 케어캠 서비스워커: 앱 화면과 AI 모델 파일을 캐시해 오프라인에서도 동작하게 한다.
// 녹화 영상·분석 기록은 절대 네트워크로 보내지 않는다(이 파일은 GET 요청 캐시만 담당).
const CACHE = 'carecam-v1';
const MODEL_HOSTS = ['storage.googleapis.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isModel = MODEL_HOSTS.includes(url.hostname);
  if (url.origin !== self.location.origin && !isModel) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // 모델/WASM 파일은 버전 고정 URL이므로 캐시 우선, 앱 파일은 네트워크 우선.
      if (isModel) {
        const hit = await cache.match(req);
        if (hit) return hit;
      }
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        const hit = await cache.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await cache.match('./');
          if (shell) return shell;
        }
        throw err;
      }
    }),
  );
});
