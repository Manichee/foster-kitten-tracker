// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), http = require("node:http"), net = require("node:net");

// Ask the OS for a port nobody is using.
const freePort = () => new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
// Start server.js on a free port with a fresh data folder; stopped and cleaned up when the test ends.
async function start(t, env = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-"))) {
  const port = await freePort();
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "", ...env } });
  const stopped = new Promise(r => srv.once("exit", r));
  t.after(async () => { srv.kill(); await stopped; fs.rmSync(dir, { recursive: true, force: true }); });
  await new Promise((ok, fail) => { srv.stdout.once("data", ok); srv.once("exit", c => fail(new Error("server exited " + c))); });
  const base = `http://127.0.0.1:${port}`;
  let log = ""; srv.stderr.on("data", d => log += d);
  return {
    log: () => log, dir, base, stop: () => { srv.kill(); return stopped; },
    put: (d, h = {}) => fetch(base + "/api/data", { method: "PUT", headers: { "Content-Type": "application/json", ...h }, body: typeof d === "string" ? d : JSON.stringify(d) }),
    get: (p = "/api/data", h = {}) => fetch(base + p, { headers: h }),
    raw: p => new Promise((ok, fail) => http.get({ host: "127.0.0.1", port, path: p }, r => { r.resume(); ok(r.statusCode); }).on("error", fail)),
  };
}

test("server refuses a save based on an old revision", async t => {
  const s = await start(t);
  let r = await s.put({ rev: 0, set: {}, kittens: [{ id: "a" }] });
  assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).rev, 1);
  r = await s.put({ rev: 1, set: {}, kittens: [{ id: "a" }, { id: "b" }] });
  assert.strictEqual((await r.json()).rev, 2);
  r = await s.put({ rev: 1, set: {}, kittens: [] });              // a phone that missed revision 2
  assert.strictEqual(r.status, 409);
  const cur = await r.json();
  assert.strictEqual(cur.rev, 2); assert.strictEqual(cur.kittens.length, 2);
  r = await s.put({ set: {}, kittens: [] });                      // an old app with no revision
  assert.strictEqual(r.status, 409);
  assert.strictEqual((await (await s.get()).json()).kittens.length, 2);
});

test("a new server answers {} and the first save starts at revision 1", async t => {
  const s = await start(t);
  const r = await s.get();
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get("cache-control"), "no-store");
  assert.deepStrictEqual(await r.json(), {});
});

test("saves survive a restart and the revision carries on", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let s = await start(t, {}, dir);
  await s.put({ rev: 0, set: { warn: 3 }, kittens: [{ id: "a", name: "Dasher" }] });
  await s.stop();
  s = await start(t, {}, dir);
  const d = await (await s.get()).json();
  assert.strictEqual(d.rev, 1); assert.strictEqual(d.kittens[0].name, "Dasher");
  assert.strictEqual((await s.put({ rev: 0, set: {}, kittens: [] })).status, 409);
  assert.strictEqual((await s.put({ rev: 1, set: {}, kittens: [] })).status, 200);
});

test("bad saves are refused and leave the data alone", async t => {
  const s = await start(t);
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a" }] });
  assert.strictEqual((await s.put("not json")).status, 400);
  assert.strictEqual((await s.put({ rev: 1, set: {} })).status, 400);             // no kittens list
  assert.strictEqual((await s.put({ rev: 1, kittens: [] })).status, 400);         // no settings
  assert.strictEqual((await fetch(s.base + "/api/data", { method: "DELETE" })).status, 405);
  assert.strictEqual((await s.put({ rev: 1, set: null, kittens: [] })).status, 400);
  assert.strictEqual((await s.put({ rev: 1, set: {}, kittens: [null] })).status, 400);              // used to crash /api/summary
  assert.strictEqual((await s.put({ rev: 1, set: {}, kittens: [{ id: "a", w: [null] }] })).status, 400);
  const d = await (await s.get()).json();
  assert.strictEqual(d.rev, 1); assert.strictEqual(d.kittens.length, 1);
  assert.match(s.log(), /Refused a save .*bad "w" list/);
});

