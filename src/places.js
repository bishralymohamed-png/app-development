
/* ================= PLACES, EQUIPMENT PHOTOS, DAY-BY-DAY PLAN, FIRST-RUN SETUP ================= */
const EQUIP=[['barbell','Barbell & plates'],['rack','Squat or power rack'],['bench','Bench'],['dumbbells','Dumbbells'],['kettlebell','Kettlebells'],['cable','Cable machine'],['latpd','Lat pulldown machine'],['pullup','Pull-up bar'],['legpress','Leg press'],['legcurl','Leg curl machine'],['calfmachine','Calf raise machine'],['pecdeck','Pec deck / rear delt machine'],['trapbar','Trap bar'],['box','Plyo box or sturdy step'],['medball','Medicine ball'],['bands','Resistance bands'],['foamroller','Foam roller'],['space','Room to run (10 m or more)']];
const EQN=Object.fromEntries(EQUIP);
// What each library exercise needs. A nested array means "any one of these". Anything not listed needs nothing.
const REQ={bench:['barbell','bench'],incdb:['dumbbells','bench'],dbbench:['dumbbells','bench'],cablefly:['cable'],ohp:[['dumbbells','barbell']],latraise:['cable'],dblat:['dumbbells'],revpec:[['pecdeck','cable','bands']],pullup:['pullup'],csrow:[['dumbbells','barbell'],'bench'],latpd:[['latpd','cable']],cabrow:['cable'],dbrow:['dumbbells'],incurl:['dumbbells','bench'],hammer:['dumbbells'],dbcurl:['dumbbells'],pushdown:[['cable','bands']],ohtri:[['dumbbells','cable']],wristcurl:[['dumbbells','barbell']],squat:['barbell','rack'],front:['barbell','rack'],bss:[['bench','box']],goblet:[['dumbbells','kettlebell']],legpress:['legpress'],rdl:[['barbell','dumbbells']],hamcurl:['legcurl'],trapdl:['trapbar'],hipthrust:[['bench','box']],seatcalf:[['calfmachine','dumbbells']],hangknee:['pullup'],hangleg:['pullup'],sprint:['space'],box:['box'],broad:['space'],medball:['medball'],latbound:['space'],flysprint:['space'],shuffle:['space'],cod:['space'],decel:['space'],reaction:['space'],foamroll:['foamroller']};
const svgI=p=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>';
const PIN='<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>';
const LOCK='<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

/* ---------- equipment logic ---------- */
const curLoc=()=>ST.locations.find(l=>l.id===ST.locId)||null;
function eqSet(loc){loc=loc===undefined?curLoc():loc;return loc?new Set(loc.equip):null}
const needs=id=>EX[id]&&EX[id].custom?[]:(REQ[id]||[]);
function canDo(id,eq){if(eq===undefined)eq=eqSet();if(!eq)return true;return needs(id).every(r=>Array.isArray(r)?r.some(x=>eq.has(x)):eq.has(r))}
function missingFor(id,eq){if(eq===undefined)eq=eqSet();if(!eq)return[];return needs(id).filter(r=>Array.isArray(r)?!r.some(x=>eq.has(x)):!eq.has(r)).map(r=>Array.isArray(r)?r.map(x=>EQN[x]).join(' or '):EQN[r])}
function altFor(id,eq,used){
  const e=EX[id];if(!e)return null;used=used||new Set();
  const ok=x=>x&&EX[x]&&x!==id&&!used.has(x)&&!EX[x].custom&&canDo(x,eq);
  const a=(e.alts||[]).find(ok);if(a)return a;
  const score=x=>(x.group===e.group?4:0)+x.prim.filter(m=>e.prim.includes(m)).length*2+(x.sec||[]).filter(m=>e.prim.includes(m)).length;
  const c=Object.values(EX).filter(x=>ok(x.id)&&x.mode===e.mode).sort((p,q)=>score(q)-score(p));
  return c.length&&score(c[0])>0?c[0].id:null;
}
// Swap anything the current place can't do for the closest exercise it can.
function adaptItems(items){
  const eq=eqSet();items=items.filter(i=>EX[i.exId]);if(!eq)return items.map(i=>({...i}));
  const used=new Set(items.map(i=>i.exId).filter(id=>canDo(id,eq)));
  return items.map(i=>{if(canDo(i.exId,eq))return{...i};const a=altFor(i.exId,eq,used);if(a){used.add(a);return{...i,exId:a,from:i.exId}}return{...i,skip:true,from:i.exId}});
}
function buildExs(items,skipped){
  return adaptItems(items).filter(i=>{if(i.skip){skipped.push(i.from);return false}return true}).map(i=>{const x=makeEx(i.exId,i.sets,i.reps,i.rest);if(i.from)x.from=i.from;return x});
}

