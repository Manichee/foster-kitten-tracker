// Home and Archived pages, drawing the current page, and starting the app. Loads last.
function home(){const act=S.kittens.filter(inCare),sh=S.kittens.filter(k=>!k.archived&&!inCare(k)),inf=act.map(info);
 const hn=act.reduce((n,k)=>n+hDue(k).length,0),cn=act.reduce((n,k)=>n+cDue(k).length,0);const c=s=>inf.filter(i=>i.ls&&i.ls.st===s).length,due=inf.filter(i=>i.isDue||i.due===null).length;
 let h=(flash?`<div class="card OK" style="font-weight:600">✓ ${esc(flash)}</div>`:"")+`<h1>🐱 Foster Kittens</h1><div class="mu">${new Date().toLocaleDateString([],{weekday:"long",month:"long",day:"numeric"})}</div>
 <div class="card row"><div>${badge("CRITICAL","Critical "+c("CRITICAL"))} ${badge("WARNING","Warning "+(c("WARNING")+c("CHECK")))}</div><div class="mu" style="text-align:right">${due?due+" need weighing":"All weighed ✓"}${hn?`<br>💉 ${hn} health due`:""}${cn?`<br><a href="#care" style="color:inherit">⏰ ${cn} feed/med due</a>`:""}</div></div>`;
 if(!act.length)h+=S.kittens.length||reached?`<p class="mu">${S.kittens.some(away)?"No kittens with you right now.":"No active kittens."}<span class="ow"> Tap “Add” to start.</span></p>`:'<p class="mu">Can’t reach the server, and no copy of your kittens is saved on this device yet. They will show here once it connects.</p>';
 const card=(k,i)=>{const f=inf[i],l=f.last,hd=hDue(k),cd=cDue(k);
  return `<a class="card" href="#k-${k.id}"><div class="row"><div class="who">${thumb(k)}<div><b style="font-size:18px">${nm(k)}</b><div class="mu">${age(k.dob)}${sexL(k)?" · "+sexL(k):""}${KTAdopt.status(k)?" · "+KTAdopt.STATUS[KTAdopt.status(k)]:""}</div></div></div>${f.ls?badge(f.ls.st):badge()}</div>
  <div class="row wr" style="margin-top:6px"><div class="big" style="white-space:nowrap">${l?`${l.g} g <span style="font-size:15px;font-weight:500;color:var(--mu)">(${lbOz(l.g)})</span>`:"—"}</div><div class="mu" style="margin-left:auto">${l?(f.today?"Weighed today ✓":f.due+" day"+(f.due>1?"s":"")+" ago"+(f.isDue?" · DUE":"")):"Tap to add first weight"}</div></div>
  ${f.ls&&f.ls.st!=="OK"?`<div class="msg">${esc(f.ls.msg)}</div>`:f.ls?`<div class="msg mu">${esc(f.ls.msg)}</div>`:""}
  ${hd.length?`<div class="msg"><span class="badge ${hd[0].days<0?"CRITICAL":"WARNING"}">💉 ${esc(hd[0].n)} ${dueTxt(hd[0])}</span>${hd.length>1?` +${hd.length-1} more`:""}</div>`:""}
  ${cd.length?`<div class="msg">${cBadge(cd[0])}${cd.length>1?` +${cd.length-1} more`:""}</div>`:""}${symBadge(k)}</a>`};
 const bk=byGroup(act),named=bk.some(b=>b.name);
 bk.forEach(b=>{if(named)h+=`<h2>${b.name?"🐾 "+esc(b.name):"No litter assigned"} <span class="mu">· ${b.ks.length} kitten${b.ks.length>1?"s":""}${(()=>{const st=b.ks.map(k=>k.fosterStart).filter(Boolean).sort()[0],c=b.name?careTxt(st):"";return c?" · "+c+" in my care":""})()}</span></h2>`;h+='<div class="cards">'+b.ks.map(k=>card(k,act.indexOf(k))).join("")+'</div>'});
 if(act.length)h+='<a class="btn lg" href="#weigh" style="display:block;margin-top:12px">⚖️ Weigh everyone</a><a class="btn sec" href="#care" style="display:block;margin-top:12px">🍼 Feeding &amp; meds</a><a class="btn sec lg" href="#flea" style="display:block;margin-top:10px">🛡 Flea / tick prevention</a>';
 if(act.length||S.kittens.some(away))h+='<a class="btn sec ow" href="#batch" style="display:block;margin-top:10px">📋 Update several kittens (status, intake, vaccines, dewormer…)</a>';
 if(sh.length)h+=`<h2>🏠 At the shelter <span class="mu">· ${sh.length} kitten${sh.length>1?"s":""} · alerts off</span></h2><div class="cards" id="atshelter">`+byGroup(sh).flatMap(b=>b.ks).map(k=>{const l=info(k).last;
  return`<a class="card" href="#k-${k.id}"><div class="row"><div class="who">${thumb(k)}<div><b style="font-size:18px">${nm(k)}</b><div class="mu">${age(k.dob)}${sexL(k)?" · "+sexL(k):""}${KTAdopt.status(k)?" · "+KTAdopt.STATUS[KTAdopt.status(k)]:""}</div></div></div>${badge("NONE","At the shelter")}</div>
  <div class="mu" style="margin-top:6px">${l?`Last weighed ${fmtD(l.t)}: ${wtTxt(l.g)}`:"No weight yet"}</div></a>`}).join("")+"</div>";
 return h;}
