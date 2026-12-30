// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { analyze, info, hDue, keyOf, markDone } = require("../public/alerts.js");

const set = { warn: 2, crit: 10, minGain: 5, maxGain: 50, minHrs: 12, dueDays: 1, soonDays: 3 };
const H = 36e5, t0 = new Date(2026, 9, 1, 12, 0).getTime();   // Oct 1 2026, noon local time
const at = (hours, g) => ({ t: t0 + hours * H, g });
const statusOf = (a, b) => analyze([at(0, a.g ?? a), at(b.h ?? 24, b.g ?? b)], set)[1];

test("normal daily gain is OK and shows g/day", () => {
  const r = statusOf(500, 520);
  assert.strictEqual(r.st, "OK"); assert.strictEqual(r.msg, "+20.0 g/day");
});

test("weight loss: 2% is a warning, 10% is critical", () => {
  assert.strictEqual(statusOf(500, 491).st, "WARNING");               // -1.8% loss, but under minGain
  assert.match(statusOf(500, 491).msg, /Slow\/no gain/);
  assert.strictEqual(statusOf(500, 490).st, "WARNING");               // exactly -2%
  assert.match(statusOf(500, 490).msg, /Lost 2\.0%/);
  assert.strictEqual(statusOf(500, 451).st, "WARNING");               // -9.8%
  assert.strictEqual(statusOf(500, 450).st, "CRITICAL");              // exactly -10%
  assert.match(statusOf(500, 450).msg, /Lost 10\.0%/);
});

test("slow gain warns and very high gain asks for a double-check", () => {
  assert.strictEqual(statusOf(500, 504).st, "WARNING");               // 4 g/day < minGain 5
  assert.strictEqual(statusOf(500, 505).st, "OK");                    // exactly minGain
  assert.strictEqual(statusOf(500, 550).st, "OK");                    // exactly maxGain
  assert.strictEqual(statusOf(500, 551).st, "CHECK");
});

test("gain is per day, not per weighing", () => {
  assert.strictEqual(statusOf(500, { h: 48, g: 520 }).rate, 10);      // +20 g over 2 days
  assert.strictEqual(statusOf(500, { h: 12, g: 520 }).rate, 40);      // +20 g in half a day
});

test("weighings closer together than minHrs get no status", () => {
  const a = analyze([at(0, 500), at(6, 400), at(30, 410)], set);
  assert.strictEqual(a[1].st, null);                                  // 6 h after the first: ignored
  assert.strictEqual(a[2].st, "OK");                                  // compared with the 6 h one (+10 g in 24 h), not the first
});

test("weights entered out of order are sorted by time", () => {
  const a = analyze([at(48, 540), at(0, 500), at(24, 520)], set);
  assert.deepStrictEqual(a.map(x => x.g), [500, 520, 540]);
  assert.ok(a.slice(1).every(x => x.st === "OK"));
});

test("info: latest status, and weighing due after dueDays calendar days", () => {
  const w = [at(0, 500), at(24, 450), at(26, 460)];                  // last one too close to compare
  const day = d => new Date(2026, 9, 2 + d, 8, 0).getTime();          // morning, d days after the last weighing's day
  let f = info(w, set, day(0));
  assert.strictEqual(f.last.g, 460); assert.strictEqual(f.ls.st, "CRITICAL");
  assert.strictEqual(f.today, true); assert.strictEqual(f.isDue, false);
  f = info(w, set, day(1)); assert.strictEqual(f.due, 1); assert.strictEqual(f.isDue, false);
  f = info(w, set, day(2)); assert.strictEqual(f.due, 2); assert.strictEqual(f.isDue, true);
  f = info([], set, day(0)); assert.strictEqual(f.due, null); assert.strictEqual(f.ls, undefined);
});

