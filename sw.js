const CACHE_VERSION = new URL(self.location.href).searchParams.get("v") || "local-dev";
const CACHE_SCOPE = encodeURIComponent(new URL(self.registration.scope).pathname);
const CACHE_NAME = `48g-shell-${CACHE_SCOPE}-${CACHE_VERSION}`;
const CACHE_PREFIX = `48g-shell-${CACHE_SCOPE}-`;
const SHELL_FILES = [
  "index.html",
  "404.html",
  "about/index.html",
  "archive/index.html",
  "game/index.html",
  "new-game/index.html",
  "research/index.html",
  "settings/index.html",
  "manifest.webmanifest",
  "icons/icon.svg",
];

function scopedUrl(path) {
  return new URL(path, self.registration.scope).toString();
}

function currentCacheMatch(request) {
  return caches.open(CACHE_NAME).then((cache) => cache.match(request));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_FILES.map(scopedUrl)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);
  if (request.method !== "GET" || requestUrl.origin !== self.location.origin || !requestUrl.href.startsWith(self.registration.scope)) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      if (!response.ok) return response;
      return caches.open(CACHE_NAME)
        .then((cache) => cache.put(request, response.clone()))
        .catch(() => undefined)
        .then(() => response);
    }).catch(() => currentCacheMatch(request).then((cached) => {
      if (cached) return cached;
      const scopePath = new URL(self.registration.scope).pathname;
      const relativePath = new URL(request.url).pathname.slice(scopePath.length);
      const route = relativePath.split("/").filter(Boolean)[0];
      const fallback = route === undefined || route === "404.html" ? "index.html" : `${route}/index.html`;
      return currentCacheMatch(scopedUrl(fallback)).then((routeCached) => routeCached ?? currentCacheMatch(scopedUrl("index.html")));
    })));
    return;
  }

  event.respondWith(
    currentCacheMatch(request).then((cached) => cached ?? fetch(request).then((response) => {
      if (!response.ok) return response;
      return caches.open(CACHE_NAME)
        .then((cache) => cache.put(request, response.clone()))
        .catch(() => undefined)
        .then(() => response);
    })),
  );
});
