// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const C = require("../public/care.js"), A = require("../public/alerts.js");

const H = 36e5, M = 6e4, t0 = new Date(2026, 11, 20, 8, 0).getTime();   // Dec 20 2026, 8 AM local time
const kit = (plans = [], care = []) => ({ id: "k1", name: "Pippin", dob: "2026-11-20", w: [], plans, care });

test("plan() checks the form values", () => {
  assert.strictEqual(C.plan("med", "", 12), null);                        // a medication needs a name
  assert.strictEqual(C.plan("med", "Clavamox", 0), null);                 // and an interval
  assert.strictEqual(C.plan("med", "Clavamox", "abc"), null);
  const f = C.plan("feed", "", "3", " 10 mL ");
  assert.deepStrictEqual({ ...f, id: 0 }, { id: 0, kind: "feed", n: "Bottle feed", dose: "10 mL", every: 3, end: undefined });
  const m = C.plan("med", " Clavamox ", 12, "0.5 mL", "2026-12-27");
  assert.strictEqual(m.n, "Clavamox"); assert.strictEqual(m.end, "2026-12-27"); assert.strictEqual(C.label(m), "Clavamox 0.5 mL");
});

test("next due is the last entry plus the interval", () => {
  const p = C.plan("feed", "", 3), k = kit([p]);
  assert.strictEqual(C.status(k, 15, t0)[0].state, "new");               // nothing logged yet: no reminder
  assert.deepStrictEqual(C.due(k, 15, t0), []);
  C.log(k, p, t0);
  let r = C.status(k, 15, t0 + H)[0];
  assert.strictEqual(r.next, t0 + 3 * H); assert.strictEqual(r.mins, 120); assert.strictEqual(r.state, "ok");
  assert.strictEqual(C.status(k, 15, t0 + 2.8 * H)[0].state, "soon");    // 12 minutes to go
  r = C.status(k, 15, t0 + 3.5 * H)[0];
  assert.strictEqual(r.state, "overdue"); assert.strictEqual(r.mins, -30);
  assert.strictEqual(C.due(k, 15, t0 + 3.5 * H).length, 1);
  C.log(k, p, t0 + 3.5 * H);                                             // a new tap resets the clock
  assert.strictEqual(C.status(k, 15, t0 + 3.6 * H)[0].next, t0 + 6.5 * H);
});

test("the newest entry counts, whatever order the log is in", () => {
  const p = C.plan("med", "Metronidazole", 12), k = kit([p], [
    { id: "b", t: t0 + 12 * H, p: p.id }, { id: "a", t: t0, p: p.id }, { id: "c", t: t0 + 20 * H, p: "other" }]);
  assert.strictEqual(C.lastFor(k, p).id, "b");
  assert.deepStrictEqual(C.history(k, 2).map(e => e.id), ["c", "b"]);
});

test("a course ends after its last day", () => {
  const p = C.plan("med", "Clavamox", 12, "0.5 mL", "2026-12-21"), k = kit([p]);
  C.log(k, p, t0 + 24 * H);                                              // Dec 21, 8 AM: next is Dec 21, 8 PM
  assert.strictEqual(C.status(k, 15, t0 + 25 * H)[0].state, "ok");
  C.log(k, p, t0 + 36 * H);                                              // Dec 21, 8 PM: next would be Dec 22
  assert.strictEqual(C.status(k, 15, t0 + 50 * H)[0].state, "done");
  const q = C.plan("med", "Clavamox", 12, "", "2026-12-19");             // ended before today
  assert.strictEqual(C.status(kit([q]), 15, t0)[0].state, "done");
  assert.strictEqual(C.ended(q, t0), true);
});

test("status lists overdue first, then soonest", () => {
  const a = C.plan("feed", "", 3), b = C.plan("med", "Ponazuril", 24), c = C.plan("med", "Probiotic", 24), k = kit([c, a, b]);
  C.log(k, a, t0); C.log(k, b, t0 - 25 * H);
  assert.deepStrictEqual(C.status(k, 15, t0 + H).map(r => r.plan.n), ["Ponazuril", "Bottle feed", "Probiotic"]);
});

test("removing a plan keeps its log; entries can be deleted", () => {
  const p = C.plan("feed", "", 3), k = kit([p]);
  const e = C.log(k, p, t0);
  C.removePlan(k, p.id);
  assert.strictEqual(k.plans.length, 0); assert.strictEqual(k.care.length, 1);
  C.removeEntry(k, e.id);
  assert.strictEqual(k.care.length, 0);
});

test("dur() reads like 1h 20m", () => {
  assert.strictEqual(C.dur(45), "45m"); assert.strictEqual(C.dur(-80), "1h 20m");
  assert.strictEqual(C.dur(120), "2h"); assert.strictEqual(C.dur(1500), "1d 1h");
});

test("summary for Home Assistant counts only overdue care", () => {
  const p = C.plan("med", "Clavamox", 12, "0.5 mL"), f = C.plan("feed", "", 3), k = kit([p, f]);
  k.w = [{ t: t0, g: 500 }];
  C.log(k, p, t0); C.log(k, f, t0 + 11 * H);
  const d = { set: {}, kittens: [k] }, now = t0 + 13 * H;                 // Clavamox 1 h overdue, feed due in 1 h
  const s = C.summarize(A.summary(d, now), d, now);
  assert.strictEqual(s.careOverdue, 1);
  assert.strictEqual(s.status, "due");
  assert.match(s.message, /Pippin: Clavamox 0\.5 mL overdue 1h/);
  assert.strictEqual(s.details[0].careDue.length, 1);
  assert.strictEqual(s.details[0].careDue[0].minutesOverdue, 60);
  const ok = C.summarize(A.summary(d, t0 + 10 * H), d, t0 + 10 * H);     // nothing overdue: unchanged
  assert.strictEqual(ok.careOverdue, 0); assert.doesNotMatch(ok.message, /Clavamox/);
});

test("summary is unchanged for kittens without plans", () => {
  const d = { set: {}, kittens: [{ name: "Dasher", dob: "2026-08-15", w: [] }] };
  const s = C.summarize(A.summary(d, t0), d, t0);
  assert.strictEqual(s.careOverdue, 0); assert.deepStrictEqual(s.details[0].careDue, []);
});

test("taps from two phones at once are both kept by the merge", () => {
  const { merge3 } = require("../public/merge.js");
  const p = C.plan("feed", "", 3), base = { set: {}, kittens: [kit([p])] };
  const mine = JSON.parse(JSON.stringify(base)), theirs = JSON.parse(JSON.stringify(base));
  C.log(mine.kittens[0], p, t0); C.log(theirs.kittens[0], p, t0 + M);
  assert.strictEqual(merge3(base, mine, theirs).kittens[0].care.length, 2);
});
