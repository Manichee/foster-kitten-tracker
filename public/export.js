// Backup and spreadsheet export: turns the tracker's data into a backup file and CSV files that open in
// Excel, Google Sheets or Numbers. Kept free of the page so `node --test` can check it.
(function (root) {
  const { p2: pad, ymd, lbOz, badData } = typeof module !== "undefined" && module.exports ? require("./util.js") : root.KTUtil;
  // Looked up when used: on the page this file loads before symptoms.js.
  const Sym = () => typeof module !== "undefined" && module.exports ? require("./symptoms.js") : root.KTSymptoms;
  const hm = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
  // One CSV cell: quoted when it holds a comma, quote or line break; a leading = + - @ is defused so a
  // spreadsheet never runs a typed-in name as a formula.
  const cell = v => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = rows => "\uFEFF" + rows.map(r => r.map(cell).join(",")).join("\r\n") + "\r\n";   // BOM so Excel reads UTF-8
  const sortK = ks => [...ks].sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || String(a.group || "").localeCompare(String(b.group || "")) || String(a.dob).localeCompare(String(b.dob)) || String(a.name).localeCompare(String(b.name)));
  // Every weigh-in, one row each, kittens grouped together and oldest weigh-in first.
  function weightsCsv(data) {
    const rows = [["Kitten", "Litter", "Status", "Date", "Time", "Grams", "Lb / oz"]];
    sortK(data.kittens || []).forEach(k => [...(k.w || [])].sort((a, b) => a.t - b.t).forEach(e => {
      const d = new Date(e.t);
      rows.push([k.name, k.group || "", k.archived ? "Archived" : k.at === "shelter" ? "At the shelter" : "Active", ymd(d), hm(d), e.g, lbOz(e.g)]);
    }));
    return csv(rows);
  }
  // Every vaccine, dewormer, flea/tick dose and other record, newest first within each kitten.
  function healthCsv(data) {
    const rows = [["Kitten", "Litter", "Status", "Type", "What", "Date given", "Next due"]];
    const type = r => r.f ? "Flea/tick" : r.t === "vac" ? "Vaccine" : r.t === "dew" ? "Dewormer" : "Other";
    sortK(data.kittens || []).forEach(k => [...(k.health || [])].sort((a, b) => String(b.d).localeCompare(String(a.d))).forEach(r => {
      rows.push([k.name, k.group || "", k.archived ? "Archived" : k.at === "shelter" ? "At the shelter" : "Active", type(r), r.t === "dew" ? String(r.n || "").replace(/^Dewormer:\s*/i, "") : r.n || "", r.d || "", r.x || ""]);
    }));
    return csv(rows);
  }
  // Every feed and medication dose logged, newest first within each kitten.
  function careCsv(data) {
    const rows = [["Kitten", "Litter", "Status", "Type", "What", "Dose / amount", "Date", "Time"]];
    sortK(data.kittens || []).forEach(k => [...(k.care || [])].sort((a, b) => b.t - a.t).forEach(e => {
      const d = new Date(e.t);
      rows.push([k.name, k.group || "", k.archived ? "Archived" : k.at === "shelter" ? "At the shelter" : "Active", e.kind === "feed" ? "Feeding" : "Medication", e.n || "", e.dose || "", ymd(d), hm(d)]);
    }));
    return csv(rows);
  }
  // Every symptom logged, newest first within each kitten.
  function symptomsCsv(data) {
    const rows = [["Kitten", "Litter", "Status", "Symptom", "Note", "Date", "Time"]];
    sortK(data.kittens || []).forEach(k => [...(k.sym || [])].sort((a, b) => b.t - a.t).forEach(e => {
      const d = new Date(e.t);
      rows.push([k.name, k.group || "", k.archived ? "Archived" : k.at === "shelter" ? "At the shelter" : "Active", Sym().name(e.s), e.note || "", ymd(d), hm(d)]);
    }));
    return csv(rows);
  }
  const fileName = (kind, ext, now = Date.now()) => `kitten-tracker-${kind}-${ymd(new Date(now))}.${ext}`;
  // A pasted or uploaded backup: the parsed data, or null if it isn't one.
  function readBackup(text) {
    try { const d = JSON.parse(String(text).replace(/^\uFEFF/, "")); return badData(d) ? null : d; }
    catch (e) { return null; }
  }
  const api = { weightsCsv, healthCsv, careCsv, symptomsCsv, fileName, readBackup, cell };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTExport = api;
})(this);
