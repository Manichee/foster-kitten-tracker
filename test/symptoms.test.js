// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const S = require("../public/symptoms.js"), A = require("../public/alerts.js"), C = require("../public/care.js");
const X = require("../public/export.js"), R = require("../public/record.js"), P = require("../public-page.js");
const { badData } = require("../public/util.js"), { helperMay } = require("../auth.js"), { merge3 } = require("../public/merge.js");

const H = 36e5, D = 24 * H, t0 = new Date(2026, 11, 20, 8, 0).getTime();   // Dec 20 2026, 8 AM local time
const kit = (w = [], sym = []) => ({ id: "k1", name: "Pippin", dob: "2026-11-01", w: [...w], sym: [...sym], health: [], plans: [], care: [] });
const drop = [{ t: t0 - D, g: 500 }, { t: t0, g: 480 }], gain = [{ t: t0 - D, g: 500 }, { t: t0, g: 520 }];

test("a tap adds an entry and it can be taken out again", () => {
  const k = { id: "k1", name: "Pippin" };
  const e = S.log(k, "diarrhea", t0, "  watery ");
  assert.deepStrictEqual({ ...e, id: 0 }, { id: 0, t: t0, s: "diarrhea", note: "watery" });
  assert.strictEqual(S.log(k, "sneeze", t0 + H).note, undefined);
  assert.strictEqual(S.log(k, "sneeze", NaN), null);
  assert.deepStrictEqual(S.history(k).map(x => x.s), ["sneeze", "diarrhea"]);     // newest first
  S.remove(k, e.id);
  assert.deepStrictEqual(k.sym.map(x => x.s), ["sneeze"]);
  assert.strictEqual(S.name("vomit"), "Vomiting"); assert.strictEqual(S.name("limping"), "limping");   // an unknown kind still shows
});

test("a symptom near a weight drop gives the warning", () => {
  const sym = [{ id: "a", t: t0 - 5 * H, s: "vomit" }, { id: "b", t: t0 + 2 * H, s: "diarrhea" }];
  const a = S.alert(kit(drop, sym));
  assert.deepStrictEqual(a.kinds, ["diarrhea", "vomit"]);
  assert.strictEqual(a.msg, "Diarrhea and vomiting with a weight drop (lost 4.0% at the last weighing)");
  assert.strictEqual(S.alert(kit(gain, sym)), null);                             // gaining: no warning
  assert.strictEqual(S.alert(kit(drop, [])), null);                              // a drop alone is the weight alert's job
  assert.strictEqual(S.alert(kit([], sym)), null);
  assert.strictEqual(S.alert(kit(drop, [{ id: "a", t: t0 - 49 * H, s: "sneeze" }])), null);   // too long before the weighing
  assert.ok(S.alert(kit(drop, [{ id: "a", t: t0 - 49 * H, s: "sneeze" }]), { symHrs: 72 }));
  assert.strictEqual(S.alert(kit(drop, sym), { symHrs: 0 }), null);              // turned off in Settings
  // Scale wobble: a loss under 1% is not a drop; exactly 1% is. The limit is a Setting.
  const at = g => kit([{ t: t0 - D, g: 500 }, { t: t0, g }], sym);
  assert.strictEqual(S.alert(at(496)), null); assert.ok(S.alert(at(495)));
  assert.ok(S.alert(at(496), { symDrop: 0.5 })); assert.ok(S.alert(at(499), { symDrop: 0 })); assert.strictEqual(S.alert(at(500), { symDrop: 0 }), null);
  assert.strictEqual(S.alert(kit(drop, sym), { symDrop: 5 }), null);
});

test("the warning clears at the next weighing without a loss", () => {
  const k = kit(drop, [{ id: "a", t: t0, s: "diarrhea" }]);
  assert.ok(S.alert(k));
  k.w.push({ t: t0 + D, g: 495 });
  assert.strictEqual(S.alert(k), null);
  k.w.push({ t: t0 + D + H, g: 470 });                                           // too soon after to judge: the last judged weighing counts
  assert.strictEqual(S.alert(k), null);
});

test("recent() lists what was seen in the last day", () => {
  const k = kit([], [{ id: "a", t: t0 - 30 * H, s: "vomit" }, { id: "b", t: t0 - 2 * H, s: "sneeze" }, { id: "c", t: t0 - H, s: "sneeze" }]);
  assert.deepStrictEqual(S.recent(k, 24, t0), ["sneeze"]);
  assert.deepStrictEqual(S.recent(k, 48, t0), ["vomit", "sneeze"]);
});

