// Run with: node --test
// Sign-in for each person (auth.js), against the real server.
const test = require("node:test"), assert = require("node:assert");
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), net = require("node:net");
const { helperMay } = require("../auth.js");

const freePort = () => new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
const PW = "correct horse";
async function start(t, env = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-auth-"))) {
  const port = await freePort(), srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "", ...env } });
  const stopped = new Promise(r => srv.once("exit", r));
  t.after(async () => { srv.kill(); await stopped; fs.rmSync(dir, { recursive: true, force: true }); });
  const out = await new Promise((ok, fail) => { srv.stdout.once("data", d => ok(String(d))); srv.once("exit", c => fail(new Error("server exited " + c))); });
  const s = {
    dir, stop: () => { srv.kill(); return stopped; }, code: (/Setup code.*: (\d{8})/.exec(out) || [])[1],
    // a request as one person: cookie = what signing in returned
    req: (method, p, body, cookie = "", h = {}) => fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { "Content-Type": "application/json", cookie, ...h }, body: body === undefined ? undefined : JSON.stringify(body) }),
    login: async (name, password = PW) => { const r = await s.req("POST", "/api/login", { name, password }); return r.ok ? r.headers.get("set-cookie").split(";")[0] : null; },
    // sign-in turned on, one helper and one view-only person, and one saved kitten
    people: async () => {
      const r = await s.req("POST", "/api/setup", { name: "Tim", password: PW, code: s.code }); assert.strictEqual(r.status, 200);
      const owner = r.headers.get("set-cookie").split(";")[0];
      for (const [name, role] of [["Hana", "helper"], ["Vic", "view"]]) assert.strictEqual((await s.req("POST", "/api/users", { name, role, password: PW }, owner)).status, 200);
      assert.strictEqual((await s.req("PUT", "/api/data", data(0), owner)).status, 200);
      return { owner, helper: await s.login("Hana"), view: await s.login("Vic") };
    },
  };
  return s;
}
const data = (rev, k = {}, set = { warn: 3 }) => ({ rev, set, kittens: [{ id: "a", name: "Ash", w: [{ t: 1, g: 500 }], health: [], ...k }] });

test("until someone turns sign-in on, the app is open as before; turning it on needs the code from the log", async t => {
  const s = await start(t);
  assert.strictEqual((await s.req("GET", "/api/data")).status, 200);
  assert.deepStrictEqual(await (await s.req("GET", "/api/me")).json(), { on: false, user: null, needCode: true });
  assert.strictEqual((await s.req("POST", "/api/setup", { name: "Eve", password: PW, code: "00000000" })).status, 403);
  assert.strictEqual((await s.req("POST", "/api/setup", { name: "Tim", password: "short", code: s.code })).status, 400);
  assert.ok(!fs.existsSync(path.join(s.dir, "auth.json")));
  assert.strictEqual((await s.req("POST", "/api/setup", { name: "Tim", password: PW, code: s.code })).status, 200);
  assert.strictEqual((await s.req("POST", "/api/setup", { name: "Eve", password: PW, code: s.code })).status, 409);
  const file = fs.readFileSync(path.join(s.dir, "auth.json"), "utf8"); assert.ok(!file.includes(PW));
  assert.strictEqual(fs.statSync(path.join(s.dir, "auth.json")).mode & 0o077, 0);
});

test("signed out, nothing but the app's own files and the health check is served", async t => {
  const s = await start(t); await s.people();
  for (const p of ["/api/data", "/api/rev", "/api/summary", "/api/backup-status", "/api/users", "/api/photos/" + "0".repeat(32) + ".jpg"]) assert.strictEqual((await s.req("GET", p)).status, 401, p);
  assert.strictEqual((await s.req("PUT", "/api/data", data(1))).status, 401);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, "kt=x.1.9999999999999.AAAA")).status, 401);
  const r = await s.req("GET", "/api/data"); assert.strictEqual(r.headers.get("www-authenticate"), null);   // no browser password pop-up
  for (const p of ["/", "/app/account.js", "/sw.js", "/healthz"]) assert.strictEqual((await s.req("GET", p)).status, 200, p);
});

