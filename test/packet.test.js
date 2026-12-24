// Run with: node --test
const test = require("node:test"), assert = require("node:assert");
const { sheet, facts, note, NOTE_MAX } = require("../public/packet.js");

const t = (m, d, h) => new Date(2026, m - 1, d, h).getTime();
const now = t(10, 14, 12);
const kitten = {
  id: "a", name: "Dasher <b>", dob: "2026-08-15", sex: "M", collar: "PRIVATE-collar", chip: "985112", group: "PRIVATE-litter", color: "Grey tabby",
  shelterIntake: "2026-09-20", fosterStart: "2026-09-21", notes: "PRIVATE-notes about the adopter", feedNote: "Half a can of kitten food\nthree times a day <i>",
  adopt: "adopted", adoptDate: "2026-10-14", bio: "Loves laps.", traits: ["Playful", "Made up"],
  w: [{ t: t(10, 3, 9), g: 580 }, { t: t(10, 3, 18), g: 587 }, { t: t(10, 13, 18), g: 854 }],
  health: [
    { id: "1", d: "2026-09-19", n: "FVRCP #1", t: "vac" },
    { id: "2", d: "2026-09-22", n: "Dewormer: Pyrantel (Strongid)", t: "dew" },
    { id: "3", d: "2026-10-05", n: "Revolution Plus", f: 1, x: "2026-11-04" },
    { id: "4", d: "2026-10-10", n: "PRIVATE-vet visit", x: "2026-10-20" },
  ],
  plans: [{ id: "p1", kind: "feed", n: "Wet food", dose: "1/2 can", every: 8 }, { id: "p2", kind: "med", n: "PRIVATE-med", dose: "0.5 mL", every: 12 },
    { id: "p3", kind: "feed", n: "Old bottle", every: 3, end: "2026-09-30" }],
  care: [{ id: "c1", t: t(10, 12, 8), p: "p2", kind: "med", n: "PRIVATE-med", dose: "0.5 mL" }],
  sym: [{ id: "s1", t: t(10, 12, 8), s: "diarrhea", note: "PRIVATE-symptom note" }],
  somethingNew: "PRIVATE-future field",
};

test("the packet shows the basics, the history, what is due next and the notes written for the family", () => {
  const h = sheet(kitten, {}, { now });
  for (const s of ["Adoption packet", "Dasher &lt;b&gt;", "Aug 15, 2026", "Male", "Grey tabby", "985112", "Loves laps.", "Playful",
    "FVRCP #1", "Pyrantel (Strongid)", "Revolution Plus", "Latest weight:</b> 854 g", "<svg", "Wet food 1/2 can, every 8 hours",
    "Half a can of kitten food<br>three times a day &lt;i&gt;", "Adopted", "Oct 14, 2026"]) assert.ok(h.includes(s), s + " is missing");
  assert.ok(!h.includes("<i>"), "typed text is escaped");
  assert.ok(!h.includes("Made up"), "a trait that is not on the list is left out");
  assert.ok(!h.includes("Old bottle"), "a finished feeding schedule is left out");
});

test("private notes, symptoms, medications, vet visits and anything not named stay out", () => {
  const h = sheet(kitten, {}, { now }), f = JSON.stringify(facts(kitten, {}, now));
  for (const s of [h, f]) {
    assert.ok(!s.includes("PRIVATE"), "something private is in the packet");
    assert.ok(!/diarrhea|symptom/i.test(s));
    assert.ok(!s.includes("2026-09-20") && !s.includes("2026-09-21") && !s.includes("Sep 20, 2026") && !s.includes("Sep 21, 2026"), "shelter and foster dates stay out");
  }
  assert.deepStrictEqual(Object.keys(facts(kitten, {}, now)).sort(),
    ["adopted", "bio", "chip", "color", "dew", "dob", "feeds", "first", "fixed", "flea", "meds", "name", "next", "note", "photo", "sex", "traits", "vac", "weights"]);
  assert.strictEqual(facts(kitten, {}, now).meds, null);
});

