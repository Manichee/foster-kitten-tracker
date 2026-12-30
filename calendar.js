// The calendar feed (/public/calendar/<secret>.ics): vaccine, dewormer, flea/tick and spay/neuter due dates as all-day
// events that a phone's calendar or Google Calendar can subscribe to. Calendar apps can't sign in, so the link itself is
// the key: a long random secret kept in /data/calendar.json, made by an owner in Settings. No file = no feed. Making a
// new link or turning the feed off stops the old link at once. The feed is read-only and holds kitten names, what is
// due and when, and nothing else. Kittens at the shelter are left out, like archived ones. It sits under /public so a login proxy needs no second exception.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { ymd, addDays, inCare } = require("./public/util.js"), KTAlerts = require("./public/alerts.js"), KTSchedule = require("./public/schedule.js");
const DAY = 864e5, ms = d => new Date(d + "T00:00:00").getTime(), DATE = /^\d{4}-\d\d-\d\d$/;
const sha = s => crypto.createHash("sha256").update(String(s)).digest();

// What is due, one entry per day and item, with litter mates together: {date, what, names[], late: was due on (if
// overdue), est: date depends on an earlier dose}. Overdue items sit on today, so they are seen; past ones a year old are dropped.
function events(d, now = Date.now()) {
  const set = { ...KTAlerts.DEF, ...((d && d.set) || {}) }, today = ymd(now), by = new Map();
  const add = (k, what, x, est) => {
    if (!DATE.test(x) || isNaN(ms(x)) || ms(today) - ms(x) > 365 * DAY) return;
    const late = x < today ? x : "", date = late ? today : x, key = date + "|" + late + "|" + what.toLowerCase();
    if (!by.has(key)) by.set(key, { date, what, names: [], late, est: !!est });
    const e = by.get(key), name = String(k.name || "Kitten").trim() || "Kitten";
    if (!e.names.includes(name)) e.names.push(name);
    e.est = e.est && !!est;
  };
  ((d && Array.isArray(d.kittens)) ? d.kittens : []).filter(k => k && inCare(k)).forEach(k => {
    (k.health || []).filter(r => r && r.x).forEach(r => add(k, r.f ? "Flea/tick" + (r.n ? " (" + r.n + ")" : "") : String(r.n || "Health reminder"), r.x));
    KTSchedule.ahead(k, set, now).forEach(i => add(k, i.n, i.x, i.est));
  });
  return [...by.values()].map(e => ({ ...e, names: e.names.sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.what.localeCompare(b.what));
}

// iCalendar text (RFC 5545): CRLF line ends, lines folded at 75 bytes, and , ; \ escaped in text (line breaks become spaces).
const txt = s => String(s).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1");
function fold(line) {
  const out = []; let cur = "", n = 0;
  for (const ch of line) {                                // whole characters, so a folded é or emoji is never cut in half
    const b = Buffer.byteLength(ch);
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const day = d => d.replace(/-/g, "");
const nice = d => new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
function ics(d, now = Date.now()) {
  const stamp = new Date(now).toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kitten Tracker//Care calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:Kitten care", "X-WR-CALDESC:" + txt("Vaccine, dewormer, flea/tick and spay/neuter dates from the kitten tracker"),
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  events(d, now).forEach(e => {
    const notes = [e.late ? "Was due " + nice(e.late) + "." : "", e.est ? "Estimated: it moves if the dose before it is given on a different day." : "", "From the kitten tracker."].filter(Boolean).join(" ");
    lines.push("BEGIN:VEVENT",
      "UID:" + sha([e.late || e.date, e.what.toLowerCase(), e.late ? "late" : ""].join("|")).toString("hex").slice(0, 32) + "@kitten-tracker",
      "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + day(e.date), "DTEND;VALUE=DATE:" + day(addDays(e.date, 1)),
      "SUMMARY:" + txt((e.late ? "Overdue: " : "") + e.what + ": " + e.names.join(", ")),
      "DESCRIPTION:" + txt(notes), "TRANSP:TRANSPARENT", "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// The secret link, kept in <dir>/calendar.json. It is not part of backups or downloads: after a restore, turn the feed on again.
function store(dir) {
  const FILE = path.join(dir, "calendar.json");
  let token = "";
  try { const t = JSON.parse(fs.readFileSync(FILE, "utf8")).token; if (/^[\w-]{32,}$/.test(t)) token = t; }
  catch (e) { if (e.code !== "ENOENT") console.error("The calendar feed is off: " + FILE + " can't be read: " + e.message); }
  const set = t => {
    if (t) { fs.writeFileSync(FILE + ".tmp", JSON.stringify({ token: t }), { mode: 0o600 }); fs.renameSync(FILE + ".tmp", FILE); }
    else fs.rmSync(FILE, { force: true });
    token = t;
  };
  return {
    token: () => token,
    fresh: () => set(crypto.randomBytes(24).toString("base64url")),      // also what "make a new link" does
    off: () => set(""),
    matches: t => !!token && crypto.timingSafeEqual(sha(t), sha(token)),   // constant time
  };
}
module.exports = { events, ics, store, fold };
