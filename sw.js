const CACHE = "lopyra-shell-v13";
const CORE = [
  "./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./logo.svg",
  "./icon-192.png", "./icon-512.png", "./app.js",
  "./vendor/framework7/framework7.css", "./vendor/framework7/framework7-rtl.css",
  "./src/styles/lopyra.css", "./src/styles/trackizer.css",
  "./src/domain/billing.mjs", "./src/domain/dates.mjs",
  "./src/domain/services.mjs", "./src/storage/subscriptions.mjs",
  "./src/i18n/messages.mjs"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))
  ));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const freshPaths = new Set([
    "/", "/index.html", "/app.js", "/src/app.mjs",
    "/src/i18n/messages.mjs", "/manifest.webmanifest", "/src/styles/lopyra.css", "/src/styles/trackizer.css"
  ]);
  const mustRefresh = event.request.mode === "navigate" || freshPaths.has(url.pathname);

  if (mustRefresh) {
    event.respondWith(fetch(event.request).then(response => {
      if (!response || !response.ok) return response;
      return caches.open(CACHE)
        .then(cache => cache.put(event.request, response.clone()))
        .catch(() => {})
        .then(() => response);
    }).catch(() => caches.match(event.request).then(cached =>
      cached || caches.match("./index.html")
    )));
    return;
  }

  event.respondWith(caches.match(event.request).then(cached =>
    cached || fetch(event.request).then(response => {
      if (!response || !response.ok) return response;
      return caches.open(CACHE)
        .then(cache => cache.put(event.request, response.clone()))
        .catch(() => {})
        .then(() => response);
    })
  ));
});
