// Weigh everyone (#weigh).
// Weigh everyone (#weigh): one box per kitten and one Save. Empty boxes are skipped.
function weighPage(){const act=S.kittens.filter(inCare);let h='<a class="back" href="#home">← All kittens</a><h1>Weigh everyone</h1>';
 if(!act.length)return h+'<div class="card mu">No kittens with you right now.<span class="ow"> Tap “Add” to start.</span></div>';
 h+=`<p class="mu">Type each weight in grams. Leave a box empty to skip that kitten.</p><div class="card"><label style="margin-top:0">Weighed at</label><input id="wat" type="datetime-local" value="${nowLocal()}" oninput="this.dataset.m=1;wHints()"></div>`;
 const bb=byGroup(act),named=bb.some(b=>b.name);
 bb.forEach(b=>{h+=`<div class="card">${named?`<b>🐾 ${b.name?esc(b.name):"No litter"}</b>`:""}`+b.ks.map(k=>{const f=info(k),l=f.last;
  return`<div class="row" style="margin-top:12px"><label for="w-${k.id}" style="margin:0;color:var(--tx);font-size:15px;flex:1;min-width:0"><b>${nm(k)}</b><span class="mu" style="display:block">${l?`${wtTxt(l.g)} · ${f.today?"today":fmtD(l.t)}`:"no weight yet"}</span><span class="msg" id="wh-${k.id}" style="display:block;margin:0"></span></label><input class="wk" id="w-${k.id}" data-id="${k.id}" type="number" inputmode="decimal" min="1" max="6000" step="any" placeholder="grams" enterkeyhint="next" style="width:120px;flex:none" oninput="wHints()"></div>`}).join("")+"</div>"});
 return h+'<div id="err" class="msg" style="color:var(--crt)"></div><button class="full" id="wsave" onclick="saveWeighs()">Save weights</button>'}
// The time on the page, or the current time when it was left alone (the page may have been open a while).
const wAt=()=>new Date($("wat").dataset.m?$("wat").value:nowLocal()).getTime();
let wSure=false;
function wHints(){wSure=false;$("wsave").textContent="Save weights";$("err").textContent="";const t=wAt();
 document.querySelectorAll(".wk").forEach(i=>{const c=KTAlerts.weighCheck(find(i.dataset.id).w,t,parseFloat(i.value)),e=$("wh-"+i.dataset.id);
  e.textContent=c?(c.odd?"⚠ ":"")+c.msg:"";e.style.color=c&&c.odd?"var(--crt)":"var(--mu)"})}
function saveWeighs(){const t=wAt(),odd=[],rows=[],err=$("err");
 if(isNaN(t)){err.textContent="Pick a valid date and time.";return}
 for(const i of document.querySelectorAll(".wk")){if(i.value===""&&!i.validity.badInput)continue;const k=find(i.dataset.id),g=parseFloat(i.value);
  if(!(g>0&&g<6000)){err.textContent=`Check the weight for ${k.name}.`;i.focus();return}
  const c=KTAlerts.weighCheck(k.w,t,g);if(c&&c.odd)odd.push(`${k.name} (${c.msg})`);rows.push([k,g])}
 if(!rows.length){err.textContent="Enter at least one weight.";return}
 if(odd.length&&!wSure){wSure=true;err.textContent=`Double-check ${odd.join(", ")}. If that’s right, save again.`;$("wsave").textContent="Save anyway";return}
 rows.forEach(([k,g])=>{k.w=k.w.filter(e=>e.t!==t);k.w.push({t,g})});   // same minute again = a correction
 wSure=false;save();const alerts=rows.map(([k])=>[k,info(k)]).filter(([,f])=>f.ls&&f.last.t===f.ls.t&&f.ls.st!=="OK").length;
 flash=`Saved ${rows.length} weight${rows.length>1?"s":""}${alerts?`. ${alerts} need${alerts>1?"":"s"} a look, see below`:""}.`;location.hash="#home";render();}
