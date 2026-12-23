// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const U = require("../public/util.js");

test("dates are local yyyy-mm-dd and days are added across month and clock changes", () => {
  assert.strictEqual(U.ymd(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.strictEqual(U.addDays("2026-02-27", 2), "2026-03-01");
  assert.strictEqual(U.addDays("2026-10-31", 2), "2026-11-02");
});

test("grams as pounds and ounces, carrying 16 oz to the next pound", () => {
  assert.deepStrictEqual([100, 453, 454, 1220].map(U.lbOz), ["4 oz", "1 lb 0 oz", "1 lb 0 oz", "2 lb 11 oz"]);
});

test("esc makes text safe inside HTML", () => {
  assert.strictEqual(U.esc('<b a="1">&'), "&lt;b a=&quot;1&quot;&gt;&amp;"); assert.strictEqual(U.esc(null), "");
});

test("badData accepts what the app saves and names what is wrong with anything else", () => {
  const k = { id: "a", w: [{ t: 1, g: 100 }], health: [], plans: undefined, care: null };
  assert.strictEqual(U.badData({ set: {}, kittens: [k, { id: "b" }] }), "");
  for (const d of [null, [], {}, { set: {}, kittens: {} }]) assert.match(U.badData(d), /no list/);
  for (const set of [undefined, null, []]) assert.match(U.badData({ set, kittens: [] }), /no settings/);
  for (const x of [null, "a", []]) assert.match(U.badData({ set: {}, kittens: [k, x] }), /kitten 2 is not/);
  assert.match(U.badData({ set: {}, kittens: [{ ...k, w: [null] }] }), /bad "w" list/);
  assert.match(U.badData({ set: {}, kittens: [{ ...k, care: {} }] }), /bad "care" list/);
});
