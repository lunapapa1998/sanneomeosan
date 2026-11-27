/*
 * 산넘어산 서비스 워커 (최소 구성)
 * - 페이지와 리소스는 항상 네트워크에서 새로 받는다(오래된 화면이 남지 않게).
 * - 네트워크가 끊겼을 때만 미리 저장해 둔 안내 화면을 보여 준다.
 */
const CACHE = "sanneomeosan-shell-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
});
