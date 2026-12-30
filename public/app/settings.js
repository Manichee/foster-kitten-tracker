// Settings (#prefs): alert limits, schedules, backup, export and restore.
function prefs(){const s=S.set,f=(key,lab)=>`<label>${lab}</label><input type="number" step="any" data-k="${key}" value="${s[key]??DEF[key]}">`;
 if(!own())return`<h1>Settings</h1>${accountCard()}`;
 return`<h1>Settings</h1>${accountCard()}<div class="card"><b>Alert limits</b><p class="mu">Starting points, not veterinary standards. Adjust to your vet’s advice.</p>
 ${f("warn","Warning: weight loss since last weighing (%)")}${f("crit","Critical: weight loss since last weighing (%)")}${f("minGain","Warning: gain below (g/day)")}${f("maxGain","Check entry: gain above (g/day)")}${f("minHrs","Min hours between weighings to judge a trend")}${f("dueDays","Weigh-in is DUE after (days)")}${f("soonDays","Show health reminders this many days before due")}${f("fleaDays","Flea/tick treatment interval (days)")}<label>Show feed/med reminders this many minutes before due</label><input type="number" step="any" data-k="careSoon" value="${s.careSoon??15}"><label>Warn when a symptom is logged within this many hours of a weight drop (0 = off)</label><input type="number" step="any" data-k="symHrs" value="${s.symHrs??KTSymptoms.DEF.symHrs}"><label>For that warning, a weight loss counts from (%)</label><input type="number" step="any" data-k="symDrop" value="${s.symDrop??KTSymptoms.DEF.symDrop}">
 <p class="mu" style="margin:14px 0 0"><b>Expected weight line</b> (charts): a common rule of thumb is about 100 g at birth plus about 100 g per week of age. Kittens vary; your vet’s guidance wins.</p>
 ${f("expBirth","Expected weight at birth (g)")}${f("expWeek","Expected gain per week (g)")}
 <p class="mu" style="margin:14px 0 0"><b>Vaccine, deworming &amp; spay/neuter schedule</b> (ages in weeks): reminders for the next FVRCP, rabies and dewormer dose and for spay/neuter, worked out from each kitten’s birthdate and the doses you’ve logged. The defaults match the shelter’s intake sheets: FVRCP at about 5, 8 and 11 weeks, rabies at 11 weeks, spay/neuter at about 16 weeks, and two dewormer doses 2 weeks apart (the monthly flea/tick treatment, e.g. Revolution, covers deworming after that). 0 turns a series off. A dose with a “Next due” date you typed in takes over from the schedule.</p>
 ${f("vacStart","FVRCP: first dose at (weeks)")}${f("vacEvery","FVRCP: repeat every (weeks)")}${f("vacUntil","FVRCP: last dose at or after (weeks)")}${f("rabWk","Rabies at (weeks)")}${f("spayWk","Spay/neuter at (weeks)")}${f("dewStart","Dewormer: first dose at (weeks)")}${f("dewEvery","Dewormer: repeat every (weeks)")}${f("dewCount","Dewormer: number of doses (0 = every 2 weeks to 8 weeks old, then monthly)")}${f("dewUntil","Dewormer: with 0 doses above, stop after (weeks)")}
 <button class="full" onclick="saveSet()">Save settings</button></div>
 ${pubCard()}
 ${calCard()}
 <div class="card"><b>Backup &amp; export</b><p class="mu">Data is stored on your server, which keeps 14 daily backups in its data folder. Those live on the same disk, so now and then download a copy to keep somewhere else (Google Drive, email it to yourself…).</p>
 <div class="mu" id="lastbk">${lastBkTxt()}</div><div class="mu" id="offbk"></div><div class="mu" id="datasz"></div>
 <button class="full" onclick="dl('backup')">⬇ Download backup file</button>
 <button class="full sec" onclick="dl('weights')">⬇ Weights spreadsheet (CSV)</button>
 <button class="full sec" onclick="dl('health')">⬇ Health records spreadsheet (CSV)</button>
 <button class="full sec" onclick="dl('care')">⬇ Feeding &amp; meds spreadsheet (CSV)</button>
 <button class="full sec" onclick="dl('symptoms')">⬇ Symptoms spreadsheet (CSV)</button>
 <p class="mu" style="margin:8px 0 0">The backup file includes kitten photos; the backup text below does not. The spreadsheets open in Excel, Google Sheets or Numbers and include archived kittens.</p>
 <label>Restore from a backup file</label><input type="file" id="bkf" accept=".json,application/json" onchange="impFile(this)">
 <details style="margin-top:10px"><summary class="mu">Backup as text (copy / paste)</summary>
 <button class="full sec" onclick="exp()">Show backup text</button><textarea id="bk" style="display:none;width:100%;height:120px;margin-top:8px;background:var(--bg);color:var(--tx);border:1px solid var(--bd);border-radius:10px"></textarea>
 <button class="full sec" onclick="imp()">Restore from pasted backup</button></details><div id="err" class="msg"></div></div>`;}
