// Feeding & meds: the card on a kitten's page and the quick-tap page (#care).
// Feeding & meds (public/care.js): schedules on each kitten, one tap to log a feed or dose, and when the next is due.
const careSoon=()=>S.set.careSoon??15,cIcon=p=>p.kind==="feed"?"🍼":"💊",cDue=k=>KTCare.due(k,careSoon());
const when=t=>(isoD(t)===isoD(Date.now())?"":fmtD(t)+" ")+fmtT(t);
const cBadge=r=>`<span class="badge ${r.state==="overdue"?"CRITICAL":"WARNING"}">${cIcon(r.plan)} ${esc(KTCare.label(r.plan))} ${r.state==="overdue"?"overdue "+KTCare.dur(r.mins):"due in "+KTCare.dur(r.mins)}</span>`;
function stTxt(r){const d=KTCare.dur;
 return r.state==="overdue"?`<span class="badge CRITICAL">overdue ${d(r.mins)}</span>`:r.state==="soon"?`<span class="badge WARNING">due ${fmtT(r.next)} (in ${d(r.mins)})</span>`:
  r.state==="ok"?`next ${when(r.next)} (in ${d(r.mins)})`:r.state==="new"?"Tap when you give the first one":"Course finished"}
const medNames=()=>{const m={};S.kittens.forEach(k=>(k.plans||[]).forEach(p=>{if(p.kind==="med")m[p.n.toLowerCase()]=m[p.n.toLowerCase()]||p.n}));return Object.values(m).sort((a,b)=>a.localeCompare(b))};
function careCard(k){const st=KTCare.status(k,careSoon()),hist=KTCare.history(k,8),g=grpOf(k),mates=g?S.kittens.filter(x=>!x.archived&&x.id!==k.id&&grpOf(x).toLowerCase()===g.toLowerCase()).length:0;
 return`<div class="card"><b>Feeding &amp; meds</b>${st.length?`<div class="lg"><label>Time given <span class="mu">(leave as is for now)</span></label><input id="ct" type="datetime-local" value="${nowLocal()}" oninput="this.dataset.m=1"></div>`:`<p class="mu" style="margin:4px 0">${own()?"":"No schedules."}<span class="ow">Add a bottle-feeding or medication schedule to log each feed or dose with one tap and see when the next one is due.</span></p>`}
 ${st.map(r=>`<div style="border-top:1px solid var(--bd);margin-top:10px;padding-top:8px"><div class="row" style="align-items:flex-start"><div><b>${cIcon(r.plan)} ${esc(KTCare.label(r.plan))}</b> <span class="mu">every ${r.plan.every} h${r.plan.end?" · last day "+fD(r.plan.end):""}</span>
  <div class="mu" style="margin-top:2px">${r.last?"Last "+when(r.last.t)+" · ":""}${stTxt(r)}</div></div><button class="x ow" id="p${r.plan.id}" onclick="delPlan('${k.id}','${r.plan.id}')">✕</button></div>
  ${r.state!=="done"?`<button class="full lg${r.state==="overdue"||r.state==="soon"?"":" sec"}" style="margin-top:8px" onclick="tapK('${k.id}','${r.plan.id}')">${r.plan.kind==="feed"?"🍼 Fed":"💊 Given"}</button>`:""}</div>`).join("")}
 <details class="ow" style="margin-top:12px"${st.length?"":" open"}><summary style="color:var(--ac);cursor:pointer">+ Add a schedule</summary>
 <label>Type</label><select id="cp-k" onchange="cpKind()"><option value="feed">Bottle feeding</option><option value="med">Medication</option></select>
 <div id="cp-mn" style="display:none"><label>Medication</label><input id="cp-n" list="medl" placeholder="e.g. Clavamox" autocomplete="off"><datalist id="medl">${medNames().map(n=>`<option value="${esc(n)}">`).join("")}</datalist></div>
 <label id="cp-dl">Amount per feed (optional)</label><input id="cp-d" placeholder="e.g. 10 mL">
 <div class="row" style="gap:10px;align-items:flex-start"><div style="flex:1"><label>Every (hours)</label><input id="cp-e" type="number" inputmode="decimal" min="0.5" step="any" value="3" oninput="this.dataset.m=1"></div><div style="flex:1"><label>Last day (optional)</label><input id="cp-end" type="date"></div></div>
 ${mates?`<label style="display:flex;align-items:center;gap:10px;color:var(--tx);font-size:15px;margin:12px 0 0"><input type="checkbox" id="cp-all"> Also add to the other ${mates} kitten${mates>1?"s":""} in ${esc(g)}</label>`:""}
 <div id="err-c" class="msg" style="color:var(--crt)"></div><button class="full sec" onclick="addPlan('${k.id}')">Add schedule</button>
 <p class="mu" style="margin:8px 0 0">Follow your vet’s dosing instructions. Reminders show here, on the home screen and in Home Assistant once a feed or dose is overdue.</p></details>
 ${hist.length?`<div style="margin-top:12px"><b style="font-size:14px">Recent</b><table class="hist">${hist.map(e=>`<tr><td>${when(e.t)}</td><td>${e.kind==="feed"?"🍼":"💊"} ${esc(e.n)}${e.dose?` <span class="mu">${esc(e.dose)}</span>`:""}</td><td><button class="x lg" id="c${e.id}" onclick="delC('${k.id}','${e.id}')">✕</button></td></tr>`).join("")}</table></div>`:""}</div>`}
