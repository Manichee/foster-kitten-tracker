// Weights of all kittens on one graph (#graph).
const COL=["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd","#8c564b","#e377c2","#17becf","#bcbd22","#7f7f7f"];
const gv={mode:"date",hidden:{}};
function ticks(lo,hi,n){const raw=(hi-lo)/n||1,m=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/m,st=(f<=1?1:f<=2?2:f<=5?5:10)*m,r=[];for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st)r.push(v);return r}
function graphPage(){const act=S.kittens.filter(k=>!k.archived),ser=act.map(k=>{const i=S.kittens.indexOf(k),b=new Date(k.dob+"T00:00:00").getTime();
  return{k,c:COL[i%COL.length],p:[...k.w].sort((a,b)=>a.t-b.t).map(e=>({x:gv.mode==="age"?(e.t-b)/864e5:e.t,g:e.g}))}}).filter(s=>s.p.length);
 let h=`<h1>Weights</h1><div class="mu">All active kittens. Tap a name to hide or show it.</div>
 <div style="margin:10px 0"><button class="${gv.mode==="date"?"":"sec"}" onclick="gMode('date')">By date</button> <button class="${gv.mode==="age"?"":"sec"}" onclick="gMode('age')">By age</button></div>`;
 if(!ser.length)return h+'<div class="card mu">No weights logged yet.</div>';
 h+='<div class="card" style="padding:8px">';
 const vis=ser.filter(s=>!gv.hidden[s.k.id]);
 if(!vis.length)h+='<p class="mu" style="padding:12px">All kittens hidden.</p>';
 else{const all=vis.flatMap(s=>s.p),W=520,H=300,L=44,R=10,T=10,B=28;
  let x0=Math.min(...all.map(p=>p.x)),x1=Math.max(...all.map(p=>p.x)),y0=Math.min(...all.map(p=>p.g)),y1=Math.max(...all.map(p=>p.g));
  // By age: a dashed line for the expected weight at each age (Settings), so slow growers stand out.
  const set=S.set,ex=d=>(set.expBirth??DEF.expBirth)+(set.expWeek??DEF.expWeek)*d/7,ea=Math.max(0,x0);
  if(gv.mode==="age"&&x1>0){y0=Math.min(y0,ex(ea));y1=Math.max(y1,ex(x1))}
  const yp=(y1-y0||y1*.1)*.08;y0=Math.max(0,y0-yp);y1+=yp;if(x1===x0){x0-=1;x1+=1}
  const X=v=>L+(v-x0)/(x1-x0)*(W-L-R),Y=v=>H-B-(v-y0)/(y1-y0)*(H-B-T);
  const yt=ticks(y0,y1,5),xt=[0,1,2,3,4].map(i=>x0+(x1-x0)*i/4);
  h+=`<svg viewBox="0 0 ${W} ${H}">`+yt.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--bd)"/><text x="${L-5}" y="${Y(v)+4}" font-size="11" text-anchor="end" fill="var(--mu)">${Math.round(v)}</text>`).join("")
  +xt.map((v,i)=>`<text x="${X(v)}" y="${H-8}" font-size="11" text-anchor="${i===0?"start":i===4?"end":"middle"}" fill="var(--mu)">${gv.mode==="age"?Math.round(v)+"d":fmtD(v)}</text>`).join("")
  +(gv.mode==="age"&&x1>0?`<line x1="${X(ea)}" y1="${Y(ex(ea))}" x2="${X(x1)}" y2="${Y(ex(x1))}" stroke="var(--mu)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${X(x1)-4}" y="${Y(ex(x1))-6}" font-size="11" text-anchor="end" fill="var(--mu)">expected</text>`:"")
  +vis.map(s=>`<polyline points="${s.p.map(p=>X(p.x).toFixed(1)+","+Y(p.g).toFixed(1)).join(" ")}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>`+s.p.map(p=>`<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.g).toFixed(1)}" r="2.5" fill="${s.c}"/>`).join("")).join("")+`</svg>`;}
 const chip=s=>`<button class="chip ${gv.hidden[s.k.id]?"off":""}" onclick="gTog('${s.k.id}')"><i style="background:${s.c}"></i>${nm(s.k)} <span class="mu">${wtTxt(s.p[s.p.length-1].g)}</span></button>`;
 const gb=byGroup(ser.map(x=>x.k)),gn=gb.some(b=>b.name);h+='</div>';
 gb.forEach(b=>{const ss=b.ks.map(k=>ser.find(x=>x.k===k));if(gn){const allOn=ss.every(x=>!gv.hidden[x.k.id]);h+=`<div style="margin-top:10px"><button class="chip" style="font-weight:700" onclick="gTogG('${encQ(b.name)}')">🐾 ${b.name?esc(b.name):"No litter"} · ${allOn?"hide all":"show all"}</button></div>`}h+='<div>'+ss.map(chip).join("")+'</div>'});
 if(gv.mode==="age")h+='<p class="mu">“By age” lines kittens up by days since birth, so different litters are comparable. The dashed line is the expected weight for each age (rule of thumb, set in Settings).</p>';
 return h;}
function gMode(m){gv.mode=m;render(1);}
function gTogG(enc){const g=decodeURIComponent(enc).toLowerCase(),ks=S.kittens.filter(k=>!k.archived&&grpOf(k).toLowerCase()===g),on=ks.every(k=>!gv.hidden[k.id]);ks.forEach(k=>gv.hidden[k.id]=on);render(1);}
function gTog(id){gv.hidden[id]=!gv.hidden[id];render(1);}
