// Pages that log for several kittens at once: flea/tick (#flea) and Update several kittens (#batch).
function fleaCard(k){const fl=(k.health||[]).filter(x=>x.f).sort((a,b)=>b.d.localeCompare(a.d)),last=fl[0],today=nowLocal().slice(0,10);
 return`<div class="card"><b>Flea / tick prevention</b>${last?`<div class="mu" style="margin-top:4px">Last applied ${fD(last.d)}${last.x?` · next due ${fD(last.x)}`:""}</div>`:""}
 <div class="lg"><label>Product</label>${selHTML("flea","fp",last?last.n:lastProd())}<label>Date applied</label><input id="fd" type="date" value="${today}" onchange="fleaAuto()">
 <label>Next due</label><input id="fx" type="date" value="${addDays(today,fleaIv())}"><button class="full sec" onclick="addFlea('${k.id}')">Log application</button>
 <p class="mu" style="margin:8px 0 0">Check the product label for minimum age and weight, and ask your vet if unsure.</p></div>
 <table class="hist">${fl.map(x=>`<tr><td>${fD(x.d)}</td><td><b>${esc(x.n||"—")}</b>${x.x?`<div class="mu">Next due ${fD(x.x)} <button class="x lg" style="color:var(--ac)" onclick="doneH('${k.id}','${x.id}')">Mark done</button></div>`:""}</td><td><button class="x lg" id="h${x.id}" onclick="delH('${k.id}','${x.id}')">✕</button></td></tr>`).join("")}</table></div>`;}
function fleaPage(){const act=S.kittens.filter(inCare),today=nowLocal().slice(0,10);
 let h=`<a class="back" href="#home">← All kittens</a><h1>Flea / tick prevention</h1><div class="card"><label>Product</label>${selHTML("flea","fp",lastProd())}
 <label>Date applied</label><input id="fd" type="date" value="${today}" onchange="fleaAuto()"><label>Next due</label><input id="fx" type="date" value="${addDays(today,fleaIv())}"><label>Applied to</label>`;
 const fb=byGroup(act),fnamed=fb.some(b=>b.name);
 fb.forEach(b=>{if(fnamed)h+=grpHead(b.name,"fk");b.ks.forEach(k=>{h+=fleaRow(k)})});
 return h+`<div id="err" class="msg" style="color:var(--crt)"></div><button class="full" onclick="fleaAll()">Log for selected kittens</button><p class="mu">Check the product label for minimum age and weight, and ask your vet if unsure. Each kitten gets a reminder on the next due date.</p></div>`;}
const drow=()=>`<div class="drow" style="border-top:1px solid var(--bd);margin-top:10px;padding-top:2px"><label>Dewormer</label>${selHTML("dew","ds"+Math.random().toString(36).slice(2,7),"","dr-n")}${datePair("Date given",`class="dr-d" oninput="this.dataset.m=1" value="${startDate()}"`,"Next due",'class="dr-x"')}</div>`;
function addDRow(){$("drows").insertAdjacentHTML("beforeend",drow())}
function batchPage(){const act=S.kittens.filter(k=>!k.archived||away(k)),bb=byGroup(act),named=bb.some(b=>b.name);
 let h='<a class="back" href="#home">← All kittens</a><h1>Update several kittens</h1><p class="mu">Pick the kittens, then fill in only what you want to add. Blank fields are left alone. Records already logged with the same name and date are skipped. A new record also marks a matching earlier “next due” as done (for example FVRCP #2 clears the due date on FVRCP #1, and Pyrantel clears a pending Pyrantel dose).</p><div class="card"><b>Which kittens?</b>';
 bb.forEach(b=>{if(named)h+=grpHead(b.name,"bk");b.ks.forEach(k=>{h+=kBox("bk",k,away(k)?"At the shelter":"")})});
 h+=`</div><div class="card"><b>Intake dates (optional)</b><label>Date taken in at the shelter</label><input id="bsi" type="date"><label>Date came to me (foster start)</label><input id="bfs" type="date"></div>
 <div class="card"><b>Status (optional)</b><p class="mu" style="margin:4px 0 0">Set the same status for every kitten you picked, for example a whole litter going back to the shelter.</p>
 <label>Where the kittens are</label><select id="bw"><option value="">Leave as is</option><option value="home">With me</option><option value="shelter">At the shelter (archived, alerts off)</option></select>
 <label>Adoption status</label><select id="bas" onchange="bAdDate()"><option value="">Leave as is</option>${adoptOpts()}</select>
 <div id="badw" style="display:none"><label id="badl"></label><input id="bad" type="date"><p class="mu" style="margin:4px 0 0">Saving moves these kittens to Archived and stops their alerts. Those with “Show publicly” ticked move to the public page of adopted and transferred kittens.</p></div></div>
 <div class="card"><b>Health records</b><div id="vrows">${vrow()}</div><button type="button" class="full sec" onclick="addVRow()">+ Add another vaccine</button>
 <div id="drows" style="margin-top:14px">${drow()}</div><button type="button" class="full sec" onclick="addDRow()">+ Add another dewormer</button>
 ${fleaFields("Check labels for age and weight limits.")}</div>
 <div id="err" class="msg" style="color:var(--crt)"></div><button class="full" onclick="applyBatch()">Apply to selected kittens</button>`;return h;}