/* ---------- where am I ---------- */
function distM(a,b){const R=6371e3,t=Math.PI/180,dLat=(b.lat-a.lat)*t,dLng=(b.lng-a.lng)*t,x=Math.sin(dLat/2)**2+Math.cos(a.lat*t)*Math.cos(b.lat*t)*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.sqrt(x))}
function getPos(fresh){return new Promise((res,rej)=>{
  if(!navigator.geolocation)return rej(new Error('This browser cannot share your location.'));
  navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy||0}),
    e=>rej(new Error(e.code===1?'Location permission is off. Allow it for this site in your browser settings.':'Could not get your location. Try again in a moment.')),{enableHighAccuracy:true,timeout:15000,maximumAge:fresh?0:60000});
})}
async function locateMe(quiet){
  const withPos=ST.locations.filter(l=>l.lat!=null);
  if(!withPos.length){if(!quiet)toast('Save a position for a place first: Places → Edit → Save my position here.');return}
  try{
    const p=await getPos(!quiet);let best=null,bd=Infinity;withPos.forEach(l=>{const d=distM(p,l);if(d<bd){bd=d;best=l}});
    if(bd<=Math.max(250,p.acc*1.5)){if(ST.locId!==best.id){ST.locId=best.id;save();route(true)}toast('You are at '+best.name+'. Workouts use the equipment there.')}
    else if(!quiet)toast(`You are not at a saved place. Nearest: ${best.name}, ${bd<1000?Math.round(bd)+' m':(bd/1000).toFixed(1)+' km'} away.`);
  }catch(e){if(!quiet)toast(e.message)}
}
async function autoLocate(){try{if(!navigator.permissions||!ST.locations.some(l=>l.lat!=null))return;const s=await navigator.permissions.query({name:'geolocation'});if(s.state==='granted')locateMe(true)}catch(e){}}
async function savePos(id){
  const l=ST.locations.find(x=>x.id===id);if(!l)return;VW.posBusy=id;route(true);
  try{const p=await getPos(true);l.lat=p.lat;l.lng=p.lng;ST.locId=l.id;save();toast('Position saved for '+l.name+'.')}catch(e){toast(e.message)}
  VW.posBusy=null;route(true);
}

