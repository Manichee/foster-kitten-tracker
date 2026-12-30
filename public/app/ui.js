// Shared pieces: formatting, form fields, litters, and reading the health-record form rows.
// A litter name inside an onclick='…' string: encodeURIComponent alone leaves apostrophes in.
const encQ=s=>encodeURIComponent(s).replace(/'/g,"%27");
const $=id=>document.getElementById(id),esc=KTUtil.esc;
const fmtD=t=>new Date(t).toLocaleDateString([],{month:"short",day:"numeric"});
const fmtT=t=>new Date(t).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
const day0=KTAlerts.day0,analyze=k=>KTAlerts.analyze(k.w,S.set),info=k=>KTAlerts.info(k.w,S.set);
const badge=(s,t)=>`<span class="badge ${s||"NONE"}">${t||s||"NO DATA"}</span>`;
const age=d=>KTAge.short(d);
// sym = the kitten's symptom rows (KTSymptoms.rows): each gets a line of dots under the chart, at the times it was logged.
function chart(a,dob,sym=[]){if(a.length<2)return'<p class="mu">Add 2+ weights to see a chart.</p>';
 const W=520,H=170,p=28,PL=44,ts=a.map(x=>x.t),t0=Math.min(...ts),t1=Math.max(...ts,...sym.flatMap(r=>r.ts)),e0=expW(dob,t0),e1=expW(dob,t1),gs=[...a.map(x=>x.g),...(e0?[e0,e1]:[])],g0=Math.min(...gs)*.95,g1=Math.max(...gs)*1.03;
 const X=t=>PL+(t-t0)/(t1-t0||1)*(W-PL-8),Y=g=>H-p+4-(g-g0)/(g1-g0||1)*(H-p-8);
 const pts=a.map(x=>X(x.t)+","+Y(x.g)).join(" ");
 const dots=a.map(x=>`<circle cx="${X(x.t)}" cy="${Y(x.g)}" r="3.5" fill="${x.st==="CRITICAL"?"#d33":x.st==="WARNING"||x.st==="CHECK"?"#e0a100":"var(--ac)"}"/>`).join("");
 const RH=20,HH=H+(sym.length?sym.length*RH+4:0),sd=[...new Set(sym.flatMap(r=>r.ts.map(t=>X(t).toFixed(1))))];
 const srows=sd.map(x=>`<line x1="${x}" x2="${x}" y1="6" y2="${H-p+4}" stroke="#9467bd" stroke-width="1" stroke-dasharray="2 4" opacity=".6"/>`).join("")+sym.map((r,i)=>{const y=H+i*RH+12;
  return`<g class="symrow"><title>${esc(r.n)}</title><line x1="${PL}" x2="${W-8}" y1="${y}" y2="${y}" stroke="var(--bd)"/><text x="2" y="${y+4}" font-size="12">${r.icon}</text>${r.ts.map(t=>`<circle cx="${X(t).toFixed(1)}" cy="${y}" r="4" fill="#9467bd"/>`).join("")}</g>`}).join("");
 return`<svg viewBox="0 0 ${W} ${HH}">${srows}${e0?`<line x1="${X(t0)}" y1="${Y(e0)}" x2="${X(t1)}" y2="${Y(e1)}" stroke="var(--mu)" stroke-width="1.5" stroke-dasharray="5 4"/>`:""}<polyline points="${pts}" fill="none" stroke="var(--ac)" stroke-width="2"/>${dots}
 <text x="${PL}" y="${H-6}" font-size="11" fill="var(--mu)">${fmtD(t0)}</text><text x="${W-8}" y="${H-6}" font-size="11" text-anchor="end" fill="var(--mu)">${fmtD(t1)}</text>
 <text x="2" y="14" font-size="11" fill="var(--mu)">${Math.round(g1)}g</text><text x="2" y="${H-p+2}" font-size="11" fill="var(--mu)">${Math.round(g0)}g</text></svg>${sym.length?`<div class="mu" style="margin-top:4px">${sym.map(r=>r.icon+" "+esc(r.n)).join(" · ")}: each dot is one time it was logged.</div>`:""}`;}
// Expected weight (rule of thumb from Settings) and how this kitten compares, for the Trend card.
const expW=(dob,t)=>KTAlerts.expected(dob,t,S.set);
function expTxt(k,last){if(!last)return"";const e=expW(k.dob,last.t);if(!e)return"";const pc=Math.round(last.g/e*100);
 return`<div class="mu" style="margin:2px 0 6px">┅ Expected for age: ~${e} g · ${esc(k.name)} is at <b style="color:${pc<85?"var(--crt)":"inherit"}">${pc}%</b>${pc<85?" (below expected)":""}</div>`}
const sexL=k=>k.sex==='F'?'♀ Female':k.sex==='M'?'♂ Male':'';
const sexOpts=v=>[['','Unknown'],['F','Female'],['M','Male']].map(o=>`<option value="${o[0]}"${o[0]===(v||'')?' selected':''}>${o[1]}</option>`).join('');
const {ymd:isoD,addDays,lbOz,OZ}=KTUtil;
const fD=d=>new Date(d+"T00:00:00").toLocaleDateString([],{month:"short",day:"numeric",year:"numeric"});
const hDue=k=>KTAlerts.kDue(k,S.set);
const dueTxt=x=>x.days<0?`overdue ${-x.days}d`:x.days===0?"due today":`due in ${x.days}d`;
const {LISTS}=KTHealth;
const fleaIv=()=>S.set.fleaDays??30;
function selHTML(kind,id,cur,cls){const opts=[...LISTS[kind],...KTHealth.customNames(S.kittens,kind)].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:"base"})),c=(cur||"").trim(),inList=opts.some(o=>o.toLowerCase()===c.toLowerCase()),other=c&&!inList;
 return`<span class="sel ${cls||""}" id="${id}"><select onchange="selOther('${id}')"><option value="">Choose…</option>${opts.map(o=>`<option${o.toLowerCase()===c.toLowerCase()?" selected":""}>${esc(o)}</option>`).join("")}<option value="__o"${other?" selected":""}>Other…</option></select><input style="margin-top:6px;display:${other?"block":"none"}" placeholder="Type name" value="${other?esc(c):""}"></span>`}
