// Screen tests: open the real app in a browser and tap through it, for bugs the logic tests in test/ can't see.
// Run with: node --test e2e/screens.js   (needs Playwright and its Chromium; see README, "Tests")
const test = require("node:test"), assert = require("node:assert");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), net = require("node:net");
const { chromium } = require("playwright");

const freePort = () => new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(() => browser.close());

const feed = id => ({ id, kind: "feed", n: "Bottle feed", every: 3 });
const kitten = (id, name, x = {}) => ({ id, name, dob: new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10), group: "Mama's litter", archived: false, w: [], health: [], plans: [feed("p" + id)], care: [], ...x });

// A server with these kittens; phone(hash) opens the app the way one phone would see it.
async function start(t, kittens) {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-e2e-")), base = `http://127.0.0.1:${port}`;
  const contexts = [], errors = []; let srv, stopped;
  const run = () => {                                                         // resolves to what the server prints when it is up
    srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "", BACKUP_DIR: "" } });
    stopped = new Promise(r => srv.once("exit", r));
    return new Promise((ok, fail) => { srv.stdout.once("data", d => ok(String(d))); srv.once("exit", c => fail(new Error("server exited " + c))); });
  };
  const stop = () => { srv.kill(); return stopped; };
  t.after(async () => { await Promise.all(contexts.map(c => c.close())); await stop(); fs.rmSync(dir, { recursive: true, force: true }); assert.deepStrictEqual(errors, [], "script errors on the page"); });
  const out = await run();
  const data = async () => (await fetch(base + "/api/data")).json();
  const put = d => fetch(base + "/api/data", { method: "PUT", body: JSON.stringify(d) });
  await put({ kittens, set: {} });
  return {
    data, put, base, dir, run, stop, code: (/: (\d{8})/.exec(out) || [])[1],
    kitten: async name => (await data()).kittens.find(k => k.name === name),
    phone: async (hash, clock, serviceWorkers = "block") => {
      const c = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers }); contexts.push(c);
      const p = await c.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", e => errors.push(e.message));
      if (clock) await p.clock.install();
      await p.goto(base + "/" + hash); await p.waitForSelector("nav a");
      return p;
    },
  };
}
// Wait until the server's data satisfies fn (saves are sent a moment after a tap).
async function until(fn, what) { for (let i = 0; i < 60; i++) { if (await fn()) return; await new Promise(r => setTimeout(r, 50)); } assert.fail("never happened: " + what); }
// Leave the app for another one and come back.
async function switchApps(p) {
  const back = p.waitForResponse(r => r.url().endsWith("/api/data"));
  await p.evaluate(() => { for (const h of [true, false]) { Object.defineProperty(document, "hidden", { value: h, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); } });
  await back; await p.waitForTimeout(150);
}
const fed = (p, i = 0) => p.locator("button", { hasText: /^(🍼 )?Fed$/ }).nth(i);

test("a feed logged on one phone shows up on another that stays open", async t => {
  const s = await start(t, [kitten("a", "Ash")]), a = await s.phone("#care"), b = await s.phone("#care", true), c = await s.phone("#k-a", true);
  await fed(a).click(); await until(async () => (await s.kitten("Ash")).care.length === 1, "feed saved");
  for (const p of [b, c]) { assert.doesNotMatch(await p.innerText("#app"), /Last /); await p.clock.runFor(16000); await p.locator("text=/Last .*next/").first().waitFor(); }
});

test("tapping a dose another phone just logged warns instead of logging it twice", async t => {
  for (const hash of ["#care", "#k-a"]) await t.test(hash, async t => {
    const s = await start(t, [kitten("a", "Ash")]), b = await s.phone(hash), a = await s.phone("#care");
    await fed(a).click(); await until(async () => (await s.kitten("Ash")).care.length === 1, "feed saved");
    await fed(b).click(); await b.waitForSelector("#note"); assert.match(await b.innerText("#note"), /Already logged on another phone: Ash/);
    assert.strictEqual((await s.kitten("Ash")).care.length, 1);
    await fed(b).click(); await until(async () => (await s.kitten("Ash")).care.length === 2, "second tap logs it anyway");
    assert.strictEqual(await b.locator("#note").count(), 0);
  });
});

test("with the server unreachable a dose is still logged, and uploads later", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#care");
  await p.context().setOffline(true); await fed(p).click(); await p.waitForSelector("text=Logged Ash");
  assert.ok(await p.isVisible("#sync")); assert.strictEqual((await s.kitten("Ash")).care.length, 0);
  await p.context().setOffline(false); await until(async () => (await s.kitten("Ash")).care.length === 1, "upload when back online");
});

test("a vaccine marked as given on another phone is not added again", async t => {
  const old = new Date(Date.now() - 80 * 864e5).toISOString().slice(0, 10), rabies = k => k.health.filter(h => h.n === "Rabies").length;
  const s = await start(t, [kitten("a", "Ash", { dob: old, plans: [] })]), a = await s.phone("#k-a"), b = await s.phone("#k-a");
  const given = p => p.locator("button[onclick*=\"'rabies'\"]").first();
  await given(a).click(); await until(async () => rabies(await s.kitten("Ash")) === 1, "rabies saved");
  await given(b).click(); await b.waitForSelector("#note"); assert.strictEqual(rabies(await s.kitten("Ash")), 1);
});

test("Fed all works for a litter with an apostrophe in its name", async t => {
  const s = await start(t, [kitten("a", "Ash"), kitten("b", "Birch")]), p = await s.phone("#care");
  await p.click("text=Fed all 2"); await until(async () => (await s.data()).kittens.every(k => k.care.length === 1), "both fed");
  await p.goto(p.url().replace("#care", "#batch")); await p.locator("button", { hasText: /^all$/ }).click(); assert.strictEqual(await p.locator(".bk:checked").count(), 2);
});

