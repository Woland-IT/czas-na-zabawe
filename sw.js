/* Service worker „Czas na zabawę”: powłoka aplikacji z cache, dane network-first z zapasem w cache. */
const VERSION = "cnz-v7";
const SHELL_CACHE = `${VERSION}-shell`;
const DATA_CACHE = "cnz-data"; // wspólny między wersjami, żeby offline działał po aktualizacji
const SHELL = [
  "./", "index.html", "styles.css", "app.js", "manifest.json",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-192.png", "icons/maskable-512.png",
  "icons/apple-touch-icon.png", "icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  // każdy plik osobno – brak jednego (np. ikony) nie blokuje instalacji
  event.waitUntil(caches.open(SHELL_CACHE)
    .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: "reload" })).catch(() => null))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.endsWith("-shell") && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isData(url) {
  return url.hostname === "raw.githubusercontent.com" ||
    (url.hostname === "woland-it.github.io" && /\.json$/.test(url.pathname) && !url.pathname.startsWith(self.registration.scope.replace(/^https?:\/\/[^/]+/, "")));
}

async function networkFirst(request) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(request.url, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(request.url);
    if (!hit) throw err;
    // oznaczamy odpowiedź z cache, żeby aplikacja mogła pokazać „dane z pamięci”
    const headers = new Headers(hit.headers);
    headers.set("X-CNZ-Cache", "1");
    return new Response(await hit.blob(), { status: 200, statusText: "OK (cache)", headers });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  const net = fetch(request).then((res) => {
    if (res.ok && res.type === "basic") cache.put(request, res.clone());
    return res;
  }).catch(() => null);
  if (hit) return hit;
  const res = await net;
  if (res) return res;
  if (request.mode === "navigate") return cache.match("index.html");
  return new Response("", { status: 504 });
}

function isJwCatalog(url) {
  const okHost = url.hostname === "raw.githubusercontent.com" || url.hostname === "woland-it.github.io";
  return okHost && url.pathname.includes("/gdzie-obejrzec/") && /\.json$/.test(url.pathname);
}
async function staleWhileRevalidateData(request) {
  const cache = await caches.open(DATA_CACHE);
  const hit = await cache.match(request.url);
  const net = fetch(request).then((res) => {
    if (res.ok) cache.put(request.url, res.clone());
    return res;
  }).catch(() => null);
  if (hit) return hit;
  const res = await net;
  if (res) return res;
  throw new Error("offline");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (isJwCatalog(url)) { event.respondWith(staleWhileRevalidateData(req)); return; }
  if (isData(url)) { event.respondWith(networkFirst(req)); return; }
  if (url.origin === self.location.origin && url.pathname.startsWith(new URL(self.registration.scope).pathname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});
