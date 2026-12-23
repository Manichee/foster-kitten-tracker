// Kitten age text, kept free of the page so `node --test` can check it. Under 2 months old the age is shown
// in weeks and days, as before; from 2 months on, months come first (calendar months, so a kitten born
// Oct 19 turns 2 months on Dec 19) and weeks stay alongside.
(function (root) {
  const DAY = 864e5;
  const parse = d => new Date(d + "T00:00:00");
  // Whole calendar months from dob to t, and the days left over. A birthday on the 31st falls on the
  // last day of shorter months.
  function split(dob, t) {
    const b = parse(dob), now = new Date(t);
    const days = Math.floor((now - b) / DAY);
    if (isNaN(days) || days < 0) return null;
    const at = m => { const y = b.getFullYear(), mo = b.getMonth() + m, last = new Date(y, mo + 1, 0).getDate(); return new Date(y, mo, Math.min(b.getDate(), last)); };
    let m = (now.getFullYear() - b.getFullYear()) * 12 + now.getMonth() - b.getMonth();
    while (m > 0 && at(m) > now) m--;
    return { days, months: m, rest: Math.floor((now - at(m)) / DAY) };
  }
  // Short form for cards and headers: "8.4 wks (59 d)", or "2 mo 3 d · 9.1 wks".
  function short(dob, t = Date.now()) {
    const a = split(dob, t);
    if (!a) return "not born yet";
    if (a.months < 2) return `${(a.days / 7).toFixed(1)} wks (${a.days} d)`;
    return `${a.months} mo${a.rest ? " " + a.rest + " d" : ""} · ${(a.days / 7).toFixed(1)} wks`;
  }
  // Compact form for lists: "8.4 wks", or "2 mo 3 d".
  function tiny(dob, t = Date.now()) {
    const a = split(dob, t);
    if (!a) return "not born yet";
    return a.months < 2 ? `${(a.days / 7).toFixed(1)} wks` : `${a.months} mo${a.rest ? " " + a.rest + " d" : ""}`;
  }
  // Long form for the printed record: "8.4 weeks (59 days)", or "2 months 3 days (9.1 weeks)".
  function long(dob, t = Date.now()) {
    const a = split(dob, t);
    if (!a) return "";
    if (a.months < 2) return `${(a.days / 7).toFixed(1)} weeks (${a.days} days)`;
    const pl = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    return `${pl(a.months, "month")}${a.rest ? " " + pl(a.rest, "day") : ""} (${(a.days / 7).toFixed(1)} weeks)`;
  }
  const api = { split, short, tiny, long };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTAge = api;
})(typeof self !== "undefined" ? self : this);