function selOther(id){const w=document.getElementById(id);w.querySelector("input").style.display=w.querySelector("select").value==="__o"?"block":"none"}
function selVal(w){if(typeof w==="string")w=document.getElementById(w);const v=w.querySelector("select").value;return v==="__o"?w.querySelector("input").value.trim():v}
const lastProd=()=>KTHealth.lastFleaProduct(S.kittens);
// Shared form pieces: a "Date given / Next due" pair, the flea/tick fields, a kitten checkbox, a litter heading with all/none.
const datePair=(l1,a1,l2,a2)=>`<div class="row" style="gap:10px;align-items:flex-start"><div style="flex:1"><label style="margin-top:6px">${l1}</label><input type="date" ${a1}></div><div style="flex:1"><label style="margin-top:6px">${l2}</label><input type="date" ${a2}></div></div>`;
const fleaFields=note=>`<div style="border-top:1px solid var(--bd);margin-top:14px;padding-top:2px"><label>Flea / tick prevention (product)</label>${selHTML("flea","fln")}
 ${datePair("Date applied",'id="fld" oninput="this.dataset.m=1" onchange="flAuto()"',"Next due",'id="flx" oninput="this.dataset.m=1"')}
 <p class="mu" style="margin:6px 0 0">Next due fills in from the repeat interval in Settings. ${note}</p></div>`;
