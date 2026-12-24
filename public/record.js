// Printable one-page record for one kitten (weights, vaccines, dewormers, flea/tick doses),
// for handing to a shelter or an adopter. sheet(kitten, opts) returns the HTML of the page;
// index.html shows it at #print-<id> and the browser's Print (or Save as PDF) does the rest.
// Kept free of app state so `node --test` can check it.
(function (root) {
  const { esc, lbOz } = typeof module !== "undefined" && module.exports ? require("./util.js") : root.KTUtil;
  const Age = typeof module !== "undefined" && module.exports ? require("./age.js") : root.KTAge;
  const Care = typeof module !== "undefined" && module.exports ? require("./care.js") : root.KTCare;
  const Sym = typeof module !== "undefined" && module.exports ? require("./symptoms.js") : root.KTSymptoms;
  const DAY = 864e5;
  const dParse = d => new Date(d + "T00:00:00");
  const fDate = d => dParse(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const fShort = t => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const dayKey = t => { const d = new Date(t); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); };
  const ageAt = (dob, t) => {
    if (!dob) return "";
    const n = Math.floor((t - dParse(dob).getTime()) / DAY);
    if (isNaN(n) || n < 0) return "";
    const w = Math.floor(n / 7), d = n % 7;
    return w ? `${w}w${d ? " " + d + "d" : ""}` : `${d}d`;
  };
  const ageLong = (dob, t) => Age.long(dob, t);
  const sexTxt = s => s === "F" ? "Female" : s === "M" ? "Male" : "";

  // Health records: t "vac" = vaccine, t "dew" = dewormer (named "Dewormer: <product>"), f = flea/tick, else other.
  function healthGroups(k) {
    const by = (a, b) => (a.d || "").localeCompare(b.d || "");
    const h = (k.health || []).filter(r => r && r.d).slice().sort(by);
    return {
      vac: h.filter(r => !r.f && r.t === "vac"),
      dew: h.filter(r => !r.f && r.t === "dew").map(r => ({ ...r, n: String(r.n || "").replace(/^Dewormer:?\s*/i, "") || "Dewormer" })),
      flea: h.filter(r => r.f),
      oth: h.filter(r => !r.f && r.t !== "vac" && r.t !== "dew"),
    };
  }

  // One weight per day (the last of the day), oldest first, so a long foster still fits on the page.
  function dailyWeights(k) {
    const o = (k.w || []).filter(e => e && e.g > 0).slice().sort((a, b) => a.t - b.t), m = new Map();
    o.forEach(e => m.set(dayKey(e.t), e));
    return { all: o, days: [...m.values()] };
  }

  function chart(pts) {
    if (pts.length < 2) return "";
    const W = 680, H = 150, L = 44, R = 8, T = 8, B = 20;
    const ts = pts.map(p => p.t), gs = pts.map(p => p.g);
    const t0 = Math.min(...ts), t1 = Math.max(...ts);
    let g0 = Math.min(...gs), g1 = Math.max(...gs); const pad = (g1 - g0 || g1 * .1) * .08; g0 = Math.max(0, g0 - pad); g1 += pad;
    const X = t => L + (t - t0) / (t1 - t0 || 1) * (W - L - R), Y = g => H - B - (g - g0) / (g1 - g0 || 1) * (H - B - T);
    const raw = (g1 - g0) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag, yt = [];
    for (let v = Math.ceil(g0 / st) * st; v <= g1; v += st) yt.push(v);
    const xt = [0, 1, 2, 3].map(i => t0 + (t1 - t0) * i / 3);
    return `<svg class="r-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight chart">`
      + yt.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#ddd"/><text x="${L - 5}" y="${(Y(v) + 3.5).toFixed(1)}" font-size="10" text-anchor="end" fill="#555">${Math.round(v)} g</text>`).join("")
      + xt.map((v, i) => `<text x="${X(v).toFixed(1)}" y="${H - 5}" font-size="10" text-anchor="${i === 0 ? "start" : i === 3 ? "end" : "middle"}" fill="#555">${fShort(v)}</text>`).join("")
      + `<polyline points="${pts.map(p => X(p.t).toFixed(1) + "," + Y(p.g).toFixed(1)).join(" ")}" fill="none" stroke="#2f5d62" stroke-width="2" stroke-linejoin="round"/>`
      + pts.map(p => `<circle cx="${X(p.t).toFixed(1)}" cy="${Y(p.g).toFixed(1)}" r="2.2" fill="#2f5d62"/>`).join("")
      + `</svg>`;
  }

  function weightTables(k, days) {
    if (!days.length) return `<p class="r-none">No weights recorded.</p>`;
    const cols = days.length > 40 ? 3 : days.length > 12 ? 2 : 1, per = Math.ceil(days.length / cols), out = [];
    for (let c = 0; c < cols; c++) {
      const rows = days.slice(c * per, (c + 1) * per);
      if (!rows.length) break;
      out.push(`<table class="r-tbl"><thead><tr><th>Date</th><th>Age</th><th class="r-num">Grams</th><th class="r-num">lb / oz</th></tr></thead><tbody>`
        + rows.map(e => `<tr><td>${fShort(e.t)}</td><td>${ageAt(k.dob, e.t)}</td><td class="r-num">${Math.round(e.g)}</td><td class="r-num">${lbOz(e.g)}</td></tr>`).join("")
        + `</tbody></table>`);
    }
    return `<div class="r-wcols r-c${cols}">${out.join("")}</div>`;
  }

  function healthTable(title, rows, what) {
    return `<section class="r-sec"><h3>${title}</h3>` + (rows.length
      ? `<table class="r-tbl"><thead><tr><th>Date</th><th>${what}</th><th>Next due</th></tr></thead><tbody>`
        + rows.map(r => `<tr><td>${fDate(r.d)}</td><td>${esc(r.n || "—")}</td><td>${r.x ? fDate(r.x) : ""}</td></tr>`).join("")
        + `</tbody></table>`
      : `<p class="r-none">None recorded.</p>`) + `</section>`;
  }

  // Medications and feeds from the quick-tap log, one row each with how many were given and when; the full list
  // is in the spreadsheet (Settings). Nothing logged: no section.
  function careTable(k) {
    const rows = Care.totals(k);
    return rows.length ? `<section class="r-sec"><h3>Medications &amp; feeding</h3><table class="r-tbl"><thead><tr><th>What</th><th class="r-num">Times given</th><th>First</th><th>Last</th></tr></thead><tbody>`
      + rows.map(r => `<tr><td>${esc(r.name)}</td><td class="r-num">${r.count}</td><td>${fDate(Care.ymd(r.first))}</td><td>${fDate(Care.ymd(r.last))}</td></tr>`).join("") + `</tbody></table></section>` : "";
  }

  // Symptoms from the quick-tap log, one row per day, for the vet's timeline. Nothing logged: no section.
  function symTable(k) {
    const rows = Sym.days(k);
    return rows.length ? `<section class="r-sec r-sym" id="rsym"><h3>Symptoms</h3><table class="r-tbl"><thead><tr><th>Date</th><th>Age</th><th>Seen</th><th>Notes</th></tr></thead><tbody>`
      + rows.map(r => `<tr><td>${fDate(r.d)}</td><td>${ageAt(k.dob, dParse(r.d).getTime())}</td><td>${esc(r.what)}</td><td>${esc(r.notes)}</td></tr>`).join("") + `</tbody></table></section>` : "";
  }

  // The kitten's photo (stored on the server by the hash of its bytes), or "" when it has none.
  const photoUrl = k => /^[0-9a-f]{32}$/.test(k && k.photo || "") ? `/api/photos/${k.photo}.jpg` : "";

  function sheet(k, opts) {
    opts = opts || {};
    const now = opts.now || Date.now(), { all, days } = dailyWeights(k), hg = healthGroups(k);
    const first = all[0], last = all[all.length - 1];
    const info = [
      ["Born", k.dob ? fDate(k.dob) : ""],
      ["Age today", k.dob ? ageLong(k.dob, now) : ""],
      ["Sex", sexTxt(k.sex)],
      ["Color / markings", k.color],
      ["Collar", k.collar],
      ["Litter", k.group],
      ["Microchip", k.chip],
      ["Shelter intake", k.shelterIntake ? fDate(k.shelterIntake) : ""],
      ["In foster since", k.fosterStart ? fDate(k.fosterStart) : ""],
    ].filter(r => String(r[1] || "").trim());
    let summary = "";
    if (last) {
      summary = `<b>Latest weight:</b> ${Math.round(last.g)} g (${lbOz(last.g)}) on ${fShort(last.t)}`;
      if (first && first !== last) {
        const dd = (last.t - first.t) / DAY, gain = last.g - first.g;
        summary += ` · <b>Since ${fShort(first.t)}:</b> ${gain >= 0 ? "+" : ""}${Math.round(gain)} g`
          + (dd >= 1 ? ` (${(gain / dd).toFixed(1)} g/day average)` : "");
      }
    }
    const note = days.length < all.length ? `<p class="r-small">${all.length} weigh-ins in total; one per day is listed (the last of each day).</p>` : "";
    const notes = String(k.notes || "").trim();
    const photo = photoUrl(k) ? `<img class="r-photo" src="${esc(photoUrl(k))}" alt="Photo of ${esc(k.name)}">` : "";
    return `<article class="sheet">
<header class="r-head"><div><div class="r-kicker">Foster kitten record</div><h2 class="r-name">${esc(k.name)}</h2></div>
<div class="r-printed">Printed ${new Date(now).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</div></header>
${photo || info.length ? `<div class="r-top">${info.length ? `<dl class="r-info">${info.map(r => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join("")}</dl>` : "<div></div>"}${photo}</div>` : ""}
<section class="r-sec"><h3>Weight</h3>${summary ? `<p class="r-sum">${summary}</p>` : ""}${chart(days)}${weightTables(k, days)}${note}</section>
<div class="r-grid">${healthTable("Vaccines", hg.vac, "Vaccine")}${healthTable("Dewormers", hg.dew, "Product")}${healthTable("Flea / tick prevention", hg.flea, "Product")}${hg.oth.length ? healthTable("Other care", hg.oth, "What") : ""}</div>${careTable(k)}${symTable(k)}
${notes ? `<section class="r-sec r-notes" id="rnotes"><h3>Notes</h3><p>${esc(notes).replace(/\n/g, "<br>")}</p></section>` : ""}
</article>`;
  }

  const api = { sheet, healthGroups, dailyWeights, photoUrl, chart, ageAt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTRecord = api;
})(this);