/* ---------- equipment photos ---------- */
function loadImg(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('Could not read that image. Try a JPEG or PNG photo.'));i.src=u})}
function shrink(img,max,q){const s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)}
const SCAN_SYSTEM='You identify exercise equipment in photos for a workout app. Report only equipment you can actually see, using the ids you are given. Put anything else useful for training that is not in the id list in "other" (short names). Describe the room in a few words in "room".';
async function scanPhoto(dataUrl){
  const key=ST.settings.aiKey,schema={type:'object',properties:{equipment:{type:'array',items:{type:'string',enum:EQUIP.map(e=>e[0])}},other:{type:'array',items:{type:'string'}},room:{type:'string'}},required:['equipment','other','room'],additionalProperties:false};
  const body={model:ST.settings.aiModel||'claude-opus-5-6',max_tokens:4000,output_config:{effort:'low',format:{type:'json_schema',schema}},fallbacks:'default',system:SCAN_SYSTEM,
    messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:'image/jpeg',data:dataUrl.split(',')[1]}},{type:'text',text:'Equipment ids: '+EQUIP.map(([k,v])=>k+' = '+v).join('; ')+'.\nWhich of these are in this photo? Use "space" only for clearly visible open ground of 10 metres or more (a field, track, long hallway or big open floor).'}]}]};
  for(let attempt=0;attempt<2;attempt++){
    const res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2026-10-21','anthropic-beta':'server-side-fallback-2026-07-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify(body)});
    let j=null;try{j=await res.json()}catch(e){}
    if(!res.ok){const m=j&&j.error&&j.error.message||'';throw new Error(res.status===401?'The API key was rejected. Check it on the AI Coach page.':res.status===429?'Rate limited or out of credit. Try again shortly.':res.status===529?'The API is busy. Try again in a minute.':(m||'Photo check failed ('+res.status+').'))}
    if(j.stop_reason==='refusal')throw new Error('The photo could not be checked. Try another photo, or tick the equipment yourself.');
    if(j.stop_reason==='schema_enforcement_failed')continue;
    const t=(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('');
    try{const o=JSON.parse(t);return{equipment:(o.equipment||[]).filter(x=>EQN[x]),other:(o.other||[]).slice(0,8),room:String(o.room||'')}}catch(e){if(attempt)throw new Error('Could not read the result. Try again.')}
  }
  throw new Error('Could not read the result. Try again.');
}
async function addPhoto(locId,file){
  const loc=ST.locations.find(l=>l.id===locId);if(!loc||!file)return;
  VW.scan={locId,busy:true,msg:'Reading photo…'};route(true);
  try{
    const img=await loadImg(file),big=shrink(img,1280,.8),thumb=shrink(img,320,.7);
    loc.photos=(loc.photos||[]).concat([{id:uid(),src:thumb,d:todayS()}]).slice(-4);save();
    if(!ST.settings.aiKey){VW.scan={locId,busy:false,msg:'Photo saved. Tick the equipment you can see in it below. If you add an API key on the AI Coach page, the app spots it for you.'};route(true);return}
    VW.scan.msg='Looking for equipment in your photo…';route(true);
    const r=await scanPhoto(big),before=new Set(loc.equip),added=r.equipment.filter(x=>!before.has(x));
    loc.equip=[...new Set([...loc.equip,...r.equipment])];if(r.room)loc.room=r.room;save();
    VW.scan={locId,busy:false,other:r.other,msg:added.length?`Spotted and ticked: ${added.map(x=>EQN[x]).join(', ')}. Untick anything that's wrong.`:r.equipment.length?'Nothing new. Everything in this photo is already ticked.':'No equipment spotted. Try a wider shot, or tick items below.'};
  }catch(e){VW.scan={locId,busy:false,err:1,msg:(e&&e.message)||'Something went wrong with that photo.'}}
  route(true);
}