test("what's due next lists the schedule's doses and typed next-due dates in date order, flagging late ones", () => {
  const n = facts(kitten, {}, now).next;
  assert.deepStrictEqual(n.map(i => i.x), [...n.map(i => i.x)].sort());
  const names = n.map(i => i.n);
  assert.ok(names.includes("FVRCP #2") && names.includes("Rabies") && names.includes("Neuter") && names.includes("Flea / tick prevention (Revolution Plus)"));
  assert.ok(!names.some(x => /vet visit/i.test(x)));
  assert.strictEqual(n.find(i => i.n === "FVRCP #2").late, true);                      // due Oct 10, now Oct 14
  assert.strictEqual(n.find(i => i.n.startsWith("Flea")).late, false);
  assert.match(sheet(kitten, {}, { now }), /Oct 10, 2026 <b>\(due now\)<\/b>/);
});

test("a logged spay or neuter shows with its date and is no longer due; the adoption date shows only once adopted", () => {
  const k = { ...kitten, adopt: "pending", health: [...kitten.health, { id: "5", d: "2026-10-12", n: "Neuter" }] };
  const f = facts(k, {}, now);
  assert.strictEqual(f.fixed, "2026-10-12"); assert.strictEqual(f.adopted, "");
  assert.ok(!f.next.some(i => i.n === "Neuter"));
  assert.match(sheet(k, {}, { now }), /<dt>Neutered<\/dt><dd>Oct 12, 2026<\/dd>/);
});

test("an empty kitten still makes a packet, and the note is trimmed and capped", () => {
  const h = sheet({ id: "b", name: "Tiny" }, {}, { now });
  assert.match(h, /Tiny/); assert.match(h, /No weights recorded/); assert.match(h, /Ask your vet what comes next/);
  assert.ok(!h.includes("pkfeed"));
  assert.strictEqual(note({ feedNote: "  hi  " }), "hi"); assert.strictEqual(note({ feedNote: 5 }), ""); assert.strictEqual(note({ feedNote: "x".repeat(NOTE_MAX + 50) }).length, NOTE_MAX);
});

test("medications show only when asked for: what is still being given and what was given", () => {
  const { activeMeds } = require("../public/packet.js");
  const k = { ...kitten, plans: [{ id: "p2", kind: "med", n: "Clavamox", dose: "0.5 mL", every: 12, end: "2026-10-20" }, { id: "p4", kind: "med", n: "Old drops", every: 8, end: "2026-10-01" }],
    care: [{ id: "c1", t: t(10, 12, 8), p: "p2", kind: "med", n: "Clavamox", dose: "0.5 mL" }, { id: "c2", t: t(10, 13, 8), p: "p2", kind: "med", n: "Clavamox", dose: "0.5 mL" }, { id: "c3", t: t(10, 13, 9), kind: "feed", n: "Bottle" }] };
  assert.deepStrictEqual(activeMeds(k, now).map(p => p.n), ["Clavamox"]);
  const off = sheet(k, {}, { now }), on = sheet(k, {}, { now, meds: true });
  assert.ok(!off.includes("Clavamox") && !off.includes("pkmeds"));
  assert.ok(!sheet(k, {}, { now, meds: "yes" }).includes("Clavamox"), "only true turns it on");
  assert.match(on, /Still being given:<\/b> Clavamox 0.5 mL, every 12 hours, until Oct 20, 2026/);
  assert.match(on, /<td>Clavamox 0.5 mL<\/td><td class="r-num">2<\/td><td>Oct 12, 2026<\/td><td>Oct 13, 2026<\/td>/);
  assert.ok(!on.includes("Old drops") && !on.includes("PRIVATE") && !/symptom|diarrhea/i.test(on));
  assert.ok(!sheet({ ...kitten, plans: [], care: [] }, {}, { now, meds: true }).includes("pkmeds"), "no medications: no section");
});
