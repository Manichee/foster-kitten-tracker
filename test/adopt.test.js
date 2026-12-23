// Run with: node --test
// Adoption status and yearly totals.
const test = require("node:test"), assert = require("node:assert");
const A = require("../public/adopt.js");

test("stay is counted from arriving to the adoption date, only for adopted kittens with both dates", () => {
  assert.strictEqual(A.stay({ fosterStart: "2026-10-01", adopt: "adopted", adoptDate: "2026-11-30" }), 60);
  assert.strictEqual(A.stay({ shelterIntake: "2026-03-01", adopt: "adopted", adoptDate: "2026-03-29" }), 28);   // across the clock change
  for (const k of [{ fosterStart: "2026-10-01", adopt: "pending", adoptDate: "2026-11-30" }, { adopt: "adopted", adoptDate: "2026-11-30" }, { fosterStart: "2026-12-01", adopt: "adopted", adoptDate: "2026-11-30" }, { fosterStart: "2026-10-01", adopt: "adopted", adoptDate: "soon" }])
    assert.strictEqual(A.stay(k), null);
});

test("yearly totals: arrivals by the year they came, adoptions by the year adopted, newest year first", () => {
  const t = A.totals([
    { fosterStart: "2025-12-20", adopt: "adopted", adoptDate: "2026-01-19" },                    // 30 days, adopted the next year
    { fosterStart: "2026-10-01", adopt: "adopted", adoptDate: "2026-10-11" },                    // 10 days
    { fosterStart: "2026-11-01", adopt: "available", adoptDate: "2026-11-05" },                  // not adopted: the date is ignored
    { shelterIntake: "2026-11-02" }, { name: "no dates" }, { adopt: "adopted", adoptDate: "2026-05-05" },
  ]);
  assert.deepStrictEqual(t, { years: [{ year: 2026, fostered: 3, adopted: 3, avgStay: 20 }, { year: 2025, fostered: 1, adopted: 0, avgStay: null }], undated: 2 });
  assert.deepStrictEqual(A.totals([]), { years: [], undated: 0 }); assert.deepStrictEqual(A.totals(undefined), { years: [], undated: 0 });
});

test("the adoption link must be a plain web address", () => {
  assert.strictEqual(A.link({ adoptUrl: " https://shelter.example/adopt " }), "https://shelter.example/adopt");
  for (const adoptUrl of ["", "javascript:alert(1)", "data:text/html,x", "shelter.example", "https://a:b\u0040shelter.example/", null]) assert.strictEqual(A.link({ adoptUrl }), "");
  assert.strictEqual(A.link(undefined), "");
});

test("photos: extra ones are valid ids, not the main photo, no repeats, at most four", () => {
  const id = c => c.repeat(32);
  assert.deepStrictEqual(A.photos({ photo: id("a"), photos: [id("a"), id("b"), id("b"), "x", id("c"), id("d"), id("e"), id("f")] }), [id("b"), id("c"), id("d"), id("e")]);
  assert.deepStrictEqual(A.allPhotos({ photo: id("a"), photos: [id("b"), "nope"] }), [id("a"), id("b")]); assert.deepStrictEqual(A.allPhotos({}), []);
});