test("adding a kitten with an intake date and no health records saves none", async t => {
  const s = await start(t, []), p = await s.phone("#add"), add = p.locator("#app button", { hasText: /^Add kitten$/ });
  await p.fill("#nm", "Clover"); await p.fill("#bd", "2026-11-01"); await p.fill("#sid", "2026-12-15"); await p.locator("#sid").dispatchEvent("change");
  await p.locator(".vr-d").fill("2026-12-10"); await add.click();                       // a date typed by hand needs a product
  assert.match(await p.innerText("#err"), /Choose which vaccine/);
  await p.locator(".vr-n select").selectOption("FVRCP #1"); await add.click();
  await until(() => s.kitten("Clover"), "kitten saved");
  assert.deepStrictEqual((await s.kitten("Clover")).health.map(h => [h.n, h.d]), [["FVRCP #1", "2026-12-10"]]);
  await p.goto(p.url().replace(/#.*/, "#add")); await p.fill("#nm", "Dill"); await p.fill("#bd", "2026-11-01"); await p.fill("#sid", "2026-12-15"); await p.locator("#sid").dispatchEvent("change");
  await add.click(); await until(() => s.kitten("Dill"), "kitten saved"); assert.deepStrictEqual((await s.kitten("Dill")).health, []);
});

test("switching apps keeps a half-filled form and a chosen backup file", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#add");
  await p.fill("#nm", "Half typed"); await p.locator("#nm").blur(); await switchApps(p); assert.strictEqual(await p.inputValue("#nm"), "Half typed");
  await p.goto(p.url().replace("#add", "#prefs"));
  await p.setInputFiles("#bkf", { name: "b.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ kittens: [kitten("z", "Zinnia")], set: {} })) });
  await p.waitForSelector("text=Replace all data"); await switchApps(p);
  await p.click("text=Replace all data"); await until(() => s.kitten("Zinnia"), "backup restored");
});

test("tapping Fed keeps an unsaved weight, note and health record; saving a form clears only that form", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#k-a");
  await p.fill("#wt", "500"); await p.fill("#ki-o", "Shy at first"); await p.selectOption("#ht", "dew"); await p.selectOption("#hn-dew select", "Drontal");
  await fed(p).click(); await until(async () => (await s.kitten("Ash")).care.length === 1, "feed saved");
  assert.deepStrictEqual([await p.inputValue("#wt"), await p.inputValue("#ki-o"), await p.inputValue("#hn-dew select")], ["500", "Shy at first", "Drontal"]);
  await p.click("text=Add record"); await until(async () => (await s.kitten("Ash")).health.length === 1, "record saved");
  assert.deepStrictEqual([await p.inputValue("#wt"), await p.inputValue("#ht"), await p.inputValue("#hn-dew select")], ["500", "vac", ""]);
});

test("Weigh everyone saves all the boxes at once and questions a likely typo", async t => {
  const day = Date.now() - 864e5, s = await start(t, [kitten("a", "Ash", { w: [{ t: day, g: 600 }] }), kitten("b", "Birch", { w: [{ t: day, g: 500 }] }), kitten("c", "Cedar")]), p = await s.phone("#home");
  await p.click("text=Weigh everyone"); await p.fill("#w-a", "615"); assert.match(await p.innerText("#wh-a"), /\+15 g/);
  await p.press("#w-a", "Enter"); assert.strictEqual(await p.evaluate(() => document.activeElement.id), "w-b");
  await p.fill("#w-b", "51"); await p.click("#wsave"); assert.match(await p.innerText("#err"), /Double-check Birch/); assert.strictEqual((await s.kitten("Ash")).w.length, 1);
  await p.fill("#w-b", "515"); await p.locator("#w-b").blur(); await switchApps(p); assert.strictEqual(await p.inputValue("#w-a"), "615");
  await p.click("#wsave"); await p.waitForSelector("text=Saved 2 weights"); await until(async () => (await s.kitten("Birch")).w.length === 2, "weights saved");
  assert.deepStrictEqual((await s.data()).kittens.map(k => k.w.map(e => e.g)), [[600, 615], [500, 515], []]);
});

test("medication history shows on the printed record and downloads as a spreadsheet; a spay reminder clears in one tap", async t => {
  const old = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  const s = await start(t, [kitten("a", "Ash", { dob: old, sex: "F", care: [{ id: "x", t: Date.now() - 36e5, kind: "med", n: "Clavamox", dose: "0.5 mL" }] })]), p = await s.phone("#print-a");
  assert.match(await p.innerText(".sheet"), /Clavamox 0.5 mL/);
  await p.goto(p.url().replace(/#.*/, "#prefs")); const wait = p.waitForEvent("download"); await p.click("text=Feeding & meds spreadsheet");
  assert.match(fs.readFileSync(await (await wait).path(), "utf8"), /Ash,Mama's litter,Active,Medication,Clavamox,0.5 mL/);
  await p.goto(p.url().replace(/#.*/, "#k-a")); await p.locator("text=Done today").first().click();
  await until(async () => (await s.kitten("Ash")).health.some(h => h.n === "Spay"), "spay saved"); assert.strictEqual(await p.locator("text=Done today").count(), 0);
});

test("a new phone that can't reach the server shows no made-up kittens, and keeps what is added meanwhile", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#home");
  await p.evaluate(() => localStorage.clear()); await p.route("**/api/**", r => r.abort()); await p.reload();
  await p.waitForSelector("text=Can’t reach the server"); assert.strictEqual(await p.locator("a.card").count(), 0);
  await p.goto(p.url().replace(/#.*/, "#add")); await p.fill("#nm", "Basil"); await p.fill("#bd", "2026-11-01"); await p.locator("#app button", { hasText: /^Add kitten$/ }).click();
  await p.unroute("**/api/**"); await p.evaluate(() => window.dispatchEvent(new Event("online")));
  await until(async () => (await s.data()).kittens.length === 2, "both kittens on the server");
});

test("a server that lost its data gets this phone's copy back", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#home"); let put;
  await p.route("**/api/data", r => { if (r.request().method() === "PUT") { put = r.request().postDataJSON(); return r.fulfill({ json: { ok: true, rev: 1 } }); } return r.fulfill({ json: {} }); });
  await p.reload(); await until(() => put, "upload"); assert.deepStrictEqual([put.rev, put.kittens.map(k => k.name)], [0, ["Ash"]]);
});

test("with a damaged data file the app says so and keeps saves; moving the file away lets the phone's copy go up", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#care"), file = path.join(s.dir, "kittens.json");
  fs.writeFileSync(file, "{broken"); await fed(p).click(); await p.waitForSelector("text=can’t read or save"); assert.ok(!await p.isVisible("text=Offline —"));
  await p.reload(); await p.waitForSelector("text=can’t read or save"); assert.strictEqual(fs.readFileSync(file, "utf8"), "{broken");
  fs.renameSync(file, file + ".damaged"); await p.reload();
  await until(async () => ((await s.data()).kittens || []).some(k => k.name === "Ash" && k.care.length === 1), "phone's copy uploaded");
  await p.waitForFunction(() => document.getElementById("sync").style.display === "none");
});

// Fill in the sign-in screen.
async function signIn(p, name, pass = "kittens4ever") { await p.fill("#li-n", name); await p.fill("#li-p", pass); await p.locator("form button").click(); await p.waitForSelector("nav a"); }

test("an owner turns sign-in on and adds a helper and a viewer, who each see only what they can use", async t => {
  const s = await start(t, [kitten("a", "Ash", { w: [{ t: Date.now() - 864e5, g: 600 }], notes: "Shy" })]), o = await s.phone("#prefs"), other = await s.phone("#care");
  await o.click("text=Turn on sign-in"); await o.fill("#su-n", "Tim"); await o.fill("#su-p", "kittens4ever"); await o.fill("#su-c", s.code); await o.locator("button", { hasText: "Turn on sign-in" }).click();
  await o.waitForSelector("#people >> text=(you)"); assert.match(await o.locator("#hakey").textContent(), /Bearer .{20}/);
  for (const [n, r] of [["Hana", "helper"], ["Vic", "view"]]) {
    if (!await o.isVisible("#np-n")) await o.click("text=+ Add a person");
    await o.fill("#np-n", n); await o.selectOption("#np-r", r); await o.fill("#np-p", "kittens4ever"); await o.click("text=Add person"); await o.waitForSelector(`text=Added ${n}.`);
  }
  await fed(other).click(); await other.waitForSelector("#li-n");              // a phone that was already open has to sign in
  await signIn(other, "Hana"); await other.goto(s.base + "/#k-a");
  await other.fill("#wt", "620"); await other.click("text=Save weight");
  const saved = async () => (await o.evaluate(async () => (await (await fetch("/api/data")).json()).kittens[0]));
  await until(async () => (await saved()).w.length === 2, "helper's weight saved");
  await other.goto(s.base + "/#k-a"); assert.strictEqual(await other.locator("nav a", { hasText: "Add" }).count(), 0);
  assert.ok(!await other.isVisible("text=Archive (no longer")); assert.ok(!await other.isVisible("#infobtn")); assert.ok(await other.isDisabled("#ki-o")); assert.strictEqual(await other.inputValue("#ki-o"), "Shy");
  assert.ok(!await other.isVisible("text=+ Add a schedule")); assert.ok(await other.isVisible("text=Add record"));
  await other.goto(s.base + "/#prefs"); await other.waitForSelector("text=Sign out"); assert.strictEqual(await other.locator("text=Alert limits").count(), 0);
  await other.click("text=Sign out"); await signIn(other, "Vic"); await other.goto(s.base + "/#k-a"); await other.waitForSelector("text=Kitten info");
  for (const x of ["#wt", "text=Add record", "#ct", "text=Log application", "text=Add photo"]) assert.ok(!await other.isVisible(x), x + " shows for a viewer");
  await other.goto(s.base + "/#add"); await other.waitForSelector("text=Ash"); assert.strictEqual(await other.locator("#nm").count(), 0);
});

test("a save made offline uploads after the sign-in ran out and the person signs in again; signing out clears the phone", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#prefs");
  await p.evaluate(code => fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "Tim", password: "kittens4ever", code }) }), s.code);
  await p.reload(); await p.waitForSelector("text=Sign out"); await p.goto(s.base + "/#care"); await fed(p).waitFor();
  await p.context().setOffline(true); await fed(p).click(); await p.waitForSelector("text=Logged Ash"); await p.context().clearCookies();
  await p.context().setOffline(false); await p.waitForSelector("text=will upload once you sign in");
  await p.fill("#li-n", "Tim"); await p.fill("#li-p", "wrong password"); await p.locator("form button").click(); await p.waitForSelector("text=don’t match");
  await signIn(p, "tim"); await until(() => p.evaluate(async () => (await (await fetch("/api/data")).json()).kittens[0].care.length === 1), "offline feed uploaded");
  await p.goto(s.base + "/#prefs"); await p.click("text=Sign out"); await p.waitForSelector("#li-n");
  assert.ok(!Object.values(await p.evaluate(() => ({ ...localStorage }))).join().includes("Ash"));
  await p.reload(); await p.waitForSelector("#li-n");
});

test("when a login proxy's session runs out, the app says so, keeps the save and uploads it after logging in", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#care");
  const page = "http://127.0.0.1:1/login"; await p.route("**/api/**", r => r.fulfill({ status: 302, headers: { location: page } }));
  await fed(p).click(); await p.waitForSelector("text=Your login has run out"); assert.ok(!await p.isVisible("text=Offline —"));
  await p.unroute("**/api/**"); await p.click("text=Log in again"); await until(async () => (await s.kitten("Ash")).care.length === 1, "feed uploaded");
  await p.waitForFunction(() => document.getElementById("sync").style.display === "none");
});