function bAdDate(){leftField("bas","badw","badl","bad")}
function applyBatch(){const ids=picked("bk"),si=$("bsi").value,fs=$("bfs").value,bw=$("bw").value,bs=$("bas").value,bd=$("bad").value;
 if(!ids.length){$("err").textContent="Select at least one kitten.";return}
 if(si&&fs&&fs<si){$("err").textContent="“Came to me” can’t be before the shelter intake date.";return}
 const {recs,err}=formRecs();if(err){$("err").textContent=err;return}
 if(KTAdopt.LEFT[bs]&&!bd){$("err").textContent=`Enter the ${KTAdopt.LEFT[bs].label.toLowerCase()}.`;return}
 if(!si&&!fs&&!recs.length&&!bw&&!bs){$("err").textContent="Nothing to apply: choose a status, or enter an intake date or at least one record with a date.";return}
 let added=0,skipped=0,cleared=0,moved=0;
 ids.forEach(id=>{const k=find(id),was=k.archived;if(si)k.shelterIntake=si;if(fs)k.fosterStart=fs;
  if(bs)KTAdopt.setStatus(k,bs,bd);if(bw){KTAdopt.setWhere(k,bw==="shelter"?bw:"");if(bw==="shelter")k.archived=true}if(k.archived&&!was)moved++;
  const c=KTHealth.apply(k,recs);added+=c.added;skipped+=c.skipped;cleared+=c.cleared});
 save();flash=`Updated ${ids.length} kitten${ids.length>1?"s":""}: ${added} record${added===1?"":"s"} added${cleared?`, ${cleared} due reminder${cleared>1?"s":""} marked done`:""}${skipped?`, ${skipped} duplicate${skipped>1?"s":""} skipped`:""}${si?`, shelter intake ${fD(si)}`:""}${bw?`, now ${bw==="shelter"?"at the shelter (alerts off)":"with you"}`:""}${bs?`, marked ${KTAdopt.STATUS[bs].toLowerCase()}`:""}${moved?", moved to Archived":""}.`;location.hash="#home";render();}
function fleaRow(k){const l=info(k).last,fl=(k.health||[]).filter(x=>x.f).sort((a,b)=>b.d.localeCompare(a.d))[0];
  return kBox("fk",k,`${KTAge.tiny(k.dob)} · ${l?l.g+" g ("+(l.g/OZ/16).toFixed(1)+" lb)":"no weight yet"}${fl?" · last "+fD(fl.d):""}`,1)}
function fleaAuto(){const d=$("fd").value;if(d)$("fx").value=addDays(d,fleaIv())}
function addFlea(id){const d=$("fd").value;if(!d)return;KTHealth.addFlea(find(id),selVal("fp"),d,$("fx").value);save();render(1,["fp","fd","fx"]);}
function fleaAll(){const ids=picked("fk"),d=$("fd").value;
 if(!d){$("err").textContent="Pick the date applied.";return}if(!ids.length){$("err").textContent="Select at least one kitten.";return}
 ids.forEach(i=>KTHealth.addFlea(find(i),selVal("fp"),d,$("fx").value));save();location.hash="#home";render();}
const vrow=()=>`<div class="vrow" style="border-top:1px solid var(--bd);margin-top:10px;padding-top:2px"><label>Vaccine</label>${selHTML("vac","vs"+Math.random().toString(36).slice(2,7),"","vr-n")}${datePair("Date given",`class="vr-d" oninput="this.dataset.m=1" value="${startDate()}"`,"Next due",'class="vr-x"')}</div>`;
const startDate=()=>location.hash==="#add"&&(document.getElementById("sid")||{}).value||"";   // new rows on the Add page start at the shelter intake date
function addVRow(){$("vrows").insertAdjacentHTML("beforeend",vrow())}
function sidSync(){const d=$("sid").value,f=$("fdt");if(!f.dataset.m)f.value=d?d+"T12:00":nowLocal();
 document.querySelectorAll(".vr-d,.dr-d,#fld").forEach(x=>{if(!x.dataset.m)x.value=d});flAuto()}
function flAuto(){if($("flx").dataset.m)return;const d=$("fld").value;$("flx").value=d?addDays(d,fleaIv()):""}
