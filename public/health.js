// Health records (vaccines, dewormers, flea/tick doses, other): building and applying them, kept free of
// the page so `node --test` can check it. A record is {id, d: date given, n: name, t: "vac"|"dew"|undefined,
// x: next due (optional), f: 1 for flea/tick}. Dewormer names are stored as "Dewormer: <product>".
(function (root) {
  const { newId, addDays } = typeof module !== "undefined" && module.exports ? require("./util.js") : root.KTUtil;
  const A = typeof module !== "undefined" && module.exports ? require("./alerts.js") : root.KTAlerts;
  const LISTS = {
    vac: ["FVRCP #1", "FVRCP #2", "FVRCP #3", "FVRCP booster", "Rabies", "FeLV #1", "FeLV #2"],
    dew: ["Pyrantel (Strongid)", "Fenbendazole (Panacur)", "Drontal", "Profender", "Praziquantel", "Revolution Plus", "Albon", "Toltrazuril"],
    flea: ["Revolution Plus", "Revolution", "Frontline", "Advantage", "Bravecto", "Capstar", "Cheristin", "Seresto"],
  };
  // New records as the forms fill them in (blank next-due dates are left off).
  const vac = (d, n, x) => ({ d, n: n || "Vaccine", t: "vac", x: x || undefined });
  const dew = (d, product, x) => ({ d, n: "Dewormer" + (product ? ": " + product : ""), t: "dew", x: x || undefined });
  const flea = (d, n, x) => ({ d, n, x: x || undefined, f: 1 });
  // Names typed in under "Other…" for this kind, so they show up in the list next time.
  function customNames(kittens, kind) {
    const m = {}, base = (LISTS[kind] || []).map(x => x.toLowerCase());
    kittens.forEach(k => (k.health || []).forEach(r => {
      if (!(kind === "flea" ? r.f : r.t === kind)) return;
      let n = (r.n || "").trim();
      if (kind === "dew") n = n.replace(/^Dewormer:\s*/i, "");
      if (n && !base.includes(n.toLowerCase())) m[n.toLowerCase()] = n;
    }));
    return Object.values(m).sort();
  }
  // The most recently applied flea/tick product across all kittens (the form's default).
  function lastFleaProduct(kittens) {
    let b = null;
    kittens.forEach(k => (k.health || []).forEach(r => { if (r.f && (!b || r.d > b.d)) b = r; }));
    return b ? b.n : "";
  }
  // Log a flea/tick dose: only the newest dose carries a next-due date.
  function addFlea(k, n, d, x) {
    (k.health = k.health || []).forEach(r => { if (r.f) delete r.x; });
    k.health.push({ id: newId(), ...flea(d, n, x) });
  }
  // Add records to one kitten: skips any already logged with the same name and date, and clears the
  // next-due date on earlier records of the same series. Returns counts for the "Updated…" message.
  function apply(k, recs) {
    let added = 0, skipped = 0, cleared = 0;
    k.health = k.health || [];
    recs.forEach(r => {
      if (k.health.some(h => h.n === r.n && h.d === r.d)) { skipped++; return; }
      if (r.f) { cleared += k.health.filter(h => h.f && h.x).length; addFlea(k, r.n, r.d, r.x); }
      else { cleared += A.markDone(k.health, r); k.health.push({ id: newId(), d: r.d, n: r.n, t: r.t, x: r.x }); }
      added++;
    });
    return { added, skipped, cleared };
  }
  const api = { LISTS, newId, addDays, vac, dew, flea, customNames, lastFleaProduct, addFlea, apply };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTHealth = api;
})(this);