/* ---------- places page ---------- */
function newLoc(name){const l={id:'l'+uid(),name:name||'New place',equip:[],photos:[],lat:null,lng:null};ST.locations.push(l);ST.locId=l.id;VW.editLoc=l.id;VW.scan=null;save();return l}
function photoStrip(l,del){return(l.photos||[]).length?`<div class="pstrip">${l.photos.map(p=>`<span class="ph"><img src="${p.src}" alt="Equipment photo from ${esc(fmtDate(p.d))}">${del?`<button class="x" data-act="photoDel" data-loc="${l.id}" data-id="${p.id}" aria-label="Delete photo">×</button>`:''}</span>`).join('')}</div>`:''}
const possibleCount=l=>Object.keys(EX).filter(id=>canDo(id,new Set(l.equip))).length;
function locCard(l){
  const on=ST.locId===l.id;
  return`<section class="panel"><div class="row sb" style="align-items:flex-start"><div style="flex:1;min-width:0"><h3>${esc(l.name)} ${on?'<span class="chip p">Training here</span>':''}</h3><p class="tiny muted" style="margin:4px 0 0">${l.equip.length?esc(l.equip.map(x=>EQN[x]).join(' · ')):'Bodyweight only'}</p><p class="tiny muted" style="margin:4px 0 0">${possibleCount(l)} of ${Object.keys(EX).length} exercises possible${l.lat!=null?' · position saved':''}</p>${photoStrip(l)}</div><div class="row">${on?'':`<button class="btn sm pri" data-act="locUse" data-id="${l.id}">Train here</button>`}<button class="btn sm" data-act="locEdit" data-id="${l.id}">Edit</button></div></div></section>`;
}
function locEditor(l,inSetup){
  const sc=VW.scan&&VW.scan.locId===l.id?VW.scan:null,busy=sc&&sc.busy;
  return`<section class="panel hero" id="locEditor">${field('locName','Name of this place',`<input id="locName" data-locname="${l.id}" value="${esc(l.name)}" maxlength="40" placeholder="e.g. Home garage, School gym, Hotel">`)}
  <h4 style="margin-top:16px">Photos of the equipment</h4><p class="small muted" style="margin:4px 0 8px">Take a photo of the room, or one of each piece of equipment.${ST.settings.aiKey?' The app spots what is in it and ticks it below.':' Then tick what you see below.'}</p>
  ${photoStrip(l,true)}
  <div class="row" style="margin-top:8px"><label class="btn pri ${busy?'dis':''}" for="cam-${l.id}" style="cursor:pointer">${svgI('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>')} Take a photo</label><input type="file" id="cam-${l.id}" data-photo="${l.id}" accept="image/*" capture="environment" hidden ${busy?'disabled':''}><label class="btn ${busy?'dis':''}" for="pic-${l.id}" style="cursor:pointer">Choose from photos</label><input type="file" id="pic-${l.id}" data-photo="${l.id}" accept="image/*" hidden ${busy?'disabled':''}></div>
  ${sc?`<div class="note ${sc.err?'bad':''}" style="margin-top:10px" role="status">${busy?'<span class="spin" aria-hidden="true"></span> ':''}${esc(sc.msg)}${sc.other&&sc.other.length?`<div class="tiny muted" style="margin-top:4px">Also seen: ${esc(sc.other.join(', '))}</div>`:''}</div>`:''}
  ${!ST.settings.aiKey?`<p class="tiny muted" style="margin-top:8px">Want the app to recognise equipment from photos? <a href="#coach">Add your API key</a>.</p>`:''}
  <h4 style="margin-top:16px">Equipment here</h4><div class="chips" style="margin-top:6px">${EQUIP.map(([k,v])=>`<label class="chip ${l.equip.includes(k)?'on':''}" style="cursor:pointer"><input type="checkbox" data-eq="${k}" data-loc="${l.id}" ${l.equip.includes(k)?'checked':''} style="width:16px;height:16px"> ${esc(v)}</label>`).join('')}</div>
  <p class="tiny muted" style="margin-top:6px">Bodyweight exercises always count. ${possibleCount(l)} of ${Object.keys(EX).length} exercises are possible here; the rest get swapped for the closest one you can do.</p>
  <h4 style="margin-top:16px">Where it is</h4><p class="small muted" style="margin:4px 0 8px">${l.lat!=null?'Position saved. When you open the app here, it switches to this place by itself.':'Save the position while you are here, and the app picks this place automatically next time.'}</p>
  <div class="row"><button class="btn sm" data-act="locPos" data-id="${l.id}" ${VW.posBusy?'disabled':''}>${svgI(PIN)} ${VW.posBusy===l.id?'Getting position…':l.lat!=null?'Update position':'Save my position here'}</button>${l.lat!=null?`<button class="btn sm" data-act="locPosClear" data-id="${l.id}">Forget position</button>`:''}</div>
  ${inSetup?'':`<div class="row" style="margin-top:18px"><button class="btn pri" data-act="locDone">Done</button>${VW.confirm==='ldel'+l.id?`<button class="btn sm danger" data-act="locDel" data-id="${l.id}">Confirm delete</button><button class="btn sm" data-act="confirmNo">Cancel</button>`:`<button class="btn sm danger" data-act="locDelAsk" data-id="${l.id}">Delete place</button>`}</div>`}</section>`;
}
function viewPlaces(){
  let h=pageHead('Places','Where you train and what is there. Workouts swap exercises to fit the place you are at.',`<button class="btn pri" data-act="locNew">+ Add a place</button>`);
  h+=locBar(true);
  if(!ST.locations.length)return h+emptyBox('No places yet','Add one and take a photo of your equipment.');
  return h+`<div class="stack">${ST.locations.map(l=>VW.editLoc===l.id?locEditor(l):locCard(l)).join('')}</div>`;
}
function locBar(noManage){
  if(!ST.locations.length)return noManage?'':`<div class="locbar"><span class="tiny muted">${svgI(PIN)} No place set: every exercise is shown.</span><a class="btn sm" href="#places">Add where you train</a></div>`;
  const pos=ST.locations.some(l=>l.lat!=null);
  return`<div class="locbar"><label class="lbl" for="locSel">${svgI(PIN)} Training at</label><select id="locSel" data-locsel>${ST.locations.map(l=>`<option value="${l.id}" ${l.id===ST.locId?'selected':''}>${esc(l.name)}</option>`).join('')}<option value="" ${ST.locId?'':'selected'}>Anywhere (all exercises)</option></select>${pos?`<button class="btn sm" data-act="locate">Find where I am</button>`:''}${noManage?'':'<a class="btn sm" href="#places">Places</a>'}</div>`;
}

