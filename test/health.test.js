// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const H = require("../public/health.js");

test("form records: blank next-due is left off, dewormers get their prefix", () => {
  assert.deepStrictEqual(H.vac("2026-10-01", "", ""), { d: "2026-10-01", n: "Vaccine", t: "vac", x: undefined });
  assert.deepStrictEqual(H.dew("2026-10-01", "Drontal", "2026-10-15"), { d: "2026-10-01", n: "Dewormer: Drontal", t: "dew", x: "2026-10-15" });
  assert.strictEqual(H.dew("2026-10-01", "").n, "Dewormer");
  assert.deepStrictEqual(H.flea("2026-10-01", "Revolution", ""), { d: "2026-10-01", n: "Revolution", x: undefined, f: 1 });
});

test("addDays crosses months and years", () => {
  assert.strictEqual(H.addDays("2026-10-20", 30), "2026-11-19");
  assert.strictEqual(H.addDays("2026-12-25", 10), "2027-01-04");
});

test("a new dose in a series clears the earlier next-due date; duplicates are skipped", () => {
  const k = { health: [{ id: "a", d: "2026-10-01", n: "FVRCP #1", t: "vac", x: "2026-10-22" }] };
  let c = H.apply(k, [H.vac("2026-10-22", "FVRCP #2", "2026-11-12"), H.vac("2026-10-22", "FVRCP #2", "")]);
  assert.deepStrictEqual(c, { added: 1, skipped: 1, cleared: 1 });
  assert.strictEqual(k.health[0].x, undefined);
  assert.strictEqual(k.health[1].x, "2026-11-12");
  assert.ok(k.health[1].id && k.health[1].id !== "a");
});

test("only the newest flea/tick dose keeps a next-due date", () => {
  const k = {};
  H.apply(k, [H.flea("2026-10-01", "Revolution", "2026-10-31")]);
  const c = H.apply(k, [H.flea("2026-10-31", "Revolution", "2026-11-30")]);
  assert.deepStrictEqual(c, { added: 1, skipped: 0, cleared: 1 });
  assert.deepStrictEqual(k.health.map(r => r.x), [undefined, "2026-11-30"]);
});

test("typed-in names show up in the lists; the last flea product is the default", () => {
  const ks = [
    { health: [{ d: "2026-10-01", n: "Dewormer: Ponazuril", t: "dew" }, { d: "2026-10-02", n: "Dewormer: Drontal", t: "dew" }, { d: "2026-10-05", n: "Frontline", f: 1 }] },
    { health: [{ d: "2026-10-09", n: "NexGard", f: 1 }, { d: "2026-10-03", n: "Vet visit" }] },
  ];
  assert.deepStrictEqual(H.customNames(ks, "dew"), ["Ponazuril"]);
  assert.deepStrictEqual(H.customNames(ks, "flea"), ["NexGard"]);
  assert.deepStrictEqual(H.customNames(ks, "vac"), []);
  assert.strictEqual(H.lastFleaProduct(ks), "NexGard");
  assert.strictEqual(H.lastFleaProduct([{}]), "");
});
