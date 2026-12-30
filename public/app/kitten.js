// One kitten's page (#k-<id>), its photo and the printable record (#print-<id>).
const notFound='<a class="back" href="#home">← Back</a><p>Kitten not found.</p>';
function detail(id){const k=find(id);if(!k)return notFound;const f=info(k),a=f.a;
 // The warnings at the top. A kitten at the shelter gets a note instead: nobody here can act on them.
 const al=away(k)?`<div class="card" id="awaynote">🏠 <b>At the shelter.</b> Alerts and reminders are off for ${esc(k.name)}. When it is with you again, set “Where the kitten is” to “With me” under “Adoption &amp; public profile”.</div>`:`${f.ls&&f.ls.st!=="OK"?`<div class="card ${f.ls.st}" style="background:var(--${f.ls.st==="CRITICAL"?"cr":"wa"})">${esc(f.ls.msg)}${f.ls.st==="CRITICAL"?"<br><b>Contact your vet or rescue coordinator.</b>":""}</div>`:""}${symWarn(k)}
 ${hDue(k).length?`<div class="card" style="background:var(--${hDue(k)[0].days<0?"cr":"wa"})">💉 ${hDue(k).map(x=>esc(x.n)+" — "+dueTxt(x)+(x.auto?givenBtn(k,x):"")).join("<br>")}</div>`:""}`;
 let h=`<div class="row wr"><a class="back" href="#home" style="white-space:nowrap">← All kittens</a><span style="white-space:nowrap;margin-left:auto"><a class="back" href="#print-${k.id}">🖨 Record</a> <a class="back" href="#packet-${k.id}" style="margin-left:12px">🏡 Adoption packet</a></span></div><div class="row"><div class="who">${thumb(k)}<h1>${nm(k)}</h1></div>${away(k)?badge("NONE","At the shelter"):f.ls?badge(f.ls.st):badge()}</div>
 <div class="mu">Born ${new Date(k.dob+"T00:00:00").toLocaleDateString([],{month:"short",day:"numeric",year:"numeric"})} · ${age(k.dob)}${sexL(k)?" · "+sexL(k):""}${grpOf(k)?" · 🐾 "+esc(grpOf(k)):""}${k.archived?" · ARCHIVED":""}</div>${k.shelterIntake||k.fosterStart?`<div class="mu">${k.shelterIntake?"At shelter "+fD(k.shelterIntake):""}${k.shelterIntake&&k.fosterStart?" · ":""}${k.fosterStart?"With me since "+fD(k.fosterStart)+(careTxt(k.fosterStart)?" ("+careTxt(k.fosterStart)+")":""):""}</div>`:""}
 ${al}
 <div class="cols"><div>
 <div class="card lg"><b>Log weight</b><label>Weight (grams)</label><input id="wt" type="number" inputmode="decimal" min="1" max="6000" placeholder="e.g. 1220" autofocus>
 <label>Date &amp; time</label><input id="wd" type="datetime-local" value="${nowLocal()}"><div id="err" class="msg" style="color:var(--crt)"></div>
 <button class="full" onclick="addW('${k.id}')">Save weight</button></div>
 <div class="card"><b>Trend</b>${expTxt(k,f.last)}${chart(a,k.dob,KTSymptoms.rows(k,a.length?Math.min(...a.map(x=>x.t)):0))}</div>${symCard(k)}
 <div class="card"><b>History</b><div class="scr"><table class="hist">`;
 [...a].reverse().forEach(x=>{h+=`<tr><td>${fmtD(x.t)}<div class="mu">${fmtT(x.t)}</div></td><td><b>${x.g} g</b><div class="mu">(${lbOz(x.g)})</div></td><td class="mu">${x.rate!==undefined?(x.rate>=0?"+":"")+x.rate.toFixed(1)+" g/d":""}</td><td>${x.st&&x.st!=="OK"?badge(x.st):""}</td><td><button class="x lg" id="d${x.t}" onclick="delW('${k.id}',${x.t})">✕</button></td></tr>`});
 h+=`</table></div></div></div><div>${photoCard(k)}${careCard(k)}${fleaCard(k)}
 <div class="card"><b>Health records</b><p class="mu" style="margin:4px 0">Vaccines, deworming, flea treatment, vet visits…</p>${schedHTML(k)}
 <div class="lg"><label>Type</label><select id="ht" onchange="hType()"><option value="vac">Vaccine</option><option value="dew">Dewormer</option><option value="oth">Other (vet visit, treatment…)</option></select>
 <label>What</label><span id="hw-vac">${selHTML("vac","hn-vac")}</span><span id="hw-dew" style="display:none">${selHTML("dew","hn-dew")}</span><input id="hn-oth" style="display:none" placeholder="e.g. Vet checkup"><label>Date given</label><input id="hd" type="date" value="${nowLocal().slice(0,10)}"><label>Next due (optional)</label><input id="hx" type="date">
 <button class="full sec" onclick="addH('${k.id}')">Add record</button></div>
 <table class="hist">${[...(k.health||[])].filter(x=>!x.f).sort((a,b)=>b.d.localeCompare(a.d)).map(x=>`<tr><td>${fD(x.d)}</td><td><b>${esc(x.n)}</b>${x.x?`<div class="mu">Next due ${fD(x.x)} <button class="x lg" style="color:var(--ac)" onclick="doneH('${k.id}','${x.id}')">Mark done</button></div>`:""}</td><td><button class="x lg" id="h${x.id}" onclick="delH('${k.id}','${x.id}')">✕</button></td></tr>`).join("")}</table></div>
 <div class="card"><b>Kitten info</b><fieldset${own()?"":" disabled"}><label>Name</label><input id="ki-n" value="${esc(k.name)}"><label>Birthdate</label><input id="ki-b" type="date" value="${esc(k.dob)}">${grpInput("ki-g",k.group)}<label>Shelter intake date</label><input id="ki-si" type="date" value="${esc(k.shelterIntake||"")}"><label>Date came to me</label><input id="ki-fs" type="date" value="${esc(k.fosterStart||"")}">
 <label>Sex</label><select id="ki-s">${sexOpts(k.sex)}</select>${collarInput("ki-cl",k.collar)}<label>Color / markings</label><input id="ki-c" value="${esc(k.color||"")}" placeholder="e.g. grey tabby, white paws">
 <label>Microchip number</label><input id="ki-m" value="${esc(k.chip||"")}"><label>Notes</label><textarea id="ki-o" rows="4" placeholder="Personality, medical notes, adopter info…">${esc(k.notes||"")}</textarea>
 <label style="display:flex;align-items:center;gap:10px;color:var(--tx);font-size:15px;margin:14px 0 0"><input type="checkbox" id="ki-pub"${k.public?" checked":""}> Show publicly</label><p class="mu" style="margin:4px 0 0">Puts the name, photos, age, sex, color and litter on the <a href="/public" target="_blank" rel="noopener" style="color:var(--ac)">public page</a>, which needs no sign-in, along with the adoption status, bio and traits from “Adoption &amp; public profile”. Nothing else is shown.</p></fieldset>
 <div id="err-i" class="msg" style="color:var(--crt)"></div><button class="full ow" id="infobtn" onclick="saveInfo('${k.id}')">Save info</button></div>${adoptCard(k)}<button class="full ow ${k.archived?"":"sec"}" onclick="arch('${k.id}',${!k.archived})">${k.archived?"Restore to active":"Archive (no longer fostering)"}</button></div></div>`;
 return h;}
