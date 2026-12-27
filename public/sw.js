// Only public app assets are stored. Never persist an authenticated document,
// API response, or React Server Components payload in Cache Storage.
const CORE_CACHE = "bearvault-static-v4";
const IMMUTABLE_CACHE = "bearvault-immutable-v1";
const CORE = [
  "/offline.html",
  "/vault-mark.svg",
  "/icon.png",
  "/apple-icon.png",
  "/manifest.webmanifest",
  "/appearance/material-dark.webp",
  "/appearance/material-light.webp",
  "/appearance/material-dark-phone.webp",
  "/appearance/material-light-phone.webp",
];
const MAX_IMMUTABLE = 160;

function assetCache(request) {
  if (
    request.method !== "GET" ||
    request.headers.has("authorization") ||
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch")
  )
    return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.searchParams.has("_rsc"))
    return null;
  if (url.pathname.startsWith("/_next/static/")) return IMMUTABLE_CACHE;
  return CORE.includes(url.pathname) && !url.search ? CORE_CACHE : null;
}

function canStore(response) {
  return (
    response.ok &&
    !response.redirected &&
    !/\b(?:private|no-store)\b/i.test(
      response.headers.get("cache-control") || "",
    ) &&
    !/text\/x-component/i.test(response.headers.get("content-type") || "")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CORE_CACHE);
      await cache.add("/offline.html");
      await Promise.allSettled(CORE.slice(1).map((path) => cache.add(path)));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.startsWith("bearvault-") &&
                  key !== CORE_CACHE &&
                  key !== IMMUTABLE_CACHE,
              )
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    new URL(request.url).origin !== self.location.origin
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match("/offline.html", { cacheName: CORE_CACHE })) ||
          Response.error(),
      ),
    );
    return;
  }
  const name = assetCache(request);
  if (!name) return;

  // Clone before releasing the response to the browser. Keep the background
  // cache write alive without blocking rendering or consuming its response.
  const work = (async () => {
    const cache = await caches.open(name).catch(() => null);
    const cached = cache && (await cache.match(request).catch(() => null));
    if (cached) return { response: cached };
    const response = await fetch(request);
    return {
      response,
      cache,
      copy: cache && canStore(response) ? response.clone() : null,
    };
  })();
  event.respondWith(work.then(({ response }) => response));
  event.waitUntil(
    work
      .then(async ({ cache, copy }) => {
        if (!cache || !copy) return;
        await cache.put(request, copy);
        if (name === IMMUTABLE_CACHE) {
          const keys = await cache.keys();
          await Promise.all(
            keys
              .slice(0, Math.max(0, keys.length - MAX_IMMUTABLE))
              .map((key) => cache.delete(key)),
          );
        }
      })
      .catch(() => {}),
  );
});