test("each save writes the data file atomically and keeps one backup per day", async t => {
  const s = await start(t);
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a" }] });
  await s.put({ rev: 1, set: {}, kittens: [{ id: "a" }, { id: "b" }] });
  const files = fs.readdirSync(s.dir).sort();
  assert.deepStrictEqual(files.filter(f => !f.startsWith("backup-")), ["kittens.json", "photos"]);
  const bak = files.filter(f => f.startsWith("backup-"));
  assert.strictEqual(bak.length, 1);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(s.dir, bak[0]))).rev, 1);   // first save of the day
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(s.dir, "kittens.json"))).rev, 2);
});

test("only the 14 newest backups are kept", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-"));
  for (let i = 1; i <= 20; i++) fs.writeFileSync(path.join(dir, `backup-2020-01-${String(i).padStart(2, "0")}.json`), "{}");
  const s = await start(t, {}, dir);
  await s.put({ rev: 0, set: {}, kittens: [] });
  const bak = fs.readdirSync(dir).filter(f => f.startsWith("backup-")).sort();
  assert.strictEqual(bak.length, 14);
  assert.strictEqual(bak[0], "backup-2020-01-08.json");                           // 13 old ones + today's
});

test("serves the app files and nothing outside them", async t => {
  const s = await start(t);
  let r = await s.get("/");
  assert.strictEqual(r.status, 200); assert.match(r.headers.get("content-type"), /text\/html/);
  const html = await r.text();
  for (const src of html.matchAll(/<script src="([^"]+)"/g)) {                    // every script the page loads exists
    r = await s.get("/" + src[1]);
    assert.strictEqual(r.status, 200, src[1]); assert.match(r.headers.get("content-type"), /javascript/);
  }
  assert.strictEqual((await s.get("/nope.html")).status, 404);
  assert.strictEqual(await s.raw("/../server.js"), 404);
  assert.strictEqual(await s.raw("/../public-page.js"), 404);                    // next to public/, and its name starts the same
  assert.strictEqual(await s.raw("/%2e%2e/server.js"), 404);
});

test("with AUTH_USER set, everything needs the password", async t => {
  const s = await start(t, { AUTH_USER: "tim", AUTH_PASS: "p:w" });
  const auth = u => ({ Authorization: "Basic " + Buffer.from(u).toString("base64") });
  let r = await s.get("/");
  assert.strictEqual(r.status, 401); assert.match(r.headers.get("www-authenticate"), /Basic/);
  assert.strictEqual((await s.get("/api/data", auth("tim:wrong"))).status, 401);
  assert.strictEqual((await s.put({ rev: 0, set: {}, kittens: [] })).status, 401);
  assert.strictEqual((await s.get("/api/data", auth("tim:p:w"))).status, 200);   // a colon in the password works
  assert.strictEqual((await s.put({ rev: 0, set: {}, kittens: [] }, auth("tim:p:w"))).status, 200);
});

test("app files must be rechecked each time, and unchanged ones get a 304", async t => {
  const s = await start(t);
  let r = await s.get("/merge.js");
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get("cache-control"), "no-cache");
  assert.strictEqual(r.headers.get("x-content-type-options"), "nosniff");
  const etag = r.headers.get("etag"); assert.ok(etag);
  r = await s.get("/merge.js", { "If-None-Match": etag });
  assert.strictEqual(r.status, 304);
  r = await s.get("/merge.js", { "If-None-Match": '"stale"' });
  assert.strictEqual(r.status, 200);
});

test("the health check answers without a login and shows no data", async t => {
  const s = await start(t, { AUTH_USER: "tim", AUTH_PASS: "pw" });
  const r = await s.get("/healthz");
  assert.strictEqual(r.status, 200); assert.strictEqual(await r.text(), "ok");
  assert.strictEqual((await s.get("/healthz?x")).status, 401);                    // only the exact path skips the login
  assert.strictEqual((await s.get("/api/data")).status, 401);
});