function printPage(id){const k=find(id);if(!k)return notFound;
 return`<div class="noprint"><a class="back" href="#k-${k.id}">← ${esc(k.name)}</a><h1>Printable record</h1><p class="mu" style="margin:2px 0 10px">Weights, vaccines, dewormers, flea/tick doses, medications and symptoms in one record. Use Print, then choose your printer or “Save as PDF” to email it.</p>
 <div class="row wr"><button onclick="window.print()">🖨 Print / save as PDF</button>${(k.notes||"").trim()?`<label style="display:flex;align-items:center;gap:8px;margin:0;color:var(--tx);font-size:15px"><input type="checkbox"${prNotes?" checked":""} onchange="prNotes=this.checked;$('rnotes').hidden=!prNotes"> Include my notes</label>`:""}${(k.sym||[]).length?`<label style="display:flex;align-items:center;gap:8px;margin:0;color:var(--tx);font-size:15px"><input type="checkbox"${prSym?" checked":""} onchange="prSym=this.checked;$('rsym').hidden=!prSym"> Include symptoms</label>`:""}</div></div>${KTRecord.sheet(k).replace('id="rnotes"','id="rnotes"'+(prNotes?"":" hidden")).replace('id="rsym"','id="rsym"'+(prSym?"":" hidden"))}`;}
