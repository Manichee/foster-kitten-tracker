// Run with: node --test
// The calendar feed: what goes in it, that it is valid iCalendar, and that only the secret link opens it.
const test = require("node:test"), assert = require("node:assert");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), net = require("node:net");
const C = require("../calendar.js"), S = require("../public/schedule.js");
const NOW = new Date("2026-12-22T12:00:00").getTime();
const kit = (name, x = {}) => ({ id: name, name, dob: "2026-11-10", sex: "F", archived: false, chip: "985-CHIP", notes: "NOTE", w: [{ t: 1, g: 654 }], health: [], ...x });   // 6 weeks old on NOW

test("ahead() lists every dose still to come, not just the next one", () => {
  const a = S.ahead(kit("Ash", { health: [{ d: "2026-11-24", n: "Dewormer: pyrantel", t: "dew" }, { d: "2026-12-15", n: "FVRCP #1", t: "vac" }] }), {}, NOW);
  assert.deepStrictEqual(a.map(i => [i.n, i.x, i.est]), [
    ["Dewormer #2", "2026-12-08", false],        // overdue
    ["FVRCP #2", "2027-01-05", false],
    ["FVRCP #3", "2027-01-26", true],            // 3 weeks after #2, if #2 is on time
    ["Rabies", "2027-01-26", false],
    ["Spay", "2027-03-02", false],
  ]);
  assert.deepStrictEqual(S.ahead(kit("Old", { dob: "2025-01-01" }), {}, NOW), []);
  assert.deepStrictEqual(S.ahead({ name: "No birthdate" }, {}, NOW), []);
  // The open-ended dewormer schedule stops by itself.
  const open = S.ahead(kit("Ash"), { dewCount: 0 }, NOW).filter(i => i.key === "dew");
  assert.ok(open.length > 3 && open.length < 12); assert.ok(open[open.length - 1].x <= "2027-05-11");
});

test("events: litter mates share an entry, overdue ones sit on today, archived kittens are left out", () => {
  const d = { set: {}, kittens: [
    kit("Birch"), kit("Ash"), kit("Gone", { archived: true }),
    kit("Cedar", { dob: "2026-06-01", health: [{ d: "2026-12-01", n: "Revolution", f: 1, x: "2026-12-31" }, { d: "2026-11-01", n: "Recheck eyes", x: "2026-12-20" }, { d: "2026-07-20", n: "FVRCP" }, { d: "2026-08-10", n: "FVRCP" }, { d: "2026-08-20", n: "Rabies" }, { d: "2026-09-25", n: "Spay" }, { d: "2026-06-15", n: "Dewormer", t: "dew" }, { d: "2026-06-29", n: "Dewormer", t: "dew" }] }),
  ] };
  const ev = C.events(d, NOW), find = w => ev.filter(e => e.what === w);
  assert.ok(!JSON.stringify(ev).includes("Gone"));
  assert.deepStrictEqual(find("FVRCP #1"), [{ date: "2026-12-22", what: "FVRCP #1", names: ["Ash", "Birch"], late: "2026-12-15", est: false }]);
  assert.deepStrictEqual(find("FVRCP #2"), [{ date: "2027-01-12", what: "FVRCP #2", names: ["Ash", "Birch"], late: "", est: true }]);   // 3 weeks after today
  assert.deepStrictEqual(find("Flea/tick (Revolution)"), [{ date: "2026-12-31", what: "Flea/tick (Revolution)", names: ["Cedar"], late: "", est: false }]);
  assert.deepStrictEqual(find("Recheck eyes")[0].late, "2026-12-20");
  assert.deepStrictEqual(ev.map(e => e.date), ev.map(e => e.date).sort());
  assert.deepStrictEqual(C.events({}, NOW), []);
  assert.deepStrictEqual(C.events({ kittens: [kit("X", { health: [{ d: "2020-01-01", n: "Old", x: "2020-02-01" }, { d: "2026-01-01", n: "Bad", x: "soon" }], dob: "" })] }, NOW), []);
});

test("the feed is valid iCalendar and gives away nothing but names and due dates", () => {
  const long = "Señor Whiskerson the Third of the Extremely Long Name, Esquire; 🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱";
  const text = C.ics({ set: {}, kittens: [kit(long), kit("Ash", { health: [{ d: "2026-12-01", n: "Line\nbreak\\slash", x: "2026-12-30" }] })] }, NOW);
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")); assert.ok(text.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(text), "every line ends with CRLF");
  for (const l of text.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75, "line over 75 bytes: " + l);
  const lines = text.replace(/\r\n /g, "").split("\r\n");               // unfolded
  assert.ok(!text.includes("\ufffd"));
  assert.ok(lines.some(l => l.startsWith("SUMMARY:Overdue: FVRCP #1: Ash\\, Señor Whiskerson") && l.endsWith("Esquire\\; 🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱")));
  assert.ok(lines.includes("SUMMARY:Line break\\\\slash: Ash"));
  const n = w => lines.filter(l => l === w).length;
  assert.ok(n("BEGIN:VEVENT") > 5); assert.strictEqual(n("BEGIN:VEVENT"), n("END:VEVENT"));
  const uids = lines.filter(l => l.startsWith("UID:"));
  assert.strictEqual(new Set(uids).size, uids.length); assert.strictEqual(uids.length, n("BEGIN:VEVENT"));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20261230") && lines.includes("DTEND;VALUE=DATE:20261231"));
  for (const x of ["CHIP", "NOTE", "654", "2026-11-10", "20261110"]) assert.ok(!text.includes(x), x + " leaked");
  // The same event keeps its id from one day to the next, so calendars update it instead of adding a copy.
  const later = C.ics({ set: {}, kittens: [kit("Ash", { health: [{ d: "2026-12-01", n: "Recheck", x: "2026-12-30" }] })] }, NOW + 864e5).replace(/\r\n /g, "").split("\r\n");
  const uidOf = (ls, s) => ls[ls.indexOf(s) - 4];
  const first = C.ics({ set: {}, kittens: [kit("Ash", { health: [{ d: "2026-12-01", n: "Recheck", x: "2026-12-30" }] })] }, NOW).replace(/\r\n /g, "").split("\r\n");
  assert.match(uidOf(first, "SUMMARY:Recheck: Ash"), /^UID:[0-9a-f]{32}@kitten-tracker$/);
  assert.strictEqual(uidOf(first, "SUMMARY:Recheck: Ash"), uidOf(later, "SUMMARY:Recheck: Ash"));
});