test("rows() and days() feed the chart and the printed record", () => {
  const k = kit(drop, [{ id: "a", t: t0 - 3 * D, s: "sneeze" }, { id: "b", t: t0, s: "diarrhea", note: "watery" }, { id: "c", t: t0 + H, s: "diarrhea" }, { id: "d", t: t0 + 2 * H, s: "sneeze", note: "eyes runny" }]);
  assert.deepStrictEqual(S.rows(k, t0 - D).map(r => [r.key, r.ts.length]), [["diarrhea", 2], ["sneeze", 1]]);   // before the first weight: left off
  assert.deepStrictEqual(S.days(k), [{ d: "2026-12-17", what: "Sneezing", notes: "" }, { d: "2026-12-20", what: "Diarrhea ×2, Sneezing", notes: "watery; eyes runny" }]);
  const html = R.sheet(k, { now: t0 + D });
  assert.match(html, /id="rsym"><h3>Symptoms<\/h3>/); assert.match(html, /Diarrhea ×2, Sneezing<\/td><td>watery; eyes runny/);
  assert.doesNotMatch(R.sheet(kit(drop), { now: t0 }), /Symptoms/);              // nothing logged: no section
});

test("/api/summary carries the warning", () => {
  const now = t0 + H, d = { set: {}, kittens: [kit(drop, [{ id: "a", t: t0, s: "diarrhea" }]), { ...kit(gain, [{ id: "b", t: t0, s: "sneeze" }]), id: "k2", name: "Merry" }] };
  const s = S.summarize(C.summarize(A.summary(d, now), d, now), d, now);
  assert.strictEqual(s.symptomAlerts, 1);
  assert.match(s.message, /Pippin: Diarrhea with a weight drop \(lost 4\.0% at the last weighing\)/);
  assert.strictEqual(s.details[0].symptomAlert, "Diarrhea with a weight drop (lost 4.0% at the last weighing)");
  assert.deepStrictEqual(s.details[1].symptoms, ["Sneezing"]); assert.strictEqual(s.details[1].symptomAlert, undefined);
  // On its own, a symptom leaves the status alone; with a drop the status is at least "warning".
  const one = { set: {}, kittens: [kit(gain, [{ id: "b", t: t0, s: "sneeze" }])] }, q = S.summarize(A.summary(one, now), one, now);
  assert.strictEqual(q.status, A.summary(one, now).status); assert.strictEqual(q.symptomAlerts, 0); assert.strictEqual(q.message, A.summary(one, now).message);
  const lenient = { set: { warn: 50, crit: 60, minGain: -1000 }, kittens: [kit(drop, [{ id: "a", t: t0, s: "diarrhea" }])] };
  assert.strictEqual(A.summary(lenient, now).warning, 0); assert.notStrictEqual(A.summary(lenient, now).status, "warning");
  assert.strictEqual(S.summarize(A.summary(lenient, now), lenient, now).status, "warning");
});

test("symptoms stay off the public page", () => {
  const d = { set: {}, kittens: [{ ...kit(drop, [{ id: "a", t: t0, s: "diarrhea", note: "secret-note" }]), public: true }] };
  const out = JSON.stringify(P.cards(d, t0)) + P.page(d, t0);
  assert.match(out, /Pippin/);
  assert.doesNotMatch(out, /diarrhea|secret-note|symptom/i);
});

test("symptoms are saved, exported, merged and loggable by a helper", () => {
  const was = { rev: 1, set: {}, kittens: [kit(drop)] }, now = { rev: 1, set: {}, kittens: [kit(drop, [{ id: "a", t: t0, s: "vomit" }])] };
  assert.strictEqual(badData(now), ""); assert.ok(badData({ set: {}, kittens: [{ sym: [null] }] }));
  assert.ok(helperMay(was, now));
  const mine = { kittens: [kit(drop, [{ id: "a", t: t0, s: "vomit" }])] }, theirs = { kittens: [kit(drop, [{ id: "b", t: t0 + H, s: "sneeze" }])] };
  assert.deepStrictEqual(merge3({ kittens: [kit(drop)] }, mine, theirs).kittens[0].sym.map(e => e.id).sort(), ["a", "b"]);   // taps from both phones are kept
  const csv = X.symptomsCsv({ kittens: [{ ...kit([], [{ id: "a", t: t0, s: "vomit", note: "after, eating" }]), group: "Shire" }] }).replace(/^\uFEFF/, "").trim().split("\r\n");
  assert.deepStrictEqual(csv, ["Kitten,Litter,Status,Symptom,Note,Date,Time", 'Pippin,Shire,Active,Vomiting,"after, eating",2026-12-20,08:00']);
});
