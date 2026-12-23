// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { merge3 } = require("../public/merge.js");

const base = { rev: 1, set: { warn: 2, crit: 10 }, kittens: [
  { id: "a", name: "Dasher", w: [{ t: 1, g: 500 }], health: [{ id: "h1", d: "2026-11-01", n: "FVRCP", x: "2026-11-15" }] },
  { id: "b", name: "Griffin", w: [{ t: 1, g: 510 }], health: [] },
] };
const c = o => JSON.parse(JSON.stringify(o));

test("weights added on two phones are both kept", () => {
  const mine = c(base), theirs = c(base);
  mine.kittens[0].w.push({ t: 2, g: 520 });
  theirs.kittens[1].w.push({ t: 2, g: 530 });
  theirs.kittens[0].w.push({ t: 3, g: 525 });
  const m = merge3(base, mine, theirs);
  assert.deepStrictEqual(m.kittens[0].w.map(x => x.t).sort(), [1, 2, 3]);
  assert.deepStrictEqual(m.kittens[1].w.map(x => x.t), [1, 2]);
});

test("a deletion on one phone sticks when the other left the record alone", () => {
  const mine = c(base), theirs = c(base);
  mine.kittens[0].w = [];
  theirs.kittens[1].name = "Griff";
  const m = merge3(base, mine, theirs);
  assert.deepStrictEqual(m.kittens[0].w, []);
  assert.strictEqual(m.kittens[1].name, "Griff");
});

test("marking a reminder done merges with a new record on the other phone", () => {
  const mine = c(base), theirs = c(base);
  delete mine.kittens[0].health[0].x;
  theirs.kittens[0].health.push({ id: "h2", d: "2026-11-02", n: "Dewormer: Pyrantel" });
  const m = merge3(base, mine, theirs);
  assert.strictEqual(m.kittens[0].health.length, 2);
  assert.ok(!("x" in m.kittens[0].health.find(h => h.id === "h1")));
});

test("new kittens and settings from both phones are kept; same field edited twice goes to this phone", () => {
  const mine = c(base), theirs = c(base);
  mine.kittens.push({ id: "c", name: "Darcy", w: [], health: [] });
  theirs.kittens.push({ id: "d", name: "Rupert", w: [], health: [] });
  mine.set.warn = 3; theirs.set.crit = 12;
  mine.kittens[0].name = "Mine"; theirs.kittens[0].name = "Theirs";
  const m = merge3(base, mine, theirs);
  assert.deepStrictEqual(m.kittens.map(k => k.id), ["a", "b", "d", "c"]);
  assert.deepStrictEqual(m.set, { warn: 3, crit: 12 });
  assert.strictEqual(m.kittens[0].name, "Mine");
});
