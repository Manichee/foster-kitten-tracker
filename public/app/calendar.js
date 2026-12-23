// The Calendar feed card in Settings (owner only). The server keeps the secret link (calendar.js there); this card
// turns it on or off, shows the link and makes a new one. Filled in after Settings opens.
function calCard(){return`<div class="card"><b>Calendar feed</b><p class="mu">Puts vaccine, dewormer, flea/tick and spay/neuter due dates in your phone’s calendar, including the doses still to come, so you can plan shelter visits ahead. Your calendar app can’t sign in, so it uses a private link instead: anyone who has the link can see kitten names and what is due when, and nothing else.</p><div id="cal" class="mu">Loading…</div><div id="err-cal" class="msg"></div></div>`}
function showCal(d){const e=$("cal");if(!e)return;e.className="";
 if(!d.path){e.innerHTML=`<p class="mu" style="margin:0 0 8px">The feed is off.</p><button class="full" onclick="setCal('on')">Turn on the calendar feed</button>`;return}
 const url=location.origin+d.path,home=location.protocol!=="https:";
 e.innerHTML=`<label for="cal-u">Your private calendar link</label><input id="cal-u" readonly value="${esc(url)}" onfocus="this.select()">
 <div class="row" style="margin-top:8px"><button class="sec" onclick="copyCal()">Copy link</button><a class="btn" href="${esc(url.replace(/^https?:/,"webcal:"))}">Add to this phone’s calendar</a></div>
 ${home?'<p class="msg">You opened the tracker by its home address, so this link only works on your home network. For a calendar that works everywhere (and for Google Calendar), open Settings from the tracker’s outside https address and copy the link there.</p>':""}
 <p class="mu" style="margin:10px 0 0"><b>iPhone:</b> tap “Add to this phone’s calendar”, then Subscribe. <b>Google Calendar / Android:</b> copy the link, open calendar.google.com on a computer, then Other calendars → + → From URL and paste it. Calendars check for changes a few times a day (Google can take up to a day), so the tracker’s own reminders stay the up-to-the-minute ones. Dates marked “Estimated” move if an earlier dose is given on a different day.</p>
 <div class="row" style="margin-top:10px"><button class="sec" id="cal-new" onclick="newCal()">Make a new link</button><button class="sec" id="cal-off" onclick="offCal()">Turn off</button></div>
 <p class="mu" style="margin:6px 0 0">Making a new link or turning the feed off stops the old link right away, for example if it was shared by mistake.</p>`}
async function loadCal(){const e=$("cal");if(!e)return;try{const r=await api("/api/calendar",{cache:"no-store"});if(!r.ok)throw 0;showCal(await r.json())}catch(x){e.textContent="Can’t load the calendar link right now."}}
async function setCal(action){const d=await call("/api/calendar",{action},"err-cal");if(d)showCal(d);return d}
// Both stop the link calendars already use, so they ask for a second tap.
const calArmed={};
function calSure(b,ask){if(calArmed[b.id])return true;const was=b.textContent;calArmed[b.id]=1;b.textContent=ask;setTimeout(()=>{calArmed[b.id]=0;if(b.isConnected)b.textContent=was},3000);return false}
async function newCal(){if(!calSure($("cal-new"),"Stop the old link?"))return;if(await setCal("new"))$("err-cal").textContent="New link made. Add it to your calendar again and remove the old subscription."}
async function offCal(){if(!calSure($("cal-off"),"Turn off?"))return;await setCal("off")}
async function copyCal(){const i=$("cal-u");try{await navigator.clipboard.writeText(i.value);$("err-cal").textContent="Link copied."}catch(e){i.focus();i.select();$("err-cal").textContent="Press and hold the link to copy it."}}
