// Sign-in for each person. Off until the first owner is created (Settings -> People); then every /api call needs a
// signed-in person, except the health check and Home Assistant's read-only /api/summary (its own key, see below).
// Roles: "owner" everything; "helper" weights, health records, feeds, doses and symptoms; "view" looks only.
// Kept in /data/auth.json: people with salted scrypt password hashes, the cookie signing secret and the Home Assistant key.
// It is not part of backups or downloads. Everyone locked out? Delete that file and restart: sign-in is off again.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { same } = require("./public/merge.js");
const ROLES = ["owner", "helper", "view"], DAY = 864e5, KEEP = 180 * DAY, MINPASS = 8;
const HELPER_FIELDS = ["w", "health", "care", "sym"];            // what a helper may change on a kitten

const sha = s => crypto.createHash("sha256").update(String(s)).digest();
const sameText = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));   // constant time
const scrypt = (pass, salt) => new Promise((ok, fail) =>
  crypto.scrypt(String(pass).normalize(), salt, 32, { N: 16384, r: 8, p: 5 }, (e, k) => e ? fail(e) : ok(k.toString("hex"))));

// May a helper turn the data in `was` into `now`? Same kittens and settings; only the logs may differ.
function helperMay(was, now) {
  const strip = o => { const c = { ...o }; HELPER_FIELDS.forEach(f => delete c[f]); return c; };
  const rest = d => { const { rev, kittens, ...r } = d; return r; };
  if (!Array.isArray(was.kittens) || was.kittens.length !== now.kittens.length || !same(rest(was), rest(now))) return false;
  const byId = new Map(was.kittens.map(k => [k.id, k]));
  if (new Set(now.kittens.map(k => k && k.id)).size !== byId.size) return false;
  return now.kittens.every(k => k && byId.has(k.id) && same(strip(byId.get(k.id)), strip(k)) &&
    HELPER_FIELDS.every(f => k[f] === undefined || Array.isArray(k[f])));
}

