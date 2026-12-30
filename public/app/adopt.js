// Adoption status and the public profile on a kitten's page, and the yearly totals on the Archived page.
const adoptBadge=k=>{const s=KTAdopt.status(k);return s?`<span class="badge ${s==="available"?"OK":s==="pending"?"WARNING":"NONE"}">${KTAdopt.STATUS[s]}</span>`:""};
function adoptCard(k){const A=KTAdopt,s=A.status(k),ph=A.photos(k),tr=A.traits(k);
 return`<div class="card"><div class="row"><b>Adoption &amp; public profile</b>${adoptBadge(k)}</div><fieldset${own()?"":" disabled"}>
 <label>Adoption status</label><select id="ad-s" onchange="adDate()"><option value="">Not set</option>${Object.entries(A.STATUS).map(([v,l])=>`<option value="${v}"${v===s?" selected":""}>${l}</option>`).join("")}</select>
 <div id="ad-dw"${s==="adopted"?"":' style="display:none"'}><label>Adoption date</label><input id="ad-d" type="date" value="${esc(k.adoptDate||"")}"></div>
 <label>Where the kitten is</label><select id="ad-w"><option value="">With me</option><option value="shelter"${k.at==="shelter"?" selected":""}>At the shelter</option></select>
 <p class="mu" style="margin:4px 0 0">“At the shelter” turns off this kitten’s alerts and reminders and takes it off the weighing, feeding and flea pages. It stays on your home screen, and on the public page while “Show publicly” is ticked.</p>
 <label>Short bio</label><textarea id="ad-b" rows="4" maxlength="${A.BIO_MAX}" placeholder="A few sentences an adopter would like to read.">${esc(k.bio||"")}</textarea>
 <label>Traits</label>${A.TRAITS.map((t,i)=>`<label style="display:flex;align-items:center;gap:10px;color:var(--tx);font-size:15px;margin:8px 0"><input type="checkbox" id="ad-t${i}"${tr.includes(t)?" checked":""}> ${t}</label>`).join("")}</fieldset>
 <p class="mu" style="margin:8px 0 0">While “Show publicly” is ticked under Kitten info, the public page shows the status, bio, traits and the photos here. The adoption date stays private.</p>
 <div id="err-a" class="msg" style="color:var(--crt)"></div><button class="full ow" id="adbtn" onclick="saveAdopt('${k.id}')">Save adoption &amp; profile</button>
 <div style="border-top:1px solid var(--bd);margin-top:14px;padding-top:10px"><b>More photos</b> <span class="mu">${ph.length} of ${A.MAX_PHOTOS}</span>
 <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${ph.map(p=>`<div style="text-align:center"><img src="/api/photos/${p}.jpg" alt="Extra photo of ${esc(k.name)}" loading="lazy" style="width:84px;height:84px;object-fit:cover;border-radius:10px;display:block"><button class="x ow" id="xp${p}" onclick="delExtra('${k.id}','${p}')">✕</button></div>`).join("")}</div>
 ${ph.length<A.MAX_PHOTOS?`<label class="btn sec ow" style="display:block;margin:10px 0 0;color:var(--ac);font-size:16px">📷 Add another photo<input type="file" accept="image/*" style="display:none" onchange="pickExtra('${k.id}',this)"></label>`:""}<div id="xpmsg" class="msg"></div></div></div>`}
function adDate(){const on=$("ad-s").value==="adopted";$("ad-dw").style.display=on?"":"none";if(on&&!$("ad-d").value)$("ad-d").value=isoD(Date.now())}
function saveAdopt(id){const k=find(id),A=KTAdopt,s=$("ad-s").value,d=$("ad-d").value,b=$("ad-b").value.trim(),tr=A.TRAITS.filter((t,i)=>$("ad-t"+i).checked);
 if(s==="adopted"&&!d){$("err-a").textContent="Enter the adoption date.";return}
 const put=(f,v,on)=>{if(on)k[f]=v;else delete k[f]};put("adopt",s,s);put("adoptDate",d,s==="adopted");put("at","shelter",$("ad-w").value==="shelter");put("bio",b,b);put("traits",tr,tr.length);
 save();render(1,["ad-"]);$("adbtn").textContent="Saved ✓";}
async function pickExtra(id,inp){const f=inp.files[0],m=$("xpmsg");if(!f)return;m.style.color="";m.textContent="Uploading…";let blob;
 try{blob=await shrink(f)}catch(e){m.style.color="var(--crt)";m.textContent="Couldn’t read that picture. Try a JPEG or PNG photo.";return}
 try{const pid=await upPhoto(blob),k=find(id);if(!k)return;if(pid===k.photo||KTAdopt.photos(k).includes(pid)){m.textContent="That photo is already here.";return}
  k.photos=[...KTAdopt.photos(k),pid].slice(0,KTAdopt.MAX_PHOTOS);save();render(1);}
 catch(e){m.style.color="var(--crt)";m.textContent="Couldn’t upload the photo. Check the connection to the server and try again.";}}
function delExtra(id,p){if(!confirmTap($("xp"+p),"xp"+p))return;const k=find(id);k.photos=KTAdopt.photos(k).filter(x=>x!==p);if(!k.photos.length)delete k.photos;save();render(1);}
// Settings: the link the public page gives people who want to adopt.
function saveAdoptUrl(){const v=$("pub-url").value.trim(),m=$("pub-msg");m.style.color="var(--crt)";
 if(v&&!KTAdopt.link({adoptUrl:v})){m.textContent="Enter the full web address, starting with https://";return}
 if(v)S.set.adoptUrl=KTAdopt.link({adoptUrl:v});else delete S.set.adoptUrl;save();m.style.color="";m.textContent=v?"Saved ✓ The public page now links to it.":"Saved ✓ The public page shows no link.";}
const stayTxt=n=>n===null?"—":n+" day"+(n===1?"":"s");
function totalsCard(){const t=KTAdopt.totals(S.kittens);if(!t.years.length)return"";
 return`<div class="card"><b>Totals by year</b><table class="hist" style="margin-top:6px"><tr class="mu"><td>Year</td><td>Came to me</td><td>Adopted</td><td>Average stay</td></tr>${t.years.map(y=>`<tr><td><b>${y.year}</b></td><td>${y.fostered}</td><td>${y.adopted}</td><td>${stayTxt(y.avgStay)}</td></tr>`).join("")}</table>
 <p class="mu" style="margin:8px 0 0">A kitten counts in the year it came to you (or its shelter intake date, if that is all it has), and as adopted in the year of its adoption date. Average stay is from arriving to adoption.${t.undated?` ${t.undated} kitten${t.undated===1?" has":"s have"} no arrival date and ${t.undated===1?"is":"are"} not counted.`:""}</p></div>`}
