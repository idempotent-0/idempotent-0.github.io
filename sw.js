/* DeepSeek 对话 · C 端 PWA shell cache.
 * Only same-origin static shell files are cached. DeepSeek API traffic and the
 * page's virtual /api/* calls are never cached; those stay direct from browser to
 * api.deepseek.com and are not handled by this worker.
 */

const CACHE_PREFIX = "deepseek-lab-c-end-";
const CACHE_NAME = `${CACHE_PREFIX}v11-2027-01-01`;
const SCOPE = new URL("./", self.location).href;
const SHELL = [
  SCOPE,
  new URL("index.html", SCOPE).href,
  new URL("manifest.webmanifest", SCOPE).href,
  new URL("favicon.svg", SCOPE).href,
  new URL("icons/apple-touch-icon.png", SCOPE).href,
  new URL("icons/icon-192.png", SCOPE).href,
  new URL("icons/icon-512.png", SCOPE).href,
  new URL("icons/icon-maskable-512.png", SCOPE).href,
];
const INDEX_URL = new URL("index.html", SCOPE).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Leave the API and all cross-origin traffic completely alone.
  if (url.origin !== self.location.origin || url.pathname.includes("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy)));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(INDEX_URL)) || (await cache.match(SCOPE)) || Response.error();
        }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)));
        }
        return response;
      });
    }),
  );
});