module.exports = function ({ dir, needCode, proxySecret = "" }) {
  const FILE = path.join(dir, "auth.json");
  let a = null;                                           // null = sign-in is off
  // Only a missing file means "off". A damaged one stops the server instead of quietly opening it to everyone.
  if (fs.existsSync(FILE)) { a = JSON.parse(fs.readFileSync(FILE, "utf8")); if (!a.secret || !Array.isArray(a.users) || !a.users.length) throw new Error(FILE + " is damaged"); }
  const write = next => { fs.writeFileSync(FILE + ".tmp", JSON.stringify(next, null, 1), { mode: 0o600 }); fs.renameSync(FILE + ".tmp", FILE); a = next; };
  // Creating the first owner needs a code from the container log, so a stranger who finds the address can't do it.
  const code = !a && needCode ? String(crypto.randomInt(1e7, 1e8)) : null;

  // Guessing: 10 tries per name and address in 10 minutes, and 100 an hour per name from anywhere.
  const tries = new Map();
  const addr = req => String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",")[0].trim();
  function allowed(req, name) {
    const now = Date.now(), n = name.toLowerCase().slice(0, 60), lims = [[n + "|" + addr(req), 10, 6e5], [n, 100, 36e5]];
    if (tries.size > 5000) for (const [k, t] of tries) if (now - t[t.length - 1] > 36e5) tries.delete(k);
    const cur = lims.map(([k, , ms]) => (tries.get(k) || []).filter(t => now - t < ms));
    if (cur.some((t, i) => t.length >= lims[i][1])) return false;
    cur.forEach((t, i) => tries.set(lims[i][0], [...t, now]));   // counted before checking, so a burst can't slip through
    return true;
  }
  const clearTries = (req, name) => tries.delete(name.toLowerCase().slice(0, 60) + "|" + addr(req));

  // The cookie is "user.gen.expires.signature". Changing a password raises gen, which signs that person out everywhere.
  const sign = s => crypto.createHmac("sha256", a.secret).update(s).digest("base64url");
  function setCookie(req, res, u) {
    const s = [u.id, u.gen, Date.now() + KEEP].join("."), https = String(req.headers["x-forwarded-proto"]).split(",")[0].trim() === "https";
    res.setHeader("Set-Cookie", `kt=${s}.${sign(s)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${KEEP / 1000}${https ? "; Secure" : ""}`);
  }
  function session(req) {
    const m = /(?:^|;\s*)kt=([^;]+)/.exec(req.headers.cookie || ""), p = m ? m[1].split(".") : [];
    if (!a || p.length !== 4 || !sameText(sign(p.slice(0, 3).join(".")), p[3]) || +p[2] < Date.now()) return null;
    const user = a.users.find(u => u.id === p[0] && String(u.gen) === p[1]);
    return user ? { user, expires: +p[2] } : null;
  }
  // Single sign-on: a login proxy in front (such as Authelia behind Traefik) names the person in Remote-User. Anyone who
  // reaches the app directly could send that header too, so it counts only together with the secret the proxy adds.
  const proxyName = req => proxySecret && sameText(req.headers["x-proxy-secret"] || "", proxySecret) ? cleanName(req.headers["remote-user"]) : "";
  const viaProxy = req => { const n = a && proxyName(req); return (n && findName(n)) || null; };
  const who = req => { const s = session(req); return viaProxy(req) || (s && s.user); };
  const isKey = req => { const h = req.headers.authorization || ""; return !!a && h.startsWith("Bearer ") && sameText(h.slice(7).trim(), a.haKey); };

  const pub = u => ({ id: u.id, name: u.name, role: u.role });
  const cleanName = n => typeof n === "string" ? n.trim().replace(/\s+/g, " ").slice(0, 40) : "";
  const findName = (n, but) => a.users.find(u => u.id !== but && u.name.toLowerCase() === n.toLowerCase());
  const passErr = p => typeof p !== "string" || p.length < MINPASS ? `Use a password of at least ${MINPASS} characters.` : p.length > 200 ? "That password is too long." : "";
  async function makeUser(name, role, pass) { const salt = crypto.randomBytes(16).toString("hex"); return { id: crypto.randomBytes(6).toString("hex"), name, role, gen: 1, salt, hash: await scrypt(pass, salt) }; }

  const send = (res, status, o) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(o)); };
  const body = req => new Promise(ok => {
    const parts = []; let size = 0;
    req.on("data", c => { size += c.length; if (size < 1e4) parts.push(c); });
    req.on("end", () => { try { const d = JSON.parse(Buffer.concat(parts).toString("utf8")); ok(d && typeof d === "object" ? d : {}); } catch (e) { ok({}); } });
  });

  async function route(req, res, url) {
    const bad = (m, s = 400) => send(res, s, { error: m }), on = !!a, POST = req.method === "POST";
    if (url === "/api/me" && req.method === "GET") {
      const s = session(req), p = viaProxy(req), u = p || (s && s.user);
      if (!p && s && s.expires - Date.now() < KEEP - DAY) setCookie(req, res, s.user);   // in use: keep it going
      return send(res, 200, { on, user: u ? pub(u) : null, needCode: !on && needCode, proxyName: proxyName(req) || undefined, viaProxy: p ? true : undefined });
    }
    if (url === "/api/setup" && POST) {
      const d = await body(req), name = cleanName(d.name);
      if (a) return bad("Sign-in is already on.", 409);
      if (!allowed(req, "setup")) return bad("Too many tries. Wait 10 minutes.", 429);
      if (code && !sameText(String(d.code || "").trim(), code)) return bad("That setup code isn’t right. Look for “Setup code” in the container’s log.", 403);
      if (!name) return bad("Enter your name.");
      if (passErr(d.password)) return bad(passErr(d.password));
      const u = await makeUser(name, "owner", d.password);
      if (a) return bad("Sign-in is already on.", 409);
      write({ secret: crypto.randomBytes(32).toString("hex"), haKey: crypto.randomBytes(24).toString("base64url"), users: [u] });
      setCookie(req, res, u);
      return send(res, 200, { on: true, user: pub(u) });
    }
    if (url === "/api/login" && POST) {
      const d = await body(req), name = cleanName(d.name);
      if (!a) return bad("Sign-in is off.", 409);
      if (!allowed(req, name)) return bad("Too many tries. Wait 10 minutes, then try again.", 429);
      const u = findName(name), h = await scrypt(d.password || "", u ? u.salt : "none");   // same work for an unknown name
      if (!u || !sameText(h, u.hash)) return bad("That name and password don’t match.", 403);
      clearTries(req, name); setCookie(req, res, u);
      return send(res, 200, { on: true, user: pub(u) });
    }
    if (url === "/api/logout" && POST) { res.setHeader("Set-Cookie", "kt=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"); return send(res, 200, { ok: true }); }

    const me = who(req);
    if (!me) { res.writeHead(401, { "Content-Type": "text/plain", "X-Kitten-Tracker": "1" }); return res.end("Login required"); }
    if (url === "/api/password" && POST) {
      const d = await body(req);
      if (!allowed(req, me.name)) return bad("Too many tries. Wait 10 minutes.", 429);
      if (!sameText(await scrypt(d.old || "", me.salt), me.hash)) return bad("Your current password isn’t right.", 403);
      if (passErr(d.password)) return bad(passErr(d.password));
      clearTries(req, me.name);
      const n = await makeUser(me.name, me.role, d.password);
      return change(res, me.id, u => ({ ...u, salt: n.salt, hash: n.hash, gen: u.gen + 1 }), u => { if (!viaProxy(req)) setCookie(req, res, u); });
    }
    if (me.role !== "owner") return bad("Only an owner can do that.", 403);
    if (url === "/api/users" && req.method === "GET") return send(res, 200, { users: a.users.map(pub), haKey: a.haKey });
    if (url === "/api/users" && POST) {
      const d = await body(req), name = cleanName(d.name);
      if (!name) return bad("Enter a name.");
      if (!ROLES.includes(d.role)) return bad("Choose what they can do.");
      if (passErr(d.password)) return bad(passErr(d.password));
      const u = await makeUser(name, d.role, d.password);
      if (findName(name)) return bad("Someone already has that name.", 409);
      write({ ...a, users: [...a.users, u] });
      return send(res, 200, pub(u));
    }
    const m = /^\/api\/users\/([0-9a-f]{12})$/.exec(url);
    if (m && (POST || req.method === "DELETE")) {
      const d = POST ? await body(req) : {}, target = a.users.find(u => u.id === m[1]);
      if (!target) return bad("That person was already removed.", 404);
      if (POST && d.role !== undefined && !ROLES.includes(d.role)) return bad("Choose what they can do.");
      if (d.password !== undefined && passErr(d.password)) return bad(passErr(d.password));
      const n = d.password !== undefined ? await makeUser(target.name, target.role, d.password) : null;
      if (!a.users.some(u => u.role === "owner" && (u.id !== m[1] || (POST && (d.role || u.role) === "owner")))) return bad("There has to be at least one owner.", 409);
      if (!POST) { write({ ...a, users: a.users.filter(u => u.id !== m[1]) }); return send(res, 200, { ok: true }); }
      return change(res, m[1], u => ({ ...u, role: d.role || u.role, ...(n && { salt: n.salt, hash: n.hash, gen: u.gen + 1 }) }), u => { if (u.id === me.id && !viaProxy(req)) setCookie(req, res, u); });
    }
    return bad("Not found", 404);
  }
  function change(res, id, fn, then) {
    const users = a.users.map(u => u.id === id ? fn(u) : u), u = users.find(x => x.id === id);
    if (!u) return send(res, 404, { error: "That person was already removed." });
    write({ ...a, users }); then(u);
    return send(res, 200, pub(u));
  }
  const MINE = /^\/api\/(me|setup|login|logout|password|users(\/[^/]*)?)$/;
  // Answers the sign-in calls; returns false for anything else.
  function handle(req, res, url) {
    if (!MINE.test(url)) return false;
    route(req, res, url).catch(e => { console.error("Sign-in error: " + e.message); if (!res.headersSent) send(res, 500, { error: "The server couldn’t save that." }); });
    return true;
  }
  return { on: () => !!a, who, isKey, handle, helperMay, code };
};
module.exports.helperMay = helperMay;
