// The public page (/public): no sign-in, nothing to change, and only kittens marked "Show publicly" that are still
// in care. Everything a visitor can get comes from card(), which copies named fields one by one, so a field added to
// kittens later stays private unless it is added here. Everything lives under /public, so a login proxy needs one exception.
const { esc } = require("./public/util.js"), KTAge = require("./public/age.js");
const PHOTO = /^[0-9a-f]{32}$/;
const count = (n, w) => n + " " + w + (n === 1 ? "" : "s");
// "5 weeks", "3 months": rounded down, so the birthdate itself isn't given away.
function age(dob, now) {
  const a = KTAge.split(dob, now);
  return !a ? "" : a.months >= 2 ? count(a.months, "month") : a.days >= 7 ? count(Math.floor(a.days / 7), "week") : "Newborn";
}
const text = v => typeof v === "string" ? v.trim() : "";
const card = (k, now) => ({ name: text(k.name), photo: PHOTO.test(k.photo) ? k.photo : "", age: age(k.dob, now), sex: k.sex === "F" ? "Female" : k.sex === "M" ? "Male" : "", color: text(k.color), litter: text(k.group) });
const shown = d => (Array.isArray(d.kittens) ? d.kittens : []).filter(k => k && k.public === true && !k.archived);
const cards = (d, now = Date.now()) => shown(d).map(k => card(k, now)).sort((a, b) => a.litter.localeCompare(b.litter) || a.name.localeCompare(b.name));
// May a visitor load this photo? Only while a shown kitten uses it.
const mayShow = (d, id) => PHOTO.test(id) && shown(d).some(k => k.photo === id);

const CSS = `:root{color-scheme:light dark;--bg:#f6f4ef;--card:#fff;--tx:#1d2426;--mu:#5d696c;--bd:#e2ddd2;--nd:#e9e5dc}
@media (prefers-color-scheme:dark){:root{--bg:#14191a;--card:#1f2729;--tx:#e8eeee;--mu:#93a2a5;--bd:#2f3b3d;--nd:#2c3334}}
*{box-sizing:border-box}body{margin:0 auto;padding:24px 16px 40px;max-width:1000px;background:var(--bg);color:var(--tx);font:16px/1.45 system-ui,-apple-system,Roboto,Arial,sans-serif}
h1{font-size:28px;margin:0 0 20px}ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:16px}
li{background:var(--card);border:1px solid var(--bd);border-radius:14px;overflow:hidden}
.pic{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1;object-fit:cover;background:var(--nd);font-size:64px}
.in{padding:12px 16px 16px;overflow-wrap:anywhere}h2{font-size:20px;margin:0 0 2px}p{margin:0}.mu{color:var(--mu)}`;
function page(d, now = Date.now()) {
  const list = cards(d, now).map(c => `<li>${c.photo ? `<img class="pic" src="/public/photo/${c.photo}.jpg" alt="Photo of ${esc(c.name)}" loading="lazy">` : '<div class="pic" aria-hidden="true">🐾</div>'}
<div class="in"><h2>${esc(c.name)}</h2><p>${[c.age, c.sex].filter(Boolean).join(" · ")}</p>${c.color ? `<p>${esc(c.color)}</p>` : ""}${c.litter ? `<p class="mu">${esc(c.litter)}</p>` : ""}</div></li>`);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Foster kittens</title><link rel="icon" href="data:,"><style>${CSS}</style></head>
<body><h1>🐱 Foster kittens</h1>${list.length ? `<ul>${list.join("\n")}</ul>` : "<p>No kittens to show right now.</p>"}</body></html>`;
}
module.exports = { cards, mayShow, page };