test("a helper can log but not change settings, kittens or people; view-only can't save", async t => {
  const s = await start(t), c = await s.people(), put = (d, who) => s.req("PUT", "/api/data", d, who).then(r => r.status);
  assert.strictEqual(await put(data(1, { w: [{ t: 1, g: 500 }, { t: 2, g: 520 }], care: [{ id: "x", t: 2 }] }), c.helper), 200);
  assert.strictEqual(await put({ rev: 2, set: { warn: 3 }, kittens: [] }, c.helper), 403);
  assert.strictEqual(await put(data(2, { name: "Bob" }), c.helper), 403);
  assert.strictEqual(await put(data(2, {}, { warn: 9 }), c.helper), 403);
  assert.strictEqual(await put(data(1), c.helper), 409);                       // still told to merge when out of date
  assert.strictEqual(await put(data(2), c.view), 403);
  for (const who of [c.helper, c.view]) {
    assert.strictEqual((await s.req("GET", "/api/data", undefined, who)).status, 200);
    assert.strictEqual((await s.req("GET", "/api/users", undefined, who)).status, 403);
    assert.strictEqual((await s.req("POST", "/api/users", { name: "Eve", role: "owner", password: PW }, who)).status, 403);
    assert.strictEqual((await s.req("POST", "/api/photos", {}, who)).status, 403);
  }
  assert.strictEqual((await (await s.req("GET", "/api/data", undefined, c.owner)).json()).kittens[0].w.length, 2);
});

test("helperMay ignores key order and refuses odd shapes", () => {
  const was = data(1);
  assert.ok(helperMay(was, { kittens: [{ health: [{ id: "h" }], w: [], name: "Ash", id: "a" }], set: { warn: 3 }, rev: 1 }));
  assert.ok(!helperMay(was, data(1, { plans: [] })));
  assert.ok(!helperMay(was, data(1, { w: "gone" })));
  assert.ok(!helperMay(was, { ...data(1), extra: 1 }));
  assert.ok(!helperMay({ ...was, kittens: [...was.kittens, { id: "b" }] }, { ...was, kittens: [was.kittens[0], was.kittens[0]] }));
  assert.ok(!helperMay({}, { set: {}, kittens: [] }));
});

test("removing someone or giving them a new password signs them out at once; the last owner can't be removed", async t => {
  const s = await start(t), c = await s.people(), { users } = await (await s.req("GET", "/api/users", undefined, c.owner)).json(), id = n => users.find(u => u.name === n).id;
  assert.deepStrictEqual(Object.keys(users[0]).sort(), ["id", "name", "role"]);        // never the hashes
  assert.strictEqual((await s.req("POST", "/api/users/" + id("Hana"), { password: "another one" }, c.owner)).status, 200);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, c.helper)).status, 401);
  assert.strictEqual(await s.login("Hana"), null); assert.ok(await s.login("hana", "another one"));
  assert.strictEqual((await s.req("DELETE", "/api/users/" + id("Vic"), undefined, c.owner)).status, 200);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, c.view)).status, 401);
  assert.strictEqual((await s.req("DELETE", "/api/users/" + id("Tim"), undefined, c.owner)).status, 409);
  assert.strictEqual((await s.req("POST", "/api/users/" + id("Tim"), { role: "view" }, c.owner)).status, 409);
  assert.strictEqual((await s.req("POST", "/api/users", { name: "tim", role: "view", password: PW }, c.owner)).status, 409);
  const r = await s.req("POST", "/api/password", { old: PW, password: "brand new pw" }, c.owner); assert.strictEqual(r.status, 200);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, c.owner)).status, 401);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, r.headers.get("set-cookie").split(";")[0])).status, 200);
});

test("password guessing is stopped after ten tries, without locking out other addresses", async t => {
  const s = await start(t); await s.people();
  const tryIt = (password, ip) => s.req("POST", "/api/login", { name: "Tim", password }, "", { "cf-connecting-ip": ip }).then(r => r.status);
  const first = await Promise.all(Array.from({ length: 12 }, () => tryIt("wrong", "1.1.1.1")));
  assert.strictEqual(first.filter(x => x === 403).length, 10); assert.strictEqual(first.filter(x => x === 429).length, 2);
  assert.strictEqual(await tryIt(PW, "1.1.1.1"), 429); assert.strictEqual(await tryIt(PW, "2.2.2.2"), 200);
});

