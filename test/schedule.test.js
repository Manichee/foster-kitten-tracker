// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { plan, due, record } = require("../public/schedule.js");
const { summary, kDue } = require("../public/alerts.js");

const on = (y, m, d, h = 9) => new Date(y, m - 1, d, h).getTime();   // local time, like the app
const DOB = "2026-10-01";                                              // a Thursday
const pick = (p, key) => p.find(x => x.key === key);
// AAHA/AAFP-style ages (the defaults before the shelter's protocol), so these tests check the rules themselves.
const GUIDE = { vacStart: 6, vacEvery: 3, vacUntil: 16, rabWk: 12, dewStart: 2, dewEvery: 2, dewCount: 0, dewUntil: 26, spayWk: 0 };

test("guideline ages: first dewormer at 2 weeks, FVRCP at 6, rabies at 12", () => {
  const p = plan({ dob: DOB }, GUIDE, on(2026, 10, 10));
  assert.deepStrictEqual(p.map(x => [x.n, x.x, x.days]), [
    ["Dewormer", "2026-10-15", 5], ["FVRCP #1", "2026-11-12", 33], ["Rabies", "2026-12-24", 75],
  ]);
  assert.ok(p.every(x => x.auto));
  assert.deepStrictEqual(due({ dob: DOB }, { ...GUIDE, soonDays: 3 }, on(2026, 10, 10)), []);
  assert.deepStrictEqual(due({ dob: DOB }, { ...GUIDE, soonDays: 5 }, on(2026, 10, 10)).map(x => x.n), ["Dewormer"]);
});

test("FVRCP repeats every 3 weeks from the last dose until one is given at 16+ weeks", () => {
  const k = { dob: DOB, health: [{ d: "2026-11-12", n: "FVRCP #1", t: "vac" }, { d: "2026-12-03", n: "FVRCP #2", t: "vac" }] };
  assert.deepStrictEqual(pick(plan(k, GUIDE, on(2026, 12, 20)), "fvrcp"), { key: "fvrcp", n: "FVRCP #3", x: "2026-12-24", t: "vac", auto: true, days: 4 });
  k.health.push({ d: "2026-12-24", n: "FVRCP #3", t: "vac" }, { d: "2027-01-21", n: "FVRCP booster", t: "vac" });   // 16 weeks
  assert.strictEqual(pick(plan(k, GUIDE, on(2027, 1, 22)), "fvrcp"), undefined);
});

test("a late starter still gets a second FVRCP, and late doses count from the dose date", () => {
  const k = { dob: DOB, health: [{ d: "2027-02-01", n: "FVRCP #1", t: "vac" }] };       // 17.6 weeks old
  assert.strictEqual(pick(plan(k, GUIDE, on(2027, 2, 2)), "fvrcp").x, "2027-02-22");
  const k2 = { dob: DOB };                                                              // none logged at 10 weeks
  const f = pick(plan(k2, GUIDE, on(2026, 12, 10)), "fvrcp");
  assert.deepStrictEqual([f.n, f.days], ["FVRCP #1", -28]);
});

test("deworming every 2 weeks while under 8 weeks old, then monthly, stopping after about 6 months", () => {
  const dew = d => ({ d, n: "Dewormer: Pyrantel (Strongid)", t: "dew" });
  const k = { dob: DOB, health: [dew("2026-10-15"), dew("2026-10-29")] };
  assert.strictEqual(pick(plan(k, GUIDE, on(2026, 11, 1)), "dew").x, "2026-11-12");
  k.health.push(dew("2026-11-26"));                                                     // 8 weeks old
  assert.strictEqual(pick(plan(k, GUIDE, on(2026, 11, 27)), "dew").x, "2026-12-24");
  k.health.push(dew("2027-03-18"));                                                     // 24 weeks: next would be 28
  assert.strictEqual(pick(plan(k, GUIDE, on(2027, 3, 19)), "dew"), undefined);
});

test("rabies is one dose; a typed-in next-due date takes over the series; flea doses don't count", () => {
  const k = { dob: DOB, health: [
    { d: "2026-12-24", n: "Rabies", t: "vac" },
    { d: "2026-11-12", n: "FVRCP #1", t: "vac", x: "2026-11-26" },                     // vet said 2 weeks
    { d: "2026-11-12", n: "Revolution Plus", f: 1, x: "2026-12-12" },
  ] };
  const p = plan(k, GUIDE, on(2026, 12, 25));
  assert.deepStrictEqual(p.map(x => x.key), ["dew"]);
  const both = kDue(k, { ...GUIDE, soonDays: 3 }, on(2026, 12, 25));
  assert.deepStrictEqual(both.map(x => [x.n, x.auto || false]), [["Dewormer", true], ["FVRCP #1", false], ["Flea/tick (Revolution Plus)", false]]);
});

