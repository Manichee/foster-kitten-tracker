// Small helpers shared by the server, the logic files and the pages. Loads first.
(function (root) {
  const OZ = 28.349523125;                                  // grams in an ounce
  const p2 = n => String(n).padStart(2, "0");
  // A time (or Date) as a local "yyyy-mm-dd". Not toLocaleDateString("en-CA"): newer browsers no longer return that.
  const ymd = t => { const d = new Date(t); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
  // "2026-10-01" + n days (setDate, so daylight-saving changes don't shift the day).
  const addDays = (d, n) => { const t = new Date(d + "T00:00:00"); t.setDate(t.getDate() + n); return ymd(t); };
  const lbOz = g => { const t = Math.round(g / OZ), lb = Math.floor(t / 16); return lb ? `${lb} lb ${t % 16} oz` : `${t % 16} oz`; };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Why this isn't data the tracker can store, or "" if it is. Every kitten, and every entry in a kitten's lists, must be
  // a record: one empty entry would break the pages and /api/summary. Used for saves and for restoring a backup.
  const isRec = v => v !== null && typeof v === "object" && !Array.isArray(v);
  function badData(d) {
    if (!isRec(d) || !Array.isArray(d.kittens)) return "no list of kittens";
    if (!isRec(d.set)) return "no settings";
    for (const [i, k] of d.kittens.entries()) {
      if (!isRec(k)) return `kitten ${i + 1} is not a record`;
      for (const f of ["w", "health", "plans", "care", "sym"]) if (k[f] != null && !(Array.isArray(k[f]) && k[f].every(isRec))) return `kitten ${i + 1} has a bad "${f}" list`;
    }
    return "";
  }
  // Back at the shelter (kitten.at = "shelter") and still in need of a home. Such a kitten is archived and still public, but
  // nothing reminds about it: no weight, health, feeding or symptom alerts, and no calendar dates.
  const atShelter = k => k.at === "shelter" && k.adopt !== "adopted" && k.adopt !== "transferred";
  // Still with the foster: the kittens that alerts, reminders and the quick-entry pages are about.
  const inCare = k => !k.archived && k.at !== "shelter";
  const api = { OZ, p2, ymd, addDays, lbOz, newId, esc, badData, atShelter, inCare };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTUtil = api;
})(typeof self !== "undefined" ? self : this);