test("/api/summary reports status from the saved data, behind the password like everything else", async t => {
  const s = await start(t, { AUTH_USER: "tim", AUTH_PASS: "pw" });
  const auth = { Authorization: "Basic " + Buffer.from("tim:pw").toString("base64") };
  assert.strictEqual((await s.get("/api/summary")).status, 401);
  let r = await s.get("/api/summary", auth);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get("cache-control"), "no-store");
  assert.strictEqual((await r.json()).kittens, 0);
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a", name: "Pip", w: [] }] }, auth);
  const j = await (await s.get("/api/summary", auth)).json();
  assert.strictEqual(j.status, "due"); assert.strictEqual(j.needWeighing, 1); assert.match(j.message, /Pip/);
});

test("with BACKUP_DIR set, each save refreshes today's copy there and old copies are pruned", async t => {
  const bdir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-off-"));
  t.after(() => fs.rmSync(bdir, { recursive: true, force: true }));
  for (let i = 1; i <= 5; i++) fs.writeFileSync(path.join(bdir, `kittens-2020-01-0${i}.json`), "{}");
  fs.writeFileSync(path.join(bdir, "notes.txt"), "keep me");
  const s = await start(t, { BACKUP_DIR: bdir, BACKUP_KEEP: "3" });
  let st = await (await s.get("/api/backup-status")).json();
  assert.strictEqual(st.dir, bdir); assert.strictEqual(st.last, null); assert.strictEqual(st.error, null);
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a" }] });
  await s.put({ rev: 1, set: {}, kittens: [{ id: "a" }, { id: "b" }] });
  const files = fs.readdirSync(bdir).sort();
  assert.deepStrictEqual(files.filter(f => f.startsWith("kittens-2020")), ["kittens-2020-01-04.json", "kittens-2020-01-05.json"]);
  assert.ok(files.includes("notes.txt"));                                          // other files are left alone
  st = await (await s.get("/api/backup-status")).json();
  assert.ok(st.last); assert.strictEqual(JSON.parse(fs.readFileSync(path.join(bdir, st.file))).rev, 2);   // latest data
});

test("a missing backup folder doesn't stop saves, and the status says why", async t => {
  const s = await start(t, { BACKUP_DIR: path.join(os.tmpdir(), "kt-no-such-folder-" + process.pid) });
  assert.strictEqual((await s.put({ rev: 0, set: {}, kittens: [] })).status, 200);
  const st = await (await s.get("/api/backup-status")).json();
  assert.strictEqual(st.last, null); assert.match(st.error, /ENOENT|no such/i);
});

test("without BACKUP_DIR the status says it's off", async t => {
  const s = await start(t);
  assert.deepStrictEqual(await (await s.get("/api/backup-status")).json(), { dir: "", keep: 30, last: null, file: null, error: null, dataBytes: 0, dataWarnBytes: 4e6, dataMaxBytes: 5e6, dataLarge: false });
});

test("the service worker and PNG icons are served with the right types and no-cache", async t => {
  const s = await start(t);
  let r = await s.get("/sw.js");
  assert.strictEqual(r.status, 200); assert.match(r.headers.get("content-type"), /javascript/);
  assert.strictEqual(r.headers.get("cache-control"), "no-cache");
  r = await s.get("/icon-192.png");
  assert.strictEqual(r.status, 200); assert.strictEqual(r.headers.get("content-type"), "image/png");
});

// A tiny but real JPEG header, enough for the server's check.
const jpeg = n => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 7)]);
const upload = (s, body, type = "image/jpeg") => fetch(s.base + "/api/photos", { method: "POST", headers: { "Content-Type": type }, body });

test("photos upload to /data/photos by content hash and are served back", async t => {
  const s = await start(t);
  let r = await upload(s, jpeg(100));
  assert.strictEqual(r.status, 200);
  const { id } = await r.json();
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.ok(fs.existsSync(path.join(s.dir, "photos", id + ".jpg")));
  assert.strictEqual((await (await upload(s, jpeg(100))).json()).id, id);          // same bytes, same name
  r = await s.get(`/api/photos/${id}.jpg`);
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get("content-type"), "image/jpeg");
  assert.match(r.headers.get("cache-control"), /immutable/);
  assert.deepStrictEqual(Buffer.from(await r.arrayBuffer()), jpeg(100));
  assert.strictEqual((await s.get("/api/photos/" + "0".repeat(32) + ".jpg")).status, 404);
  assert.strictEqual((await s.get("/api/photos/..%2Fkittens.json")).status, 404);
});

