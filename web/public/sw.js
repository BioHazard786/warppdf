// Offline support: caches the app itself. User files never pass through here.
const CACHE = `warppdf-${new URL(location.href).searchParams.get("v")}`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("warppdf-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// What the page loaded before this worker controlled it, then everything reachable from there: every page,
// the chunks each one loads, and the PDF engines (worker and wasm) those chunks load, so all tools work offline.
self.addEventListener("message", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => precache(cache, event.data)));
});

// Links in a page; chunks, workers and wasm named in a script.
const LINKS = [
  [/^text\/html/, /(?:href|src)="(\/[^"]*)"/g],
  [/javascript/, /[`"'](\/assets\/[^`"'\s]+)[`"']/g],
];
// Crawled once per worker lifetime: nothing under one build id changes.
const seen = new Set();

async function precache(cache, urls) {
  await Promise.allSettled(
    urls.map(async (href) => {
      const url = new URL(href, location.origin).href;
      if (new URL(url).origin !== location.origin || seen.has(url)) return;
      seen.add(url);
      try {
        let response = await cache.match(url, { ignoreVary: true });
        if (!response) {
          response = await fetch(url);
          if (response.status !== 200) return;
          await cache.put(url, response.clone());
        }
        const type = response.headers.get("content-type") ?? "";
        const links = LINKS.find(([kind]) => kind.test(type))?.[1];
        if (links)
          await precache(
            cache,
            [...(await response.text()).matchAll(links)].map((m) => m[1]),
          );
      } catch (error) {
        seen.delete(url); // offline or out of space: the next page load tries again
        throw error;
      }
    }),
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  event.respondWith(respond(event, url.pathname.startsWith("/assets/")));
});

// Hashed assets never change, so the cache answers first. Everything else asks the network first.
async function respond(event, hashed) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  const cached = () => cache.match(request, { ignoreVary: true });
  if (hashed) {
    const hit = await cached();
    if (hit) return hit;
  }
  try {
    const response = await fetch(request);
    if (response.status === 200)
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const hit = await cached();
    if (hit) return hit;
    throw error;
  }
}
