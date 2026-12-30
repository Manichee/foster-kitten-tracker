// Weight alerts and health reminders: the math behind the badges, kept apart from the page so tests can check it.
// set = the Settings values (warn/crit % loss, min/max g per day, min hours between weighings, due/soon days).
(function (root) {
  // The age-based vaccine/deworming schedule; on the page, schedule.js loads before this file.
  const node = typeof module !== "undefined" && module.exports, { inCare, atShelter } = node ? require("./util.js") : root.KTUtil;
  const SCH = typeof module !== "undefined" && module.exports ? require("./schedule.js") : root.KTSchedule;
  // Settings defaults (the app starts with these; Settings can change them).
  const DEF = { warn: 2, crit: 10, minGain: 5, maxGain: 50, minHrs: 12, dueDays: 1, soonDays: 3, fleaDays: 30, expBirth: 100, expWeek: 100, ...SCH.DEF };
  const day0 = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  // Each weighing compared with the one before it (if at least minHrs apart): OK, WARNING, CRITICAL or CHECK.
  function analyze(w, s) {
    const o = [...w].sort((a, b) => a.t - b.t), res = [];
    o.forEach((e, i) => {
      const r = { ...e, st: null };
      if (i) {
        const p = o[i - 1], h = (e.t - p.t) / 36e5;
        if (h >= s.minHrs) {
          const rate = (e.g - p.g) / (h / 24), pct = (e.g - p.g) / p.g * 100;
          r.rate = rate; r.pct = pct;
          if (pct <= -s.crit) { r.st = "CRITICAL"; r.msg = `Lost ${(-pct).toFixed(1)}% since last weighing`; }
          else if (pct <= -s.warn) { r.st = "WARNING"; r.msg = `Lost ${(-pct).toFixed(1)}% since last weighing`; }
          else if (rate < s.minGain) { r.st = "WARNING"; r.msg = `Slow/no gain (${rate.toFixed(1)} g/day)`; }
          else if (rate > s.maxGain) { r.st = "CHECK"; r.msg = `Very high gain (${rate.toFixed(0)} g/day) - double-check the entry`; }
          else { r.st = "OK"; r.msg = `${rate >= 0 ? "+" : ""}${rate.toFixed(1)} g/day`; }
        }
      }
      res.push(r);
    });
    return res;
  }
  // A weight being typed in, compared with the weighing before it: {pct, msg, odd}. odd = so far off (lost 15% or
  // more, gained 40% or more within 3 days, or doubled) that it is probably a typing mistake. null for a first weight.
  function weighCheck(w, t, g) {
    const p = [...(w || [])].filter(e => e.t < t).sort((a, b) => b.t - a.t)[0];
    if (!p || !(g > 0)) return null;
    const d = g - p.g, pct = d / p.g * 100, days = (t - p.t) / 864e5;
    const n = Math.round(d * 10) / 10;
    return { pct, msg: `${n > 0 ? "+" : ""}${n} g since last (${pct > 0 ? "+" : ""}${pct.toFixed(1)}%)`, odd: pct <= -15 || (pct >= 40 && days <= 3) || pct >= 100 };
  }
  // Latest weighing, latest status, and whether the kitten needs weighing (more than dueDays calendar days ago).
  function info(w, s, now = Date.now()) {
    const a = analyze(w, s), last = a[a.length - 1], ls = [...a].reverse().find(x => x.st);
    const due = last ? Math.round((day0(now) - day0(last.t)) / 864e5) : null;
    return { a, last, ls, due, isDue: due !== null && due > s.dueDays, today: due === 0 };
  }
  // Health records with a next-due date that is overdue or within soonDays, soonest first.
  function hDue(health, s, now = Date.now()) {
    const t = day0(now), sd = s.soonDays ?? 3;
    return (health || []).filter(x => x.x)
      .map(x => ({ ...x, n: x.f ? "Flea/tick" + (x.n ? " (" + x.n + ")" : "") : x.n, days: Math.round((new Date(x.x + "T00:00:00").getTime() - t) / 864e5) }))
      .filter(x => x.days <= sd).sort((a, b) => a.days - b.days);
  }
  // Everything due for one kitten: hand-entered next-due dates plus the age-based vaccine/deworming schedule
  // (public/schedule.js, marked auto: true), soonest first.
  function kDue(k, s, now = Date.now()) {
    return [...hDue(k.health, s, now), ...SCH.due(k, s, now)].sort((a, b) => a.days - b.days);
  }
  // "FVRCP #2" and "FVRCP booster" are the same series as "FVRCP #1".
  const keyOf = n => String(n || "").toLowerCase().replace(/#\s*\d+/g, " ").replace(/\b(booster|dose|1st|2nd|3rd|first|second|third)\b/g, " ").replace(/\s+/g, " ").trim();
  // A new record clears the next-due date on earlier records of the same series. Returns how many it cleared.
  function markDone(health, r) {
    let c = 0;
    (health || []).forEach(h => { if (!h.x || h.f || h.d >= r.d) return; if (keyOf(h.n) === keyOf(r.n)) { delete h.x; c++; } });
    return c;
  }
  // Rule-of-thumb expected weight at time t for a kitten born on dob ("yyyy-mm-dd"): about 100 g at birth plus
  // about 100 g per week of age (both adjustable in Settings). null when the birthdate is missing or in the future.
  function expected(dob, t, s = {}) {
    const days = dob ? (t - new Date(dob + "T00:00:00").getTime()) / 864e5 : NaN;
    if (!(days >= 0)) return null;
    return Math.round((s.expBirth ?? DEF.expBirth) + (s.expWeek ?? DEF.expWeek) * days / 7);
  }
  // A small read-only status for Home Assistant (or anything else that polls): worst status, counts and a
  // one-line message, worked out exactly like the app's home screen. See docs/home-assistant.md.
  // Kittens at the shelter are counted (atShelter) but not checked or listed.
  function summary(d, now = Date.now()) {
    const set = { ...DEF, ...(d.set || {}) }, all = d.kittens || [], act = all.filter(inCare);
    const ks = act.map(k => {
      const f = info(k.w || [], set, now), hd = kDue(k, set, now), st = f.ls ? f.ls.st : null;
      return {
        name: k.name, status: st === "CHECK" ? "WARNING" : st || "NO DATA", message: f.ls ? f.ls.msg : "",
        grams: f.last ? f.last.g : null, lastWeighed: f.last ? new Date(f.last.t).toISOString() : null,
        daysSinceWeighed: f.due, needsWeighing: f.isDue || f.due === null,
        healthDue: hd.map(x => ({ name: x.n, due: x.x, days: x.days, ...(x.auto ? { scheduled: true } : {}) })),
      };
    });
    const n = fn => ks.filter(fn).length;
    const critical = n(k => k.status === "CRITICAL"), warning = n(k => k.status === "WARNING"), needWeighing = n(k => k.needsWeighing);
    const healthOverdue = ks.reduce((c, k) => c + k.healthDue.filter(h => h.days < 0).length, 0);
    const healthDue = ks.reduce((c, k) => c + k.healthDue.filter(h => h.days <= 0).length, 0);
    const status = critical ? "critical" : warning ? "warning" : needWeighing || healthDue ? "due" : "ok";
    const parts = [
      ...ks.filter(k => k.status === "CRITICAL" || k.status === "WARNING").map(k => `${k.name}: ${k.message}`),
      ...(needWeighing ? [`${needWeighing} need${needWeighing === 1 ? "s" : ""} weighing (${ks.filter(k => k.needsWeighing).map(k => k.name).join(", ")})`] : []),
      ...ks.flatMap(k => k.healthDue.filter(h => h.days <= 0).map(h => `${k.name}: ${h.name} ${h.days < 0 ? "overdue " + -h.days + "d" : "due today"}`)),
    ];
    return { status, critical, warning, needWeighing, healthDue, healthOverdue, kittens: ks.length, atShelter: all.filter(atShelter).length,
      message: parts.join("; ") || "All kittens OK", updated: new Date(now).toISOString(), details: ks };
  }
  const api = { DEF, day0, analyze, weighCheck, info, hDue, kDue, keyOf, markDone, expected, summary };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTAlerts = api;
})(this);
