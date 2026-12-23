// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const A = require("../public/age.js");
const at = d => new Date(d + "T12:00:00").getTime();

test("under 2 months stays in weeks", () => {
  assert.strictEqual(A.short("2026-10-21", at("2026-12-18")), "8.3 wks (58 d)");
  assert.strictEqual(A.tiny("2026-10-21", at("2026-12-18")), "8.3 wks");
  assert.strictEqual(A.long("2026-10-21", at("2026-12-18")), "8.3 weeks (58 days)");
});

test("from 2 calendar months, months come first", () => {
  assert.strictEqual(A.short("2026-10-19", at("2026-12-19")), "2 mo · 8.7 wks");
  assert.strictEqual(A.short("2026-10-19", at("2026-12-29")), "2 mo 10 d · 10.1 wks");
  assert.strictEqual(A.tiny("2026-10-19", at("2026-12-29")), "2 mo 10 d");
  assert.strictEqual(A.long("2026-10-19", at("2026-12-20")), "2 months 1 day (8.9 weeks)");
  assert.strictEqual(A.long("2026-08-01", at("2026-12-19")), "4 months 18 days (20.0 weeks)");
});

test("month-end birthdays and year boundaries", () => {
  assert.deepStrictEqual(A.split("2026-12-31", at("2027-02-28")), { days: 59, months: 2, rest: 0 });
  assert.deepStrictEqual(A.split("2026-12-31", at("2027-02-27")), { days: 58, months: 1, rest: 27 });
  assert.strictEqual(A.split("2026-11-30", at("2027-01-30")).months, 2);
  assert.strictEqual(A.split("2026-11-30", at("2027-01-29")).months, 1);
});

test("missing or future birthdates", () => {
  assert.strictEqual(A.short("2027-01-05", at("2026-12-19")), "not born yet");
  assert.strictEqual(A.long("", at("2026-12-19")), "");
});