/* ---------- day-by-day plan ---------- */
function defaultRotation(n){
  const by=k=>(ST.routines.find(r=>r.name===k)||{}).id;
  const names=n<=2?['Full Body A','Full Body B']:n===3?['Push','Pull','Legs']:n===4?['Push','Pull','Legs','Full Body A']:['Push','Pull','Legs','Full Body A','Full Body B'];
  const ids=names.map(by).filter(Boolean);return ids.length?ids:ST.routines.slice(0,Math.max(1,Math.min(n,ST.routines.length))).map(r=>r.id);
}
const planRot=()=>ST.plan?ST.plan.rot.filter(id=>ST.routines.some(r=>r.id===id)):[];
function planDayRoutine(k){const ids=planRot();return ids.length?ST.routines.find(r=>r.id===ids[k%ids.length]):null}
function startPlanDay(){
  const p=ST.plan;if(!p)return;const k=p.done.length;if(k>=p.total)return;
  if(ST.active){if(ST.active.planDay===k){openSession();keepAwake(true);return}toast('Finish or discard the workout that is open first.');openSession();return}
  const r=planDayRoutine(k);if(!r){toast('Your plan has no routines. Set it up again in Settings.');return}
  startWorkout({routine:r.id,planDay:k});
}
function planPanel(){
  const p=ST.plan;
  if(!p)return`<section class="panel hero c8"><div class="lbl">Your plan</div><h2 style="margin:6px 0">No plan yet</h2><p class="small muted">A plan gives you Day 1, Day 2, Day 3… in order. Each day gets a check mark when you finish it, and the next day unlocks.</p><button class="btn pri" data-act="setupAgain">Set up my plan</button></section>`;
  const cur=p.done.length,fin=cur>=p.total,loc=curLoc();
  let h=`<section class="panel hero c8"><div class="row sb"><div class="lbl">Your plan · ${p.weeks} weeks, ${p.perWeek} days a week</div><span class="tiny muted">${cur} of ${p.total} days done</span></div>`;
  if(fin)h+=`<div class="today"><div><div class="big2">All ${p.total} days ✓</div><div class="small muted">Plan complete. Nice work.</div></div><button class="btn pri lg" data-act="planRestart">Start again from Day 1</button></div>`;
  else{const r=planDayRoutine(cur);
    if(!r)h+=`<p class="small" style="margin-top:10px">The routines in your plan were deleted. <button class="linkbtn" data-act="setupAgain">Set up the plan again</button></p>`;
    else{const ad=adaptItems(r.items),sw=ad.filter(i=>i.from&&!i.skip).length,sk=ad.filter(i=>i.skip).length,open=ST.active&&ST.active.planDay===cur&&!ST.active.summary;
      h+=`<div class="today"><div style="min-width:0"><div class="big2">Day ${cur+1}</div><b>${esc(r.name)}</b><div class="small muted">${ad.length-sk} exercises${loc?` · ${sw?sw+' swapped to fit '+esc(loc.name):'all possible at '+esc(loc.name)}`:''}${sk?` · ${sk} skipped (no equipment)`:''}</div></div><button class="btn pri lg" data-act="planStart">${open?'Resume':'Start'} Day ${cur+1}</button></div>`}}
  h+=`<div class="bar" style="margin:14px 0 12px"><i style="width:${100*Math.min(cur,p.total)/p.total}%"></i></div><div class="days" role="list" aria-label="Plan days">`;
  for(let w=0;w<p.weeks;w++){h+=`<div class="wk"><span class="wl">W${w+1}</span><div class="wd" style="grid-template-columns:repeat(${p.perWeek},minmax(0,1fr))">`;
    for(let d=0;d<p.perWeek;d++){const k=w*p.perWeek+d,st=k<cur?'done':k===cur?'cur':'lock',rr=planDayRoutine(k);
      h+=`<button class="day ${st}" role="listitem" data-act="planDay" data-k="${k}" title="Day ${k+1}${rr?': '+esc(rr.name):''}${st==='done'?' (done '+esc(fmtDate(p.done[k].date))+')':st==='lock'?' (locked)':''}" aria-label="Day ${k+1}, ${st==='done'?'completed':st==='cur'?'today':'locked'}">${st==='done'?'<span class="ck" aria-hidden="true">✓</span>':`<span>${k+1}</span>`}${st==='lock'?LOCK:''}</button>`}
    h+=`</div></div>`}
  return h+`</div><p class="tiny muted" style="margin-top:8px">Days unlock in order: tick every set of today's workout to get the check mark and open the next day.</p></section>`;
}
function planDayClick(k){
  const p=ST.plan;if(!p)return;const cur=p.done.length,r=planDayRoutine(k);
  if(k<cur){const d=p.done[k];toast(`Day ${k+1} done on ${fmtLong(d.date)}${r?' ('+r.name+')':''}.`)}
  else if(k===cur)startPlanDay();
  else toast(`Day ${k+1} is locked. Finish Day ${cur+1} first.`);
}

