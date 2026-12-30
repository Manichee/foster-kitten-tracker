// Zero-dependency server: serves the web app and stores data in a JSON file.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || "/data";
const FILE = path.join(DATA_DIR, "kittens.json");
const USER = process.env.AUTH_USER, PASS = process.env.AUTH_PASS; // optional basic auth
const PUB = path.join(__dirname, "public");
const { ymd, badData } = require("./public/util.js");
const KTAlerts = require("./public/alerts.js");      // the same alert math the app uses, for /api/summary
const KTAdopt = require("./public/adopt.js");      // which photos a kitten uses (main and extra)
const KTCare = require("./public/care.js");          // overdue feeds and medication doses, also for /api/summary
const KTSymptoms = require("./public/symptoms.js");  // a symptom together with a weight drop, also for /api/summary
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".js": "text/javascript", ".css": "text/css; charset=utf-8", ".webmanifest": "application/manifest+json" };
const publicPage = require("./public-page.js");
const calendar = require("./calendar.js"), feed = calendar.store(DATA_DIR);   // the calendar feed and its secret link
const PHOTOS = path.join(DATA_DIR, "photos");
fs.mkdirSync(PHOTOS, { recursive: true });
let SECRET = (process.env.PROXY_SECRET || "").trim();        // lets a login proxy such as Authelia sign people in, see auth.js
if (SECRET && SECRET.length < 20) { console.error("PROXY_SECRET is ignored: use at least 20 characters."); SECRET = ""; }
const auth = require("./auth.js")({ dir: DATA_DIR, needCode: !USER, proxySecret: SECRET });   // a sign-in for each person, once turned on
// Every save carries the revision it was based on. A save based on an older revision is refused (409)
// with the current data, so a phone can merge its changes instead of overwriting another phone's.
// load() gives the data file as it is now: { text, d, rev, error }. It is read again only when the file changed, so
// it is cheap to call and a file put back by hand is picked up without a restart. No file yet is an empty tracker.
// A file that can't be read or isn't tracker data sets error: nothing is served from it or saved over it.
// The data file's size is reported in Settings and to Home Assistant (/api/summary), with a warning from DATA_WARN on:
// a save larger than DATA_MAX is refused, so the warning leaves time to act (see README, "If the data file gets large").
const DATA_MAX = 5e6, DATA_WARN = 4e6;
const sizeInfo = bytes => ({ dataBytes: bytes, dataWarnBytes: DATA_WARN, dataMaxBytes: DATA_MAX, dataLarge: bytes >= DATA_WARN });
let cache = { key: "" };
function load() {
  let key;
  try { const st = fs.statSync(FILE); key = st.mtimeMs + "/" + st.size + "/" + st.ino; }
  catch (e) { key = e.code === "ENOENT" ? "none" : "error " + e.message; }
  if (key === cache.key) return cache;
  cache = { key, text: "{}", d: {}, rev: 0, error: null, bytes: 0 };
  try { cache.bytes = fs.statSync(FILE).size; } catch (e) {}
  if (key === "none") return cache;
  try {
    const text = fs.readFileSync(FILE, "utf8"), d = JSON.parse(text);
    if (!d || typeof d !== "object" || (d.kittens !== undefined && !Array.isArray(d.kittens))) throw new Error("not kitten tracker data");
    Object.assign(cache, { text, d, rev: d.rev || 0 });
  } catch (e) {
    cache.error = e.message;
    console.error("The data file " + FILE + " is damaged or can't be read, so saves are refused until it is fixed (see README, \"If the data file is damaged\"): " + e.message);
  }
  return cache;
}
load();
// Log a failing save once, not at every retry from every phone.
let lastSaveError = "";
function saveFailed(m) { if (m !== lastSaveError) console.error(m); lastSaveError = m; }