test("non-JPEG and oversized photos are refused", async t => {
  const s = await start(t);
  assert.strictEqual((await upload(s, "<svg></svg>", "image/svg+xml")).status, 400);
  assert.strictEqual((await upload(s, jpeg(4.1e6))).status, 413);
  assert.deepStrictEqual(fs.readdirSync(path.join(s.dir, "photos")), []);
});

test("unused photos are removed after two days unless a kept backup still uses them", async t => {
  const s = await start(t);
  const ids = [];
  for (const n of [10, 20, 30, 50]) ids.push((await (await upload(s, jpeg(n))).json()).id);
  const [used, inBackup, unused, extra] = ids, file = id => path.join(s.dir, "photos", id + ".jpg");
  const old = new Date(Date.now() - 3 * 864e5);
  ids.forEach(id => fs.utimesSync(file(id), old, old));
  fs.writeFileSync(path.join(s.dir, "backup-2000-01-01.json"), JSON.stringify({ kittens: [{ id: "b", photo: inBackup }] }));
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a", photo: used, photos: [extra] }] });
  assert.ok(fs.existsSync(file(used)));
  assert.ok(fs.existsSync(file(extra)), "a kitten's extra photo was removed");
  assert.ok(fs.existsSync(file(inBackup)));
  assert.ok(!fs.existsSync(file(unused)));
  const fresh = (await (await upload(s, jpeg(40))).json()).id;                       // new, not saved yet: kept
  await s.put({ rev: 1, set: {}, kittens: [] });
  assert.ok(fs.existsSync(file(fresh)));
});

test("the second backup copy includes the photos", async t => {
  const bak = fs.mkdtempSync(path.join(os.tmpdir(), "kt-bak-"));
  t.after(() => fs.rmSync(bak, { recursive: true, force: true }));
  const s = await start(t, { BACKUP_DIR: bak });
  const { id } = await (await upload(s, jpeg(50))).json();
  await s.put({ rev: 0, set: {}, kittens: [{ id: "a", photo: id }] });
  assert.deepStrictEqual(fs.readFileSync(path.join(bak, "photos", id + ".jpg")), jpeg(50));
});

test("a letter split between two network pieces is stored intact", async t => {
  const s = await start(t), buf = Buffer.from(JSON.stringify({ set: {}, kittens: [{ id: "a", notes: "caf\u00e9" }] }));
  const cut = buf.indexOf(Buffer.from("\u00e9")) + 1;           // in the middle of the é
  await new Promise((ok, fail) => {
    const q = http.request(s.base + "/api/data", { method: "PUT", headers: { "Content-Length": buf.length } }, r => { r.resume(); r.on("end", ok); }).on("error", fail);
    q.setNoDelay(true); q.write(buf.subarray(0, cut)); setTimeout(() => q.end(buf.subarray(cut)), 100);
  });
  assert.strictEqual((await (await s.get()).json()).kittens[0].notes, "caf\u00e9");
});

test("/api/rev answers just the current revision", async t => {
  const s = await start(t);
  assert.deepStrictEqual(await (await s.get("/api/rev")).json(), { rev: 0 });
  await s.put({ set: {}, kittens: [] });
  assert.deepStrictEqual(await (await s.get("/api/rev")).json(), { rev: 1 });
});

