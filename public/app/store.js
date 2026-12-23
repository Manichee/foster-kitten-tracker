// Data on this phone and saving it to the server, including merging with other phones.
const DEF=KTAlerts.DEF;
const KEY="kittenTracker.cache",BKEY="kittenTracker.base";let S=null,B=null,saveTimer=null,pushing=false;
// S = this phone's data. B = the last copy the server confirmed (the merge base). Saves send B's revision;
// if another phone saved first, the server answers 409 with its data and we merge (public/merge.js) and retry.
const {merge3,same}=KTMerge,clone=o=>JSON.parse(JSON.stringify(o));
const empty=()=>({rev:0,kittens:[],set:{...DEF}});
let reached=false;   // has the server answered since the app opened?
// Sign-in and what this person may do: me, role() and lock() are in app/account.js.
const api=(url,opt)=>fetch(url,{redirect:"manual",...opt});
// True when the answer means "log in first". Either the tracker says so (its own sign-in screen opens), or a login proxy
// in front of it does (Authelia: a redirect or its own 401), and then reloading the page brings up the proxy's login.
function loginNeeded(r){const own=r.status===401&&r.headers.get("x-kitten-tracker");
 if(own){lock();return true}if(r.type!=="opaqueredirect"&&r.status!==401)return false;sync(false,"out");return true}
// The server answered but couldn't do it. 500 is the tracker itself (damaged data or a full disk) and 400 a save it won't
// take; anything else (502, 503…) is a proxy saying the tracker is down, which is the same as offline.
const why=r=>r.status===500||r.status===400?"err":"off",failed=r=>Object.assign(new Error("server "+r.status),{why:why(r)});
function sync(ok,msg="off"){if(ok)reached=true;for(const m of["off","out","err"])$("sync-"+m).hidden=m!==msg;const e=document.getElementById("sync");if(e)e.style.display=ok?"none":"block"}
function store(){try{localStorage.setItem(KEY,JSON.stringify(S));localStorage.setItem(BKEY,JSON.stringify(B))}catch(e){}}
const dirty=()=>!!(S&&B)&&!same({...S,rev:0},{...B,rev:0});
function adopt(d){if(!(d&&d.kittens)){B=empty();store();return}   // a new or emptied server: this phone's copy goes up
 S=B&&dirty()?clone(merge3(B,S,d)):clone(d);S.rev=d.rev||0;B=clone(d);store();}
function refresh(){const a=document.activeElement;if(/^#(add|batch|flea|prefs|weigh)/.test(location.hash)||(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&!(a.id==="wt"&&!a.value)))return;
 const wt=a&&a.id==="wt";render(1);if(wt&&$("wt"))$("wt").focus();}   // the empty weight box has the focus when a kitten's page opens
// Pick up what other phones saved: ask the server for its revision and fetch the data only if it moved on.
// Returns true if this phone's data changed.
async function catchUp(ms=8000){const b=B,opt={cache:"no-store",signal:AbortSignal.timeout?AbortSignal.timeout(ms):undefined};if(pushing||locked())return false;
 try{const r=await api("/api/rev",opt);if(loginNeeded(r))return false;if(!r.ok)throw failed(r);const v=(await r.json()).rev;
  if(!dirty())sync(true);if(b&&v===(b.rev||0))return false;
  const q=await api("/api/data",opt);if(loginNeeded(q))return false;if(!q.ok)throw failed(q);const d=await q.json();
  if(!d||!d.kittens||B!==b||pushing)return false;   // a save finished meanwhile, so this copy may be older than ours
  adopt(d);return true}catch(e){sync(false,e.why);return false}}
function save(){if(role()==="view"){S=clone(B);return}store();clearTimeout(saveTimer);saveTimer=setTimeout(push,150);}
async function push(){if(pushing||locked())return;pushing=true;
 try{for(let n=0;n<5;n++){const sent=clone(S);sent.rev=B?B.rev||0:0;
   const r=await api("/api/data",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(sent),signal:AbortSignal.timeout?AbortSignal.timeout(20000):undefined});
   if(r.ok){sent.rev=(await r.json()).rev;B=sent;S.rev=sent.rev;store();sync(true);}
   else if(r.status===409){const d=await r.json();adopt(d);sync(true);refresh();}
   else if(loginNeeded(r))return;       // the changes stay on this phone and upload after signing in
   else if(r.status===403){S=clone(B);store();sync(true);await loadMe();note="That change wasn’t saved: your sign-in doesn’t allow it.";render(1);return}
   else{sync(false,why(r));return}
   if(!dirty())return;}
  sync(false);}catch(e){sync(false)}finally{pushing=false}}
// A weak signal can leave a request hanging, so give up after 8 s and use the copy on this phone.
const getData=()=>api("/api/data",{cache:"no-store",signal:AbortSignal.timeout?AbortSignal.timeout(8000):undefined});
async function pull(first){const b=B;if(!S){try{S=JSON.parse(localStorage.getItem(KEY));B=JSON.parse(localStorage.getItem(BKEY))}catch(e){}if(!(S&&S.kittens)){S=null;B=null}}
 try{if(locked()&&!first)await loadMe();if(locked()){if(!S)S=empty();if(!B)B=empty();return}
  const r=await getData();if(loginNeeded(r)){if(!S)S=empty();if(!B)B=empty();return}if(!r.ok)throw failed(r);const d=await r.json();sync(true);
  if(!first&&(B!==b||pushing))return;   // a save finished meanwhile, so this copy may be older than ours
  if(!S){S=empty();B=empty()}if(!B)B=empty();
  adopt(d);
  if(dirty())push();   // changes not uploaded yet
 }catch(e){sync(false,e.why);if(!S)S=empty();if(!B)B=empty()}}