function cpKind(){const m=$("cp-k").value==="med";$("cp-mn").style.display=m?"block":"none";$("cp-dl").textContent=m?"Dose (optional)":"Amount per feed (optional)";$("cp-d").placeholder=m?"e.g. 0.5 mL":"e.g. 10 mL";const e=$("cp-e");if(!e.dataset.m)e.value=m?12:3}
function addPlan(id){const k=find(id),kind=$("cp-k").value,n=kind==="med"?$("cp-n").value:"",d=$("cp-d").value,ev=$("cp-e").value,end=$("cp-end").value;
 if(kind==="med"&&!n.trim()){$("err-c").textContent="Enter the medication name.";return}
 if(!KTCare.plan(kind,n,ev,d,end)){$("err-c").textContent="Enter how many hours apart (for example 3 or 12).";return}
 const g=grpOf(k).toLowerCase(),ks=$("cp-all")&&$("cp-all").checked?S.kittens.filter(x=>!x.archived&&grpOf(x).toLowerCase()===g):[k];
 ks.forEach(x=>(x.plans=x.plans||[]).push(KTCare.plan(kind,n,ev,d,end)));save();render(1,["cp-"]);}
// Before logging a feed or dose, check that nobody logged it on another phone since this screen was drawn. If somebody
// did, show that instead of logging a second one; tapping again logs it anyway. With no signal (3 s) the tap is logged.
let shown={},note="",tapping=false;
const lastSeen=()=>{const m={};S.kittens.forEach(k=>(k.plans||[]).forEach(p=>{const l=KTCare.lastFor(k,p);m[k.id+p.id]=l?l.t:0}));return m};
async function okToLog(pairs){if(tapping)return false;tapping=true;
 try{for(let i=0;i<20&&pushing;i++)await new Promise(r=>setTimeout(r,50));
  await catchUp(3000);
  const dup=pairs.map(([id,pid])=>{const k=find(id),p=k&&(k.plans||[]).find(x=>x.id===pid),l=p&&KTCare.lastFor(k,p);return l&&l.t>(shown[id+pid]||0)?`${k.name}: ${KTCare.label(p)} at ${fmtT(l.t)}`:""}).filter(Boolean);
  if(!dup.length)return true;
  note=`Already logged on another phone: ${dup.join(", ")}. Nothing was added. Tap again only if you gave another one.`;undo=null;render(1);window.scrollTo(0,0);return false}finally{tapping=false}}