// Which kittens are on the public page (public-page.js on the server). Each one is ticked on its own page.
function pubCard(){const on=S.kittens.filter(k=>KTAdopt.isPublic(k));
 return`<div class="card"><b>Public page</b><p class="mu">Anyone with the link can see it, without signing in: name, photos, age, sex, color, litter, adoption status, bio and traits only. ${on.length?`Showing ${on.map(k=>esc(k.name)).join(", ")}.`:"No kittens are on it yet."} To add or remove one, open the kitten and use “Show publicly” under Kitten info. Archiving takes a kitten off, unless it is at the shelter, adopted or transferred. Adopted and transferred kittens have a <a href="/public/adopted" target="_blank" rel="noopener" style="color:var(--ac)">page of their own</a>.</p><label>Link to your shelter’s adoption page (optional)</label><input id="pub-url" type="url" inputmode="url" placeholder="https://…" value="${esc(S.set.adoptUrl||"")}"><p class="mu" style="margin:4px 0 0">The public page shows it as a “How to adopt” button.</p><div id="pub-msg" class="msg"></div><button class="full sec" onclick="saveAdoptUrl()">Save link</button><a class="btn sec" style="display:block;margin-top:12px" href="/public" target="_blank" rel="noopener">Open the public page</a></div>`}
// The server's optional second copy (BACKUP_DIR): filled in after Settings opens.
// How big the data file is, and a warning when it nears the largest save the server takes.
const mb=b=>b<1e5?Math.max(b?1:0,Math.round(b/1e3))+" KB":(b/1e6).toFixed(1)+" MB";
function sizeTxt(s){if(typeof s.dataBytes!=="number")return"";const max=mb(s.dataMaxBytes);
 return s.dataLarge?`<b style="color:var(--crt)">⚠ Data file: ${mb(s.dataBytes)} of ${max}. Saving stops working at ${max}, so it is time to move the tracker to a database or archive old records.</b>`:`Data file: ${mb(s.dataBytes)} of ${max} (warns at ${mb(s.dataWarnBytes)})`}
async function offTxt(){const e=$("offbk");if(!e)return;try{const s=await (await fetch("/api/backup-status",{cache:"no-store"})).json();
 if($("datasz"))$("datasz").innerHTML=sizeTxt(s);
 e.innerHTML=!s.dir?"":s.error?`<b style="color:var(--crt)">⚠ Server copy to ${esc(s.dir)} failed: ${esc(s.error)}</b>`:s.last?`Server also copies to ${esc(s.dir)}: last copy ${fD(isoD(s.last))} ${fmtT(s.last)} (keeps ${s.keep} days)`:`Server copies to ${esc(s.dir)} after the next save.`}catch(err){}}
// Downloads: a backup file (same as the backup text) or a CSV spreadsheet. The date of the last backup
// download is kept on this phone so Settings can say when it was.
const BKD="kittenTracker.lastDownload";
function lastBkTxt(){const t=+localStorage.getItem(BKD)||0;if(!t)return"No backup downloaded on this device yet.";const n=Math.floor((Date.now()-t)/864e5);
 return`Last backup downloaded on this device: ${fD(isoD(t))}${n>=30?` <b style="color:var(--wat)">(${n} days ago — time for a new one)</b>`:""}`}
async function dl(kind){const X=KTExport,[text,type,ext]=kind==="weights"?[X.weightsCsv(S),"text/csv","csv"]:kind==="health"?[X.healthCsv(S),"text/csv","csv"]:kind==="care"?[X.careCsv(S),"text/csv","csv"]:kind==="symptoms"?[X.symptomsCsv(S),"text/csv","csv"]:[JSON.stringify({...S,photos:await photoData()},null,1),"application/json","json"];
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=X.fileName(kind,ext);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1e4);
 if(kind==="backup"){try{localStorage.setItem(BKD,Date.now())}catch(e){}$("lastbk").innerHTML=lastBkTxt()}}
// Restoring replaces everything (on every phone, once saved), so it asks for a second tap first.
let pendingRestore=null;
function impFile(inp){const f=inp.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{const d=KTExport.readBackup(rd.result);
 if(!d){pendingRestore=null;$("err").innerHTML=`<span style="color:var(--crt)">“${esc(f.name)}” isn’t a kitten tracker backup file.</span>`;return}
 pendingRestore=d;$("err").innerHTML=`“${esc(f.name)}” has ${d.kittens.length} kitten${d.kittens.length===1?"":"s"}. Restoring replaces all current data. <button class="full dng" onclick="doRestore()">Replace all data with this backup</button>`};rd.readAsText(f)}
async function doRestore(){if(!pendingRestore)return;const d=pendingRestore;pendingRestore=null;$("err").textContent="Restoring…";const bad=await restorePhotos(d);
 S=d;save();flash="Backup restored."+(bad?` ${bad} photo${bad>1?"s":""} could not be uploaded.`:"");location.hash="#home";render();}
function saveSet(){document.querySelectorAll("[data-k]").forEach(i=>{const v=parseFloat(i.value);if(!isNaN(v))S.set[i.dataset.k]=v});save();location.hash="#home";render();}
function exp(){const t=$("bk");t.style.display="block";t.value=JSON.stringify(S);t.select();}
async function imp(){const t=$("bk");t.style.display="block";if(!t.value.trim()){$("err").textContent="Paste your backup text in the box, then tap Restore again.";return}
 const d=KTExport.readBackup(t.value);if(!d){$("err").textContent="That doesn’t look like a valid backup.";return}await restorePhotos(d);S=d;save();location.hash="#home";render();}