/* ---------- first-run setup ---------- */
function onbHTML(){
  const st=VW.onb||0,s=ST.settings,steps=`<div class="steps" aria-hidden="true">${[0,1,2].map(i=>`<i class="${i<=st?'on':''}"></i>`).join('')}</div>`;
  let h=`<div class="onb-wrap">${steps}`;
  if(st===0){
    h+=pageHead('Let’s start from the beginning','Three quick steps: you, where you train, and your plan. Day 1 is ready at the end.');
    h+=panel('',`${field('set-name','Your name',`<input id="set-name" data-set="name" value="${esc(s.name)}" maxlength="40" placeholder="Optional" autocomplete="given-name">`)}${field('set-units','Units',`<select id="set-units" data-set="units"><option value="lb" ${s.units==='lb'?'selected':''}>Pounds (lb)</option><option value="kg" ${s.units==='kg'?'selected':''}>Kilograms (kg)</option></select>`)}${ST.logs.length?`<p class="small muted">Your ${ST.logs.length} past workout${ST.logs.length===1?' stays':'s stay'} in History.</p>`:''}<div class="row" style="margin-top:12px"><button class="btn pri lg" data-act="onbNext">Next</button></div>`);
  }else if(st===1){
    if(!ST.locations.length)newLoc('Home');
    let l=ST.locations.find(x=>x.id===VW.editLoc);if(!l){l=ST.locations[ST.locations.length-1];VW.editLoc=l.id}
    h+=pageHead('Where do you train?','Take a photo of the equipment in the room. Your workouts will only use what is there.');
    const others=ST.locations.filter(x=>x.id!==l.id);
    if(others.length)h+=`<div class="chips" style="margin-bottom:12px">${others.map(o=>`<button class="chip" data-act="locEdit" data-id="${o.id}">${esc(o.name)} · edit</button>`).join('')}</div>`;
    h+=locEditor(l,true);
    h+=`<div class="row" style="margin-top:14px"><button class="btn" data-act="onbBack">Back</button><button class="btn" data-act="locNew">+ Add another place</button><button class="btn pri lg" data-act="onbNext">Next</button></div>`;
  }else{
    const o=VW.onbPlan||(VW.onbPlan={perWeek:Math.min(6,Math.max(2,+s.goal||3)),weeks:8,rot:defaultRotation(Math.min(6,Math.max(2,+s.goal||3)))});
    const rot=o.rot.filter(id=>ST.routines.some(r=>r.id===id)),eq=eqSet();
    h+=pageHead('Your plan','Days go in order. You only move to the next day after you finish the one before it.');
    h+=panel('',`<div class="grid g2">${field('onbPer','Days a week',`<select id="onbPer" data-onb="perWeek">${[2,3,4,5,6].map(n=>`<option value="${n}" ${o.perWeek===n?'selected':''}>${n}</option>`).join('')}</select>`)}${field('onbWeeks','How long',`<select id="onbWeeks" data-onb="weeks">${[4,6,8,12].map(n=>`<option value="${n}" ${o.weeks===n?'selected':''}>${n} weeks (${n*o.perWeek} days)</option>`).join('')}</select>`)}</div>
    <fieldset class="field" style="border:0;padding:0;margin:12px 0 0"><legend class="lbl" style="margin-bottom:6px">Workouts to rotate through</legend><div class="chips">${ST.routines.map(r=>`<label class="chip ${rot.includes(r.id)?'on':''}" style="cursor:pointer"><input type="checkbox" data-onbrot="${r.id}" ${rot.includes(r.id)?'checked':''} style="width:16px;height:16px"> ${esc(r.name)}</label>`).join('')}</div></fieldset>
    <h4 style="margin-top:14px">First week</h4>${rot.length?`<ol class="small" style="margin:6px 0 0;padding-left:20px">${Array.from({length:o.perWeek},(_,k)=>{const r=ST.routines.find(x=>x.id===rot[k%rot.length]),ad=adaptItems(r.items),sw=ad.filter(i=>i.from&&!i.skip).length;return`<li><b>Day ${k+1}:</b> ${esc(r.name)}${eq&&sw?` <span class="muted">(${sw} swapped for ${esc(curLoc().name)})</span>`:''}</li>`}).join('')}</ol>`:'<p class="small muted">Pick at least one workout.</p>'}
    <p class="tiny muted" style="margin-top:8px">You can edit these workouts any time on the Routines page.</p>`);
    h+=`<div class="row" style="margin-top:14px"><button class="btn" data-act="onbBack">Back</button><button class="btn pri lg" data-act="onbFinish" ${rot.length?'':'disabled'}>Start Day 1</button></div>`;
  }
  return h+`</div>`;
}
function finishSetup(){
  const o=VW.onbPlan,rot=o.rot.filter(id=>ST.routines.some(r=>r.id===id));if(!rot.length){toast('Pick at least one workout.');return}
  ST.plan={id:uid(),weeks:o.weeks,perWeek:o.perWeek,rot,total:o.weeks*o.perWeek,done:[],started:todayS()};
  ST.settings.goal=o.perWeek;ST.onboarded=true;VW.onb=0;VW.onbPlan=null;VW.editLoc=null;VW.scan=null;save();
  if(location.hash!=='#home')location.hash='#home';else route(false);toast('Day 1 is ready.');
}

