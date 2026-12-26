// Keeps the whole app on the device so it opens with no connection. Data lives in IndexedDB, not here.
const CACHE = "2027-" + new URL(location).searchParams.get("v");

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch("/", { cache: "reload" });
    const html = await page.clone().text();
    await cache.put("/", page);
    const assets = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)].map((m) => m[0]));
    for (const css of [...assets].filter((a) => a.endsWith(".css"))) {
      const text = await (await fetch(css)).text();
      for (const m of text.matchAll(/url\(([^)]+)\)/g)) {
        const ref = m[1].replace(/["']/g, "");
        if (!ref.startsWith("data:")) assets.add(new URL(ref, location.origin + css).pathname); // inline images are already in the file
      }
    }
    await cache.addAll([...assets, "/manifest.webmanifest", "/icons/180.png", "/icons/192.png"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (e.request.mode === "navigate") {
    e.respondWith((async () => {
      // newest page when the network answers quickly; the saved copy otherwise.
      // A new page registers a new worker, which saves all of its files before replacing this copy.
      try {
        const res = await fetch(e.request, { signal: AbortSignal.timeout(2500) });
        if (res.ok) return res;
      } catch {}
      return (await (await caches.open(CACHE)).match("/")) || fetch(e.request);
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && url.pathname.startsWith("/_next/static/")) (await caches.open(CACHE)).put(e.request, res.clone());
    return res;
  })());
});
