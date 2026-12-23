// Adoption status, the public profile (bio, traits, extra photos, the shelter's link) and yearly totals.
// Shared by the app, the server's public page (public-page.js) and the tests.
(function (root) {
  const STATUS = { available: "Available", pending: "Adoption pending", adopted: "Adopted" };
  // Traits are picked from this list, never typed, so the public page can only ever show these words.
  const TRAITS = ["Good with cats", "Good with dogs", "Good with kids", "Playful", "Cuddly", "Lap cat", "Curious", "Talkative", "Calm", "Shy at first", "Litter box trained", "Bonded pair"];
  const MAX_PHOTOS = 4, BIO_MAX = 600, PHOTO = /^[0-9a-f]{32}$/, DATE = /^\d{4}-\d\d-\d\d$/;
  const day = d => typeof d === "string" && DATE.test(d) ? d : "";
  const status = k => Object.hasOwn(STATUS, k.adopt) ? k.adopt : "";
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
  // One line per year, newest first: kittens that arrived that year, adoptions that year, and the average stay of
  // those adopted kittens. undated = kittens with no arrival date, which no year can count.
  function totals(kittens) {
    const by = {}, row = y => by[y] = by[y] || { year: +y, fostered: 0, adopted: 0, stays: [] };
    let undated = 0;
    (kittens || []).forEach(k => {
      const a = came(k), b = status(k) === "adopted" ? day(k.adoptDate) : "";
      if (a) row(a.slice(0, 4)).fostered++; else undated++;
      if (b) { const r = row(b.slice(0, 4)); r.adopted++; const s = stay(k); if (s !== null) r.stays.push(s); }
    });
    const years = Object.values(by).sort((x, y) => y.year - x.year).map(({ stays, ...r }) => ({ ...r, avgStay: stays.length ? Math.round(stays.reduce((n, s) => n + s, 0) / stays.length) : null }));
    return { years, undated };
  }
  const api = { STATUS, TRAITS, MAX_PHOTOS, BIO_MAX, status, traits, bio, photos, allPhotos, link, stay, totals };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.KTAdopt = api;
})(typeof self !== "undefined" ? self : this);
