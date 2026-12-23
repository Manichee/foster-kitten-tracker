// Medication and feeding log: schedules ("plans"), quick-tap log entries and when the next one is due.
// Kept free of the page so `node --test` can check it.
// A plan is {id, kind: "feed"|"med", n: name, dose: text (optional), every: hours, end: "yyyy-mm-dd" (optional, last day)}.
// A log entry is {id, t: time given (ms), p: plan id (optional), kind, n: name, dose: text (optional)}.
// Both live on the kitten (k.plans, k.care) and carry ids, so the two-phone merge keeps taps from both phones.
(function (root) {
  const { newId, ymd } = typeof module !== "undefined" && module.exports ? require("./util.js") : root.KTUtil;
  const H = 36e5, MIN = 6e4;
  // "1h 20m", "45m", "2d 3h": for "due in …" and "… ago".
  function dur(mins) {
    const m = Math.round(Math.abs(mins));
    if (m < 60) return m + "m";
    if (m < 1440) return Math.floor(m / 60) + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
    const d = Math.floor(m / 1440), h = Math.round((m % 1440) / 60);
    return d + "d" + (h ? " " + h + "h" : "");
  }
  // A plan whose last day has passed is finished: it stays listed but gives no reminders.
  const ended = (p, now = Date.now()) => !!p.end && ymd(now) > p.end;
  const label = p => (p.n || (p.kind === "feed" ? "Bottle feed" : "Medication")) + (p.dose ? " " + p.dose : "");
  // Make a plan from the form's values; null when something needed is missing.
  function plan(kind, n, every, dose, end) {
    const e = parseFloat(every);
    n = String(n || "").trim() || (kind === "feed" ? "Bottle feed" : "");
    if (!n || !(e > 0 && e <= 24 * 14)) return null;
    return { id: newId(), kind: kind === "feed" ? "feed" : "med", n, dose: String(dose || "").trim() || undefined, every: e, end: end || undefined };
  }
  // The newest entry logged for a plan (or null).
  function lastFor(k, p) {
    let b = null;
    (k.care || []).forEach(e => { if (e.p === p.id && (!b || e.t > b.t)) b = e; });
    return b;
  }
  // Each plan with its last entry, next due time and state: "done" (course finished), "new" (nothing logged
  // yet, so no reminder), "overdue", "soon" (within soonMin minutes) or "ok". Due/overdue first.
  function status(k, soonMin = 15, now = Date.now()) {
    const rank = { overdue: 0, soon: 1, ok: 2, new: 3, done: 4 };
    return (k.plans || []).map(p => {
      const last = lastFor(k, p), r = { plan: p, last, next: null, mins: null };
      if (ended(p, now)) r.state = "done";
      else if (!last) r.state = "new";
      else {
        r.next = last.t + p.every * H; r.mins = Math.round((r.next - now) / MIN);
        // a course's last dose is due on its last day at the latest; after that there is nothing more to give
        if (p.end && ymd(r.next) > p.end) { r.state = "done"; r.next = null; r.mins = null; }
        else r.state = r.mins < 0 ? "overdue" : r.mins <= soonMin ? "soon" : "ok";
      }
      return r;
    }).sort((a, b) => rank[a.state] - rank[b.state] || (a.next ?? Infinity) - (b.next ?? Infinity));
  }
  // Only the plans that need attention (overdue or due within soonMin minutes).
  const due = (k, soonMin = 15, now = Date.now()) => status(k, soonMin, now).filter(r => r.state === "overdue" || r.state === "soon");
  // Record a dose or feed for a plan (one quick tap). Returns the new entry.
  function log(k, p, t = Date.now()) {
    const e = { id: newId(), t, p: p.id, kind: p.kind, n: p.n, dose: p.dose };
    (k.care = k.care || []).push(e);
    return e;
  }
  // The log, newest first; limit for the short list on the kitten page.
  const history = (k, limit = Infinity) => [...(k.care || [])].sort((a, b) => b.t - a.t).slice(0, limit);
  // The log summed up for the printed record: one row per medication or feed and dose, medications first.
  function totals(k) {
    const m = new Map();
    [...(k.care || [])].sort((a, b) => a.t - b.t).forEach(e => {
      const key = JSON.stringify([e.kind, String(e.n || "").toLowerCase(), e.dose || ""]), r = m.get(key);
      if (r) { r.last = e.t; r.count++; } else m.set(key, { kind: e.kind, name: label(e), first: e.t, last: e.t, count: 1 });
    });
    return [...m.values()].sort((a, b) => (a.kind === "feed" ? 1 : 0) - (b.kind === "feed" ? 1 : 0) || a.first - b.first);
  }
  // Deleting a plan keeps its log entries (they are still part of the kitten's history).
  const removePlan = (k, id) => { k.plans = (k.plans || []).filter(p => p.id !== id); };
  const removeEntry = (k, id) => { k.care = (k.care || []).filter(e => e.id !== id); };
  // Add overdue feeds and doses to /api/summary (see alerts.js summary), for Home Assistant notifications.
  // Only overdue ones count, so a bottle-feeding schedule doesn't keep the status at "due" all day.
  function summarize(sum, d, now = Date.now()) {
    const act = (d.kittens || []).filter(k => !k.archived);
    let overdue = 0;
    const parts = [];
    act.forEach((k, i) => {
      const det = (sum.details || [])[i];                 // summary() lists the active kittens in the same order
      const od = status(k, 0, now).filter(r => r.state === "overdue");
      if (det) det.careDue = od.map(r => ({ name: label(r.plan), kind: r.plan.kind, due: new Date(r.next).toISOString(), minutesOverdue: -r.mins }));
      od.forEach(r => { overdue++; parts.push(`${k.name}: ${label(r.plan)} overdue ${dur(r.mins)}`); });
    });
    sum.careOverdue = overdue;
    if (overdue) {
      if (sum.status === "ok") sum.status = "due";
      sum.message = (sum.message === "All kittens OK" ? [] : [sum.message]).concat(parts).join("; ");
    }
    return sum;
  }
  const api = { newId, ymd, dur, ended, label, plan, lastFor, status, due, log, history, totals, removePlan, removeEntry, summarize };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTCare = api;
})(this);
