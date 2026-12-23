// Age-based vaccine and deworming schedule: works out each kitten's next FVRCP, rabies and dewormer dose from
// its birthdate and the health records already logged (plus a spay/neuter reminder), kept free of the page so `node --test` can check it.
// Defaults follow the shelter's kitten protocol, read from its intake sheets: FVRCP from about 5 weeks every
// 3 weeks (5, 8, 11), rabies with the last one, and two pyrantel doses 2 weeks apart, after which the monthly
// Revolution (the flea/tick reminder) takes over deworming. All adjustable in Settings. For comparison, AAHA/AAFP
// 2020 guidance for pet kittens is FVRCP every 3-4 weeks until 16-20 weeks and rabies at 12+ weeks, and CAPC
// deworms every 2 weeks to 8 weeks old, then monthly (dewCount 0, dewUntil 26). A series is left alone while a logged record of it carries a
// hand-entered "next due" date (that reminder already shows), and kittens a year or older get no schedule.
(function (root) {
  const { ymd: iso, addDays: plus } = typeof module !== "undefined" && module.exports ? require("./util.js") : root.KTUtil;
  // Weeks of age unless noted. 0 in vacStart, rabWk, spayWk or dewStart turns that series off.
  const DEF = {
    vacStart: 5,   // FVRCP first dose
    vacEvery: 3,   // FVRCP repeat interval
    vacUntil: 10,  // FVRCP series ends with a dose given at or after this age (and at least 2 doses)
    rabWk: 11,     // rabies, one dose
    dewStart: 2,   // first dewormer
    dewEvery: 2,   // dewormer interval (with dewCount 0: only while under 8 weeks old, monthly after that)
    dewCount: 2,   // dewormer doses in all; 0 = keep going (monthly from 8 weeks) until dewUntil
    spayWk: 16,    // spay/neuter reminder; any record named spay, neuter or castration clears it
    dewUntil: 26,  // with dewCount 0: no more scheduled dewormers after about 6 months old
  };
  const DAY = 864e5, ADULT_WKS = 52;
  const ms = d => new Date(d + "T00:00:00").getTime();
  const wksAt = (dob, d) => (ms(d) - ms(dob)) / DAY / 7;
  // Which series a logged record belongs to (flea/tick doses belong to none).
  const SERIES = {
    fvrcp: r => !r.f && /fvrcp|fvr\s*-?\s*c|hcp|distemper|feline\s+viral\s+rhino/i.test(r.n || ""),
    rabies: r => !r.f && /rabies/i.test(r.n || ""),
    spay: r => !r.f && /\bspay|neuter|castrat/i.test(r.n || ""),
    dew: r => !r.f && (r.t === "dew" || /^dewormer/i.test(r.n || "")),
  };
  const num = (s, k) => { const v = s && s[k]; return typeof v === "number" && isFinite(v) ? v : DEF[k]; };

  // The next dose of each series that is still to come, with days until due (negative = overdue), soonest first.
  // Each item: {key, n: label, x: due date, days, t: "vac"|"dew"|"oth", auto: true}.
  function plan(k, s = {}, now = Date.now()) {
    const dob = k && k.dob;
    if (!dob || isNaN(ms(dob))) return [];
    const today = iso(now), ageWks = wksAt(dob, today);
    if (ageWks < 0 || ageWks >= ADULT_WKS) return [];
    const recs = (k.health || []).filter(r => r && r.d), out = [];
    const of = key => recs.filter(SERIES[key]).sort((a, b) => a.d.localeCompare(b.d));
    const pending = list => list.some(r => r.x);
    const add = (key, n, x, t) => out.push({ key, n, x, t, auto: true, days: Math.round((ms(x) - ms(today)) / DAY) });

    const vs = num(s, "vacStart"), ve = num(s, "vacEvery"), vu = num(s, "vacUntil");
    const fv = of("fvrcp");
    if (vs > 0 && !pending(fv)) {
      const last = fv[fv.length - 1];
      const finished = last && fv.length >= 2 && wksAt(dob, last.d) >= vu;
      if (!finished) {
        let x = last ? plus(last.d, Math.round(ve * 7)) : plus(dob, Math.round(vs * 7));
        if (x < plus(dob, Math.round(vs * 7))) x = plus(dob, Math.round(vs * 7));
        add("fvrcp", "FVRCP #" + (fv.length + 1), x, "vac");
      }
    }

    const rw = num(s, "rabWk"), rb = of("rabies");
    if (rw > 0 && !rb.length) add("rabies", "Rabies", plus(dob, Math.round(rw * 7)), "vac");

    const sw = num(s, "spayWk");
    if (sw > 0 && !of("spay").length) add("spay", k.sex === "F" ? "Spay" : k.sex === "M" ? "Neuter" : "Spay/neuter", plus(dob, Math.round(sw * 7)), "oth");

    const ds = num(s, "dewStart"), de = num(s, "dewEvery"), dc = num(s, "dewCount"), du = num(s, "dewUntil"), dw = of("dew");
    if (ds > 0 && !pending(dw)) {
      const last = dw[dw.length - 1];
      if (dc > 0) {                                   // a fixed number of doses, dewEvery weeks apart
        if (dw.length < dc) add("dew", "Dewormer #" + (dw.length + 1), last ? plus(last.d, Math.round(de * 7)) : plus(dob, Math.round(ds * 7)), "dew");
      } else {                                        // every dewEvery weeks to 8 weeks old, then monthly, until dewUntil
        const x = !last ? plus(dob, Math.round(ds * 7)) : plus(last.d, wksAt(dob, last.d) < 8 ? Math.round(de * 7) : 28);
        if (x <= plus(dob, Math.round(du * 7))) add("dew", "Dewormer", x, "dew");
      }
    }
    return out.sort((a, b) => a.days - b.days);
  }

  // The scheduled doses that are overdue or due within soonDays (the ones that become reminders).
  function due(k, s = {}, now = Date.now()) {
    const sd = s.soonDays ?? 3;
    return plan(k, s, now).filter(x => x.days <= sd);
  }

  // Every dose still to come, for the calendar feed: plan() gives only the next of each series, so this takes each next
  // dose as given on its due date (today, if it is overdue) and asks again. Items after the first of a series carry
  // est: true, because their dates move when the dose before them is given on another day.
  function ahead(k, s = {}, now = Date.now()) {
    const today = iso(now), out = [], seen = new Set();
    let kit = { ...k, health: [...((k && k.health) || [])] }, more = true;
    for (let i = 0; more && i < 30; i++) {
      more = false;
      for (const it of plan(kit, s, now)) {
        const id = it.key + "|" + it.n + "|" + it.x;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ ...it, est: out.some(o => o.key === it.key) });
        if (it.key === "fvrcp" || it.key === "dew") { kit.health.push({ d: it.x < today ? today : it.x, n: it.n, t: it.t }); more = true; break; }
      }
    }
    return out.sort((a, b) => a.days - b.days);
  }

  // What to log when a scheduled dose is marked as given: the vaccine name, or "Dewormer: <product>" using the
  // product this kitten last had (plain "Dewormer" if none).
  function record(k, item, d) {
    if (item.key === "spay") return { d, n: item.n };
    if (item.key !== "dew") return { d, n: item.n, t: "vac" };
    const last = (k.health || []).filter(SERIES.dew).sort((a, b) => b.d.localeCompare(a.d))[0];
    const prod = last ? String(last.n || "").replace(/^Dewormer:?\s*/i, "") : "";
    return { d, n: "Dewormer" + (prod ? ": " + prod : ""), t: "dew" };
  }

  const api = { DEF, SERIES, plan, ahead, due, record };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTSchedule = api;
})(typeof self !== "undefined" ? self : this);