test("adoption status, bio, traits, an extra photo and the shelter link reach the public page; totals count the adoption", async t => {
  const s = await start(t, [kitten("a", "Ash", { public: true, fosterStart: "2026-10-01", notes: "Shy" })]), p = await s.phone("#k-a"), v = await s.phone("#home");
  const visit = async () => { await v.goto(s.base + "/public"); return v.innerText("body"); };
  await p.selectOption("#ad-s", "available"); assert.ok(!await p.isVisible("#ad-d"));
  await p.fill("#ad-b", "Loves laps."); await p.check("#ad-t1"); await p.click("#adbtn");
  await until(async () => (await s.kitten("Ash")).adopt === "available", "saved");
  assert.deepStrictEqual((({ bio, traits, adoptDate }) => ({ bio, traits, adoptDate }))(await s.kitten("Ash")), { bio: "Loves laps.", traits: ["Good with dogs"], adoptDate: undefined });
  const png = (await p.screenshot({ clip: { x: 0, y: 0, width: 60, height: 60 } }));
  await p.setInputFiles("text=Add another photo >> input", { name: "cat.png", mimeType: "image/png", buffer: png });
  await until(async () => ((await s.kitten("Ash")).photos || []).length === 1, "extra photo saved");
  let seen = await visit(); for (const x of ["Available", "Loves laps.", "Good with dogs"]) assert.ok(seen.includes(x), x); assert.doesNotMatch(seen, /Shy|How to adopt/);
  const id = (await s.kitten("Ash")).photos[0]; assert.strictEqual((await fetch(`${s.base}/public/photo/${id}.jpg`)).status, 200);
  await p.goto(s.base + "/#prefs"); await p.fill("#pub-url", "shelter.example"); await p.click("text=Save link"); await p.waitForSelector("text=starting with https://");
  await p.fill("#pub-url", "https://shelter.example/adopt"); await p.click("text=Save link"); await until(async () => (await s.data()).set.adoptUrl === "https://shelter.example/adopt", "link saved");
  await visit(); assert.strictEqual(await v.getAttribute("text=How to adopt", "href"), "https://shelter.example/adopt");
  await p.goto(s.base + "/#k-a"); await p.waitForSelector("#ad-s"); await p.selectOption("#ad-s", "adopted"); await p.fill("#ad-d", "2026-10-31"); await p.click("#adbtn");
  await until(async () => (await s.kitten("Ash")).adoptDate === "2026-10-31", "adopted saved");
  seen = await visit(); assert.doesNotMatch(seen, /Ash/); await v.click("text=Adopted and transferred kittens"); await v.waitForSelector("text=Loves laps.");
  seen = await v.innerText("body"); assert.ok(seen.includes("Adopted")); assert.doesNotMatch(seen, /Oct|10.31/);
  await v.click("text=Kittens looking for a home"); await v.waitForSelector("text=How to adopt");
  await p.goto(s.base + "/#archived"); await p.waitForSelector("text=Totals by year"); assert.match((await p.innerText("table.hist")).replace(/\s+/g, " "), /2026 1 1 30 days/);
});