async function tapK(id,pid){const c0=$("ct"),at=c0&&c0.dataset.m?c0.value:"";if(!await okToLog([[id,pid]]))return;
 const k=find(id),p=k&&(k.plans||[]).find(x=>x.id===pid),c={value:at,dataset:{m:at}};if(!p)return;let t=c&&c.dataset.m?new Date(c.value).getTime():Date.now();if(isNaN(t))t=Date.now();
 KTCare.log(k,p,t);note="";save();render(1,["ct"]);}
function delPlan(id,pid){if(!confirmTap($("p"+pid),"p"+pid))return;KTCare.removePlan(find(id),pid);save();render(1);}
function delC(id,eid){if(!confirmTap($("c"+eid),"c"+eid))return;KTCare.removeEntry(find(id),eid);save();render(1);}
// The quick-tap page (#care): every kitten with a schedule, one button per feed or medication, and "Fed all" per litter.
let undo=null;
const feedPlan=k=>(k.plans||[]).find(p=>p.kind==="feed"&&!KTCare.ended(p));
function carePage(){const act=S.kittens.filter(k=>!k.archived&&(k.plans||[]).some(p=>!KTCare.ended(p)));
 let h=`<a class="back" href="#home">← All kittens</a><h1>Feeding &amp; meds</h1>${undo?`<div class="card OK row" style="font-weight:600"><span>✓ Logged ${esc(undo.txt)} at ${fmtT(undo.t)}</span><button class="sec" onclick="undoC()">Undo</button></div>`:""}`;
 if(!act.length)return h+'<div class="card mu">No schedules yet. Open a kitten and add a bottle-feeding or medication schedule under “Feeding &amp; meds”.</div>';
 const bb=byGroup(act),named=bb.some(b=>b.name);
 bb.forEach(b=>{const n=b.ks.filter(feedPlan).length;
  if(named||n>1)h+=`<div class="row" style="margin:16px 0 8px"><h2 style="margin:0">${b.name?"🐾 "+esc(b.name):"No litter"}</h2>${n>1?`<button class="lg" onclick="feedAll('${encQ(b.name)}')">🍼 Fed all ${n}</button>`:""}</div>`;
  h+='<div class="cards">'+b.ks.map(k=>`<div class="card"><a href="#k-${k.id}" style="color:inherit;text-decoration:none"><b style="font-size:17px">${nm(k)}</b></a>${KTCare.status(k,careSoon()).filter(r=>r.state!=="done").map(r=>{const hot=r.state==="overdue"||r.state==="soon";
   return`<div class="row" style="margin-top:10px"><div><b>${cIcon(r.plan)} ${esc(KTCare.label(r.plan))}</b><div class="mu">${r.last?"Last "+when(r.last.t)+" · ":""}${stTxt(r)}</div></div><button class="lg ${hot?"":"sec"}" style="flex:none" onclick="tapC('${k.id}','${r.plan.id}')">${r.plan.kind==="feed"?"Fed":"Given"}</button></div>`}).join("")}</div>`).join("")+'</div>'});
 return h+'<p class="mu">Each tap logs the time now. To log an earlier time, change a schedule or delete an entry, open the kitten.</p>';}
async function tapC(id,pid){if(!await okToLog([[id,pid]]))return;const k=find(id),p=((k&&k.plans)||[]).find(x=>x.id===pid);if(!p)return;const e=KTCare.log(k,p);
 note="";undo={t:e.t,txt:`${k.name}: ${KTCare.label(p)}`,items:[[id,e.id]]};save();render(1);}
async function feedAll(enc){const g=decodeURIComponent(enc).toLowerCase(),mates=()=>S.kittens.filter(k=>!k.archived&&grpOf(k).toLowerCase()===g);
 if(!await okToLog(mates().filter(feedPlan).map(k=>[k.id,feedPlan(k).id])))return;const t=Date.now(),items=[];note="";
 mates().forEach(k=>{const p=feedPlan(k);if(p)items.push([k.id,KTCare.log(k,p,t).id])});
 undo={t,txt:`feed for ${items.length} kittens`,items};save();render(1);}
function undoC(){if(!undo)return;undo.items.forEach(([id,eid])=>{const k=find(id);if(k)KTCare.removeEntry(k,eid)});undo=null;save();render(1);}