/* ---------- events for this part ---------- */
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el)return;const id=el.dataset.id,L=()=>ST.locations.find(l=>l.id===id);
  switch(el.dataset.act){
    case'locNew':newLoc();route(true);setTimeout(()=>{const i=$('#locName');if(i){i.focus();i.select()}},30);break;
    case'locEdit':VW.editLoc=id;VW.scan=null;route(true);break;
    case'locDone':VW.editLoc=null;VW.scan=null;route(true);break;
    case'locUse':ST.locId=id;save();route(true);toast('Training at '+(L()||{}).name+'.');break;
    case'locDelAsk':VW.confirm='ldel'+id;route(true);break;
    case'locDel':ST.locations=ST.locations.filter(l=>l.id!==id);if(ST.locId===id)ST.locId=ST.locations[0]?ST.locations[0].id:null;VW.editLoc=null;VW.confirm=null;save();route(true);toast('Place deleted.');break;
    case'locPos':savePos(id);break;
    case'locPosClear':{const l=L();if(l){l.lat=l.lng=null;save();route(true)}break}
    case'photoDel':{const l=ST.locations.find(x=>x.id===el.dataset.loc);if(l){l.photos=l.photos.filter(p=>p.id!==id);save();route(true)}break}
    case'locate':locateMe(false);break;
    case'planStart':startPlanDay();break;
    case'planDay':planDayClick(+el.dataset.k);break;
    case'planRestart':if(ST.plan){ST.plan.done=[];ST.plan.started=todayS();save();route(true);toast('Back to Day 1. Your history is kept.')}break;
    case'planResetAsk':VW.confirm='preset';route(true);break;
    case'setupAgain':ST.onboarded=false;VW.onb=0;VW.onbPlan=null;VW.confirm=null;save();route(false);break;
    case'onbNext':VW.onb=Math.min(2,(VW.onb||0)+1);if(VW.onb===2)VW.scan=null;route(false);break;
    case'onbBack':VW.onb=Math.max(0,(VW.onb||0)-1);route(false);break;
    case'onbFinish':finishSetup();break;
  }
});
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.locname){const l=ST.locations.find(x=>x.id===t.dataset.locname);if(l){l.name=t.value.slice(0,40)||'Place';save()}}});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if(d.eq&&d.loc){const l=ST.locations.find(x=>x.id===d.loc);if(l){l.equip=t.checked?[...new Set([...l.equip,d.eq])]:l.equip.filter(x=>x!==d.eq);save();route(true)}return}
  if(d.photo){const f=t.files&&t.files[0];t.value='';if(f)addPhoto(d.photo,f);return}
  if('locsel' in d){ST.locId=t.value||null;save();route(true);return}
  if(d.onb&&VW.onbPlan){VW.onbPlan[d.onb]=+t.value;if(d.onb==='perWeek')VW.onbPlan.rot=defaultRotation(+t.value);route(true);return}
  if(d.onbrot&&VW.onbPlan){const r=VW.onbPlan.rot.filter(x=>x!==d.onbrot);if(t.checked){const order=ST.routines.map(x=>x.id);r.push(d.onbrot);r.sort((a,b)=>order.indexOf(a)-order.indexOf(b))}VW.onbPlan.rot=r;route(true);return}
});