test("ticking Show publicly puts a kitten on the public page, and unticking takes it off", async t => {
  const s = await start(t, [kitten("a", "Ash", { sex: "F", color: "Grey tabby", notes: "Shy" }), kitten("b", "Birch")]), p = await s.phone("#k-a"), v = await s.phone("#home");
  const visit = async () => { await v.goto(s.base + "/public"); return v.innerText("body"); };
  assert.match(await visit(), /No kittens to show/);
  await p.check("#ki-pub"); await p.click("#infobtn"); await until(async () => (await s.kitten("Ash")).public === true, "saved");
  const seen = await visit(); for (const x of ["Ash", "5 weeks · Female", "Grey tabby", "Mama's litter"]) assert.ok(seen.includes(x), x); assert.doesNotMatch(seen, /Birch|Shy/);
  await p.uncheck("#ki-pub"); await p.click("#infobtn"); await until(async () => !(await s.kitten("Ash")).public, "saved"); assert.match(await visit(), /No kittens to show/);
});

const day = n => { const d = new Date(Date.now() + n * 864e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };   // local yyyy-mm-dd, n days from now
const twice = async b => { await b.click(); await b.filter({ hasText: "Delete?" }).click(); };   // ✕ asks for a second tap

test("a photo is shrunk, uploaded and shown, travels in the backup file, and can be removed", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#k-a"), file = p.locator('input[type=file][accept="image/*"]').first();
  await file.setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") }); await p.waitForSelector("text=Couldn’t read that picture");
  const big = Buffer.from((await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 2400; c.height = 1200; c.getContext("2d").fillRect(0, 0, 2400, 600); return c.toDataURL("image/png"); })).split(",")[1], "base64");
  await file.setInputFiles({ name: "big.png", mimeType: "image/png", buffer: big }); await until(async () => (await s.kitten("Ash")).photo, "photo saved");
  const id = (await s.kitten("Ash")).photo, img = p.locator("img.pic");
  assert.deepStrictEqual(await img.evaluate(async i => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; }), [1200, 600]);
  assert.strictEqual((await fetch(`${s.base}/api/photos/${id}.jpg`)).headers.get("content-type"), "image/jpeg");
  await p.goto(s.base + "/#home"); await p.locator("a.card img.thumb").waitFor();
  await p.goto(s.base + "/#prefs"); const wait = p.waitForEvent("download"); await p.click("text=Download backup file"); const backup = fs.readFileSync(await (await wait).path());
  await p.goto(s.base + "/#k-a"); await twice(p.locator("#pha")); await until(async () => !(await s.kitten("Ash")).photo, "photo removed"); assert.strictEqual(await img.count(), 0);
  fs.rmSync(path.join(s.dir, "photos", id + ".jpg"));                          // as on a new server
  await p.goto(s.base + "/#prefs"); await p.setInputFiles("#bkf", { name: "b.json", mimeType: "application/json", buffer: backup }); await p.click("text=Replace all data");
  await until(async () => (await s.kitten("Ash")).photo === id, "photo restored"); assert.strictEqual((await fetch(`${s.base}/api/photos/${id}.jpg`)).status, 200);
  assert.ok(!("photos" in await s.data()));
});

test("deleting a weight, a health record, a dose or a schedule takes two taps and removes only that one", async t => {
  const now = Date.now(), s = await start(t, [kitten("a", "Ash", { w: [{ t: now - 2 * 864e5, g: 500 }, { t: now - 864e5, g: 520 }],
    health: [{ id: "h1", d: day(-9), n: "Vet checkup", x: day(20) }, { id: "h2", d: day(-8), n: "Bath" }], care: [{ id: "c1", t: now - 72e5, kind: "feed", n: "Bottle feed" }, { id: "c2", t: now - 36e5, kind: "feed", n: "Bottle feed" }] })]);
  const p = await s.phone("#k-a"), ash = () => s.kitten("Ash");
  await p.locator("#d" + (now - 864e5)).click(); await p.waitForTimeout(300); assert.strictEqual((await ash()).w.length, 2);   // one tap is not enough
  await p.locator("#d" + (now - 864e5)).click(); await until(async () => (await ash()).w.length === 1, "weight deleted"); assert.strictEqual((await ash()).w[0].g, 500);
  await p.locator("tr", { hasText: "Vet checkup" }).locator("text=Mark done").click(); await until(async () => !(await ash()).health[0].x, "due date cleared");
  await twice(p.locator("#hh2")); await until(async () => (await ash()).health.length === 1, "record deleted"); assert.strictEqual((await ash()).health[0].n, "Vet checkup");
  await twice(p.locator("#cc1")); await until(async () => (await ash()).care.length === 1, "dose deleted"); assert.strictEqual((await ash()).care[0].id, "c2");
  await twice(p.locator("#ppa")); await until(async () => (await ash()).plans.length === 0, "schedule deleted"); assert.strictEqual((await ash()).care.length, 1);
});

