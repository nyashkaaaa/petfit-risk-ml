// PetFit service worker: the installed app opens fast and without internet.
// Predictions always come from the server, so /api is never cached.
const CACHE = "petfit-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(fetch("/").then(savePage).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page sends the files it has already loaded, so the very first visit is enough to work offline.
self.addEventListener("message", (e) => {
  const files = (e.data?.files ?? []).filter((u) => u.startsWith(location.origin + "/assets/"));
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(files.map((u) => c.add(u).catch(() => undefined)))));
});

/** Save the page only if it is really PetFit: a waking free server can answer with its own "loading" page. */
async function savePage(res) {
  const ours = res.ok && (await res.clone().text()).includes('id="root"');
  if (ours) await (await caches.open(CACHE)).put("/", res.clone());
  return ours ? res : null;
}

/** Newest page from the network; the saved copy if there is no internet or no answer in 3 seconds. */
async function openPage(request) {
  const saved = await caches.match("/");
  const fresh = fetch(request).then(async (r) => (await savePage(r)) ?? saved ?? r);
  if (!saved) return fresh;
  const late = new Promise((done) => setTimeout(done, 3000, saved));
  return Promise.race([fresh.catch(() => saved), late]);
}

async function save(key, res) {
  if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api")) return;

  if (e.request.mode === "navigate") {
    if (url.pathname !== "/") return; // e.g. /docs
    e.respondWith(openPage(e.request));
    return;
  }
  // Built files have a hash in the name and never change: saved copy first.
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((r) => save(e.request, r))));
  }
});