test("health reminders: overdue and due soon are listed soonest first; done ones are not", () => {
  const now = new Date(2026, 10, 10, 15, 0).getTime();                // Nov 10 2026
  const health = [
    { id: "1", d: "2026-10-20", n: "FVRCP #1", x: "2026-11-13" },     // in 3 days: listed
    { id: "2", d: "2026-10-20", n: "Dewormer: Pyrantel", x: "2026-11-08" }, // 2 days overdue
    { id: "3", d: "2026-10-20", n: "FeLV #1", x: "2026-11-14" },      // in 4 days: not yet
    { id: "4", d: "2026-10-11", n: "Revolution", f: 1, x: "2026-11-10" },   // flea, due today
    { id: "5", d: "2026-10-01", n: "Rabies" },                        // no next-due date
  ];
  const r = hDue(health, set, now);
  assert.deepStrictEqual(r.map(x => [x.id, x.days]), [["2", -2], ["4", 0], ["1", 3]]);
  assert.strictEqual(r[1].n, "Flea/tick (Revolution)");
  assert.deepStrictEqual(hDue(undefined, set, now), []);
});

test("a new dose clears the next-due date on earlier doses of the same series only", () => {
  assert.strictEqual(keyOf("FVRCP #2"), keyOf("FVRCP booster"));
  assert.notStrictEqual(keyOf("FVRCP #1"), keyOf("FeLV #1"));
  const health = [
    { d: "2026-10-01", n: "FVRCP #1", x: "2026-10-22" },
    { d: "2026-10-01", n: "FeLV #1", x: "2026-10-22" },
    { d: "2026-10-01", n: "Revolution", f: 1, x: "2026-10-31" },
    { d: "2026-10-30", n: "FVRCP #3", x: "2026-11-20" },              // later than the new record: kept
  ];
  assert.strictEqual(markDone(health, { d: "2026-10-22", n: "FVRCP #2" }), 1);
  assert.deepStrictEqual(health.map(h => "x" in h), [false, true, true, true]);
});

test("summary: worst status, counts and a message like the home screen", () => {
  const { summary } = require("../public/alerts.js");
  const now = new Date(2026, 9, 20, 9).getTime(), at = (d, h) => new Date(2026, 9, d, h).getTime();
  const data = { set: { warn: 2, crit: 10 }, kittens: [
    { name: "Dasher", w: [{ t: at(18, 9), g: 1000 }, { t: at(19, 9), g: 880 }] },                          // lost 12% -> critical
    { name: "Comet", w: [{ t: at(18, 9), g: 900 }, { t: at(20, 8), g: 960 }], health: [{ n: "FVRCP #2", d: "2026-09-29", x: "2026-10-18" }] },
    { name: "Cupid", w: [] },                                                                              // never weighed
    { name: "Gone", archived: true, w: [{ t: at(1, 9), g: 500 }, { t: at(2, 9), g: 300 }] },
  ] };
  const s = summary(data, now);
  assert.strictEqual(s.status, "critical");
  assert.deepStrictEqual([s.kittens, s.critical, s.warning, s.needWeighing, s.healthDue, s.healthOverdue], [3, 1, 0, 1, 1, 1]);
  assert.strictEqual(s.message, "Dasher: Lost 12.0% since last weighing; 1 needs weighing (Cupid); Comet: FVRCP #2 overdue 2d");
  assert.deepStrictEqual(s.details.map(k => k.status), ["CRITICAL", "OK", "NO DATA"]);
  const ok = summary({ set: {}, kittens: [{ name: "Comet", w: [{ t: at(19, 9), g: 900 }, { t: at(20, 8), g: 930 }] }] }, now);
  assert.strictEqual(ok.status, "ok"); assert.strictEqual(ok.message, "All kittens OK");
  assert.strictEqual(summary({}, now).status, "ok");
});

test("expected weight: about 100 g at birth plus 100 g a week, adjustable", () => {
  const { expected } = require("../public/alerts.js");
  const t = new Date(2026, 9, 10, 0).getTime();                        // 8 weeks after Aug 15
  assert.strictEqual(expected("2026-08-15", t), 900);
  assert.strictEqual(expected("2026-08-15", t, { expBirth: 90, expWeek: 110 }), 970);
  assert.strictEqual(expected("2026-08-15", t, { warn: 2 }), 900);       // older saved settings without these keys
  assert.strictEqual(expected("", t), null);
  assert.strictEqual(expected("2026-12-01", t), null);                   // not born yet
});