test("a medication schedule for the whole litter, and Undo for a mistaken tap", async t => {
  const s = await start(t, [kitten("a", "Ash", { plans: [] }), kitten("b", "Birch", { plans: [] }), kitten("c", "Cedar", { group: "", plans: [] })]), p = await s.phone("#k-a");
  await p.selectOption("#cp-k", "med"); assert.strictEqual(await p.inputValue("#cp-e"), "12");
  await p.fill("#cp-n", "Clavamox"); await p.fill("#cp-d", "0.5 mL"); await p.check("#cp-all"); await p.locator("button", { hasText: /^Add schedule$/ }).click();
  await until(async () => (await s.kitten("Birch")).plans.length === 1, "schedule saved");
  assert.deepStrictEqual((await s.data()).kittens.map(k => k.plans.map(x => [x.n, x.dose, x.every])), [[["Clavamox", "0.5 mL", 12]], [["Clavamox", "0.5 mL", 12]], []]);
  await p.goto(s.base + "/#care"); await p.locator("button", { hasText: "Given" }).first().click(); await until(async () => (await s.data()).kittens.some(k => k.care.length), "dose saved");
  await p.click("text=Undo"); await until(async () => (await s.data()).kittens.every(k => !k.care.length), "dose taken back");
});

test("archiving moves a kitten off the home page and keeps its history; restoring brings it back", async t => {
  const s = await start(t, [kitten("a", "Ash", { w: [{ t: Date.now(), g: 600 }] }), kitten("b", "Birch")]), p = await s.phone("#k-a");
  await p.click("text=Archive (no longer fostering)"); await until(async () => (await s.kitten("Ash")).archived, "archived");
  await p.waitForSelector("h1:text('Archived')"); assert.match(await p.innerText("a.card"), /Ash[\s\S]*600 g/);
  await p.click("nav a:has-text('Kittens')"); await p.waitForSelector("a.card:has-text('Birch')"); assert.strictEqual(await p.locator("a.card", { hasText: "Ash" }).count(), 0);
  await p.goto(s.base + "/#k-a"); await p.click("text=Restore to active"); await until(async () => !(await s.kitten("Ash")).archived, "restored"); await p.waitForSelector("a.card:has-text('Ash')");
});

test("the graph draws a line per kitten, by date or age, and hides kittens and litters", async t => {
  const w = g => [3, 2, 1].map((n, i) => ({ t: Date.now() - n * 864e5, g: g + i * 15 }));
  const s = await start(t, [kitten("a", "Ash", { w: w(500) }), kitten("b", "Birch", { w: w(600) }), kitten("c", "Cedar", { group: "", w: w(700) }), kitten("d", "Dill"), kitten("e", "Elm", { archived: true, w: w(800) })]);
  const p = await s.phone("#graph"), lines = () => p.locator("svg polyline").count(), chip = x => p.locator("button.chip", { hasText: x });
  assert.strictEqual(await lines(), 3); assert.strictEqual(await p.locator("svg circle").count(), 9); assert.strictEqual(await p.locator("svg >> text=expected").count(), 0);
  assert.doesNotMatch(await p.innerHTML("svg"), /NaN|Infinity|undefined/);
  await p.click("text=By age"); await p.locator("svg >> text=expected").waitFor(); assert.strictEqual(await lines(), 3); assert.doesNotMatch(await p.innerHTML("svg"), /NaN|Infinity|undefined/);
  await chip("Ash").click(); assert.strictEqual(await lines(), 2); await chip("Mama's litter").click(); assert.strictEqual(await lines(), 3);   // one was hidden, so this shows them all
  await chip("Mama's litter").click(); assert.strictEqual(await lines(), 1); await chip("Cedar").click(); await p.waitForSelector("text=All kittens hidden");
});

test("flea/tick doses for the ticked kittens, with the next due date filled in", async t => {
  const s = await start(t, [kitten("a", "Ash"), kitten("b", "Birch")]), p = await s.phone("#flea"), go = p.locator("text=Log for selected kittens");
  await p.click("button:text-is('none')"); await go.click(); assert.match(await p.innerText("#err"), /at least one kitten/);
  await p.locator('.fk[value="b"]').check(); await p.selectOption("#fp select", "__o"); await p.fill("#fp input", "Revolution Kitten");
  await p.fill("#fd", "2026-12-01"); await p.locator("#fd").dispatchEvent("change"); assert.strictEqual(await p.inputValue("#fx"), "2026-12-31"); await go.click();
  await until(async () => (await s.kitten("Birch")).health.length === 1, "dose saved"); assert.deepStrictEqual((await s.kitten("Ash")).health, []);
  const { n, d, x, f } = (await s.kitten("Birch")).health[0]; assert.deepStrictEqual([n, d, x, !!f], ["Revolution Kitten", "2026-12-01", "2026-12-31", true]);
  await p.goto(s.base + "/#k-a"); await p.selectOption("#fp select", "Revolution Kitten"); await p.click("text=Log application"); await until(async () => (await s.kitten("Ash")).health.length === 1, "one kitten's dose saved");
});

test("Update several kittens adds the records to each, skips duplicates and points out mistakes", async t => {
  const s = await start(t, [kitten("a", "Ash", { health: [{ id: "h", d: "2026-12-10", n: "FVRCP #1", t: "vac" }] }), kitten("b", "Birch"), kitten("c", "Cedar", { group: "" })]), p = await s.phone("#batch"), go = p.locator("text=Apply to selected kittens"), err = () => p.innerText("#err");
  await go.click(); assert.match(await err(), /at least one kitten/);
  await p.locator('.bk[value="a"]').check(); await p.locator('.bk[value="b"]').check(); await go.click(); assert.match(await err(), /Nothing to apply/);
  await p.fill("#bsi", "2026-12-05"); await p.fill("#bfs", "2026-12-01"); await go.click(); assert.match(await err(), /can’t be before/); await p.fill("#bfs", "2026-12-06");
  await p.locator(".vr-n select").selectOption("FVRCP #1"); await p.locator(".vr-d").fill("2026-12-10");
  await p.click("text=+ Add another vaccine"); await p.locator(".vr-n select").nth(1).selectOption("Rabies"); await go.click(); assert.match(await err(), /Enter the date for Rabies/); await p.locator(".vr-d").nth(1).fill("2026-12-11");
  await p.click("text=+ Add another dewormer"); await p.locator(".dr-n select").nth(1).selectOption("Drontal"); await p.locator(".dr-d").nth(1).fill("2026-12-12"); await go.click();
  await p.waitForSelector("text=Updated 2 kittens: 5 records added, 1 duplicate skipped"); await until(async () => (await s.kitten("Birch")).health.length === 3, "records saved");
  const names = async n => (await s.kitten(n)).health.map(h => h.n).sort(); assert.deepStrictEqual(await names("Ash"), await names("Birch")); assert.deepStrictEqual(await names("Birch"), ["Dewormer: Drontal", "FVRCP #1", "Rabies"]);
  assert.deepStrictEqual([(await s.kitten("Ash")).shelterIntake, (await s.kitten("Ash")).fosterStart, (await s.kitten("Cedar")).health.length], ["2026-12-05", "2026-12-06", 0]);
});

