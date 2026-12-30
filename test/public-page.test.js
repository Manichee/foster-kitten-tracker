// Run with: node --test
// The public page: what a visitor without a sign-in can and can't get.
const test = require("node:test"), assert = require("node:assert");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), net = require("node:net");
const P = require("../public-page.js");
const NOW = new Date("2026-12-22T12:00:00").getTime(), A = "a".repeat(32), B = "b".repeat(32);
const k = x => ({ id: "secret-id", name: "Ash", dob: "2026-11-10", sex: "F", color: "Grey tabby", group: "Reindeer", photo: A, public: true, archived: false,
  chip: "985-CHIP", notes: "NOTE", collar: "Red", shelterIntake: "2026-11-30", fosterStart: "2026-12-01", w: [{ t: 1, g: 654 }], health: [{ id: "h", n: "FVRCP" }], plans: [{ n: "Clavamox" }], care: [], ...x });

test("only the basics are shown, and only for kittens that are ticked and in care", () => {
  const d = { set: {}, kittens: [k(), k({ name: "Hidden", public: false }), k({ name: "Unset", public: undefined }), k({ name: "Odd", public: "yes" }), k({ name: "Gone", archived: true })] };
  assert.deepStrictEqual(P.cards(d, NOW), [{ name: "Ash", photo: A, age: "6 weeks", sex: "Female", color: "Grey tabby", litter: "Reindeer", status: "", bio: "", traits: [], photos: [] }]);
  const html = P.page(d, NOW);
  for (const x of ["secret-id", "CHIP", "NOTE", "Red", "2026-1", "654", "FVRCP", "Clavamox", "Hidden", "Unset", "Odd", "Gone"]) assert.ok(!html.includes(x), x + " leaked");
});

test("the profile adds status, bio, traits, extra photos and the shelter's link, and nothing typed gets out as markup", () => {
  const C = "c".repeat(32), d = { set: { adoptUrl: "https://shelter.example/adopt?a=1&b=2" }, kittens: [k({ adopt: "pending", adoptDate: "2026-12-20", bio: " Loves laps.\n<b>Purrs</b> ", traits: ["Good with dogs", "<i>made up</i>", "Cuddly"], photos: [B, A, B, "../x", C] })] };
  const [c] = P.cards(d, NOW);
  assert.deepStrictEqual([c.status, c.bio, c.traits, c.photos], ["Adoption pending", "Loves laps.\n<b>Purrs</b>", ["Good with dogs", "Cuddly"], [B, C]]);
  const html = P.page(d, NOW);
  for (const x of ["Adoption pending", "Loves laps.", "&lt;b&gt;Purrs", "Good with dogs", `/public/photo/${B}.jpg`, 'href="https://shelter.example/adopt?a=1&amp;b=2"', "How to adopt"]) assert.ok(html.includes(x), x + " missing");
  for (const x of ["2026-12-20", "made up", "<b>", "../x"]) assert.ok(!html.includes(x), x + " leaked");
  assert.ok(P.mayShow(d, B) && P.mayShow(d, C) && !P.mayShow(d, "d".repeat(32)));
  assert.ok(!P.mayShow({ kittens: [k({ photos: [B], public: false })] }, B), "extra photo of a hidden kitten");
  assert.strictEqual(P.cards({ kittens: [k({ adopt: "sold", bio: 5, traits: "Cuddly", photos: "x" })] }, NOW)[0].status, "");
  for (const adoptUrl of ["javascript:alert(1)", "shelter.example", "https://user:pw\u0040shelter.example/", 7, '"><script>']) assert.doesNotMatch(P.page({ set: { adoptUrl }, kittens: [k()] }, NOW), /How to adopt/);
});

test("ages are rounded; missing details and odd data don't break the page; names can't inject markup", () => {
  const age = dob => P.cards({ kittens: [k({ dob })] }, NOW)[0].age;
  assert.deepStrictEqual(["2026-12-20", "2026-12-15", "2026-09-30", "", undefined].map(age), ["Newborn", "1 week", "2 months", "", ""]);
  assert.match(P.page({}), /No kittens to show/); assert.match(P.page({ kittens: [null] }), /No kittens/);
  const html = P.page({ kittens: [k({ name: "<script>x</script>", color: '"><img src=x>', photo: '"onerror=x' })] }, NOW);
  assert.ok(!html.includes("<script>") && !html.includes("<img"));
});

test("over the web: open without a sign-in, photos only of shown kittens, nothing else opened up", async t => {
  const port = await new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-pub-")); fs.mkdirSync(path.join(dir, "photos"));
  for (const id of [A, B]) fs.writeFileSync(path.join(dir, "photos", id + ".jpg"), "jpg");
  fs.writeFileSync(path.join(dir, "kittens.json"), JSON.stringify({ rev: 1, set: {}, kittens: [k(), k({ name: "Hidden", photo: B, public: false })] }));
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "tim", AUTH_PASS: "pw" } }), stopped = new Promise(r => srv.once("exit", r));
  t.after(async () => { srv.kill(); await stopped; fs.rmSync(dir, { recursive: true, force: true }); });
  await new Promise(ok => srv.stdout.once("data", ok));
  const base = `http://127.0.0.1:${port}`, code = async (p, o) => (await fetch(base + p, o)).status, auth = { authorization: "Basic " + Buffer.from("tim:pw").toString("base64") };
  const r = await fetch(base + "/public"); assert.strictEqual(r.status, 200); assert.match(await r.text(), /Ash/); assert.match(r.headers.get("content-security-policy"), /default-src 'none'/);
  assert.strictEqual(await code(`/public/photo/${A}.jpg`), 200); assert.strictEqual(await code(`/public/photo/${B}.jpg`), 404);
  for (const p of ["/public/../api/data", "/public/photo/..%2f..%2fkittens.json", "/public/index.html"]) assert.notStrictEqual(await code(p), 200, p);
  for (const p of ["/", "/api/data", `/api/photos/${A}.jpg`, "/publicx"]) assert.strictEqual(await code(p), 401, p);
  assert.strictEqual(await code("/public", { method: "POST" }), 405);
  const save = await fetch(base + "/api/data", { method: "PUT", headers: auth, body: JSON.stringify({ rev: 1, set: {}, kittens: [k({ public: undefined })] }) }); assert.strictEqual(save.status, 200);
  assert.strictEqual(await code(`/public/photo/${A}.jpg`), 404); assert.doesNotMatch(await (await fetch(base + "/public")).text(), /Ash/);
});

test("a kitten at the shelter stays on the public page with its adoption status, and where it is stays private", () => {
  const { cards, page, mayShow } = require("../public-page.js"), photo = "a".repeat(32);
  const d = { set: {}, kittens: [{ id: "a", name: "Ash", dob: "2026-08-01", public: true, at: "shelter", adopt: "available", bio: "Loves laps.", photo }] };
  const c = cards(d);
  assert.strictEqual(c.length, 1); assert.strictEqual(c[0].status, "Available"); assert.strictEqual(c[0].bio, "Loves laps."); assert.ok(mayShow(d, photo));
  assert.doesNotMatch(JSON.stringify(c) + page(d), /shelter/i);
});
