// Makes the README's screenshots: starts the tracker on a temporary folder, fills it with made-up kittens
// (drawn faces, no real animals or people) and saves pictures of the main screens next to this file.
// Run with: node docs/screenshots/make.js   (needs Playwright and its Chromium; see README, "Development")
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os"), path = require("node:path"), net = require("node:net");
const { chromium } = require("playwright");
const { DEF } = require("../../public/alerts.js");   // the Settings a new tracker starts with

const DAY = 864e5, H = 36e5, now = Date.now();
const day = ago => new Date(now - ago * DAY).toISOString().slice(0, 10);
let n = 0; const id = () => "d" + (++n).toString(36);

// One weigh-in each morning from intake until today: about 100 g at birth plus `gain` g a day, with `dips` (days ago -> grams off).
function weights(ageDays, fostered, gain, dips = {}) {
  const w = [];
  for (let ago = fostered; ago >= 0; ago--) {
    const age = ageDays - ago, wobble = ((age * 37 + gain * 11) % 9) - 4;
    w.push({ t: new Date(now - ago * DAY).setHours(8, 5 + (age % 20), 0, 0), g: Math.round(100 + age * gain + wobble + (dips[ago] || 0)) });
  }
  return w;
}
// The drawn face that stands in for a photo.
const face = (fur, patch, eye, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="${bg}"/>
<path d="M140 250 L150 70 L290 190Z M460 250 L450 70 L310 190Z" fill="${fur}"/><path d="M170 200 L172 115 L245 185Z M430 200 L428 115 L355 185Z" fill="#f3b6b0"/>
<ellipse cx="300" cy="340" rx="200" ry="180" fill="${fur}"/><ellipse cx="300" cy="420" rx="110" ry="85" fill="${patch}"/>
<ellipse cx="220" cy="320" rx="30" ry="36" fill="${eye}"/><ellipse cx="380" cy="320" rx="30" ry="36" fill="${eye}"/><ellipse cx="220" cy="322" rx="11" ry="26" fill="#1d2426"/><ellipse cx="380" cy="322" rx="11" ry="26" fill="#1d2426"/>
<path d="M280 385 L320 385 L300 408Z" fill="#e58f8a"/><path d="M300 408 Q300 440 268 442 M300 408 Q300 440 332 442" fill="none" stroke="#1d2426" stroke-width="6" stroke-linecap="round"/>
<path d="M240 410 L120 390 M240 425 L120 440 M360 410 L480 390 M360 425 L480 440" stroke="#ffffffaa" stroke-width="4" stroke-linecap="round"/></svg>`;

const feed = { kind: "feed", n: "Bottle feed", dose: "12 ml", every: 3 };
const vac = (ago, name) => ({ id: id(), d: day(ago), n: name, t: "vac" }), dew = ago => ({ id: id(), d: day(ago), n: "Dewormer: Pyrantel (Strongid)", t: "dew" });
function kitten(name, sex, color, group, ageDays, fostered, gain, x = {}) {
  const k = { id: id(), name, dob: day(ageDays), sex, color, group, collar: x.collar || "", shelterIntake: day(fostered + 1), fosterStart: day(fostered), archived: false,
    w: weights(ageDays, fostered, gain, x.dips), health: x.health || [], plans: [], care: [], notes: x.notes || "" };
  if (x.public) k.public = true;
  if (x.bottle) { const p = { id: id(), ...feed }; k.plans.push(p); [9.2, 6.1, x.late ? 3.6 : 1.4].forEach(h => k.care.push({ id: id(), t: now - h * H, p: p.id, kind: "feed", n: p.n, dose: p.dose })); }
  if (x.med) { const p = { id: id(), kind: "med", n: "Eye ointment", dose: "both eyes", every: 12, end: day(-4) }; k.plans.push(p); k.care.push({ id: id(), t: now - 5 * H, p: p.id, kind: "med", n: p.n, dose: p.dose }); }
  return k;
}
const faces = {
  Maple: ["#d98a3d", "#fff4e6", "#7fae4c", "#cfe3e6"], Juniper: ["#8a8f96", "#e9ecef", "#d9b23a", "#e8dcc8"], Biscuit: ["#e9d3b0", "#fffaf2", "#5c9bd1", "#d5e6cf"],
  Pepper: ["#2f3336", "#2f3336", "#c9d44a", "#e6d5e0"], Clover: ["#f4f1ea", "#f4f1ea", "#5c9bd1", "#d9e2c4"], Sesame: ["#6b5a4a", "#efe2cf", "#d9b23a", "#cfdcec"],
};
const kittens = [
  kitten("Maple", "F", "Orange tabby", "Autumn litter", 66, 40, 13.5, { public: true, collar: "Orange", health: [vac(31, "FVRCP #1"), vac(10, "FVRCP #2"), dew(38), dew(24)], notes: "Loves the feather wand." }),
  kitten("Juniper", "F", "Grey tabby, white paws", "Autumn litter", 66, 40, 12.6, { public: true, collar: "Green", health: [vac(31, "FVRCP #1"), vac(10, "FVRCP #2"), dew(38), dew(24)] }),
  kitten("Biscuit", "M", "Cream", "Autumn litter", 66, 40, 13, { public: true, collar: "Blue", dips: { 1: -25, 0: -60 }, health: [vac(31, "FVRCP #1"), vac(10, "FVRCP #2"), dew(38), dew(24)], med: true }),
  kitten("Pepper", "M", "Black", "Bottle babies", 19, 12, 12, { bottle: true, collar: "Red", health: [dew(5)] }),
  kitten("Clover", "F", "White", "Bottle babies", 19, 12, 11.4, { bottle: true, collar: "Yellow", late: true, health: [dew(5)] }),
  kitten("Sesame", "M", "Brown tabby, cream chest", "Bottle babies", 19, 12, 12.4, { bottle: true, collar: "Purple", health: [dew(5)] }),
];

const freePort = () => new Promise(ok => { const l = net.createServer().listen(0, "127.0.0.1", () => { const p = l.address().port; l.close(() => ok(p)); }); });
(async () => {
  const port = await freePort(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-shots-")), base = `http://127.0.0.1:${port}`, out = __dirname;
  const srv = spawn(process.execPath, [path.join(__dirname, "..", "..", "server.js")], { env: { ...process.env, PORT: port, DATA_DIR: dir, AUTH_USER: "", BACKUP_DIR: "", PROXY_SECRET: "" } });
  await new Promise((ok, fail) => { srv.stdout.once("data", ok); srv.once("exit", c => fail(new Error("server exited " + c))); });
  const browser = await chromium.launch();
  try {
    // Turn each drawn face into a JPEG and upload it the way a phone would.
    const draw = await browser.newPage({ viewport: { width: 600, height: 600 } });
    for (const k of kittens) {
      await draw.setContent(`<body style="margin:0">${face(...faces[k.name])}</body>`);
      const r = await fetch(base + "/api/photos", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: await draw.screenshot({ type: "jpeg", quality: 85 }) });
      if (!r.ok) throw new Error("photo upload: HTTP " + r.status);
      k.photo = (await r.json()).id;
    }
    await draw.close();
    const put = await fetch(base + "/api/data", { method: "PUT", body: JSON.stringify({ kittens, set: { ...DEF } }) });
    if (!put.ok) throw new Error("saving the made-up kittens: HTTP " + put.status);

    const shot = async (file, url, { width = 390, height = 844, wait = "nav a", prep } = {}) => {
      const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, colorScheme: "light", serviceWorkers: "block" }), p = await c.newPage();
      await p.goto(base + url); await p.waitForSelector(wait); if (prep) await prep(p);
      await p.waitForLoadState("networkidle"); await p.screenshot({ path: path.join(out, file) }); await c.close();
      console.log("saved " + file);
    };
    const by = name => kittens.find(k => k.name === name).id;
    await shot("home.png", "/#home");
    await shot("kitten.png", "/#k-" + by("Maple"));
    await shot("feeding.png", "/#care");
    await shot("graph.png", "/#graph");
    await shot("public.png", "/public", { width: 820, height: 560, wait: "li" });
  } finally { await browser.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