test("Settings are saved for every phone, and a pasted backup replaces the data", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#prefs");
  await p.fill('[data-k="fleaDays"]', "28"); await p.click("text=Save settings"); await until(async () => (await s.data()).set.fleaDays === 28, "settings saved");
  const b = await s.phone("#prefs"); assert.strictEqual(await b.inputValue('[data-k="fleaDays"]'), "28");
  await b.click("text=Backup as text"); await b.click("text=Show backup text"); const text = await b.inputValue("#bk"); assert.ok(text.includes("Ash"));
  await b.fill("#bk", '{"kittens":[null],"set":{}}'); await b.click("text=Restore from pasted backup"); await b.waitForSelector("text=doesn’t look like a valid backup");
  await b.fill("#bk", text.replace("Ash", "Aspen")); await b.click("text=Restore from pasted backup"); await until(() => s.kitten("Aspen"), "backup restored");
});

test("Settings turns the calendar feed on, shows its link, and a new link stops the old one", async t => {
  const s = await start(t, [kitten("a", "Ash"), kitten("b", "Birch")]), p = await s.phone("#prefs");
  await p.click("text=Turn on the calendar feed");
  const link = await p.inputValue("#cal-u");
  assert.match(link, /\/public\/calendar\/[\w-]{32}\.ics$/); assert.strictEqual(await p.getAttribute("#cal a.btn", "href"), link.replace("http:", "webcal:"));
  assert.match(await (await fetch(link)).text(), /SUMMARY:(Overdue: )?FVRCP #1: Ash\\, Birch/);
  await p.click("#cal-new"); assert.strictEqual((await fetch(link)).status, 200);          // the first tap only asks
  await p.click("text=Stop the old link?"); await p.waitForSelector("text=New link made");
  const link2 = await p.inputValue("#cal-u");
  assert.notStrictEqual(link2, link); assert.strictEqual((await fetch(link)).status, 404); assert.strictEqual((await fetch(link2)).status, 200);
  await p.click("#cal-off"); await p.click("text=Turn off?"); await p.waitForSelector("text=The feed is off.");
  assert.strictEqual((await fetch(link2)).status, 404);
});

test("the installed app opens with the server down, keeps what is logged, and uploads it when the server is back", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#care", false, "allow");
  const kept = () => p.evaluate(async () => (await (await caches.open("kt-app")).keys()).map(r => new URL(r.url).pathname));
  await until(async () => (await kept()).includes("/app/main.js"), "app files kept"); await until(() => p.evaluate(() => !!navigator.serviceWorker.controller), "service worker in charge");
  await until(async () => { const have = await kept(); return (await p.evaluate(() => [...document.scripts].map(x => new URL(x.src).pathname))).concat("/", "/app.css").every(f => have.includes(f)); }, "every file kept");
  await s.stop(); await p.reload(); await p.waitForSelector("text=Offline —"); await fed(p).click(); await p.waitForSelector("text=Logged Ash");
  await s.run(); await p.evaluate(() => window.dispatchEvent(new Event("online"))); await until(async () => (await s.kitten("Ash")).care.length === 1, "feed uploaded");
  await p.reload(); await p.waitForSelector("nav a"); assert.ok(!await p.isVisible("#sync")); assert.ok(!(await kept()).some(f => /^\/(api|public$|public\/)/.test(f)), "data or the public page was kept");
});

test("a symptom is one tap, shows under the chart, and warns when it comes with a weight drop", async t => {
  const now = Date.now(), w = [{ t: now - 3 * 864e5, g: 500 }, { t: now - 2 * 864e5, g: 520 }, { t: now - 36e5, g: 505 }];
  const s = await start(t, [kitten("a", "Ash", { w, plans: [] })]), p = await s.phone("#k-a"), ash = () => s.kitten("Ash");
  assert.strictEqual(await p.locator("#symwarn").count(), 0); assert.strictEqual(await p.locator(".symrow").count(), 0);
  await p.click("text=💩 Diarrhea"); await until(async () => ((await ash()).sym || []).length === 1, "symptom saved");
  assert.strictEqual((await ash()).sym[0].s, "diarrhea");
  assert.match(await p.innerText("#symwarn"), /Diarrhea with a weight drop \(lost 2\.9% at the last weighing\)/);
  assert.strictEqual(await p.locator(".symrow").count(), 1); assert.strictEqual(await p.locator(".symrow circle").count(), 1);
  // an earlier time and a note, typed first
  await p.click("text=Earlier time or a note"); await p.fill("#sy-n", "eyes runny");
  const d = new Date(now - 2.5 * 864e5); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  await p.fill("#sy-t", d.toISOString().slice(0, 16)); await p.click("text=🤧 Sneezing");
  await until(async () => (await ash()).sym.length === 2, "second symptom saved");
  const e = (await ash()).sym[1]; assert.strictEqual(e.note, "eyes runny"); assert.ok(Math.abs(e.t - (now - 2.5 * 864e5)) < 12e4);
  assert.strictEqual(await p.locator(".symrow").count(), 2); assert.strictEqual(await p.inputValue("#sy-n"), "");
  // the home screen says so, the public page and the printed record behave, and a second tap on ✕ deletes
  await p.goto(s.base + "/#home"); await p.locator("text=Diarrhea + weight drop").waitFor();
  assert.strictEqual((await (await fetch(s.base + "/api/summary")).json()).symptomAlerts, 1);
  await s.put({ ...(await s.data()), kittens: (await s.data()).kittens.map(k => ({ ...k, public: true })) });
  assert.doesNotMatch(await (await fetch(s.base + "/public")).text(), /diarrhea|sneez|runny/i);
  await p.goto(s.base + "/#print-a"); await p.locator("#rsym").waitFor(); await p.uncheck("text=Include symptoms"); assert.ok(await p.locator("#rsym").isHidden());
  await p.goto(s.base + "/#k-a"); const x = p.locator("#symcard .x").first(); await x.click(); await x.click();
  await until(async () => (await ash()).sym.length === 1, "symptom deleted");
});

