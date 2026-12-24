// Adoption packet for one kitten: a sheet for the new family with the photo, the basics, vaccine, dewormer and
// flea/tick history, a weight chart, what is due next and the feeding notes written for them.
// index.html shows it at #packet-<id> and the browser's Print (or Save as PDF) does the rest.
// It leaves the house, so everything in it comes from facts(), which copies named fields one by one: a field added
// to kittens later stays out unless it is added here. Left out on purpose: the private notes, symptoms, "other"
// health records (except a spay/neuter), collar, litter and the shelter and foster dates. Medications are left out
// too unless the packet is made with meds: true (a tick box on the page, off by default).
// Kept free of app state so `node --test` can check it.
(function (root) {
  const node = typeof module !== "undefined" && module.exports;
  const { esc, lbOz, ymd } = node ? require("./util.js") : root.KTUtil;
  const Rec = node ? require("./record.js") : root.KTRecord;
  const Age = node ? require("./age.js") : root.KTAge;
  const Sch = node ? require("./schedule.js") : root.KTSchedule;
  const Adopt = node ? require("./adopt.js") : root.KTAdopt;
  const Care = node ? require("./care.js") : root.KTCare;
  const NOTE_MAX = 1000, DAY = 864e5, DATE = /^\d{4}-\d\d-\d\d$/;
  const text = v => typeof v === "string" ? v.trim() : "";
  const day = d => typeof d === "string" && DATE.test(d) ? d : "";
  const ms = d => new Date(d + "T00:00:00").getTime();
  const fDate = d => new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const fShort = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const every = h => h % 24 === 0 && h >= 24 ? (h === 24 ? "once a day" : `every ${h / 24} days`) : `every ${h} hour${h === 1 ? "" : "s"}`;
  // The notes written for the new family (kitten.feedNote), never the private notes (kitten.notes).
  const note = k => text(k && k.feedNote).slice(0, NOTE_MAX);
  const dose = r => ({ d: r.d, n: text(r.n) || "—" });

  // What comes next: the age-based schedule (every dose still to come) plus next-due dates typed on a vaccine,
  // dewormer or flea/tick record. est = the date moves if the dose before it is given on another day.
  function next(k, set, now) {
    const today = ymd(now), out = [];
    Sch.ahead(k, set, now).forEach(i => out.push({ n: i.n, x: i.x, est: !!i.est }));
    (k.health || []).filter(r => r && day(r.x) && (r.f || r.t === "vac" || r.t === "dew")).forEach(r => {
      const n = text(r.n).replace(/^Dewormer:?\s*/i, "");
      out.push({ n: r.f ? "Flea / tick prevention" + (n ? " (" + n + ")" : "") : r.t === "dew" ? "Dewormer" + (n ? " (" + n + ")" : "") : n || "Vaccine", x: r.x, est: false });
    });
    return out.map(i => ({ ...i, late: i.x < today })).sort((a, b) => a.x.localeCompare(b.x));
  }

  // Medication schedules that are still running: the ones a new family would have to carry on with.
  const activeMeds = (k, now = Date.now()) => ((k && k.plans) || []).filter(p => p && p.kind === "med" && p.every > 0 && !Care.ended(p, now));
  // Medications, only when asked for: the schedules still running and what the log says was given.
  const meds = (k, now) => ({
    now: activeMeds(k, now).map(p => ({ n: Care.label(p), every: p.every, end: day(p.end) })),
    given: Care.totals(k).filter(r => r.kind === "med").map(r => ({ n: r.name, count: r.count, first: ymd(r.first), last: ymd(r.last) })),
  });

  // Everything the packet may show, copied field by field.
  function facts(k, set, now = Date.now(), opts) {
    const hg = Rec.healthGroups(k), { all, days } = Rec.dailyWeights(k);
    const fix = (k.health || []).filter(r => r && day(r.d) && Sch.SERIES.spay(r)).sort((a, b) => a.d.localeCompare(b.d))[0];
    return {
      name: text(k.name), photo: Rec.photoUrl(k), dob: day(k.dob), sex: k.sex === "F" || k.sex === "M" ? k.sex : "",
      color: text(k.color), chip: text(k.chip),
      adopted: Adopt.status(k) === "adopted" ? day(k.adoptDate) : "",
      fixed: fix ? fix.d : "",
      bio: Adopt.bio(k), traits: Adopt.traits(k),
      weights: days.map(e => ({ t: e.t, g: e.g })), first: all[0] ? { t: all[0].t, g: all[0].g } : null,
      vac: hg.vac.map(dose), dew: hg.dew.map(dose), flea: hg.flea.map(dose),
      next: next(k, set || {}, now),
      feeds: (k.plans || []).filter(p => p && p.kind === "feed" && p.every > 0 && !Care.ended(p, now)).map(p => ({ n: Care.label(p), every: p.every })),
      note: note(k),
      meds: opts && opts.meds === true ? meds(k, now) : null,
    };
  }

  const table = (title, rows, what, dob) => `<section class="r-sec"><h3>${title}</h3>` + (rows.length
    ? `<table class="r-tbl"><thead><tr><th>Date given</th><th>Age</th><th>${what}</th></tr></thead><tbody>`
      + rows.map(r => `<tr><td>${fDate(r.d)}</td><td>${dob ? Rec.ageAt(dob, ms(r.d)) : ""}</td><td>${esc(r.n)}</td></tr>`).join("") + `</tbody></table>`
    : `<p class="r-none">None recorded.</p>`) + `</section>`;

  function sheet(k, set, opts) {
    opts = opts || {};
    const now = opts.now || Date.now(), f = facts(k, set, now, { meds: opts.meds === true }), last = f.weights[f.weights.length - 1];
    const sexed = f.sex === "F" ? "Spayed" : f.sex === "M" ? "Neutered" : "Spayed / neutered";
    const info = [
      ["Born", f.dob ? fDate(f.dob) : ""],
      ["Age today", f.dob ? Age.long(f.dob, now) : ""],
      ["Sex", f.sex === "F" ? "Female" : f.sex === "M" ? "Male" : ""],
      ["Color / markings", f.color],
      ["Microchip", f.chip],
      [sexed, f.fixed ? fDate(f.fixed) : ""],
      ["Adopted", f.adopted ? fDate(f.adopted) : ""],
    ].filter(r => r[1]);
    let sum = "";
    if (last) {
      sum = `<b>Latest weight:</b> ${Math.round(last.g)} g (${lbOz(last.g)}) on ${fShort(last.t)}`;
      if (f.first && f.first.t < last.t) {
        const gain = last.g - f.first.g;
        sum += ` · <b>Since ${fShort(f.first.t)}:</b> ${gain >= 0 ? "+" : ""}${Math.round(gain)} g`;
      }
    }
    const photo = f.photo ? `<img class="r-photo pk-photo" src="${esc(f.photo)}" alt="Photo of ${esc(f.name)}">` : "";
    const about = f.bio || f.traits.length ? `<section class="r-sec"><h3>About ${esc(f.name)}</h3>${f.bio ? `<p class="pk-text">${esc(f.bio).replace(/\n/g, "<br>")}</p>` : ""}${f.traits.length ? `<p class="pk-traits">${f.traits.map(t => `<span>${esc(t)}</span>`).join("")}</p>` : ""}</section>` : "";
    const due = `<section class="r-sec"><h3>What’s due next</h3>` + (f.next.length
      ? `<table class="r-tbl"><thead><tr><th>Due</th><th>Age</th><th>What</th></tr></thead><tbody>`
        + f.next.map(i => `<tr><td>${fDate(i.x)}${i.late ? " <b>(due now)</b>" : i.est ? " (about)" : ""}</td><td>${f.dob ? Rec.ageAt(f.dob, ms(i.x)) : ""}</td><td>${esc(i.n)}</td></tr>`).join("") + `</tbody></table>`
        + `<p class="r-small">These dates follow the shelter’s kitten schedule and the doses already given. Your vet may set a different plan.</p>`
      : `<p class="r-none">Nothing is scheduled in the foster record. Ask your vet what comes next.</p>`) + `</section>`;
    const feeding = f.note || f.feeds.length ? `<section class="r-sec" id="pkfeed"><h3>Feeding &amp; care notes</h3>${f.feeds.length ? `<p class="pk-text"><b>Current routine:</b> ${f.feeds.map(p => esc(p.n) + ", " + every(p.every)).join("; ")}</p>` : ""}${f.note ? `<p class="pk-text">${esc(f.note).replace(/\n/g, "<br>")}</p>` : ""}</section>` : "";
    const m = f.meds, medSec = m && (m.now.length || m.given.length) ? `<section class="r-sec" id="pkmeds"><h3>Medications</h3>`
      + (m.now.length ? `<p class="pk-text"><b>Still being given:</b> ${m.now.map(p => esc(p.n) + ", " + every(p.every) + (p.end ? ", until " + fDate(p.end) : "")).join("; ")}</p>` : "")
      + (m.given.length ? `<table class="r-tbl"><thead><tr><th>Medication</th><th class="r-num">Times given</th><th>First</th><th>Last</th></tr></thead><tbody>`
        + m.given.map(r => `<tr><td>${esc(r.n)}</td><td class="r-num">${r.count}</td><td>${fDate(r.first)}</td><td>${fDate(r.last)}</td></tr>`).join("") + `</tbody></table>` : "") + `</section>` : "";
    return `<article class="sheet packet">
<header class="r-head"><div><div class="r-kicker">Adoption packet</div><h2 class="r-name">${esc(f.name)}</h2></div>
<div class="r-printed" style="text-align:right">Prepared ${new Date(now).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}<br>Bring this to the first vet visit</div></header>
${photo || info.length ? `<div class="r-top">${info.length ? `<dl class="r-info">${info.map(r => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join("")}</dl>` : "<div></div>"}${photo}</div>` : ""}
${about}${feeding}${medSec}${due}
<div class="r-grid">${table("Vaccines", f.vac, "Vaccine", f.dob)}${table("Dewormers", f.dew, "Product", f.dob)}${table("Flea / tick prevention", f.flea, "Product", f.dob)}</div>
<section class="r-sec"><h3>Weight</h3>${sum ? `<p class="r-sum">${sum}</p>` : `<p class="r-none">No weights recorded.</p>`}${Rec.chart(f.weights)}</section>
</article>`;
  }

  const api = { NOTE_MAX, note, activeMeds, facts, sheet };
  if (node) module.exports = api; else root.KTPacket = api;
})(this);