let prNotes=true,prSym=true;
// Photos: the phone shrinks the picture to a JPEG (longest side 1200 px), uploads it to /api/photos and keeps
// only the name the server gives back in kitten.photo. The file lives in the server's data folder.
const thumb=k=>{const u=KTRecord.photoUrl(k);return u?`<img class="thumb" src="${u}" alt="" loading="lazy">`:""};
function photoCard(k){const u=KTRecord.photoUrl(k);
 return`<div class="card"><b>Photo</b>${u?`<img class="pic" src="${u}" alt="Photo of ${esc(k.name)}">`:`<p class="mu" style="margin:4px 0 0">${own()?"":"No photo yet."}<span class="ow">Add a picture to show on ${esc(k.name)}’s card and printed record.</span></p>`}
 <div class="row ow" style="margin-top:10px"><label class="btn ${u?"sec":""}" style="flex:1;margin:0;color:${u?"var(--ac)":"var(--act)"};font-size:16px">${u?"Change photo":"📷 Add photo"}<input type="file" accept="image/*" style="display:none" onchange="pickPhoto('${k.id}',this)"></label>${u?`<button class="x" id="ph${k.id}" onclick="delPhoto('${k.id}')">Remove</button>`:""}</div>
 <div id="phmsg" class="msg"></div></div>`}
async function shrink(file,max=1200){const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();const r=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement("canvas");
  c.width=Math.round(img.naturalWidth*r);c.height=Math.round(img.naturalHeight*r);c.getContext("2d").drawImage(img,0,0,c.width,c.height);
  return await new Promise((ok,fail)=>c.toBlob(b=>b?ok(b):fail(new Error("encode")),"image/jpeg",.85));}finally{URL.revokeObjectURL(url)}}
async function upPhoto(blob){const r=await fetch("/api/photos",{method:"POST",headers:{"Content-Type":"image/jpeg"},body:blob});if(!r.ok)throw new Error("upload "+r.status);return(await r.json()).id}
async function pickPhoto(id,inp){const f=inp.files[0],m=$("phmsg");if(!f)return;m.style.color="";m.textContent="Uploading…";let blob;
 try{blob=await shrink(f)}catch(e){m.style.color="var(--crt)";m.textContent="Couldn’t read that picture. Try a JPEG or PNG photo.";return}
 try{const pid=await upPhoto(blob),k=find(id);if(!k)return;k.photo=pid;save();render(1);}
 catch(e){m.style.color="var(--crt)";m.textContent="Couldn’t upload the photo. Check the connection to the server and try again.";}}
function delPhoto(id){if(!confirmTap($("ph"+id),"ph"+id))return;delete find(id).photo;save();render(1);}
// The downloaded backup file carries the photos too (as base64 under "photos"), so it restores on a new server.
async function photoData(){const out={};
 for(const id of new Set(S.kittens.flatMap(k=>KTAdopt.allPhotos(k)))){
  try{const r=await fetch(`/api/photos/${id}.jpg`);if(!r.ok)continue;const b=new Uint8Array(await r.arrayBuffer());let s="";for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));out[id]=btoa(s);}catch(e){}}
 return out}
