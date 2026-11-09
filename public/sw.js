/* VoyaPro service worker — offline app shell + runtime caching.
 * Plain JS on purpose: served from /sw.js, no build step.
 */

// The standalone packaging step stamps the Next build ID into this placeholder,
// so every release installs a matching offline document and matching chunks.
const VERSION = "voyapro-v4-__BUILD_ID__";
const SHELL_CACHE = `${VERSION}-shell`;
const STATIC_CACHE = `${VERSION}-static`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const OFFLINE_URL = "/offline";

const PRECACHE = [
  ...[1, 2, 3, 4].map(id => `/images/demo-avatars/${id}.webp`),
  "/manifest.webmanifest",
  "/images/flight.jpg",
  "/images/makkah.jpg",
  "/images/coast.jpg",
  "/images/desert.jpg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
];

const DOCUMENTS = ["/", OFFLINE_URL];

const ASSET_PATTERN = /(?:src|href)="([^"]+)"/g;

function collectAssets(html) {
  const assets = new Set(html.match(/\/_next\/static\/[^"\\\s<>]+\.(?:js|css|woff2)/g) || []);
  let match;
  while ((match = ASSET_PATTERN.exec(html))) {
    const value = match[1].replace(/&amp;/g, "&");
    if (value.startsWith("/_next/static/")) assets.add(value);
  }
  return [...assets];
}

/* Cache the document and every Next.js chunk it references, so the offline
 * screen is fully styled and hydrated even if it was never visited. */
async function precacheDocument(shellCache, staticCache, url) {
  const response = await fetch(new Request(url, { cache: "reload" }));
  if (!response || !response.ok) throw new Error(`Unable to prepare ${url}`);
  await shellCache.put(url, response.clone());
  const html = await response.text();
  await Promise.all(
    collectAssets(html).map((asset) =>
      staticCache.add(new Request(asset, { cache: "reload" })),
    ),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const staticCache = await caches.open(STATIC_CACHE);
      await precacheDocument(shellCache, staticCache, "/offline-app");
      await Promise.allSettled([
        ...PRECACHE.map((url) => shellCache.add(new Request(url, { cache: "reload" }))),
        ...DOCUMENTS.map((url) => precacheDocument(shellCache, staticCache, url)),
      ]);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("voyapro-") && !key.startsWith(VERSION))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function isCacheable(response) {
  if (!response || !response.ok) return false;
  const cacheControl = response.headers.get("cache-control") || "";
  return !cacheControl.includes("no-store");
}

async function put(cacheName, request, response) {
  if (!isCacheable(response)) return;
  const cache = await caches.open(cacheName);
  await cache.put(request, response.clone());
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    await put(cacheName, request, response);
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw new Error("offline");
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(request);
  const network = fetch(request)
    .then(async (response) => {
      await put(cacheName, request, response);
      return response;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

async function handleNavigation(request) {
  try {
    const response = await fetch(request);
    await put(SHELL_CACHE, request, response);
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;

    // Keep the requested URL. This document bundles all local screens and
    // resolves both static routes and newly-created record IDs in the browser.
    return (await caches.match("/offline-app")) || (await caches.match(OFFLINE_URL)) ||
      new Response("Ouvrez VoyaPro une fois en ligne pour préparer cet appareil.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never intercept dev-server internals or backend API calls.
  if (url.pathname.startsWith("/__next") || url.searchParams.has("_nextjs")) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      staleWhileRevalidate(request, STATIC_CACHE).catch(() => caches.match(request)),
    );
    return;
  }

  // RSC payloads power soft navigations: cache them so routes stay reachable offline.
  if (url.searchParams.has("_rsc")) {
    event.respondWith(networkFirst(request, RUNTIME_CACHE).catch(() => new Response("", { status: 503 })));
    return;
  }

  if (request.destination === "image" || request.destination === "font") {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
    return;
  }

  event.respondWith(networkFirst(request, RUNTIME_CACHE));
});
