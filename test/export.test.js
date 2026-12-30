// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const X = require("../public/export.js");

const t = (m, d, h, mi) => new Date(2026, m - 1, d, h, mi).getTime();
const data = {
  rev: 4, set: { warn: 2 },
  kittens: [
    { id: "b", name: "Old, \"Boots\"", dob: "2026-05-01", group: "", archived: true, w: [{ t: t(6, 1, 9, 5), g: 300 }] },
    { id: "a", name: "Dasher", dob: "2026-08-15", group: "Reindeer", w: [{ t: t(10, 4, 18, 30), g: 607 }, { t: t(10, 3, 12, 34), g: 587 }],
      health: [{ id: "1", d: "2026-10-01", n: "FVRCP #1", t: "vac", x: "2026-10-22" }, { id: "2", d: "2026-10-05", n: "Dewormer: Drontal", t: "dew" },
        { id: "3", d: "2026-10-09", n: "Revolution", f: 1 }, { id: "4", d: "2026-10-03", n: "=HYPERLINK(\"x\")" }] },
  ],
};
const lines = s => s.replace(/^\uFEFF/, "").trimEnd().split("\r\n");

test("weights spreadsheet: one row per weigh-in, active kittens first, oldest first", () => {
  const s = X.weightsCsv(data);
  assert.ok(s.startsWith("\uFEFF"));
  assert.deepStrictEqual(lines(s), [
    "Kitten,Litter,Status,Date,Time,Grams,Lb / oz",
    "Dasher,Reindeer,Active,2026-10-03,12:34,587,1 lb 5 oz",
    "Dasher,Reindeer,Active,2026-10-04,18:30,607,1 lb 5 oz",
    '"Old, ""Boots""",,Archived,2026-06-01,09:05,300,11 oz',
  ]);
});

test("health spreadsheet: type column, dewormer prefix dropped, formulas defused", () => {
  assert.deepStrictEqual(lines(X.healthCsv(data)), [
    "Kitten,Litter,Status,Type,What,Date given,Next due",
    "Dasher,Reindeer,Active,Flea/tick,Revolution,2026-10-09,",
    "Dasher,Reindeer,Active,Dewormer,Drontal,2026-10-05,",
    `Dasher,Reindeer,Active,Other,"'=HYPERLINK(""x"")",2026-10-03,`,
    "Dasher,Reindeer,Active,Vaccine,FVRCP #1,2026-10-01,2026-10-22",
  ]);
});

test("cells: negative numbers stay numbers, other leading signs are defused", () => {
  assert.strictEqual(X.cell(-12.5), "-12.5");
  assert.strictEqual(X.cell("-x"), "'-x");
  assert.strictEqual(X.cell("+1 555"), "'+1 555");
  assert.strictEqual(X.cell(null), "");
  assert.strictEqual(X.cell("a\nb"), '"a\nb"');
});

test("backup files: named by date, and only real backups are accepted", () => {
  assert.strictEqual(X.fileName("backup", "json", t(12, 19, 8, 0)), "kitten-tracker-backup-2026-12-19.json");
  const back = X.readBackup("\uFEFF" + JSON.stringify(data));
  assert.strictEqual(back.kittens.length, 2);
  assert.strictEqual(X.readBackup("not json"), null);
  assert.strictEqual(X.readBackup('{"kittens":[]}'), null);
  assert.strictEqual(X.readBackup('{"kittens":{},"set":{}}'), null);
  assert.strictEqual(X.readBackup("null"), null);
  assert.strictEqual(X.readBackup('{"kittens":[null],"set":{}}'), null);
});

test("feeding & meds spreadsheet: one row per feed or dose, newest first", () => {
  const d = { kittens: [{ name: "Pip", care: [{ t: t(12, 1, 8, 0), kind: "med", n: "Clavamox", dose: "0.5 mL" }, { t: t(12, 1, 9, 5), kind: "feed", n: "Bottle feed" }] }, { name: "Quill" }] };
  assert.deepStrictEqual(lines(X.careCsv(d)), ["Kitten,Litter,Status,Type,What,Dose / amount,Date,Time",
    "Pip,,Active,Feeding,Bottle feed,,2026-12-01,09:05", "Pip,,Active,Medication,Clavamox,0.5 mL,2026-12-01,08:00"]);
});

test("the spreadsheets say whether a kitten is active, at the shelter or archived", () => {
  const w = [{ t: t(10, 1, 9, 0), g: 500 }], k = (name, x) => ({ id: name, name, dob: "2026-08-01", w, ...x });
  const csv = X.weightsCsv({ set: {}, kittens: [k("Here"), k("Back", { archived: true, at: "shelter" }), k("Home", { archived: true, at: "shelter", adopt: "adopted" })] });
  assert.match(csv, /Here,,Active/); assert.match(csv, /Back,,At the shelter/); assert.match(csv, /Home,,Archived/);
});
