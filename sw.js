const CACHE = "lopyra-shell-v6";
const CORE = [
  "./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./logo.svg", "./icon-192.png", "./icon-512.png",
  "./app.js",
  "./src/domain/billing.mjs",
  "./src/domain/dates.mjs",
  "./src/domain/services.mjs",
  "./src/storage/subscriptions.mjs",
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
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).then(response => {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put("./index.html", copy));
      return response;
    }).catch(() => caches.match("./index.html")));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
});