const freePort = () => new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
async function start(t, dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-cal-"))) {
  const port = await freePort(), base = `http://127.0.0.1:${port}`;
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "", BACKUP_DIR: "", PROXY_SECRET: "" } });
  let out = ""; srv.stdout.on("data", c => out += c);
  const gone = new Promise(r => srv.once("exit", r)), stop = () => { srv.kill(); return gone; };
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 100 && !out.includes("Kitten Tracker on"); i++) await new Promise(r => setTimeout(r, 50));
  const json = (url, opt = {}) => fetch(base + url, { ...opt, headers: { "Content-Type": "application/json", ...opt.headers }, body: opt.body && JSON.stringify(opt.body) });
  return { base, dir, json, stop, code: (/: (\d{8})/.exec(out) || [])[1], cal: (action, headers) => json("/api/calendar", { method: "POST", body: { action }, headers }) };
}

test("the feed is off until turned on, opens only with its secret link, and a new link stops the old one", async t => {
  const s = await start(t);
  await s.json("/api/data", { method: "PUT", body: { rev: 0, set: {}, kittens: [kit("Ash", { dob: new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10) })] } });
  assert.deepStrictEqual(await (await s.json("/api/calendar")).json(), { path: "" });
  assert.strictEqual((await fetch(s.base + "/public/calendar/" + "a".repeat(32) + ".ics")).status, 404);
  assert.strictEqual((await fetch(s.base + "/public/calendar/.ics")).status, 404);
  assert.strictEqual((await s.cal("explode")).status, 400);

  const { path: link } = await (await s.cal("on")).json();
  assert.match(link, /^\/public\/calendar\/[\w-]{32}\.ics$/);
  assert.deepStrictEqual(await (await s.cal("on")).json(), { path: link });               // turning it on twice keeps the link
  assert.strictEqual(fs.statSync(path.join(s.dir, "calendar.json")).mode & 0o077, 0);     // readable by the server only
  let r = await fetch(s.base + link);
  assert.strictEqual(r.status, 200); assert.match(r.headers.get("content-type"), /^text\/calendar/); assert.match(r.headers.get("cache-control"), /no-store/);
  assert.match(await r.text(), /SUMMARY:FVRCP #1: Ash/);
  assert.strictEqual((await fetch(s.base + link + "?x=1")).status, 200);                  // some calendar apps add a query
  assert.strictEqual((await fetch(s.base + link.replace(/.\.ics$/, "_.ics"))).status, 404);
  assert.strictEqual((await fetch(s.base + link, { method: "POST" })).status, 405);

  const { path: link2 } = await (await s.cal("new")).json();
  assert.notStrictEqual(link2, link);
  assert.strictEqual((await fetch(s.base + link)).status, 404);
  assert.strictEqual((await fetch(s.base + link2)).status, 200);
  assert.deepStrictEqual(await (await s.cal("off")).json(), { path: "" });
  assert.strictEqual((await fetch(s.base + link2)).status, 404);
  assert.ok(!fs.existsSync(path.join(s.dir, "calendar.json")));
});

test("the link survives a restart, and with sign-in on only an owner can see or change it", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-cal-"));
  let s = await start(t, dir);
  const { path: link } = await (await s.cal("on")).json();
  const cookie = r => r.headers.get("set-cookie").split(";")[0];
  const owner = { Cookie: cookie(await s.json("/api/setup", { method: "POST", body: { name: "Tess", password: "owner-pass-1", code: s.code } })) };
  await s.json("/api/users", { method: "POST", headers: owner, body: { name: "Hal", role: "helper", password: "helper-pass-1" } });
  const helper = { Cookie: cookie(await s.json("/api/login", { method: "POST", body: { name: "Hal", password: "helper-pass-1" } })) };
  assert.strictEqual((await s.json("/api/calendar")).status, 401);
  assert.strictEqual((await s.cal("off")).status, 401);
  assert.strictEqual((await s.json("/api/calendar", { headers: helper })).status, 403);
  assert.strictEqual((await s.cal("new", helper)).status, 403);
  assert.deepStrictEqual(await (await s.json("/api/calendar", { headers: owner })).json(), { path: link });
  assert.strictEqual((await fetch(s.base + link)).status, 200);                           // the feed itself needs no sign-in
  assert.strictEqual((await fetch(s.base + "/api/data")).status, 401);                    // and opens nothing else
  await s.stop();
  s = await start(t, dir);
  assert.strictEqual((await fetch(s.base + link)).status, 200);
});
