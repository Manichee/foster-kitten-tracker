// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { sheet, healthGroups, dailyWeights } = require("../public/record.js");

const t = (m, d, h) => new Date(2026, m - 1, d, h).getTime();
const kitten = {
  id: "a", name: "Dasher <b>", dob: "2026-08-15", sex: "M", collar: "Red", chip: "985112", group: "Reindeer",
  shelterIntake: "2026-09-20", fosterStart: "2026-09-21", notes: "Loves laps\nShy with dogs",
  w: [{ t: t(10, 3, 9), g: 580 }, { t: t(10, 3, 18), g: 587 }, { t: t(10, 4, 18), g: 607 }, { t: t(10, 13, 18), g: 854 }],
  health: [
    { id: "1", d: "2026-10-01", n: "FVRCP #1", t: "vac", x: "2026-10-22" },
    { id: "2", d: "2026-09-22", n: "Dewormer: Pyrantel (Strongid)", t: "dew" },
    { id: "3", d: "2026-10-05", n: "Revolution Plus", f: 1, x: "2026-11-04" },
    { id: "4", d: "2026-10-10", n: "Vet checkup" },
  ],
};

test("health records are split into vaccines, dewormers, flea/tick and other", () => {
  const g = healthGroups(kitten);
  assert.deepStrictEqual(g.vac.map(r => r.n), ["FVRCP #1"]);
  assert.deepStrictEqual(g.dew.map(r => r.n), ["Pyrantel (Strongid)"]);
  assert.deepStrictEqual(g.flea.map(r => r.n), ["Revolution Plus"]);
  assert.deepStrictEqual(g.oth.map(r => r.n), ["Vet checkup"]);
});

test("weights are listed one per day, keeping the last weigh-in of the day", () => {
  const { all, days } = dailyWeights(kitten);
  assert.strictEqual(all.length, 4);
  assert.deepStrictEqual(days.map(e => e.g), [587, 607, 854]);
});

test("the sheet shows the kitten's details and records, escaped", () => {
  const h = sheet(kitten, { now: t(10, 15, 12) });
  assert.match(h, /Dasher &lt;b&gt;/);
  assert.doesNotMatch(h, /Dasher <b>/);
  for (const s of ["985112", "Reindeer", "FVRCP #1", "Pyrantel (Strongid)", "Revolution Plus", "Vet checkup", "Oct 22, 2026", "Loves laps<br>Shy with dogs"])
    assert.ok(h.includes(s), "missing " + s);
  assert.match(h, /Latest weight:<\/b> 854 g \(1 lb 14 oz\)/);
  assert.match(h, /4 weigh-ins in total/);
  assert.match(h, /<svg/);
});

test("a kitten with no records still renders", () => {
  const h = sheet({ id: "b", name: "Pip", dob: "2026-09-09", w: [] });
  assert.match(h, /No weights recorded/);
  assert.strictEqual((h.match(/None recorded/g) || []).length, 3);
  assert.doesNotMatch(h, /Other care|Notes/);
});

test("the record shows the kitten's photo when it has one", () => {
  const id = "0123456789abcdef0123456789abcdef";
  const html = sheet({ ...kitten, photo: id }, { now: t(10, 20, 9) });
  assert.match(html, new RegExp(`<img class="r-photo" src="/api/photos/${id}.jpg" alt="Photo of Dasher &lt;b&gt;">`));
  assert.doesNotMatch(sheet(kitten), /r-photo/);
  assert.doesNotMatch(sheet({ ...kitten, photo: "../../etc/passwd" }), /r-photo/);   // only real photo names
});

test("medications and feeds are summed up, one row per name and dose", () => {
  const e = (d, h, kind, n, dose) => ({ t: t(10, d, h), kind, n, dose });
  const h = sheet({ ...kitten, care: [e(3, 8, "feed", "Bottle feed"), e(4, 20, "med", "Clavamox <x>", "0.5 mL"), e(4, 8, "med", "Clavamox <x>", "0.5 mL"), e(6, 8, "med", "Clavamox <x>", "0.5 mL")] });
  assert.ok(h.includes('<td>Clavamox &lt;x&gt; 0.5 mL</td><td class="r-num">3</td><td>Oct 4, 2026</td><td>Oct 6, 2026</td>'));
  assert.ok(h.indexOf("Clavamox") < h.indexOf("Bottle feed"));
  assert.doesNotMatch(sheet(kitten), /Medications/);
});