function archived(){const ks=S.kittens.filter(k=>k.archived),sh=ks.filter(away),rest=ks.filter(k=>!away(k));let h="<h1>Archived</h1><p class='mu'>Kittens no longer with you. Their history is kept.</p>";
 h+=totalsCard();if(!ks.length)h+='<p class="mu">None yet.</p>';
 const row=k=>{const l=info(k).last;return`<a class="card row" href="#k-${k.id}"><div><b>${nm(k)}</b><div class="mu">Born ${k.dob}${grpOf(k)?" · 🐾 "+esc(grpOf(k)):""}${away(k)&&KTAdopt.status(k)?" · "+KTAdopt.STATUS[KTAdopt.status(k)]:""}${KTAdopt.leftDate(k)?` · ${KTAdopt.STATUS[KTAdopt.status(k)]} ${fD(KTAdopt.leftDate(k))}`:""}${KTAdopt.isPublic(k)?" · On the public page":""}</div></div><div style="text-align:right">${l?`${l.g} g<div class="mu">(${lbOz(l.g)})</div>`:"—"}</div></a>`};
 // Back at the shelter and still looking for a home: listed first, because their status will change again.
 if(sh.length)h+=`<h2>🏠 At the shelter <span class="mu">· ${sh.length} kitten${sh.length>1?"s":""}</span></h2><div id="atshelter">${sh.map(row).join("")}</div><a class="btn sec ow" href="#batch" style="display:block;margin-top:10px">📋 Update several kittens</a>`;
 if(rest.length)h+=(sh.length?"<h2>Other archived kittens</h2>":"")+rest.map(row).join("");return h;}
let flash="";
// What's typed on the page but not saved yet, so redrawing the same page (after a tap, or when another phone saves)
// doesn't lose it. A field is known by its id, or by the id of the element around it. done = id prefixes to leave out.
const fieldKey=e=>{if(e.id)return e.id;const w=e.closest("[id]");return w&&w.id!=="app"?w.id+":"+e.tagName:""};
const fields=()=>[...$("app").querySelectorAll("input,select,textarea")].filter(e=>e.type!=="file"&&fieldKey(e));
function drafts(done){const def=e=>e.tagName==="SELECT"?([...e.options].find(o=>o.defaultSelected)||e.options[0]||{}).value:e.defaultValue;
 return fields().filter(e=>!done.some(p=>fieldKey(e).startsWith(p))&&(e.type==="checkbox"?e.checked!==e.defaultChecked:e.value!==def(e)))
  .map(e=>({key:fieldKey(e),val:e.value,on:e.checked,m:e.dataset.m}))}
