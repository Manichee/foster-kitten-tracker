// Symptom log: one tap to note diarrhea, vomiting, sneezing or not eating, shown under the weight chart, and a
// warning when a symptom and a weight drop come together. Kept free of the page so `node --test` can check it.
// An entry is {id, t: when it was seen (ms), s: which symptom (a key from KINDS), note: text (optional)}.
// Entries live on the kitten (k.sym) and carry ids, so the two-phone merge keeps taps from both phones.
// Symptoms are private: the public page (public-page.js) copies named fields only, and this is not one of them.
(function (root) {
  const node = typeof module !== "undefined" && module.exports;
  const { newId, ymd } = node ? require("./util.js") : root.KTUtil;
  const A = node ? require("./alerts.js") : root.KTAlerts;
  const H = 36e5;
  const KINDS = [
    { key: "diarrhea", n: "Diarrhea", icon: "💩" },
    { key: "vomit", n: "Vomiting", icon: "🤮" },
    { key: "sneeze", n: "Sneezing", icon: "🤧" },
    { key: "noeat", n: "Not eating", icon: "🍽️" },
  ];
  // symHrs: a symptom within this many hours of a weighing that shows a drop sets off the warning (Settings; 0 = off).
  // symDrop: a loss counts as a drop from this many percent, so a few grams of scale wobble don't set it off.
  const DEF = { symHrs: 48, symDrop: 1 };
  const kind = key => KINDS.find(x => x.key === key) || { key: String(key || ""), n: String(key || "Symptom"), icon: "🩺" };
  const name = key => kind(key).n, icon = key => kind(key).icon;
  // "Diarrhea", "Diarrhea and vomiting", "Diarrhea, vomiting and sneezing".
  function list(keys) {
    const n = keys.map((k, i) => i ? name(k).toLowerCase() : name(k));
    return n.length > 1 ? n.slice(0, -1).join(", ") + " and " + n[n.length - 1] : n[0] || "";
  }
  // The kinds among these entries, each once, in the order of KINDS (unknown ones last).
  function kindsOf(entries) {
    const seen = new Set(entries.map(e => e.s)), known = KINDS.map(x => x.key).filter(x => seen.has(x));
    return [...known, ...[...seen].filter(x => !known.includes(x))];
  }
  // Record a symptom (one quick tap). Returns the new entry, or null for a time that isn't one.
  function log(k, key, t = Date.now(), note) {
    if (!(t > 0)) return null;
    const e = { id: newId(), t, s: kind(key).key, note: String(note || "").trim() || undefined };
    (k.sym = k.sym || []).push(e);
    return e;
  }
  const remove = (k, id) => { k.sym = (k.sym || []).filter(e => e.id !== id); };
  // The log, newest first; limit for the short list on the kitten page.
  const history = (k, limit = Infinity) => [...(k.sym || [])].sort((a, b) => b.t - a.t).slice(0, limit);
  // Which symptoms were seen in the last `hrs` hours (for the badge on the home screen).
  const recent = (k, hrs = 24, now = Date.now()) => kindsOf((k.sym || []).filter(e => e.t <= now && now - e.t <= hrs * H));
  // The warning: the latest weighing that can be compared with the one before it shows a loss of symDrop % or more, and a symptom was
  // logged within symHrs hours of that weighing (before or after). It clears by itself at the next weighing without
  // such a loss. Returns {kinds, pct, t: the weighing, msg} or null.
  function alert(k, set = {}) {
    const win = (set.symHrs ?? DEF.symHrs) * H;
    if (!(win > 0)) return null;
    const ls = A.analyze(k.w || [], { ...A.DEF, ...set }).reverse().find(x => x.pct !== undefined);
    if (!ls || !(ls.pct < 0 && ls.pct <= -(set.symDrop ?? DEF.symDrop))) return null;
    const kinds = kindsOf((k.sym || []).filter(e => Math.abs(e.t - ls.t) <= win));
    if (!kinds.length) return null;
    return { kinds, pct: ls.pct, t: ls.t, msg: `${list(kinds)} with a weight drop (lost ${(-ls.pct).toFixed(1)}% at the last weighing)` };
  }
  // For the chart: one row per symptom seen from t0 on, each with the times it was logged.
  function rows(k, t0 = -Infinity) {
    const es = (k.sym || []).filter(e => e.t >= t0);
    return kindsOf(es).map(key => ({ ...kind(key), ts: es.filter(e => e.s === key).map(e => e.t).sort((a, b) => a - b) }));
  }
  // For the printed record: one line per day, oldest first, with how often each symptom was logged and any notes.
  function days(k) {
    const m = new Map();
    [...(k.sym || [])].sort((a, b) => a.t - b.t).forEach(e => {
      const d = ymd(e.t), r = m.get(d) || { d, es: [] };
      r.es.push(e); m.set(d, r);
    });
    return [...m.values()].map(r => ({
      d: r.d,
      what: kindsOf(r.es).map(key => { const c = r.es.filter(e => e.s === key).length; return name(key) + (c > 1 ? " ×" + c : ""); }).join(", "),
      notes: r.es.map(e => e.note).filter(Boolean).join("; "),
    }));
  }
  // Add the warnings to /api/summary (see alerts.js summary), for Home Assistant. A kitten with a symptom and a
  // weight drop makes the status at least "warning"; symptoms on their own are listed but change nothing.
  function summarize(sum, d, now = Date.now()) {
    const act = (d.kittens || []).filter(k => !k.archived), set = d.set || {};
    const parts = [];
    act.forEach((k, i) => {
      const det = (sum.details || [])[i];                 // summary() lists the active kittens in the same order
      const al = alert(k, set), rec = recent(k, 24, now);
      if (det) { det.symptoms = rec.map(name); if (al) det.symptomAlert = al.msg; }
      if (al) parts.push(`${k.name}: ${al.msg}`);
    });
    sum.symptomAlerts = parts.length;
    if (parts.length) {
      if (sum.status === "ok" || sum.status === "due") sum.status = "warning";
      sum.message = (sum.message === "All kittens OK" ? [] : [sum.message]).concat(parts).join("; ");
    }
    return sum;
  }
  const api = { KINDS, DEF, name, icon, list, log, remove, history, recent, alert, rows, days, summarize };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTSymptoms = api;
})(this);
