// Adoption status, the public profile (bio, traits, extra photos, the shelter's link) and yearly totals.
// Shared by the app, the server's public page (public-page.js) and the tests.
(function (root) {
  const STATUS = { available: "Available", pending: "Adoption pending", adopted: "Adopted", transferred: "Transferred" };
  // The two ways a kitten leaves for good, and where each keeps its date. "Transferred" means to another shelter; the
  // public page shows just the word.
  const LEFT = { adopted: { date: "adoptDate", label: "Adoption date", option: "Adopted" }, transferred: { date: "transferDate", label: "Transfer date", option: "Transferred to another shelter" } };
  // Traits are picked from this list, never typed, so the public page can only ever show these words.
  const TRAITS = ["Good with cats", "Good with dogs", "Good with kids", "Playful", "Cuddly", "Lap cat", "Curious", "Talkative", "Calm", "Shy at first", "Litter box trained", "Bonded pair"];
  const MAX_PHOTOS = 4, BIO_MAX = 600, PHOTO = /^[0-9a-f]{32}$/, DATE = /^\d{4}-\d\d-\d\d$/;
  const day = d => typeof d === "string" && DATE.test(d) ? d : "";
  const status = k => Object.hasOwn(STATUS, k.adopt) ? k.adopt : "";
  const left = k => Object.hasOwn(LEFT, status(k));                                  // adopted or transferred
  const leftDate = k => left(k) ? day(k[LEFT[status(k)].date]) : "";
  // Sets the adoption status, and the date when adopted or transferred. Becoming either also archives the kitten: it is
  // gone. Only the change does it, so one that was restored by hand stays active when it is saved again.
  function setStatus(k, s, date) {
    if (Object.hasOwn(LEFT, s) && status(k) !== s) k.archived = true;
    if (s) k.adopt = s; else delete k.adopt;
    for (const [v, { date: f }] of Object.entries(LEFT)) if (s === v) k[f] = date; else delete k[f];
  }
  // Where the kitten is: "shelter" or "" (with the foster). Going back to the shelter archives it, since it is out of the
  // foster's care, and coming back restores it. Like the status, only the change does it. Set the status first.
  function setWhere(k, where) {
    const was = k.at === "shelter";
    if (where === "shelter") { if (!was) k.archived = true; k.at = "shelter"; }
    else { delete k.at; if (was && !left(k)) k.archived = false; }
  }
  // On a public page: ticked "Show publicly", and not archived unless it is back at the shelter, adopted or transferred.
  const isPublic = k => k.public === true && (!k.archived || left(k) || k.at === "shelter");
  const traits = k => TRAITS.filter(t => Array.isArray(k.traits) && k.traits.includes(t));
  const bio = k => typeof k.bio === "string" ? k.bio.trim().slice(0, BIO_MAX) : "";
  // Extra photos, besides the main one in kitten.photo.
  const photos = k => [...new Set(Array.isArray(k.photos) ? k.photos : [])].filter(p => PHOTO.test(p) && p !== k.photo).slice(0, MAX_PHOTOS);
  // Every photo a kitten uses, for clean-up and backups.
  const allPhotos = k => [k.photo, ...(Array.isArray(k.photos) ? k.photos : [])].filter(p => PHOTO.test(p));
  // The shelter's adoption page from Settings: a web address or nothing.
  function link(set) {
    const v = set && typeof set.adoptUrl === "string" ? set.adoptUrl.trim() : "";
    if (!v) return "";
    try { const u = new URL(v); return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password ? u.href : ""; } catch (e) { return ""; }
  }
  const noon = d => new Date(d + "T12:00:00").getTime();
  const came = k => day(k.fosterStart) || day(k.shelterIntake);
  // Days from arriving to being adopted, or null when a date is missing.
  function stay(k) {
    const a = came(k), b = status(k) === "adopted" ? day(k.adoptDate) : "";
    return a && b && b >= a ? Math.round((noon(b) - noon(a)) / 864e5) : null;
  }
  // One line per year, newest first: kittens that arrived that year, adoptions and transfers that year, and the average
  // stay of those adopted kittens. undated = kittens with no arrival date, which no year can count.
  function totals(kittens) {
    const by = {}, row = y => by[y] = by[y] || { year: +y, fostered: 0, adopted: 0, transferred: 0, stays: [] };
    let undated = 0;
    (kittens || []).forEach(k => {
      const a = came(k), b = leftDate(k);
      if (a) row(a.slice(0, 4)).fostered++; else undated++;
      if (b) { const r = row(b.slice(0, 4)); r[status(k)]++; const s = stay(k); if (s !== null) r.stays.push(s); }
    });
    const years = Object.values(by).sort((x, y) => y.year - x.year).map(({ stays, ...r }) => ({ ...r, avgStay: stays.length ? Math.round(stays.reduce((n, s) => n + s, 0) / stays.length) : null }));
    return { years, undated };
  }
  const api = { STATUS, LEFT, left, leftDate, TRAITS, MAX_PHOTOS, BIO_MAX, status, setStatus, setWhere, isPublic, traits, bio, photos, allPhotos, link, stay, totals };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTAdopt = api;
})(typeof self !== "undefined" ? self : this);
