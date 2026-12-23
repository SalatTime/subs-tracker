const CACHE = "lopyra-shell-v14";
const CORE = [
  "./", "./index.html", "./manifest.webmanifest", "./icon.svg", "./logo.svg",
  "./icon-192.png", "./icon-512.png", "./app.css", "./app.js",
  "./src/domain/billing.mjs", "./src/domain/dates.mjs",
  "./src/domain/services.mjs", "./src/storage/subscriptions.mjs",
  "./src/i18n/messages.mjs",
  "./assets/services/apple-tv.svg",
  "./assets/services/claude-pro.svg",
  "./assets/services/crunchyroll.svg",
  "./assets/services/deezer.svg",
  "./assets/services/disney-plus.svg",
  "./assets/services/dropbox.svg",
  "./assets/services/facebook.svg",
  "./assets/services/google-one.svg",
  "./assets/services/google-play.svg",
  "./assets/services/icloud-plus.svg",
  "./assets/services/instagram.svg",
  "./assets/services/max.svg",
  "./assets/services/microsoft-365.svg",
  "./assets/services/netflix.svg",
  "./assets/services/nordvpn.svg",
  "./assets/services/notion.svg",
  "./assets/services/perplexity-pro.svg",
  "./assets/services/playstation-plus.svg",
  "./assets/services/prime-video.svg",
  "./assets/services/snapchat-plus.svg",
  "./assets/services/spotify.svg",
  "./assets/services/tiktok.svg",
  "./assets/services/x-premium.svg",
  "./assets/services/youtube-premium.svg"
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
    "/", "/index.html", "/app.css", "/app.js", "/src/app.mjs",
    "/src/i18n/messages.mjs", "/manifest.webmanifest"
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
