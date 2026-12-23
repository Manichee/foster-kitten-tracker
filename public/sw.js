// Service worker: lets the installed app open with no signal.
// App files are fetched from the server first (so after a redeploy the phone gets the new version, as
// before), and a copy of each is kept. If the server can't be reached, or takes longer than WAIT ms, the
// kept copy is used. A page that opened from the kept copies loads all its scripts from them too, so it
// never mixes an old page with new scripts. Data (/api/...) is never cached here: the app keeps its own
// copy on the phone and uploads changes when the server is back (see push() in app/store.js).
// Only works over HTTPS (or localhost): browsers don't run service workers on plain http://IP addresses.
const CACHE = "kt-app", WAIT = 4000;
const offlineClients = new Set();          // pages that opened from the kept copies

// Keep a copy of the page and every local file it links to (scripts, manifest, icons). The list is read
// from index.html itself, so a new script added to the page is picked up without editing this file.
async function keepShell() {
  const c = await caches.open(CACHE);
  const r = await fetch("/", { cache: "no-cache" });
  if (!r.ok) return;
  const html = await r.clone().text();
  await c.put("/", r);
  const urls = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) urls.add(new URL(m[1], location.origin).pathname);
  await Promise.all([...urls].filter(u => !u.startsWith("/api/") && u !== "/").map(async u => {
    try { const f = await fetch(u, { cache: "no-cache" }); if (f.ok) await c.put(u, f); } catch (e) {}
  }));
}

self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(keepShell().catch(() => {})); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// Server first; the kept copy if the server fails or is slow. A good answer refreshes the kept copy.
// Resolves to { r: Response, kept: true if it came from the phone's copy }.
function serverFirst(e, key) {
  const net = fetch(e.request).then(async r => {
    if (r.ok) { const c = await caches.open(CACHE); await c.put(key, r.clone()); }
    return r;
  });
  e.waitUntil(net.then(() => {}, () => {}));               // let the refresh finish even if the copy was used
  const kept = async () => { const k = await caches.match(key); return k ? { r: k, kept: true } : null; };
  const fromNet = net.then(r => ({ r, kept: false }));
  const slow = new Promise(ok => setTimeout(ok, WAIT)).then(kept);
  return new Promise(done => {
    let waiting = 2;
    const fail = () => { if (--waiting === 0) done({ r: new Response("Offline, and this file isn't saved on the phone yet.", { status: 503, headers: { "Content-Type": "text/plain" } }), kept: false }); };
    fromNet.then(done, () => kept().then(k => k ? done(k) : fail()));
    slow.then(k => k ? done(k) : fail());               // no copy yet: keep waiting for the server
  });
}

self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname === "/healthz" || /^\/public(\/|$)/.test(u.pathname)) return;   // the public page is not part of the app
  if (e.request.mode === "navigate") {
    // Every page of the app is index.html (routes are #hashes), so any navigation can use the kept "/".
    e.respondWith(serverFirst(e, "/").then(({ r, kept }) => {
      if (e.resultingClientId && kept) offlineClients.add(e.resultingClientId);
      return r;
    }));
    return;
  }
  if (offlineClients.has(e.clientId)) {     // page came from the kept copies: keep its scripts matched
    e.respondWith(caches.match(u.pathname).then(k => k || serverFirst(e, u.pathname).then(x => x.r)));
    return;
  }
  e.respondWith(serverFirst(e, u.pathname).then(x => x.r));
});