// Compare hashes in constant time, so response timing does not leak how much of a guess was right.
const hash = s => crypto.createHash("sha256").update(String(s)).digest();
const sameText = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
function authed(req) {
  if (!USER) return true;
  const h = req.headers.authorization || "";
  if (!h.startsWith("Basic ")) return false;
  const [u, ...p] = Buffer.from(h.slice(6), "base64").toString().split(":");
  const userOk = sameText(u, USER), passOk = sameText(p.join(":"), PASS || "");   // check both, always
  return userOk && passOk;
}
function writeData(text) {            // atomic write + one rolling daily backup
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, FILE);
  try { dailyBackup(); } catch (e) { console.error("Daily backup in " + DATA_DIR + " failed: " + e.message); }   // the save itself worked
}
function dailyBackup() {
  const bak = path.join(DATA_DIR, "backup-" + new Date().toISOString().slice(0, 10) + ".json");
  if (!fs.existsSync(bak)) fs.copyFileSync(FILE, bak);
  const old = fs.readdirSync(DATA_DIR).filter(f => f.startsWith("backup-")).sort().slice(0, -14);
  old.forEach(f => fs.unlinkSync(path.join(DATA_DIR, f)));
  prunePhotos(PHOTOS, DATA_DIR, /^(kittens|backup-.*)\.json$/);
}
// Kitten photos are JPEG files in /data/photos, named by a hash of their bytes (kitten.photo = that name
// without .jpg), so the data file stays small and a photo never changes once saved. A photo is deleted only
// when no kitten uses it in the data file or in any backup still kept, and it is over two days old (so a
// photo uploaded by a phone that has not saved yet is not removed).
const PHOTO_ID = /^[0-9a-f]{32}$/;
function photoIds(dir, files) {
  const ids = new Set();
  fs.readdirSync(dir).filter(f => files.test(f)).forEach(f => {
    try { (JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).kittens || []).forEach(k => { if (k) KTAdopt.allPhotos(k).forEach(p => ids.add(p)); }); }
    catch (e) {}
  });
  return ids;
}
function prunePhotos(photoDir, jsonDir, files) {
  try {
    const keep = photoIds(jsonDir, files), old = Date.now() - 2 * 864e5;
    fs.readdirSync(photoDir).forEach(f => {
      const p = path.join(photoDir, f);
      if (!keep.has(f.replace(/\.jpg$/, "")) && fs.statSync(p).mtimeMs < old) fs.unlinkSync(p);
    });
  } catch (e) { console.error("Photo cleanup in " + photoDir + " failed: " + e.message); }
}
// Optional second copy somewhere else (BACKUP_DIR, e.g. a NAS share mounted at /backup): after each save
// and every hour, today's copy there is refreshed if the data changed; BACKUP_KEEP (default 30) days are kept.
// If the folder is missing or not writable the app keeps working and Settings shows the error.
const BACKUP_DIR = process.env.BACKUP_DIR || "", BACKUP_KEEP = Math.max(1, parseInt(process.env.BACKUP_KEEP, 10) || 30);
const off = { dir: BACKUP_DIR, keep: BACKUP_KEEP, last: null, file: null, error: null, copiedMtime: 0 };
function offsite() {
  if (!BACKUP_DIR || !fs.existsSync(FILE)) return;
  try {
    if (load().error) throw new Error("kittens.json is damaged, so it was not copied");   // keep the good copy there
    const m = fs.statSync(FILE).mtimeMs;
    if (m === off.copiedMtime) return;                    // nothing new since the last copy
    const d = new Date(), day = ymd(d);
    const name = "kittens-" + day + ".json", dest = path.join(BACKUP_DIR, name), tmp = dest + ".tmp";
    if (!fs.statSync(BACKUP_DIR).isDirectory()) throw new Error("not a folder");
    fs.copyFileSync(FILE, tmp); fs.renameSync(tmp, dest);
    fs.readdirSync(BACKUP_DIR).filter(f => /^kittens-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(0, -BACKUP_KEEP)
      .forEach(f => fs.unlinkSync(path.join(BACKUP_DIR, f)));
    const pdir = path.join(BACKUP_DIR, "photos");             // photos go to <BACKUP_DIR>/photos, new ones only
    fs.mkdirSync(pdir, { recursive: true });
    fs.readdirSync(PHOTOS).filter(f => !fs.existsSync(path.join(pdir, f))).forEach(f => {
      fs.copyFileSync(path.join(PHOTOS, f), path.join(pdir, f + ".tmp")); fs.renameSync(path.join(pdir, f + ".tmp"), path.join(pdir, f));
    });
    prunePhotos(pdir, BACKUP_DIR, /^kittens-\d{4}-\d\d-\d\d\.json$/);
    Object.assign(off, { last: d.toISOString(), file: name, error: null, copiedMtime: m });
  } catch (e) {
    if (off.error !== e.message) console.error("Backup copy to " + BACKUP_DIR + " failed: " + e.message);
    off.error = e.message; off.copiedMtime = 0;
  }
}
if (BACKUP_DIR) { offsite(); setInterval(offsite, 36e5).unref(); }

// /public, /public/adopted and /public/photo/<id>.jpg: open to everyone, so it answers before any sign-in check. See public-page.js.
function servePublic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end(); }
  const { d } = load();
  const gone = /^\/public\/adopted\/?$/.test(url);
  if (gone || url === "/public" || url === "/public/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" });
    return res.end(publicPage.page(d, Date.now(), gone));
  }
  const c = url.match(/^\/public\/calendar\/([\w-]{1,200})\.ics$/);        // the calendar feed: the secret in the link is the key
  if (c) {
    const { d, error } = load();
    if (!feed.matches(c[1])) { res.writeHead(404); return res.end("Not found"); }
    if (error) { res.writeHead(503); return res.end("The tracker can't read its data"); }   // an error, so the calendar keeps what it had
    res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, no-store", "Content-Disposition": 'inline; filename="kitten-care.ics"' });
    return res.end(req.method === "HEAD" ? undefined : calendar.ics(d));
  }
  const m = url.match(/^\/public\/photo\/([0-9a-f]{32})\.jpg$/), f = m && path.join(PHOTOS, m[1] + ".jpg");
  if (!m || !publicPage.mayShow(d, m[1]) || !fs.existsSync(f)) { res.writeHead(404); return res.end("Not found"); }
  // "private" keeps shared caches such as Cloudflare from holding on to a photo after the kitten is hidden again.
  res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300" });
  return fs.createReadStream(f).pipe(res);
}
function answer(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  if (req.url === "/healthz") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); } // Docker health check; no login, no data
  const url = req.url.split("?")[0], api = url.startsWith("/api/");
  if (url === "/public" || url.startsWith("/public/")) return servePublic(req, res, url);
  // A browser says when another site (or another app on the same domain) sent the request; only our own page may change things.
  const from = req.headers["sec-fetch-site"];
  if (api && req.method !== "GET" && from && from !== "same-origin" && from !== "none") { res.writeHead(403); return res.end("Not allowed from another site"); }
  // With people set up, the app's files are open (they hold no data, and the sign-in screen needs them) and the data
  // needs a signed-in person. Without, it is the optional shared password (AUTH_USER) for everything, as before.
  const me = auth.on() ? auth.who(req) : { role: "owner" };
  const summaryOk = url === "/api/summary" && req.method === "GET" && auth.on() && (auth.isKey(req) || (USER && authed(req)));
  if (!auth.on() && !authed(req)) { res.writeHead(401, { "WWW-Authenticate": 'Basic realm="Kitten Tracker"' }); return res.end("Login required"); }
  if (auth.handle(req, res, url)) return;
  if (api && !me && !summaryOk) { res.writeHead(401, { "Content-Type": "text/plain", "X-Kitten-Tracker": "1" }); return res.end("Login required"); }
  const broken = m => { res.writeHead(500, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify({ error: m })); };
  const refuse = () => { res.writeHead(403, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: "not allowed" })); };
  if (url === "/api/summary" && req.method === "GET") {
    const { d, error, bytes } = load();
    let sum;
    try { if (!error) sum = KTSymptoms.summarize(KTCare.summarize(KTAlerts.summary(d), d), d); } catch (e) { saveFailed("/api/summary failed: " + e.message); }
    // Still a normal answer, marked critical, so the Home Assistant alert people already have goes off.
    if (!sum) sum = { ...KTAlerts.summary({}), careOverdue: 0, symptomAlerts: 0, status: "critical", message: "Kitten tracker can't read its data. Check the kitten-tracker container's log." };
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ ...sum, ...sizeInfo(bytes) }));   // the size never changes status or message: it is not about a kitten
  }
  if (url === "/api/rev" && req.method === "GET") {           // cheap "did another phone save?" check
    const { rev, error } = load();
    if (error) return broken("data file damaged");
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ rev }));
  }
  if (url === "/api/data") {
    if (req.method === "GET") {
      const { text, error } = load();
      if (error) return broken("data file damaged");
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(text);
    }
    if (req.method === "PUT") {
      if (me.role === "view") return refuse();
      const parts = []; let size = 0;                       // joined as bytes: a letter like é can be split between two pieces
      req.on("data", c => { parts.push(c); size += c.length; if (size > DATA_MAX) req.destroy(); });
      req.on("end", () => {
        let d, bad;
        try { d = JSON.parse(Buffer.concat(parts).toString("utf8")); bad = badData(d); } catch (e) { bad = "not JSON"; }
        if (bad) { saveFailed("Refused a save that isn't valid tracker data: " + bad); res.writeHead(400); return res.end("Invalid data"); }
        try {
          const cur = load();
          if (cur.error) return broken("data file damaged");
          if ((d.rev || 0) !== cur.rev) {
            res.writeHead(409, { "Content-Type": "application/json", "Cache-Control": "no-store" });
            return res.end(cur.text);
          }
          if (me.role === "helper" && !auth.helperMay(cur.d, d)) return refuse();
          d.rev = cur.rev + 1;
          writeData(JSON.stringify(d));
          lastSaveError = "";
          offsite();
          res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ ok: true, rev: d.rev }));
        } catch (e) { saveFailed("Saving to " + FILE + " failed: " + e.message); if (!res.headersSent) broken("could not save"); }
      });
      return;
    }
    res.writeHead(405); return res.end();
  }
  if (url === "/api/photos" && req.method === "POST") {     // body: the JPEG itself (the app shrinks it first)
    if (me.role !== "owner") return refuse();
    const parts = []; let size = 0, big = false;
    req.on("data", c => { size += c.length; if (size > 4e6) big = true; else parts.push(c); });
    req.on("end", () => {
      const buf = Buffer.concat(parts);
      if (big) { res.writeHead(413); return res.end("Photo too large"); }
      if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) { res.writeHead(400); return res.end("Not a JPEG"); }
      const id = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 32), f = path.join(PHOTOS, id + ".jpg");
      try {
        if (fs.existsSync(f)) fs.utimesSync(f, new Date(), new Date());   // same photo again: just mark it fresh
        else { fs.writeFileSync(f + ".tmp", buf); fs.renameSync(f + ".tmp", f); }
      } catch (e) { console.error("Saving a photo in " + PHOTOS + " failed: " + e.message); res.writeHead(500); return res.end("Could not save photo"); }
      res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ id }));
    });
    return;
  }
  const pm = url.match(/^\/api\/photos\/([0-9a-f]{32})\.jpg$/);
  if (pm && req.method === "GET") {
    const f = path.join(PHOTOS, pm[1] + ".jpg");
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end("Not found"); }
    // Named by content, so it never changes: the phone may keep it for good (private: behind the login).
    res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" });
    return fs.createReadStream(f).pipe(res);
  }
  if (url === "/api/backup-status" && req.method === "GET") {   // for Settings: is the second copy working?
    if (me.role !== "owner") return refuse();
    const { copiedMtime, ...st } = off;
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    return res.end(JSON.stringify({ ...st, ...sizeInfo(load().bytes) }));
  }
  if (url === "/api/calendar" && (req.method === "GET" || req.method === "POST")) {   // Settings: the feed's link; POST turns it on, off or makes a new link
    if (me.role !== "owner") return refuse();
    const send = () => { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify({ path: feed.token() ? "/public/calendar/" + feed.token() + ".ics" : "" })); };
    if (req.method === "GET") return send();
    let text = "";
    req.on("data", c => { if (text.length < 1000) text += c; });
    req.on("end", () => {
      let act; try { act = JSON.parse(text).action; } catch (e) {}
      if (act !== "on" && act !== "new" && act !== "off") { res.writeHead(400); return res.end("Unknown action"); }
      try { if (act === "off") feed.off(); else if (act === "new" || !feed.token()) feed.fresh(); }
      catch (e) { console.error("Saving the calendar link in " + DATA_DIR + " failed: " + e.message); return broken("could not save"); }
      send();
    });
    return;
  }
  const rel = url === "/" ? "/index.html" : url;
  const f = path.normalize(path.join(PUB, rel));
  if (!f.startsWith(PUB + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("Not found"); }
  // App files: the phone may keep a copy but must check with the server each time ("no-cache"), so after a
  // redeploy it never runs an old page with new scripts. An unchanged file is answered with a tiny 304.
  const st = fs.statSync(f), etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const head = { "Cache-Control": "no-cache", ETag: etag };
  if (req.headers["if-none-match"] === etag) { res.writeHead(304, head); return res.end(); }
  res.writeHead(200, { ...head, "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}
http.createServer((req, res) => {
  try { answer(req, res); }                            // one bad request must not stop the server for everyone
  catch (e) { console.error(req.method + " " + req.url.split("?")[0] + " failed: " + e.message); if (!res.headersSent) res.writeHead(500); res.end(); }
}).listen(PORT, () => console.log("Kitten Tracker on :" + PORT + ", data in " + DATA_DIR + (auth.code ? "\nSign-in is off. Setup code to turn it on (Settings -> People): " + auth.code : "")));