function putBack(ds){if(!ds.length)return;const by={};fields().forEach(e=>by[fieldKey(e)]=e);
 ds.forEach(d=>{const e=by[d.key];if(!e)return;if(e.type==="checkbox")e.checked=d.on;else e.value=d.val;if(d.m)e.dataset.m=d.m;const box=e.closest("details");if(box)box.open=true});
 document.querySelectorAll(".sel").forEach(w=>selOther(w.id));if($("ht"))hType();if($("cp-k"))cpKind()}
let drawn="";
function render(keep,done=[]){const h=location.hash.slice(1)||"home";let v;document.body.className="as-"+(role()||"nobody");
 if(locked()){if(!$("li-n")){$("app").className="p-login";$("app").innerHTML=loginPage();$("nav").innerHTML="";drawn=""}return}
 if((!own()&&/^(add|batch)$/.test(h))||(role()==="view"&&/^(weigh|flea)$/.test(h))){location.replace("#home");return}
 const ds=keep&&drawn===h?drafts(done):[];if(drawn!==h)note="";
 if(h.startsWith("k-"))v=detail(h.slice(2));else if(h.startsWith("print-"))v=printPage(h.slice(6));else if(h.startsWith("packet-"))v=packetPage(h.slice(7));else if(h==="add")v=addPage();else if(h==="archived")v=archived();else if(h==="graph")v=graphPage();else if(h==="flea")v=fleaPage();else if(h==="care")v=carePage();else if(h==="weigh")v=weighPage();else if(h==="batch")v=batchPage();else if(h==="prefs")v=prefs();else v=home();
 $("app").innerHTML=(note?`<div class="card WARNING" id="note" style="font-weight:600">⚠ ${esc(note)}</div>`:"")+v;drawn=h;shown=lastSeen();putBack(ds);if(h==="prefs"){if(own()){offTxt();loadCal()}loadPeople()}if(h!=="home"&&h!=="")flash="";if(h!=="care")undo=null;$("app").className="p-"+(h.startsWith("k-")?"detail":/^(print|packet)-/.test(h)?"print":h);const cur=h.startsWith("k-")||h.startsWith("print-")||h.startsWith("packet-")||h==="flea"||h==="batch"||h==="care"||h==="weigh"?"home":h;
 $("nav").innerHTML=[["home","🏠 Kittens"],["graph","📈 Graph"],...(own()?[["add","➕ Add"]]:[]),["archived","📦 Archived"],["prefs","⚙️ Settings"]].map(n=>`<a href="#${n[0]}" class="${n[0]===cur?"on":""}">${n[1]}</a>`).join("");if(!keep)window.scrollTo(0,0);}
window.addEventListener("hashchange",()=>render());
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.classList.contains("wk")){const a=[...document.querySelectorAll(".wk")],n=a[a.indexOf(e.target)+1];n?n.focus():e.target.blur();return}
 if(e.key!=="Enter"||!(e.target.id==="wt"||e.target.id==="wd"))return;const m=location.hash.match(/^#k-(.+)/);if(m)addW(m[1])});
document.addEventListener("visibilitychange",async()=>{if(!document.hidden){await pull(false);refresh()}});
// Offline saves upload by themselves: when the phone says it's back online, and every 30 s while some
// changes haven't reached the server (phones don't always announce that the signal came back).
window.addEventListener("online",()=>{if(dirty())push()});
setInterval(()=>{if(!document.hidden&&dirty())push()},30000);
// Keeps a copy of the app files so it opens with no signal (public/sw.js). Needs HTTPS (or localhost).
if("serviceWorker" in navigator&&window.isSecureContext)navigator.serviceWorker.register("/sw.js").catch(()=>{});
// Pages that show doses check for other phones' changes every 15 s while they are open.
setInterval(async()=>{if(!document.hidden&&S&&/^(#home|#care|#k-.*|)$/.test(location.hash)&&await catchUp())refresh()},15000);
setInterval(()=>{if(!document.hidden&&S&&/^(#home|#care|)$/.test(location.hash))refresh()},6e4);   // keep "due in …" current
(async()=>{$("app").innerHTML="<p class='mu'>Loading…</p>";await loadMe();await pull(true);render();})();