async function restorePhotos(d){const ph=d.photos;delete d.photos;if(!ph||typeof ph!=="object")return 0;let bad=0;
 for(const[id,b64]of Object.entries(ph)){try{const s=atob(b64),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);
  const got=await upPhoto(new Blob([b],{type:"image/jpeg"}));if(got!==id)d.kittens.forEach(k=>{if(k.photo===id)k.photo=got;if(Array.isArray(k.photos))k.photos=k.photos.map(p=>p===id?got:p)});}catch(e){bad++}}
 return bad}
function addW(id){const k=find(id),g=parseFloat($("wt").value),t=new Date($("wd").value).getTime();
 if(!(g>0&&g<6000)){$("err").textContent="Enter a weight in grams.";return}if(isNaN(t)){$("err").textContent="Pick a valid date and time.";return}
 k.w.push({t,g});save();location.hash="#home";render();}
function delW(id,t){if(!confirmTap($("d"+t),t))return;
 const k=find(id);k.w=k.w.filter(x=>x.t!==t);save();render(1);}
function saveInfo(id){const k=find(id),n=$("ki-n").value.trim(),b=$("ki-b").value;
 if(!n){$("err-i").textContent="Name can’t be empty.";return}if(!b){$("err-i").textContent="Enter a birthdate.";return}
 k.name=n;k.dob=b;k.sex=$("ki-s").value;k.group=$("ki-g").value.trim();k.collar=$("ki-cl").value.trim();k.shelterIntake=$("ki-si").value;k.fosterStart=$("ki-fs").value;k.color=$("ki-c").value.trim();k.chip=$("ki-m").value.trim();k.notes=$("ki-o").value.trim();if($("ki-pub").checked)k.public=true;else delete k.public;save();render(1,["ki-"]);$("infobtn").textContent="Saved ✓";}
function hType(){const t=$("ht").value;$("hw-vac").style.display=t==="vac"?"":"none";$("hw-dew").style.display=t==="dew"?"":"none";$("hn-oth").style.display=t==="oth"?"block":"none"}
function addH(id){const t=$("ht").value,p=t==="oth"?$("hn-oth").value.trim():selVal("hn-"+t),d=$("hd").value;if(!p||!d)return;const n=t==="dew"?"Dewormer: "+p:p;
 const k=find(id);if(t!=="oth")KTAlerts.markDone(k.health,{n,d});(k.health=k.health||[]).push({id:KTHealth.newId(),d,n,t:t==="oth"?undefined:t,x:$("hx").value||undefined});save();render(1,["ht","hn-","hd","hx"]);}
// Age-based schedule (public/schedule.js): the next FVRCP, rabies and dewormer dose, with a one-tap "Given today".
const givenBtn=(k,x)=>` <button class="x lg" style="color:var(--ac)" onclick="givenS('${k.id}','${x.key}','${x.x}')">${x.key==="spay"?"Done today":"Given today"}</button>`;
function schedHTML(k){const p=KTSchedule.plan(k,S.set);if(!p.length)return"";
 return`<div class="mu" style="margin:4px 0 8px"><b>Next by age</b> <span style="font-size:12px">(schedule in Settings)</span>${p.map(x=>`<div>${esc(x.n)} · ${fD(x.x)} · ${dueTxt(x)}${x.days<=0?givenBtn(k,x):""}</div>`).join("")}</div>`}
async function givenS(id,key,due){if(tapping)return;tapping=true;try{await catchUp(3000)}finally{tapping=false}
 const k=find(id),x=k&&KTSchedule.plan(k,S.set).find(i=>i.key===key);
 if(!x||x.x!==due){note="The schedule changed on another phone, so nothing was added. Check the health records below.";render(1);window.scrollTo(0,0);return}
 note="";
 KTHealth.apply(k,[KTSchedule.record(k,x,nowLocal().slice(0,10))]);save();render(1);}
function doneH(id,hid){const r=find(id).health.find(x=>x.id===hid);if(r)delete r.x;save();render(1);}
function delH(id,hid){if(!confirmTap($("h"+hid),hid))return;
 const k=find(id);k.health=k.health.filter(x=>x.id!==hid);save();render(1);}
function arch(id,v){const k=find(id);k.archived=v;if(!v)delete k.at;save();location.hash=v?"#archived":"#home";render();}