test("a damaged data file is reported and never saved over; putting a good one back needs no restart", async t => {
  const bdir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-off-")); t.after(() => fs.rmSync(bdir, { recursive: true, force: true }));
  const good = JSON.stringify({ rev: 7, set: {}, kittens: [{ id: "a", name: "Ash" }] });
  for (const broken of ["{broken", "", "null", '{"rev":7,"set":{},"kittens":{}}']) await t.test(JSON.stringify(broken), async t => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-")), file = path.join(dir, "kittens.json"); fs.writeFileSync(file, broken);
    const s = await start(t, { BACKUP_DIR: bdir }, dir);
    for (const p of ["/api/data", "/api/rev"]) assert.strictEqual((await s.get(p)).status, 500, p);
    const sum = await (await s.get("/api/summary")).json();
    assert.strictEqual(sum.status, "critical"); assert.match(sum.message, /can't read its data/);
    assert.strictEqual((await s.get("/public")).status, 200);
    for (const rev of [0, 7]) assert.strictEqual((await s.put({ rev, set: {}, kittens: [] })).status, 500);
    assert.strictEqual(fs.readFileSync(file, "utf8"), broken); assert.deepStrictEqual(fs.readdirSync(bdir), []);
    assert.match((await (await s.get("/api/backup-status")).json()).error, /damaged/);
    assert.match(s.log(), /is damaged or can't be read/);
    fs.writeFileSync(file, good);
    assert.deepStrictEqual(await (await s.get("/api/rev")).json(), { rev: 7 });
    assert.strictEqual((await s.put({ rev: 7, set: {}, kittens: [] })).status, 200);
    fs.rmSync(path.join(bdir, fs.readdirSync(bdir).find(f => f.endsWith(".json")))); fs.rmSync(path.join(bdir, "photos"), { recursive: true });
  });
});

test("a save the disk refuses is a server error, logged once, and works again once the disk does", async t => {
  const s = await start(t), tmp = path.join(s.dir, "kittens.json.tmp");
  fs.mkdirSync(tmp);                                              // stands in for a full or read-only disk
  for (let i = 0; i < 2; i++) assert.strictEqual((await s.put({ set: {}, kittens: [] })).status, 500);
  assert.strictEqual(s.log().match(/Saving to .* failed/g).length, 1);
  assert.deepStrictEqual(await (await s.get("/api/rev")).json(), { rev: 0 });
  fs.rmdirSync(tmp); assert.strictEqual((await s.put({ set: {}, kittens: [] })).status, 200);
});

test("a failed daily backup is logged but the save still counts", async t => {
  const s = await start(t);
  for (let i = 1; i <= 15; i++) fs.mkdirSync(path.join(s.dir, `backup-2020-01-${String(i).padStart(2, "0")}.json`));   // can't be deleted like files
  assert.strictEqual((await s.put({ set: {}, kittens: [] })).status, 200);
  assert.match(s.log(), /Daily backup in .* failed/); assert.strictEqual((await s.put({ rev: 1, set: {}, kittens: [] })).status, 200);
});

test("a bad entry already in the data file makes the summary critical instead of stopping the server", async t => {
  const s = await start(t);
  fs.writeFileSync(path.join(s.dir, "kittens.json"), '{"rev":1,"set":{},"kittens":[null]}');
  for (let i = 0; i < 2; i++) assert.strictEqual((await (await s.get("/api/summary")).json()).status, "critical");
  assert.strictEqual((await s.get("/healthz")).status, 200);
});

test("the data file's size is reported, and nearing the save limit is flagged without touching the kittens' status", async t => {
  const s = await start(t), size = () => fs.statSync(path.join(s.dir, "kittens.json")).size;
  let j = await (await s.get("/api/summary")).json();
  assert.deepStrictEqual([j.dataBytes, j.dataLarge, j.status], [0, false, "ok"]);
  const d = { rev: 0, set: {}, kittens: [{ id: "a", name: "Ash", dob: "2020-01-01", archived: true, notes: "x".repeat(1000) }] };
  assert.strictEqual((await s.put(d)).status, 200);
  j = await (await s.get("/api/summary")).json();
  assert.deepStrictEqual([j.dataBytes, j.dataWarnBytes, j.dataMaxBytes, j.dataLarge], [size(), 4e6, 5e6, false]);
  d.rev = 1; d.kittens[0].notes = "x".repeat(4e6);
  assert.strictEqual((await s.put(d)).status, 200);
  j = await (await s.get("/api/summary")).json();
  assert.deepStrictEqual([j.dataBytes, j.dataLarge, j.status, j.critical, j.warning, j.message], [size(), true, "ok", 0, 0, "All kittens OK"]);
  const st = await (await s.get("/api/backup-status")).json();
  assert.deepStrictEqual([st.dataBytes, st.dataLarge], [size(), true]);
  d.rev = 2; d.kittens[0].notes = "x".repeat(5e6);                   // past the limit: refused, and the data stays as it was
  const r = await s.put(d).catch(() => null);
  assert.ok(!r || !r.ok); assert.strictEqual((await (await s.get("/api/rev")).json()).rev, 2);
});
