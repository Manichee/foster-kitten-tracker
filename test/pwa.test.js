// Run with: node --test
// Checks for the installable, works-offline app (public/manifest.json, public/sw.js).
const test = require("node:test"), assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");
const PUB = path.join(__dirname, "..", "public");

test("every icon in the manifest exists, including the PNG sizes phones need to install", () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, "manifest.json"), "utf8"));
  assert.strictEqual(m.start_url, "/"); assert.strictEqual(m.display, "standalone");
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(PUB, i.src)), i.src + " is missing");
  const sizes = m.icons.filter(i => i.type === "image/png").map(i => i.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  assert.ok(m.icons.some(i => i.purpose === "maskable"));
});

test("the page registers the service worker and links an iPhone home screen icon that exists", () => {
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  assert.match(fs.readFileSync(path.join(PUB, "app", "main.js"), "utf8"), /serviceWorker\.register\("\/sw\.js"\)/);
  const icon = html.match(/rel="apple-touch-icon" href="([^"]+)"/);
  assert.ok(icon && fs.existsSync(path.join(PUB, icon[1])));
});

test("the service worker keeps every local file the page links to, and never the data", () => {
  // keepShell() reads its list from index.html with this pattern; check it finds every script.
  const sw = fs.readFileSync(path.join(PUB, "sw.js"), "utf8"), html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  const re = new RegExp(sw.match(/html\.matchAll\(\/(.+)\/g\)/)[1], "g");
  const found = [...html.matchAll(re)].map(m => m[1]);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(scripts.length > 0);
  for (const s of scripts) assert.ok(found.includes(s), s + " would not be kept for offline use");
  for (const f of found) assert.ok(fs.existsSync(path.join(PUB, f)), f + " is missing");
  assert.ok(found.includes("/app.css"));
  assert.match(sw, /startsWith\("\/api\/"\)/);
});