test("Home Assistant reads the summary, and only that, with its key or the old shared password", async t => {
  const s = await start(t, { AUTH_USER: "ha", AUTH_PASS: "pw" }), basic = { authorization: "Basic " + Buffer.from("ha:pw").toString("base64") };
  assert.strictEqual((await s.req("POST", "/api/setup", { name: "Eve", password: PW })).status, 401);   // the shared password guards setup
  const r = await s.req("POST", "/api/setup", { name: "Tim", password: PW }, "", basic); assert.strictEqual(r.status, 200);
  const { haKey } = await (await s.req("GET", "/api/users", undefined, r.headers.get("set-cookie").split(";")[0])).json();
  for (const h of [basic, { authorization: "Bearer " + haKey }]) {
    assert.strictEqual((await s.req("GET", "/api/summary", undefined, "", h)).status, 200);
    assert.strictEqual((await s.req("GET", "/api/data", undefined, "", h)).status, 401);
  }
  assert.strictEqual((await s.req("GET", "/api/summary", undefined, "", { authorization: "Bearer nope" })).status, 401);
});

test("sign-ins survive a restart; a damaged file stops the server instead of opening it", async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-auth-")); let s = await start(t, {}, dir); const c = await s.people(); await s.stop();
  s = await start(t, {}, dir); assert.strictEqual(s.code, undefined);
  assert.strictEqual((await s.req("GET", "/api/data", undefined, c.helper)).status, 200); await s.stop();
  fs.writeFileSync(path.join(dir, "auth.json"), "{"); await assert.rejects(start(t, {}, dir), /server exited/);
});

test("the cookie is locked down, and other sites can't make changes with it", async t => {
  const s = await start(t), c = await s.people();
  const r = await s.req("POST", "/api/login", { name: "Tim", password: PW }, "", { "x-forwarded-proto": "https" });
  assert.match(r.headers.get("set-cookie"), /HttpOnly; SameSite=Lax; .*Secure/);
  for (const site of ["cross-site", "same-site"]) assert.strictEqual((await s.req("PUT", "/api/data", data(1), c.owner, { "sec-fetch-site": site })).status, 403);
  assert.strictEqual((await s.req("PUT", "/api/data", data(1), c.owner, { "sec-fetch-site": "same-origin" })).status, 200);
});

test("a login proxy signs people in by name, but only with its secret", async t => {
  const SECRET = "0123456789abcdef0123456789abcdef", s = await start(t, { PROXY_SECRET: SECRET }); await s.people();
  const me = async h => (await s.req("GET", "/api/me", undefined, "", h)).json(), px = u => ({ "x-proxy-secret": SECRET, "remote-user": u });
  assert.strictEqual((await me(px("hana"))).user.role, "helper"); assert.strictEqual((await me(px("hana"))).viaProxy, true);
  assert.strictEqual((await s.req("PUT", "/api/data", { ...data(1), kittens: [] }, "", px("hana"))).status, 403);   // her level still applies
  for (const h of [{ "remote-user": "Tim" }, { "remote-user": "Tim", "x-proxy-secret": "guess" }, px(""), { "x-proxy-secret": SECRET }]) {
    assert.strictEqual((await me(h)).user, null); assert.strictEqual((await s.req("GET", "/api/data", undefined, "", h)).status, 401);
  }
  const stranger = await me(px("eve")); assert.deepStrictEqual([stranger.user, stranger.proxyName], [null, "eve"]);
});

test("without PROXY_SECRET, or with a short one, Remote-User is ignored", async t => {
  for (const env of [{}, { PROXY_SECRET: "short" }]) {
    const s = await start(t, env); await s.people();
    for (const x of ["", "short"]) assert.strictEqual((await s.req("GET", "/api/data", undefined, "", { "remote-user": "Tim", "x-proxy-secret": x })).status, 401);
  }
});
