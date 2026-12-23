// Who is signed in, the sign-in screen, and the People card in Settings. The server decides what each person may do
// (auth.js); here the pages just leave out what this person can't use.
// me = {on: sign-in is turned on, user: {id,name,role} or null, needCode, proxyName: who a login
// proxy such as Authelia says this is, viaProxy: signed in that way}. A copy stays on the phone for offline use.
const MKEY="kittenTracker.me";let me={on:false,user:null};
try{me=JSON.parse(localStorage.getItem(MKEY))||me}catch(e){}
function setMe(m){me=m;try{localStorage.setItem(MKEY,JSON.stringify(m))}catch(e){}}
const role=()=>!me.on?"owner":me.user?me.user.role:null,own=()=>role()==="owner",locked=()=>!role();
const ROLE={owner:"Owner: everything",helper:"Helper: logs weights, health records, feeds and doses",view:"View only"};
// Ask the server who this is. With no answer, keep what the phone remembers.
async function loadMe(){try{const r=await api("/api/me",{cache:"no-store",signal:AbortSignal.timeout?AbortSignal.timeout(5000):undefined});if(r.ok)setMe(await r.json())}catch(e){}}
// The server no longer accepts this phone's sign-in. Changes not uploaded yet stay here and upload after signing in.
function lock(){if(locked())return;setMe({on:true,user:null});sync(true);render()}
// Returns null and fills the message box when it didn't work.
async function call(url,data,box,method="POST"){const m=$(box);m.style.color="";m.textContent="One moment…";let r,d;
 try{r=await api(url,{method,headers:{"Content-Type":"application/json"},body:data?JSON.stringify(data):undefined});d=await r.json().catch(()=>({}))}catch(e){d={error:"Can’t reach the server. Check your connection and try again."}}
 if(r&&loginNeeded(r)){m.textContent="";return null}
 if(!r||!r.ok){m.style.color="var(--crt)";m.textContent=d.error||"That didn’t work. Try again.";return null}
 m.textContent="";return d}
const passBox=(id,lab,ac)=>`<label for="${id}">${lab}</label><input id="${id}" type="password" autocomplete="${ac}" required>`;

function loginPage(){return`<h1>🐱 Foster Kittens</h1><form class="card" onsubmit="login();return false"><b>Sign in</b>${S&&B&&dirty()?'<div class="msg">Changes saved on this phone will upload once you sign in.</div>':""}
 ${me.proxyName?`<div class="msg">You’re logged in as <b>${esc(me.proxyName)}</b>, but nobody here has that name. Ask the owner to add you, or sign in below.</div>`:""}
 <label for="li-n">Name</label><input id="li-n" autocomplete="username" autocapitalize="words" required>${passBox("li-p","Password","current-password")}
 <div id="err-l" class="msg"></div><button class="full">Sign in</button><p class="mu" style="margin:10px 0 0">Forgot it? The owner can set a new password for you in Settings.</p></form>`}
async function login(){const d=await call("/api/login",{name:$("li-n").value,password:$("li-p").value},"err-l");if(!d)return;
 setMe(d);await pull(true);render()}
// Signing out removes the kittens' data from this phone, so first try to upload what is still waiting.
let outSure=false;
async function logout(){if(dirty()&&!outSure){await push();if(dirty()){outSure=true;$("err-me").textContent="Some changes haven’t uploaded yet and would be lost. Tap Sign out again to sign out anyway.";return}}
 if(!await call("/api/logout",null,"err-me"))return;
 outSure=false;clearTimeout(saveTimer);[KEY,BKEY].forEach(k=>localStorage.removeItem(k));S=empty();B=empty();setMe({on:true,user:null});render()}
async function changePass(){if(!await call("/api/password",{old:$("pw-o").value,password:$("pw-n").value},"err-me"))return;
 $("pw-o").value=$("pw-n").value="";$("err-me").textContent="Password changed. Your other devices need to sign in again."}

