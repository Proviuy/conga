// Conga: archivos de la app, nunca datos de partidas.
const CACHE_PREFIX = "conga-app-";
const CACHE_NAME = CACHE_PREFIX + "v2";
const ROOT = new URL(self.registration.scope);
const PAGE = new URL("index.html", ROOT).href;
const ASSETS = [
  "manifest.webmanifest",
  "assets/conga-180.png",
  "assets/conga-192.png",
  "assets/conga-512.png",
  "assets/conga-logo.png"
].map(path => new URL(path, ROOT).href);
const assetURLs = new Set(ASSETS);

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([PAGE, ...ASSETS].map(url =>
      new Request(url, {cache: "reload"})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name =>
      name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
    ).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

// Prioriza la versión publicada cuando hay internet.
// Si falla la red, vuelve a la última versión guardada.
async function networkFirst(request, key, isPage) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request, {cache: "no-cache"});
    if (response.ok && (!isPage || (response.headers.get("content-type") || "").includes("text/html"))) {
      try { await cache.put(key, response.clone()); } catch (_) {}
      return response;
    }
    if (response.status < 500) return response;
    return (await cache.match(key)) || response;
  } catch (_) {
    const saved = await cache.match(key);
    return saved || new Response("Conga necesita internet para cargarse por primera vez.", {
      status: 503, headers: {"Content-Type": "text/plain; charset=utf-8"}
    });
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin) return;
  if (request.mode === "navigate" && (url.pathname === ROOT.pathname || url.pathname === new URL(PAGE).pathname)) {
    event.respondWith(networkFirst(request, PAGE, true));
  } else if (assetURLs.has(url.href)) {
    event.respondWith(networkFirst(request, url.href, false));
  }
});