const kBox=(cls,k,sub,on)=>`<label style="display:flex;align-items:center;gap:10px;color:var(--tx);font-size:15px;margin:10px 0"><input type="checkbox" class="${cls}" value="${k.id}" data-g="${esc(grpOf(k))}"${on?" checked":""}${on?"":' style="width:auto"'}> <span><b>${nm(k)}</b>${sub?`<br><span class="mu">${sub}</span>`:""}</span></label>`;
const grpHead=(name,cls)=>{const e=encQ(name);return`<div class="row" style="margin-top:12px"><b>🐾 ${name?esc(name):"No litter"}</b><span><button type="button" class="x" style="color:var(--ac)" onclick="pickGrp('${cls}','${e}',1)">all</button><button type="button" class="x" style="color:var(--ac)" onclick="pickGrp('${cls}','${e}',0)">none</button></span></div>`};
function pickGrp(cls,enc,on){const g=decodeURIComponent(enc).toLowerCase();document.querySelectorAll("."+cls).forEach(c=>{if((c.dataset.g||"").toLowerCase()===g)c.checked=!!on})}
const picked=cls=>[...document.querySelectorAll("."+cls)].filter(c=>c.checked).map(c=>c.value);
// Vaccine, dewormer and flea/tick records from the form's rows, as {recs} or {err: what to fix}. The Add page fills
// in dates by itself (from the shelter intake date), so a date alone is not a record: a row counts once a product is
// chosen. A date typed by hand without a product, or a product without a date, is pointed out instead of guessed.
function formRecs(){const H=KTHealth,recs=[];let err="";
 const row=(what,sel,date,next,make)=>{const n=selVal(sel),d=date.value,chosen=sel.querySelector("select").value!=="";
  if(n&&d)recs.push(make(d,n,next.value));
  else if(n)err=err||`Enter the date for ${n}.`;
  else if(chosen||(d&&date.dataset.m))err=err||`Choose which ${what} was given${d?" on "+fD(d):""}, or clear its date.`};
 document.querySelectorAll(".vrow").forEach(r=>row("vaccine",r.querySelector(".vr-n"),r.querySelector(".vr-d"),r.querySelector(".vr-x"),H.vac));
 document.querySelectorAll(".drow").forEach(r=>row("dewormer",r.querySelector(".dr-n"),r.querySelector(".dr-d"),r.querySelector(".dr-x"),H.dew));
 row("flea/tick product",$("fln"),$("fld"),$("flx"),H.flea);
 return{recs,err}}

const wtTxt=g=>`${g} g (${lbOz(g)})`;
const nm=k=>esc(k.name)+((k.collar||"").trim()?` <span class="mu" style="font-weight:500;font-size:.8em">(${esc(k.collar.trim())})</span>`:"");
const COLLARS=["Black","Blue","Brown","Green","Orange","Pink","Purple","Red","Teal","White","Yellow"];
const collarList=()=>{const m={};[...COLLARS,...S.kittens.map(k=>(k.collar||"").trim()).filter(Boolean)].forEach(c=>{m[c.toLowerCase()]=m[c.toLowerCase()]||c});return Object.values(m).sort((a,b)=>a.localeCompare(b))};
const collarInput=(id,v)=>`<label>Collar color (optional)</label><input id="${id}" list="collarl" value="${esc(v||"")}" placeholder="e.g. Red" autocomplete="off"><datalist id="collarl">${collarList().map(c=>`<option value="${esc(c)}">`).join("")}</datalist>`;
// Time in my care: "12 days", or "2 mo 3 d" from a month on.
function careTxt(from){const a=from&&KTAge.split(from,Date.now());if(!a)return"";
 return a.months?a.months+" mo"+(a.rest?" "+a.rest+" d":""):a.days+" day"+(a.days===1?"":"s")}
const grpOf=k=>(k.group||"").trim();
function groupNames(){const m={};S.kittens.forEach(k=>{const g=grpOf(k);if(g&&!m[g.toLowerCase()])m[g.toLowerCase()]=g});return Object.values(m).sort((a,b)=>a.localeCompare(b))}
function byGroup(ks){const m={},o=[];ks.forEach(k=>{const g=grpOf(k),key=g.toLowerCase();if(!m[key]){m[key]={name:g,ks:[]};o.push(m[key])}m[key].ks.push(k)});
 o.forEach(b=>b.ks.sort((a,b)=>a.dob.localeCompare(b.dob)||a.name.localeCompare(b.name)));
 return o.sort((a,b)=>(a.name===""?1:0)-(b.name===""?1:0)||a.name.localeCompare(b.name))}
const grpInput=(id,v,ev)=>`<label>Litter / group (optional)</label><input id="${id}" list="grpl" value="${esc(v||"")}" placeholder="e.g. Reindeer litter" autocomplete="off"${ev?` oninput="${ev}"`:""}><datalist id="grpl">${groupNames().map(g=>`<option value="${esc(g)}">`).join("")}</datalist>`;
const find=id=>S.kittens.find(k=>k.id===id);
// With me (alerts and quick-entry pages) or back at the shelter (kitten.at="shelter": still listed and public, alerts off).
const inCare=KTUtil.inCare,away=KTUtil.atShelter;
function nowLocal(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)}
// A ✕ button deletes on the second tap within 3 seconds; the first tap turns it into "Delete?".
const armed={};
function confirmTap(b,key){if(armed[key])return true;armed[key]=1;b.textContent="Delete?";b.style.color="var(--crt)";setTimeout(()=>{armed[key]=0;if(b.isConnected){b.textContent="✕";b.style.color=""}},3000);return false}
