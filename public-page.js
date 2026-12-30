// The public pages: /public for kittens still looking for a home, /public/adopted for the adopted and transferred ones.
// No sign-in, nothing to change, and only kittens marked "Show publicly" that are not archived, or are at the shelter,
// adopted or transferred (KTAdopt.isPublic). Everything a visitor can get comes from card(), which copies named fields one by one,
// so a field added to kittens later stays private unless it is added here. Everything lives under /public, so a login
// proxy needs one exception.
// Shown: name, photos, rounded age, sex, color, litter, adoption status (not its date), bio and traits, plus the
// shelter's adoption link from Settings.
const { esc } = require("./public/util.js"), KTAge = require("./public/age.js"), KTAdopt = require("./public/adopt.js");
const PHOTO = /^[0-9a-f]{32}$/;
const count = (n, w) => n + " " + w + (n === 1 ? "" : "s");
// "5 weeks", "3 months": rounded down, so the birthdate itself isn't given away.
function age(dob, now) {
  const a = KTAge.split(dob, now);
  return !a ? "" : a.months >= 2 ? count(a.months, "month") : a.days >= 7 ? count(Math.floor(a.days / 7), "week") : "Newborn";
}
const text = v => typeof v === "string" ? v.trim() : "";
const card = (k, now) => ({ name: text(k.name), photo: PHOTO.test(k.photo) ? k.photo : "", age: age(k.dob, now), sex: k.sex === "F" ? "Female" : k.sex === "M" ? "Male" : "", color: text(k.color), litter: text(k.group),
  status: KTAdopt.STATUS[KTAdopt.status(k)] || "", bio: KTAdopt.bio(k), traits: KTAdopt.traits(k), photos: KTAdopt.photos(k) });
const shown = d => (Array.isArray(d.kittens) ? d.kittens : []).filter(k => k && KTAdopt.isPublic(k));
// gone picks the page: false for kittens still looking for a home, true for those adopted or transferred.
const cards = (d, now = Date.now(), gone = false) => shown(d).filter(k => KTAdopt.left(k) === gone).map(k => card(k, now)).sort((a, b) => a.litter.localeCompare(b.litter) || a.name.localeCompare(b.name));
// May a visitor load this photo? Only while a shown kitten uses it.
const mayShow = (d, id) => PHOTO.test(id) && shown(d).some(k => k.photo === id || KTAdopt.photos(k).includes(id));

const CSS = `:root{color-scheme:light dark;--bg:#f6f4ef;--card:#fff;--tx:#1d2426;--mu:#5d696c;--bd:#e2ddd2;--nd:#e9e5dc}
@media (prefers-color-scheme:dark){:root{--bg:#14191a;--card:#1f2729;--tx:#e8eeee;--mu:#93a2a5;--bd:#2f3b3d;--nd:#2c3334}}
*{box-sizing:border-box}body{margin:0 auto;padding:24px 16px 40px;max-width:1000px;background:var(--bg);color:var(--tx);font:16px/1.45 system-ui,-apple-system,Roboto,Arial,sans-serif}
h1{font-size:28px;margin:0 0 12px}ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}
li{background:var(--card);border:1px solid var(--bd);border-radius:14px;overflow:hidden}
.pic{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1;object-fit:cover;background:var(--nd);font-size:64px}
.in{padding:12px 16px 16px;overflow-wrap:anywhere}h2{font-size:20px;margin:0 0 2px}p{margin:0}.mu{color:var(--mu)}
.st{display:inline-block;margin:0 0 6px;padding:3px 10px;border-radius:99px;font-size:13px;font-weight:700;background:var(--nd)}
.st.s-Available{background:#cdebc5;color:#1f5a14}.st.s-Adoption{background:#ffe08a;color:#6b4b00}
.more{display:flex;gap:4px;padding:4px 4px 0}.more a{flex:1;max-width:25%}.more img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px}
.bio{margin-top:8px;white-space:pre-line}.tr{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}.tr span{padding:3px 10px;border:1px solid var(--bd);border-radius:99px;font-size:13px}
.top{margin:0 0 20px}.other{margin-top:24px}.other a{color:inherit;font-weight:600}.go{display:inline-block;margin-top:8px;padding:10px 18px;border-radius:10px;background:#2f5d62;color:#fff;font-weight:600;text-decoration:none}`;
function page(d, now = Date.now(), gone = false) {
  const list = cards(d, now, gone).map(c => `<li>${c.photo ? `<img class="pic" src="/public/photo/${c.photo}.jpg" alt="Photo of ${esc(c.name)}" loading="lazy">` : '<div class="pic" aria-hidden="true">🐾</div>'}
${c.photos.length ? `<div class="more">${c.photos.map((p, i) => `<a href="/public/photo/${p}.jpg"><img src="/public/photo/${p}.jpg" alt="Photo ${i + 2} of ${esc(c.name)}" loading="lazy"></a>`).join("")}</div>` : ""}
<div class="in">${c.status ? `<p class="st s-${c.status.split(" ")[0]}">${c.status}</p>` : ""}<h2>${esc(c.name)}</h2><p>${[c.age, c.sex].filter(Boolean).join(" · ")}</p>${c.color ? `<p>${esc(c.color)}</p>` : ""}${c.litter ? `<p class="mu">${esc(c.litter)}</p>` : ""}${c.bio ? `<p class="bio">${esc(c.bio)}</p>` : ""}${c.traits.length ? `<p class="tr">${c.traits.map(t => `<span>${t}</span>`).join("")}</p>` : ""}</div></li>`);
  const link = gone ? "" : KTAdopt.link(d && d.set), title = gone ? "Adopted and transferred kittens" : "Foster kittens";
  const other = gone ? '<p class="other"><a href="/public">Kittens looking for a home</a></p>' : shown(d).some(KTAdopt.left) ? '<p class="other"><a href="/public/adopted">Adopted and transferred kittens</a></p>' : "";
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><link rel="icon" href="data:,"><style>${CSS}</style></head>
<body><h1>🐱 ${title}</h1>${link ? `<p class="top">Interested in adopting one of these kittens?<br><a class="go" href="${esc(link)}" rel="noopener noreferrer nofollow">How to adopt</a></p>` : ""}${list.length ? `<ul>${list.join("\n")}</ul>` : "<p>No kittens to show right now.</p>"}${other}</body></html>`;
}
module.exports = { cards, mayShow, page };