test("weighCheck compares a typed weight with the one before it and flags likely typos", () => {
  const { weighCheck } = require("../public/alerts.js"), D = 864e5, w = [{ t: 10 * D, g: 1000 }, { t: 9 * D, g: 980 }];
  assert.strictEqual(weighCheck([], 11 * D, 500), null);
  assert.strictEqual(weighCheck(w, 11 * D, NaN), null);
  assert.strictEqual(weighCheck(w, 11 * D, 1020).msg, "+20 g since last (+2.0%)");
  assert.strictEqual(weighCheck(w, 9.5 * D, 980).pct, 0);            // a late entry is compared with the weighing before it
  assert.strictEqual(weighCheck(w, 11 * D, 950).odd, false);         // a real loss is not a typo (the alert covers it)
  assert.strictEqual(weighCheck(w, 11 * D, 102).odd, true);
  assert.strictEqual(weighCheck(w, 11 * D, 1500).odd, true);
  assert.strictEqual(weighCheck(w, 24 * D, 1500).odd, false);        // two weeks later that is normal
});

test("a kitten at the shelter raises no alerts anywhere, and comes back when it is with the foster again", () => {
  const { summary } = require("../public/alerts.js"), C = require("../public/care.js"), S = require("../public/symptoms.js"), cal = require("../calendar.js"), U = require("../public/util.js");
  const now = new Date(2026, 9, 20, 10).getTime(), H = 36e5;
  // Lost weight, not weighed for days, an overdue vaccine, an overdue feed and a symptom with the weight drop.
  const k = { id: "a", name: "Ash", dob: "2026-08-01", at: "shelter", w: [{ t: now - 96 * H, g: 900 }, { t: now - 72 * H, g: 700 }],
    health: [{ id: "h", d: "2026-09-20", n: "FVRCP #1", x: "2026-10-11" }], plans: [{ id: "p", kind: "feed", n: "Bottle feed", every: 3 }],
    care: [{ id: "c", t: now - 30 * H, p: "p", kind: "feed", n: "Bottle feed" }], sym: [{ id: "s", t: now - 73 * H, s: "diarrhea" }] };
  const sum = d => S.summarize(C.summarize(summary(d, now), d, now), d, now);
  const away = sum({ set: {}, kittens: [k] });
  assert.deepStrictEqual([away.status, away.message, away.kittens, away.atShelter, away.details.length, away.careOverdue, away.symptomAlerts], ["ok", "All kittens OK", 0, 1, 0, 0, 0]);
  assert.deepStrictEqual(cal.events({ set: {}, kittens: [k] }, now), []);
  const home = { set: {}, kittens: [{ ...k, at: undefined }] }, back = sum(home);
  assert.strictEqual(back.status, "critical"); assert.strictEqual(back.atShelter, 0); assert.ok(back.careOverdue && back.symptomAlerts && back.healthOverdue);
  assert.ok(cal.events(home, now).length);
  // With a litter mate still here, the details stay lined up with the right kitten.
  const mix = sum({ set: {}, kittens: [k, { ...k, id: "b", name: "Bo", at: undefined }] });
  assert.deepStrictEqual(mix.details.map(x => x.name), ["Bo"]); assert.ok(mix.details[0].careDue.length); assert.strictEqual(mix.atShelter, 1);
  // Going back to the shelter archives a kitten; it still counts as there until it is adopted or transferred.
  assert.strictEqual(sum({ set: {}, kittens: [{ ...k, archived: true }] }).atShelter, 1); assert.strictEqual(U.inCare({ at: "shelter", archived: true }), false);
  for (const adopt of ["adopted", "transferred"]) assert.strictEqual(U.atShelter({ at: "shelter", archived: true, adopt }), false);
});
