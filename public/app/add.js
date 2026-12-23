// Add a kitten (#add).
function addPage(){const today=nowLocal().slice(0,10);return`<h1>Add kitten</h1>
 <div class="card"><b>Basics</b><label>Name</label><input id="nm" placeholder="Name"><label>Birthdate (estimate if unknown)</label><input id="bd" type="date">
 ${grpInput("gr","","grpPick()")}<label>Sex</label><select id="sx">${sexOpts("")}</select>${collarInput("cl","")}</div>
 <div class="card"><b>Intake</b><label>Date taken in at the shelter</label><input id="sid" type="date" onchange="sidSync()"><label>Date came to me (foster start)</label><input id="fsd" type="date" value="${today}"></div>
 <div class="card"><b>First weight</b> <span class="mu">(optional) — from the shelter</span>
 <div class="row" style="gap:10px;align-items:flex-start"><div style="flex:1"><label style="margin-top:8px">Pounds</label><input id="fl" type="number" inputmode="decimal" min="0" step="any" placeholder="lb" oninput="cvt('lb')"></div><div style="flex:1"><label style="margin-top:8px">Ounces (decimals OK)</label><input id="fo" type="number" inputmode="decimal" min="0" step="any" placeholder="oz" oninput="cvt('lb')"></div></div>
 <label>= grams (or type grams directly)</label><input id="fw" type="number" inputmode="decimal" min="0" step="any" placeholder="grams" oninput="cvt('g')">
 <label>Weighed on <span class="mu">(defaults to the shelter intake date)</span></label><input id="fdt" type="datetime-local" value="${nowLocal()}" oninput="this.dataset.m=1"></div>
 <div class="card"><b>Health so far</b> <span class="mu">(optional) — anything the shelter already gave</span>
 <div id="vrows">${vrow()}</div><button type="button" class="full sec" onclick="addVRow()">+ Add another vaccine</button>
 <div id="drows" style="margin-top:14px">${drow()}</div><button type="button" class="full sec" onclick="addDRow()">+ Add another dewormer</button>
 ${fleaFields("Check the product label for age and weight limits.")}</div>
 <div id="err" class="msg" style="color:var(--crt)"></div><button class="full" onclick="addK()">Add kitten</button>`;}
function grpPick(){const g=$("gr").value.trim().toLowerCase();if(!g||$("bd").value)return;const m=S.kittens.find(k=>grpOf(k).toLowerCase()===g);if(m)$("bd").value=m.dob}
function cvt(src){const f=$("fw");
 if(src==="lb"){const lb=parseFloat($("fl").value)||0,oz=parseFloat($("fo").value)||0,t=lb*16+oz;f.value=t>0?Math.round(t*OZ):"";}
 else{const g=parseFloat(f.value);if(g>0){const t=Math.round(g/OZ*10)/10,lb=Math.floor(t/16);$("fl").value=lb;$("fo").value=Math.round((t-lb*16)*10)/10}else{$("fl").value="";$("fo").value=""}}}
function addK(){const n=$("nm").value.trim(),b=$("bd").value,g=parseFloat($("fw").value);
 if(!n){$("err").textContent="Enter a name.";return}if(!b){$("err").textContent="Enter a birthdate.";return}
 const t=new Date($("fdt").value).getTime(),hasW=$("fw").value!=="";if(hasW&&!(g>0&&g<6000)){$("err").textContent="That weight looks off - check the lb/oz or grams.";return}if(hasW&&isNaN(t)){$("err").textContent="Pick a valid weigh date and time.";return}
 const si=$("sid").value,fs=$("fsd").value;if(si&&fs&&fs<si){$("err").textContent="“Came to me” can’t be before the shelter intake date.";return}
 const {recs,err}=formRecs();if(err){$("err").textContent=err;return}
 const k={id:"k"+Date.now().toString(36),name:n,dob:b,sex:$("sx").value,group:$("gr").value.trim(),collar:$("cl").value.trim(),shelterIntake:si,fosterStart:fs,archived:false,w:[],health:[]};if(hasW)k.w.push({t,g:Math.round(g)});
 KTHealth.apply(k,recs);
 S.kittens.push(k);save();location.hash="#k-"+k.id;render();}
