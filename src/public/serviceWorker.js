const CACHE = "pcdb";

const OFFLINE_PRODUCTS = "/offline/products";
const OFFLINE_META = "/offline/meta";

const SHELL = [
  "/",
  "/index.html",
  "/style.css",
  "/app.js",
  "/index.js",
  "/manifest.json",
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/favicon-32.png",
  "/icons/search.png",
  "/icons/icon-sun.png",
  "/icons/icon-moon.png",
  "/icons/logo.png",
  "/icons/logo-dark.png",
  "/icons/logo-mark.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  let request = event.request;

  if (request.method !== "GET") {
    return;
  }

  let url = new URL(request.url);

  if (url.pathname.startsWith("/products") || url.pathname.startsWith("/live")) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(cacheFirst(request));
});

async function rememberGoodResponse(url, response) {
  let cache = await caches.open(CACHE);
  if (url.pathname === "/products/meta") {
    await cache.put(OFFLINE_META, response.clone());
  } else if (url.pathname === "/products") {
    await cache.put(OFFLINE_PRODUCTS, response.clone());
  }
}

async function savedResponse(url) {
  let cache = await caches.open(CACHE);
  if (url.pathname === "/products/meta") {
    return (await cache.match(OFFLINE_META)) || null;
  }
  if (url.pathname === "/products") {
    return (await cache.match(OFFLINE_PRODUCTS)) || null;
  }
  return null;
}

async function cacheFirst(request) {
  let cached = await caches.match(request);
  if (cached) {
    return cached;
  }

  try {
    let response = await fetch(request);
    if (response.ok && response.type === "basic") {
      let cache = await caches.open(CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return caches.match("/offline.html");
  }
}

async function networkFirst(request) {
  let url = new URL(request.url);

  try {
    let response = await fetch(request);
    if (response.ok) {
      await rememberGoodResponse(url, response);
    }
    return response;
  } catch (error) {
    let cached = await caches.match(request);
    if (cached) {
      return cached;
    }

    let saved = await savedResponse(url);
    if (saved) {
      return saved;
    }

    return new Response(JSON.stringify({ error: "offline", products: [] }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}
