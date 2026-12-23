// Symptoms (public/symptoms.js): the card on a kitten's page with one button per symptom, and the warning shown when
// a symptom and a weight drop come together.
const symAlert=k=>KTSymptoms.alert(k,S.set);
const symWarn=k=>{const a=symAlert(k);return a?`<div class="card CRITICAL" id="symwarn" style="background:var(--cr)">⚠ ${esc(a.msg)}.<br><b>Contact your vet or rescue coordinator.</b></div>`:""};
// On the home screen: the warning, or else what was seen in the last 24 hours.
function symBadge(k){const a=symAlert(k),r=KTSymptoms.recent(k);
 return a?`<div class="msg"><span class="badge CRITICAL">⚠ ${esc(KTSymptoms.list(a.kinds))} + weight drop</span></div>`:r.length?`<div class="msg"><span class="badge WARNING">${r.map(KTSymptoms.icon).join(" ")} ${esc(KTSymptoms.list(r))}</span> <span class="mu">in the last day</span></div>`:""}
function symCard(k){const hist=KTSymptoms.history(k,10),n=(k.sym||[]).length;
 return`<div class="card" id="symcard"><b>Symptoms</b><p class="mu lg" style="margin:4px 0 0">Tap what you see. It is marked under the weight chart, and you are warned if it comes with a weight drop.</p>
 <div class="grid lg" style="margin-top:10px">${KTSymptoms.KINDS.map(s=>`<button class="sec" style="padding:12px 6px" onclick="addSym('${k.id}','${s.key}')">${s.icon} ${s.n}</button>`).join("")}</div>
 <details class="lg" style="margin-top:10px"><summary style="color:var(--ac);cursor:pointer">Earlier time or a note</summary>
 <label>When <span class="mu">(leave as is for now)</span></label><input id="sy-t" type="datetime-local" value="${nowLocal()}" oninput="this.dataset.m=1">
 <label>Note (optional)</label><input id="sy-n" placeholder="e.g. watery, twice this morning" maxlength="200"><p class="mu" style="margin:6px 0 0">Fill these in, then tap the symptom above.</p></details>
 <div id="err-s" class="msg" style="color:var(--crt)"></div>
 ${hist.length?`<div style="margin-top:12px"><b style="font-size:14px">Recent</b><table class="hist">${hist.map(e=>`<tr><td>${when(e.t)}</td><td>${KTSymptoms.icon(e.s)} ${esc(KTSymptoms.name(e.s))}${e.note?`<div class="mu">${esc(e.note)}</div>`:""}</td><td><button class="x lg" id="sy${e.id}" onclick="delSym('${k.id}','${e.id}')">✕</button></td></tr>`).join("")}</table>${n>hist.length?`<p class="mu" style="margin:6px 0 0">${n-hist.length} older ${n-hist.length===1?"entry is":"entries are"} in the printable record and the symptoms spreadsheet (Settings).</p>`:""}</div>`:`<p class="mu" style="margin:10px 0 0">Nothing logged.</p>`}</div>`}
function addSym(id,key){const k=find(id),c=$("sy-t"),typed=c&&c.dataset.m,t=typed?new Date(c.value).getTime():Date.now();if(!k)return;
 if(isNaN(t)||t>Date.now()+6e4){$("err-s").textContent=isNaN(t)?"Pick a valid date and time.":"That time is in the future.";return}
 KTSymptoms.log(k,key,t,$("sy-n")?$("sy-n").value:"");save();render(1,["sy-"]);}
function delSym(id,eid){if(!confirmTap($("sy"+eid),"sy"+eid))return;KTSymptoms.remove(find(id),eid);save();render(1);}
