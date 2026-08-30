// Service worker: makes the game launch instantly from the home screen.
//
// This is deliberately NOT an offline-first worker. The game is multiplayer —
// without Supabase there is no room to join — so pretending to work offline
// would only hide the real problem. What it does is cache the app shell so a
// launch doesn't wait on the network, and get out of the way of everything else.
//
// Two rules keep it out of trouble:
//   1. Cross-origin requests are never touched. Supabase, Datamuse and the fonts
//      go straight to the network. A cached API response would be a stale game.
//   2. The HTML document is network-first. Vite fingerprints its assets, so a
//      stale index.html would point at filenames that no longer exist and the
//      app would boot to a white screen. Fresh HTML always wins; the cached copy
//      is only there for when the network isn't.

const VERSION = "v1";
const SHELL = `impostor-shell-${VERSION}`;   // documents and icons
const ASSETS = `impostor-assets-${VERSION}`; // fingerprinted /assets/* files
const MAX_ASSETS = 60;                       // a few deploys' worth, then reset

const SHELL_URLS = [
  "/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  // Best effort: one 404 here shouldn't abort the whole install.
  event.waitUntil(
    caches.open(SHELL).then((cache) =>
      Promise.allSettled(SHELL_URLS.map((url) => cache.add(url)))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith("impostor-") && n !== SHELL && n !== ASSETS)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// Deliberately no skipWaiting: a new worker takes over on the next launch
// instead of swapping itself in underneath a game in progress. Nothing is lost
// by waiting, because the document is network-first either way.

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length <= max) return;
  await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;   // Supabase, Datamuse, fonts

  // Documents: network first, cache as a safety net.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        const cache = await caches.open(SHELL);
        cache.put("/", fresh.clone());
        return fresh;
      } catch {
        return (await caches.match("/")) ?? Response.error();
      }
    })());
    return;
  }

  // Fingerprinted build output never changes under the same name, so once it is
  // cached there is no reason to ask again.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith((async () => {
      const hit = await caches.match(request);
      if (hit) return hit;
      const fresh = await fetch(request);
      if (fresh.ok) {
        const cache = await caches.open(ASSETS);
        await cache.put(request, fresh.clone());
        trimCache(ASSETS, MAX_ASSETS);
      }
      return fresh;
    })());
    return;
  }

  // Icons and the manifest: serve what we have, refresh in the background.
  event.respondWith((async () => {
    const hit = await caches.match(request);
    const network = fetch(request).then((res) => {
      if (res.ok) caches.open(SHELL).then((c) => c.put(request, res.clone()));
      return res;
    }).catch(() => hit ?? Response.error());
    return hit ?? network;
  })());
});