test("Settings can change the ages, 0 turns a series off, and adults or missing birthdates get nothing", () => {
  const s = { vacStart: 8, vacEvery: 2, rabWk: 0, dewStart: 0, spayWk: 0 };
  assert.deepStrictEqual(plan({ dob: DOB }, s, on(2026, 10, 2)).map(x => [x.n, x.x]), [["FVRCP #1", "2026-11-26"]]);
  const k = { dob: DOB, health: [{ d: "2026-11-26", n: "FVRCP #1", t: "vac" }] };
  assert.strictEqual(plan(k, s, on(2026, 11, 27))[0].x, "2026-12-10");
  assert.deepStrictEqual(plan({ dob: "2025-06-01" }, GUIDE, on(2026, 12, 20)), []);
  assert.deepStrictEqual(plan({}, GUIDE, on(2026, 12, 20)), []);
  assert.deepStrictEqual(plan({ dob: "2027-01-01" }, GUIDE, on(2026, 12, 20)), []);
});

test("logging a scheduled dose: vaccine name as shown, dewormer keeps the kitten's last product", () => {
  const k = { dob: DOB, health: [{ d: "2026-10-15", n: "Dewormer: Fenbendazole (Panacur)", t: "dew" }] };
  assert.deepStrictEqual(record(k, { key: "fvrcp", n: "FVRCP #1" }, "2026-11-12"), { d: "2026-11-12", n: "FVRCP #1", t: "vac" });
  assert.deepStrictEqual(record(k, { key: "dew", n: "Dewormer" }, "2026-10-29"), { d: "2026-10-29", n: "Dewormer: Fenbendazole (Panacur)", t: "dew" });
  assert.deepStrictEqual(record({ dob: DOB }, { key: "dew", n: "Dewormer" }, "2026-10-15"), { d: "2026-10-15", n: "Dewormer", t: "dew" });
});

test("/api/summary includes scheduled doses, marked scheduled, in the counts and message", () => {
  const s = summary({ set: GUIDE, kittens: [{ name: "Comet", dob: DOB, w: [{ t: on(2026, 11, 13, 8), g: 900 }], health: [
    { d: "2026-10-15", n: "Dewormer", t: "dew" }, { d: "2026-10-29", n: "Dewormer", t: "dew" }, { d: "2026-11-12", n: "Dewormer", t: "dew" },
  ] }] }, on(2026, 11, 13));
  assert.deepStrictEqual(s.details[0].healthDue, [{ name: "FVRCP #1", due: "2026-11-12", days: -1, scheduled: true }]);
  assert.deepStrictEqual([s.status, s.healthDue, s.healthOverdue], ["due", 1, 1]);
  assert.strictEqual(s.message, "Comet: FVRCP #1 overdue 1d");
});

test("default (shelter) schedule: FVRCP at 5, 8 and 11 weeks with rabies, two dewormers 2 weeks apart", () => {
  // Dates from a real intake sheet: born May 2, pyrantel May 24 and Jun 17, FVRCP Jun 6, Jun 26, Jul 17, rabies Jul 17.
  const dob = "2026-05-02", k = { dob, health: [] }, add = (d, n, t) => k.health.push({ d, n, t });
  assert.deepStrictEqual(plan(k, {}, on(2026, 5, 3)).map(x => [x.n, x.x]), [
    ["Dewormer #1", "2026-05-16"], ["FVRCP #1", "2026-06-06"], ["Rabies", "2026-07-18"], ["Spay/neuter", "2026-08-22"],
  ]);
  add("2026-05-24", "Dewormer: Pyrantel (Strongid)", "dew");
  assert.strictEqual(pick(plan(k, {}, on(2026, 5, 25)), "dew").x, "2026-06-07");
  add("2026-06-17", "Dewormer: Pyrantel (Strongid)", "dew");
  assert.strictEqual(pick(plan(k, {}, on(2026, 6, 18)), "dew"), undefined);   // Revolution covers it from here
  add("2026-06-06", "FVRCP #1", "vac");
  assert.strictEqual(pick(plan(k, {}, on(2026, 6, 7)), "fvrcp").x, "2026-06-27");
  add("2026-06-26", "FVRCP #2", "vac");
  assert.deepStrictEqual([pick(plan(k, {}, on(2026, 6, 27)), "fvrcp").n, pick(plan(k, {}, on(2026, 6, 27)), "fvrcp").x], ["FVRCP #3", "2026-07-17"]);
  add("2026-07-17", "FVRCP #3", "vac"); add("2026-07-17", "Rabies", "vac");
  assert.deepStrictEqual(plan(k, {}, on(2026, 7, 18)).map(x => x.key), ["spay"]);
});

test("spay/neuter is due at 16 weeks until a record of it is logged", () => {
  const S = require("../public/schedule.js"), now = new Date(2026, 11, 21, 12).getTime(), dob = "2026-08-31";     // 16 weeks old today
  const spay = (k, s) => S.plan({ dob, ...k }, s, now).find(x => x.key === "spay");
  assert.deepStrictEqual([spay({ sex: "F" }).n, spay({ sex: "M" }).n, spay({}).n], ["Spay", "Neuter", "Spay/neuter"]);
  assert.strictEqual(spay({}).days, 0); assert.strictEqual(spay({}).x, "2026-12-21");
  for (const n of ["Spayed at clinic", "Neuter", "Castration"]) assert.strictEqual(spay({ health: [{ d: "2026-12-20", n }] }), undefined);
  assert.strictEqual(spay({}, { spayWk: 0 }), undefined);
  assert.deepStrictEqual(S.record({}, spay({ sex: "F" }), "2026-12-21"), { d: "2026-12-21", n: "Spay" });
});