// The top card in Settings: turn sign-in on, or your account and (for an owner) the people.
function accountCard(){
 if(!me.on)return`<div class="card"><b>People</b><p class="mu">Sign-in is off, so everyone who opens this address can see and change everything. Turn it on by creating your own sign-in as the owner, then add the others.</p>
 <details><summary style="color:var(--ac);cursor:pointer">Turn on sign-in</summary><form onsubmit="setup();return false"><label for="su-n">Your name</label><input id="su-n" autocomplete="username" value="${esc(me.proxyName||"")}" required>${me.proxyName?'<p class="mu" style="margin:6px 0 0">Keep this name: it is how your login page knows you.</p>':""}${passBox("su-p","Password (at least 8 characters)","new-password")}
 ${me.needCode?'<label for="su-c">Setup code</label><input id="su-c" inputmode="numeric" autocomplete="off" required><p class="mu" style="margin:6px 0 0">It is in the kitten-tracker container’s log (in Portainer: Containers → kitten-tracker → Logs). This stops a stranger from taking over.</p>':""}
 <p class="mu">If Home Assistant reads the tracker, its sensor stops until you add the key that Settings shows next.</p><div id="err-su" class="msg"></div><button class="full">Turn on sign-in</button></form></details></div>`;
 return`<div class="card"><div class="row"><div><b>${esc(me.user.name)}</b><div class="mu">${ROLE[me.user.role]}</div></div>${me.viaProxy?'<span class="mu">Signed in by your login page</span>':'<button class="sec" onclick="logout()">Sign out</button>'}</div>
 <details style="margin-top:10px"><summary class="mu" style="cursor:pointer">Change my password</summary><form onsubmit="changePass();return false">${passBox("pw-o","Current password","current-password")}${passBox("pw-n","New password (at least 8 characters)","new-password")}<button class="full sec">Change password</button></form></details><div id="err-me" class="msg"></div></div>
 ${own()?`<div class="card"><b>People</b><div id="people" class="mu">Loading…</div><div id="err-p" class="msg"></div>
 <details style="margin-top:10px"><summary style="color:var(--ac);cursor:pointer">+ Add a person</summary><form onsubmit="addPerson();return false"><label for="np-n">Name</label><input id="np-n" autocomplete="off" required><label for="np-r">Can do</label><select id="np-r">${roleOpts("helper")}</select>${passBox("np-p","Password for them (at least 8 characters)","new-password")}<p class="mu" style="margin:6px 0 0">Tell them the name and password. They can change the password here in Settings.${me.viaProxy?" Use the same name as their Authelia login, and they won’t have to sign in twice away from home.":""}</p><button class="full sec">Add person</button></form></details>
 <details style="margin-top:10px"><summary class="mu" style="cursor:pointer">Home Assistant key</summary><p class="mu">Add these lines under the tracker’s <b>resource:</b> line in Home Assistant, lined up with it, then restart it. The key only reads the status summary.</p><pre id="hakey" style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px"></pre></details></div>`:""}`}
const roleOpts=r=>Object.entries(ROLE).map(([v,t])=>`<option value="${v}"${v===r?" selected":""}>${t}</option>`).join("");
async function setup(){const d=await call("/api/setup",{name:$("su-n").value,password:$("su-p").value,code:$("su-c")?$("su-c").value:""},"err-su");if(!d)return;setMe(d);render()}
async function loadPeople(){const e=$("people");if(!e)return;let d;try{const r=await fetch("/api/users",{cache:"no-store"});if(!r.ok)throw 0;d=await r.json()}catch(x){e.textContent="Can’t load the list right now.";return}
 $("hakey").textContent=`headers:\n  Authorization: "Bearer ${d.haKey}"`;e.className="";
 e.innerHTML=d.users.map(u=>`<div style="border-top:1px solid var(--bd);margin-top:10px;padding-top:8px"><div class="row"><b>${esc(u.name)}${u.id===me.user.id?' <span class="mu">(you)</span>':""}</b>${u.id===me.user.id?"":`<button class="x" id="u${u.id}" aria-label="Remove ${esc(u.name)}" onclick="delPerson('${u.id}')">✕</button>`}</div>
  ${u.id===me.user.id?`<div class="mu">${ROLE[u.role]}</div>`:`<select aria-label="What ${esc(u.name)} can do" onchange="setPerson('${u.id}',{role:this.value})">${roleOpts(u.role)}</select>
  <details style="margin-top:6px"><summary class="mu" style="cursor:pointer">Set a new password</summary><form class="row" style="margin-top:6px" onsubmit="setPerson('${u.id}',{password:this.p.value});return false"><input name="p" type="password" autocomplete="new-password" aria-label="New password for ${esc(u.name)}" required><button class="sec" style="flex:none">Set</button></form></details>`}</div>`).join("")}
async function addPerson(){const n=$("np-n").value.trim();if(!await call("/api/users",{name:n,role:$("np-r").value,password:$("np-p").value},"err-p"))return;
 $("np-n").value=$("np-p").value="";await loadPeople();$("err-p").textContent=`Added ${n}.`}
async function setPerson(id,d){const ok=await call("/api/users/"+id,d,"err-p");const t=$("err-p").textContent;await loadPeople();if($("err-p"))$("err-p").textContent=ok?`Saved ${ok.name}.`:t}
async function delPerson(id){if(!confirmTap($("u"+id),"u"+id))return;if(await call("/api/users/"+id,null,"err-p","DELETE"))await loadPeople()}