test("Settings shows the data file's size, in red with a warning once it nears the save limit", async t => {
  const s = await start(t, [kitten("a", "Ash")]), p = await s.phone("#prefs");
  await p.waitForSelector("#datasz >> text=/^Data file: 1 KB of 5.0 MB \\(warns at 4.0 MB\\)$/");
  const d = await s.data(); d.kittens[0].notes = "x".repeat(4e6); assert.strictEqual((await s.put(d)).status, 200);
  await p.reload(); await p.waitForSelector("#datasz b >> text=/⚠ Data file: 4.0 MB of 5.0 MB. Saving stops working at 5.0 MB/");
});

test("the adoption packet shows the notes typed for the family and none of the private ones", async t => {
  const s = await start(t, [kitten("a", "Ash", { sex: "F", notes: "Adopter phone 555", w: [{ t: Date.now() - 864e5, g: 600 }, { t: Date.now(), g: 640 }], sym: [{ id: "s", t: Date.now(), s: "sneeze", note: "runny" }],
    health: [{ id: "h1", d: new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), n: "FVRCP #1", t: "vac" }, { id: "h2", d: new Date().toISOString().slice(0, 10), n: "Vet checkup" }] })]), p = await s.phone("#k-a");
  await p.click("text=Adoption packet"); await p.locator(".sheet.packet").waitFor();
  await p.fill("#pk-n", "Half a can three times a day"); await p.click("text=Save notes"); await p.waitForSelector("text=Saved ✓");
  await until(async () => (await s.kitten("Ash")).feedNote === "Half a can three times a day", "notes saved");
  const txt = await p.innerText(".sheet");
  for (const x of [/Adoption packet/i, /Half a can three times a day/, /FVRCP #1/, /FVRCP #2/, /Bottle feed, every 3 hours/, /Latest weight: 640 g/]) assert.match(txt, x);
  for (const x of [/555/, /Vet checkup/, /sneez/i, /runny/, /Mama's litter/]) assert.doesNotMatch(txt, x);
  assert.doesNotMatch(await (await fetch(s.base + "/public")).text(), /Half a can/);
});

test("the adoption packet leaves medications out until the box is ticked, and reminds about one that hasn't ended", async t => {
  const s = await start(t, [kitten("a", "Ash", { plans: [{ id: "m", kind: "med", n: "Clavamox", dose: "0.5 mL", every: 12 }], care: [{ id: "x", t: Date.now() - 36e5, p: "m", kind: "med", n: "Clavamox", dose: "0.5 mL" }] }), kitten("b", "Birch")]), p = await s.phone("#packet-a");
  await p.locator("#pkwarn").waitFor(); assert.match(await p.innerText("#pkwarn"), /Clavamox 0.5 mL/); assert.doesNotMatch(await p.innerText(".sheet"), /Clavamox/);
  await p.fill("#pk-n", "typed, not saved"); await p.check("#pk-meds"); await p.locator("#pkmeds").waitFor();
  assert.match(await p.innerText(".sheet"), /Still being given: Clavamox 0.5 mL, every 12 hours/); assert.strictEqual(await p.locator("#pkwarn").count(), 0);
  assert.strictEqual(await p.inputValue("#pk-n"), "typed, not saved");
  await p.goto(s.base + "/#packet-b"); await p.locator(".sheet.packet").waitFor(); assert.strictEqual(await p.locator("#pk-meds").count(), 0);
  await p.reload(); await p.locator(".sheet.packet").waitFor(); await p.goto(s.base + "/#packet-a"); await p.locator("#pkwarn").waitFor(); assert.ok(!await p.isChecked("#pk-meds"));
});

test("a kitten marked at the shelter moves to Archived without alerts but stays public, and a whole litter can go and come back at once", async t => {
  const old = Date.now() - 5 * 864e5, w = [{ t: old - 864e5, g: 900 }, { t: old, g: 700 }];                     // a big loss, and not weighed for days
  const s = await start(t, [kitten("a", "Ash", { w, public: true, adopt: "available" }), kitten("b", "Bo", { w })]);
  await s.put({ ...(await s.data()), set: { ...require("../public/alerts.js").DEF } }); const p = await s.phone("#k-a");
  assert.match(await p.innerText("#app"), /Lost 22/);
  await p.selectOption("#ad-w", "shelter"); await p.click("#adbtn"); await until(async () => (await s.kitten("Ash")).at === "shelter", "saved");
  await p.locator("#awaynote").waitFor(); assert.doesNotMatch(await p.innerText("#app"), /Lost 22|Contact your vet/);
  const sum = await (await fetch(s.base + "/api/summary")).json();
  assert.deepStrictEqual([sum.kittens, sum.atShelter, sum.critical, sum.details.map(k => k.name)], [1, 1, 1, ["Bo"]]);
  assert.ok((await s.kitten("Ash")).archived); assert.match(await p.innerText("#adbtn"), /Moved to Archived/);
  await p.goto(s.base + "/#archived"); await p.locator("#atshelter").waitFor(); assert.match(await p.innerText("#atshelter"), /Ash[\s\S]*Available[\s\S]*On the public page/);
  await p.goto(s.base + "/#home"); await p.locator("a.card:has-text('Bo')").waitFor(); assert.strictEqual(await p.locator("a.card:has-text('Ash')").count(), 0); assert.match(await p.innerText("#app"), /Critical 1\b[\s\S]*1 need weighing/);
  await p.goto(s.base + "/#weigh"); await p.locator("#w-b").waitFor(); assert.strictEqual(await p.locator("#w-a").count(), 0);
  await p.goto(s.base + "/#care"); await p.locator("text=Bo").first().waitFor(); assert.doesNotMatch(await p.innerText("#app"), /Ash/);
  const seen = await (await fetch(s.base + "/public")).text();
  assert.match(seen, /Ash/); assert.match(seen, /Available/); assert.doesNotMatch(seen, /shelter/i);
  // The rest of the litter follows in one go, and comes back the same way.
  await p.goto(s.base + "/#batch"); await p.locator("#bw").waitFor(); assert.match(await p.innerText("#app"), /Ash\s*At the shelter/);
  await p.click('button:text-is("all")'); await p.selectOption("#bw", "shelter"); await p.selectOption("#bas", "pending"); await p.click("text=Apply to selected kittens");
  await until(async () => (await s.data()).kittens.every(k => k.at === "shelter" && k.archived && k.adopt === "pending"), "litter at the shelter");
  await p.locator("text=No kittens with you right now").waitFor(); assert.match(await p.innerText("#app"), /moved to Archived/); assert.match(await (await fetch(s.base + "/public")).text(), /Adoption pending/);
  assert.strictEqual((await (await fetch(s.base + "/api/summary")).json()).status, "ok");
  await p.click("text=Update several kittens"); await p.locator("#bw").waitFor(); await p.click('button:text-is("all")'); await p.selectOption("#bw", "home"); await p.click("text=Apply to selected kittens");
  await until(async () => (await s.data()).kittens.every(k => !("at" in k) && !k.archived && k.adopt === "pending"), "litter back");
  await p.locator("text=Weigh everyone").waitFor(); assert.strictEqual(await p.locator("#atshelter").count(), 0);
  // One kitten: Restore brings it back into care, and a kitten adopted from the shelter leaves the shelter list.
  const go = async (sel, v) => { await p.goto(s.base + "/#home"); await p.goto(s.base + "/#k-a"); await p.selectOption(sel, v); await p.click("#adbtn"); };
  await go("#ad-w", "shelter"); await until(async () => (await s.kitten("Ash")).archived, "back at the shelter");
  await p.click("text=Restore to active"); await until(async () => { const k = await s.kitten("Ash"); return !k.archived && !("at" in k); }, "restored into care");
  await go("#ad-w", "shelter"); await until(async () => (await s.kitten("Ash")).archived, "at the shelter again");
  await go("#ad-s", "adopted"); await until(async () => (await s.kitten("Ash")).adopt === "adopted", "adopted from the shelter");
  await p.goto(s.base + "/#archived"); await p.locator("a.card:has-text('Ash')").waitFor(); assert.strictEqual(await p.locator("#atshelter").count(), 0);
  assert.match(await (await fetch(s.base + "/public/adopted")).text(), /Ash/);
});

test("marking a kitten adopted moves it to Archived and keeps it on the public page; so does marking a litter", async t => {
  const s = await start(t, [kitten("a", "Ash", { public: true, bio: "Loves laps." }), kitten("b", "Bo", { public: true }), kitten("c", "Cedar")]), p = await s.phone("#k-a");
  const seen = async () => (await fetch(s.base + "/public/adopted")).text();
  await p.selectOption("#ad-s", "adopted"); await p.waitForSelector("text=Saving moves this kitten to Archived"); await p.click("#adbtn");
  await until(async () => (await s.kitten("Ash")).archived, "archived"); assert.match(await p.innerText("#adbtn"), /Moved to Archived/); await p.waitForSelector("text=Restore to active");
  assert.match(await seen(), /Adopted[\s\S]*Ash[\s\S]*Loves laps\./);
  await p.goto(s.base + "/#prefs"); await p.waitForSelector("text=Showing Ash, Bo.");
  await p.goto(s.base + "/#archived"); await p.waitForSelector("a.card:has-text('Ash'):has-text('On the public page')");
  // Restored by hand, it stays active when its profile is saved again.
  await p.goto(s.base + "/#k-a"); await p.click("text=Restore to active"); await until(async () => !(await s.kitten("Ash")).archived, "restored");
  await p.goto(s.base + "/#k-a"); await p.fill("#ad-b", "Naps."); await p.click("#adbtn"); await until(async () => (await s.kitten("Ash")).bio === "Naps.", "bio saved"); assert.ok(!(await s.kitten("Ash")).archived);
  await p.goto(s.base + "/#batch"); await p.click('button:text-is("all")'); await p.selectOption("#bas", "adopted"); await p.click("text=Apply to selected kittens");
  await p.waitForSelector("text=marked adopted, moved to Archived"); await until(async () => (await s.data()).kittens.every(k => k.adopt === "adopted" && (k.archived || k.name === "Ash")), "litter archived");
  assert.deepStrictEqual((await s.data()).kittens.map(k => k.archived), [false, true, true]); assert.match(await seen(), /Bo/); assert.doesNotMatch(await seen(), /Cedar/);
});

test("a kitten or a litter transferred to another shelter moves to Archived, stays public and is counted apart from adoptions", async t => {
  const s = await start(t, [kitten("a", "Ash", { public: true, fosterStart: "2026-10-01" }), kitten("b", "Bo", { public: true }), kitten("c", "Cedar")]), p = await s.phone("#k-a");
  await p.selectOption("#ad-s", { label: "Transferred to another shelter" }); await p.waitForSelector("text=Transfer date"); await p.waitForSelector("text=Saving moves this kitten to Archived");
  await p.fill("#ad-d", ""); await p.click("#adbtn"); await p.waitForSelector("text=Enter the transfer date.");
  await p.fill("#ad-d", "2026-10-31"); await p.click("#adbtn"); await until(async () => (await s.kitten("Ash")).archived, "archived");
  const ash = await s.kitten("Ash"); assert.deepStrictEqual([ash.adopt, ash.transferDate, ash.adoptDate], ["transferred", "2026-10-31", undefined]);
  assert.match(await p.innerText("#adbtn"), /Moved to Archived/); assert.strictEqual(await p.inputValue("#ad-d"), "2026-10-31");
  await p.goto(s.base + "/#archived"); await p.waitForSelector("a.card:has-text('Transferred Oct 31'):has-text('On the public page')");
  assert.match((await p.innerText("table.hist")).replace(/\s+/g, " "), /Adopted Transferred Average stay 2026 1 0 1 —/);
  await p.goto(s.base + "/#batch"); await p.click('button:text-is("all")'); await p.selectOption("#bas", { label: "Transferred to another shelter" }); await p.waitForSelector("text=Transfer date");
  await p.click("text=Apply to selected kittens"); await p.waitForSelector("text=marked transferred, moved to Archived");
  await until(async () => (await s.data()).kittens.every(k => k.archived && k.adopt === "transferred" && k.transferDate), "litter transferred");
  const seen = await (await fetch(s.base + "/public/adopted")).text(); assert.match(seen, /Transferred[\s\S]*Ash[\s\S]*Bo/); assert.doesNotMatch(seen, /Cedar|shelter|10.31/);
});
