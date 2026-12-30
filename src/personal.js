
/* ================= PERSONAL APP ================= */
const ICN={home:IC.dash,routines:IC.cal,exercises:IC.lib,history:'<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8"/>',progress:IC.chart,coach:IC.bolt,settings:IC.gear,places:PIN};
const ROUTES=[['home','Home'],['places','Places'],['routines','Routines'],['exercises','Exercises'],['history','History'],['progress','Progress'],['coach','AI Coach'],['settings','Settings']];
const navIco=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+ICN[k]+'</svg>';
const MODE_FIELDS={lift:[['w','W'],['r','Reps']],power:[['r','Reps'],['w','Load']],carry:[['w','W'],['t','Sec']],hold:[['t','Sec']],sprint:[['t','Sec']],check:[]};
const CUSTOM_TYPES=[['lift','Weight × reps'],['power','Reps (optional load)'],['hold','Time (seconds)'],['carry','Weight × time']];
const AI_MODELS=[['claude-opus-5-6','Claude Opus 5.6 (best)'],['claude-sonnet-5-6','Claude Sonnet 5.6 (faster, cheaper)'],['claude-haiku-5-5','Claude Haiku 5.5 (cheapest)']];

/* ---------- state ---------- */
const KEY='athlete360.personal.v2',OLDKEY='athlete360.v1';
let ST=null,storeOk=true;
function seedRoutines(){
  return [['push','Push'],['pull','Pull'],['legs','Legs'],['fba','Full Body A'],['fbb','Full Body B']].map(([k,n])=>({id:'r'+uid(),name:n,
    items:WORKOUTS[k].ex.filter(x=>EX[x.id]&&!['sprint','check'].includes(EX[x.id].mode)).map(x=>({exId:x.id,sets:Math.max(2,x.sets),reps:x.reps,rest:x.rest||90}))}));
}
function defaults(){return{v:2,settings:{name:'',units:'lb',theme:'dark',sound:true,autoTimer:true,defRest:90,inc:'',goal:3,aiKey:'',aiModel:'claude-opus-5-6'},routines:seedRoutines(),custom:{},logs:[],active:null,bodyweight:[],chat:[],locations:[],locId:null,plan:null,onboarded:false}}
function normalize(s){const d=defaults();if(!s||typeof s!=='object')return d;s.settings=Object.assign(d.settings,s.settings||{});for(const k of Object.keys(d))if(s[k]==null)s[k]=d[k];return s}
function loadState(){
  let s=null;
  try{const raw=localStorage.getItem(KEY);if(raw)s=JSON.parse(raw)}catch(e){storeOk=false}
  if(!s){ // carry over data from the old 12-week version
    try{const o=JSON.parse(localStorage.getItem(OLDKEY)||'null');if(o&&o.logs){s=defaults();s.logs=o.logs||[];s.bodyweight=o.bodyweight||[];
      ['units','theme','sound','autoTimer','name'].forEach(k=>{if(o.settings&&o.settings[k]!=null&&o.settings[k]!=='')s.settings[k]=o.settings[k]})}}catch(e){}
  }
  s=normalize(s);Object.values(s.custom).forEach(registerCustom);return s;
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(ST))}catch(e){if(storeOk){storeOk=false;toast('Browser storage is blocked. Export a backup before closing.')}}}
const WU=()=>ST.settings.units;
const incOf=()=>num(ST.settings.inc)||(WU()==='kg'?2.5:5);
function registerCustom(c){EX[c.id]={id:c.id,name:c.name,group:c.group,prim:c.prim||[],sec:[],pat:c.pat||'',mode:c.mode,how:[],mist:[],safe:'',why:'',hyp:'',ath:'',alts:[],equip:'',custom:true}}

/* ---------- toast ---------- */
let toastT=null;
function toast(msg){const h=$('#toastHost');h.innerHTML='<div class="toast" role="status">'+esc(msg)+'</div>';clearTimeout(toastT);toastT=setTimeout(()=>{h.innerHTML=''},3200)}

/* ---------- log helpers ---------- */
const sortedLogs=()=>[...ST.logs].sort((a,b)=>(a.date+(a.endedAt||0)).localeCompare(b.date+(b.endedAt||0))||(a.endedAt||0)-(b.endedAt||0));
const doneSets=e=>(e.sets||[]).filter(s=>s.done);
const exName=id=>EX[id]?EX[id].name:id;
function histFor(id,excl){const o=[];sortedLogs().forEach(l=>{if(l.id===excl)return;l.exercises.forEach(e=>{if(e.exId===id&&doneSets(e).length)o.push({log:l,ex:e})})});return o}
const e1rm=(w,r)=>{w=num(w)||0;r=num(r)||0;return w>0&&r>0?w*(1+Math.min(r,12)/30):0};
function bestOf(e){let b=null;doneSets(e).forEach(s=>{const v=e1rm(s.w,s.r),w=num(s.w)||0,r=num(s.r)||0;if(!b||v>b.e||(v===b.e&&r>b.r))b={w,r,e:v}});return b}
function bestFor(id,excl){let b=null;histFor(id,excl).forEach(({log,ex})=>{const x=bestOf(ex);if(x&&(!b||x.e>b.e))b={...x,date:log.date}});return b}
function maxWeight(id,excl){let m=0;histFor(id,excl).forEach(({ex})=>doneSets(ex).forEach(s=>{m=Math.max(m,num(s.w)||0)}));return m}
function setText(mode,s){if(!s)return'';const w=num(s.w),r=num(s.r),t=num(s.t);
  if(mode==='lift')return(w?fmtNum(w):'BW')+' × '+(r||'?');if(mode==='power')return(r||'?')+' reps'+(w?' @'+fmtNum(w):'');
  if(mode==='carry')return(w?fmtNum(w):'')+' × '+(t||'?')+'s';if(mode==='hold'||mode==='sprint')return(t||'?')+'s';return'done'}
const logVolume=l=>l.exercises.reduce((a,e)=>a+(e.mode==='lift'?doneSets(e).reduce((b,s)=>b+(num(s.w)||0)*(num(s.r)||0),0):0),0);
const logSets=l=>l.exercises.reduce((a,e)=>a+doneSets(e).length,0);
function parseReps(str){const m=String(str||'').match(/(\d+)\s*(?:[–-]\s*(\d+))?/);return m?{lo:+m[1],hi:+(m[2]||m[1])}:{lo:0,hi:0}}
function suggestion(id,reps){
  const e=EX[id];if(!e||e.mode!=='lift')return null;const h=histFor(id);if(!h.length)return null;
  const last=h[h.length-1].ex,ds=doneSets(last),{hi}=parseReps(reps||last.reps),ws=ds.map(s=>num(s.w)||0),top=Math.max(...ws);
  if(!top)return null;
  const allTop=hi&&ds.filter(s=>(num(s.w)||0)===top).every(s=>(num(s.r)||0)>=hi);
  return allTop?{w:+(top+incOf()).toFixed(2),text:`You hit ${hi} reps on every set at ${fmtNum(top)} ${WU()} last time. Try ${fmtNum(top+incOf())} ${WU()}.`}:{w:top,text:`Last time: ${ds.map(s=>setText('lift',s)).join(', ')}. Beat a rep or two at ${fmtNum(top)} ${WU()}.`};
}
const weekStart=d=>mondayOf(d);
function weeksBack(n){const out=[],m=weekStart(todayS());for(let i=n-1;i>=0;i--)out.push(addDays(m,-7*i));return out}
const logsInWeek=w=>ST.logs.filter(l=>weekStart(l.date)===w);
function weekStreak(){let n=0,w=weekStart(todayS());const g=Math.max(1,+ST.settings.goal||1);if(logsInWeek(w).length<g)w=addDays(w,-7);while(logsInWeek(w).length>=g){n++;w=addDays(w,-7)}return n}

/* ---------- rest timer & wake lock ---------- */
let REST=null,restFired=false,wakeLock=null;
function startRest(sec,label){sec=+sec||0;if(!sec)return;REST={end:Date.now()+sec*1000,total:sec,label:label||'Rest'};restFired=false;renderRest()}
function stopRest(){REST=null;renderRest()}
function renderRest(){
  const h=$('#restHost');if(!REST||!ST.active||ST.active.summary||!VW.sessOpen){h.innerHTML='';return}
  const left=Math.max(0,Math.ceil((REST.end-Date.now())/1000));
  h.innerHTML=`<div class="rest-bar" role="timer" aria-label="Rest timer"><div><div><div class="lbl">${esc(REST.label)}</div><div class="rest-time num" id="restTime">${mmss(left)}</div></div><div class="bar" style="flex:1;min-width:80px"><i id="restFill" style="width:${100*(1-left/REST.total)}%"></i></div><button class="btn sm" data-act="rest-add" data-v="-15">−15s</button><button class="btn sm" data-act="rest-add" data-v="15">+15s</button><button class="btn sm" data-act="rest-stop">Skip</button></div></div>`;
}
async function keepAwake(on){try{if(on&&!wakeLock&&navigator.wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}else if(!on&&wakeLock){await wakeLock.release();wakeLock=null}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ST&&ST.active&&!ST.active.summary)keepAwake(true)});

/* ---------- workout session ---------- */
const VW={editR:null,pick:null,confirm:null,libQ:'',libG:'All',progEx:null,histOpen:null,histMonth:null,sessOpen:false,customForm:null,importMsg:''};
const elapsedSec=()=>{const a=ST.active;if(!a)return 0;return Math.max(0,((a.pausedAt||Date.now())-a.startTs-a.pausedMs)/1000)};
function makeEx(exId,nSets,reps,rest){
  const e=EX[exId],h=histFor(exId),prev=h.length?doneSets(h[h.length-1].ex):[];
  return{iid:uid(),exId,name:e.name,mode:e.mode,reps:reps||'',rest:rest==null?(+ST.settings.defRest||90):rest,note:'',
    sets:Array.from({length:Math.max(1,nSets||3)},(_,i)=>{const p=prev[i]||prev[prev.length-1];return{w:p&&p.w!=null&&['lift','carry','power'].includes(e.mode)?String(p.w):'',r:'',t:'',done:false}})};
}
function startWorkout(src){
  if(ST.active){toast('A workout is already open.');openSession();return}
  let name='Workout',routineId=null,exs=[];const skipped=[],planDay=src&&src.planDay!=null?src.planDay:null,loc=curLoc();
  if(src&&src.routine){const r=ST.routines.find(x=>x.id===src.routine);if(!r)return;name=planDay!=null?`Day ${planDay+1} · ${r.name}`:r.name;routineId=r.id;exs=buildExs(r.items,skipped)}
  else if(src&&src.log){const l=ST.logs.find(x=>x.id===src.log);if(!l)return;name=String(l.name).replace(/^Day \d+ · /,'');routineId=l.routineId||null;exs=buildExs(l.exercises.map(e=>({exId:e.exId,sets:e.sets.length,reps:e.reps,rest:e.rest})),skipped)}
  ST.active={id:uid(),name,routineId,planDay,place:loc?loc.name:null,skipped,startTs:Date.now(),pausedMs:0,pausedAt:null,exs,note:'',finishing:false,summary:null};
  save();openSession();keepAwake(true);
  if(!exs.length)openPicker('session');
}
function finishWorkout(){
  const a=ST.active;if(!a)return;
  const log={id:a.id,date:todayS(),name:a.name,routineId:a.routineId,durationSec:Math.round(elapsedSec()),endedAt:Date.now(),note:a.note||'',prs:[],
    exercises:a.exs.map(x=>({exId:x.exId,name:x.name,mode:x.mode,reps:x.reps,rest:x.rest,note:x.note,sets:x.sets.map(s=>({w:s.w,r:s.r,t:s.t,done:s.done}))}))};
  log.exercises.forEach(x=>{if(x.mode!=='lift')return;const nb=bestOf(x);if(!nb)return;const ob=bestFor(x.exId,log.id),mw=maxWeight(x.exId,log.id);
    if(!ob)return;const heavier=nb.w>mw;if(nb.e>ob.e+0.01||heavier)log.prs.push(`${x.name}: ${nb.w?fmtNum(nb.w)+' '+WU():'BW'} × ${nb.r}${heavier?' (heaviest)':''}`)});
  if(!logSets(log)){toast('Mark at least one set done, or discard the workout.');a.finishing=false;save();renderSession();return}
  if(a.place)log.place=a.place;
  if(a.planDay!=null&&ST.plan){log.planDay=a.planDay+1;log.dayDone=a.planDay===ST.plan.done.length&&allSetsDone(a);if(log.dayDone)ST.plan.done.push({logId:log.id,date:log.date})}
  ST.logs.push(log);a.summary={logId:log.id};a.finishing=false;REST=null;save();renderRest();keepAwake(false);
}
const allSetsDone=a=>a.exs.length>0&&a.exs.every(x=>x.sets.length&&x.sets.every(s=>s.done));
function routineFromActive(){const a=ST.active;return a.exs.map(x=>({exId:x.exId,sets:Math.max(1,x.sets.filter(s=>s.done).length||x.sets.length),reps:x.reps,rest:x.rest}))}
function openSession(){VW.sessOpen=true;renderSession()}
function closeSession(){VW.sessOpen=false;renderSession();route(true)}
function prevFor(x,i){const h=histFor(x.exId,ST.active&&ST.active.id);if(!h.length)return'';const p=doneSets(h[h.length-1].ex);return p[i]?setText(x.mode,p[i]):''}
function setRow(x,s,i){
  const f=MODE_FIELDS[x.mode]||[],n=i+1,pv=prevFor(x,i),rp=parseReps(x.reps);
  const inp=([k,lab])=>`<input id="s-${x.iid}-${i}-${k}" type="number" inputmode="decimal" min="0" step="any" data-f="${k}" data-iid="${x.iid}" data-i="${i}" value="${esc(s[k])}" placeholder="${k==='r'&&rp.hi?esc(x.reps):lab==='W'?WU():lab.toLowerCase()}" aria-label="Set ${n} ${k==='w'?'weight':k==='r'?'reps':'seconds'}">`;
  return`<div class="srow ${f.length<2?'one':''} ${s.done?'fin':''}"><span class="sn">${n}</span><button class="prev" data-act="copyprev" data-iid="${x.iid}" data-i="${i}" ${pv?'':'disabled'} title="Copy last time">${esc(pv||'–')}</button>${f.length?f.map(inp).join(''):'<span class="small muted">Mark when done</span>'}<input type="checkbox" class="done" data-sdone data-iid="${x.iid}" data-i="${i}" ${s.done?'checked':''} aria-label="Set ${n} done"></div>`;
}
function exCard(x,idx,a){
  const e=EX[x.exId],sug=suggestion(x.exId,x.reps),best=e.mode==='lift'?bestFor(x.exId,a.id):null,f=MODE_FIELDS[x.mode]||[];
  let h=`<article class="panel scard" id="ex-${x.iid}"><div class="row sb" style="flex-wrap:nowrap;align-items:flex-start"><div style="min-width:0"><div class="lbl">${esc(e.group)}</div><h3><button class="linkbtn" data-act="ex" data-id="${x.exId}">${esc(x.name)}</button></h3>${x.from?`<div class="tiny muted">In place of ${esc(exName(x.from))}${missingFor(x.from).length?' (needs '+esc(missingFor(x.from).join(', '))+')':''}</div>`:''}</div><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm ic" data-act="exup" data-iid="${x.iid}" ${idx?'':'disabled'} aria-label="Move up">↑</button><button class="btn sm ic" data-act="exdown" data-iid="${x.iid}" ${idx<a.exs.length-1?'':'disabled'} aria-label="Move down">↓</button><button class="btn sm ic" data-act="exswap" data-iid="${x.iid}" aria-label="Swap exercise">⇄</button><button class="btn sm ic danger" data-act="exrmAsk" data-iid="${x.iid}" aria-label="Remove exercise">✕</button></div></div>`;
  if(VW.confirm==='rm'+x.iid)h+=`<div class="note bad row" style="margin-top:8px">Remove ${esc(x.name)} from this workout? <button class="btn sm danger" data-act="exrm" data-iid="${x.iid}">Remove</button><button class="btn sm" data-act="confirmNo">Keep</button></div>`;
  h+=`<div class="chips" style="margin:8px 0 2px">${x.reps?`<span class="chip on">Target ${esc(x.reps)}</span>`:''}<label class="chip">Rest <select data-rest="${x.iid}" aria-label="Rest time">${[0,30,45,60,90,120,150,180,240,300].map(v=>`<option value="${v}" ${+x.rest===v?'selected':''}>${v?mmss(v):'off'}</option>`).join('')}</select></label>${best?`<span class="chip p">Best ${best.w?fmtNum(best.w)+' '+WU():'BW'} × ${best.r}</span>`:''}</div>`;
  if(sug)h+=`<div class="sug" style="margin-top:6px">${esc(sug.text)} <button class="btn sm" data-act="applysug" data-iid="${x.iid}" data-w="${sug.w}">Use ${fmtNum(sug.w)}</button></div>`;
  h+=`<div class="srow head ${f.length<2?'one':''}"><span>Set</span><span>Previous</span>${f.map(([k,l])=>`<span>${l==='W'?WU():l}</span>`).join('')}${f.length?'':'<span></span>'}<span>✓</span></div>`;
  h+=x.sets.map((s,i)=>setRow(x,s,i)).join('');
  h+=`<div class="row" style="margin-top:10px"><button class="btn sm" data-act="addset" data-iid="${x.iid}">+ Set</button>${x.sets.length>1?`<button class="btn sm" data-act="rmset" data-iid="${x.iid}">− Set</button>`:''}</div>`;
  h+=`<textarea class="exnote" id="note-${x.iid}" data-note="${x.iid}" placeholder="Notes (seat height, grip, how it felt)" aria-label="Notes for ${esc(x.name)}">${esc(x.note)}</textarea></article>`;
  return h;
}
function sessionHTML(){
  const a=ST.active;if(!a)return'';
  if(a.summary){const l=ST.logs.find(x=>x.id===a.summary.logId);if(l)return summaryHTML(l,a)}
  const paused=!!a.pausedAt,tot=a.exs.reduce((t,x)=>t+x.sets.length,0),dn=a.exs.reduce((t,x)=>t+x.sets.filter(s=>s.done).length,0);
  let h=`<div class="session" id="sess" role="dialog" aria-modal="true" aria-label="Workout in progress"><div class="s-wrap"><div class="s-head"><div class="row sb" style="flex-wrap:nowrap"><div style="min-width:0;flex:1"><label class="lbl" for="sessName">Workout</label><input id="sessName" class="titlein" data-sessname value="${esc(a.name)}" aria-label="Workout name"></div><div class="rest-time num" id="elapsed" aria-label="Elapsed time">${mmss(elapsedSec())}</div></div>
  <div class="row" style="margin-top:10px"><button class="btn sm pri" data-act="sess-finish">Finish</button><button class="btn sm" data-act="sess-pause">${paused?'Resume':'Pause'}</button><button class="btn sm" data-act="sess-min">Minimize</button><button class="btn sm danger" data-act="sess-discardAsk">Discard</button><span class="chip num">${dn}/${tot} sets</span>${a.planDay!=null&&ST.plan?`<span class="chip p">Day ${a.planDay+1} of ${ST.plan.total}</span>`:''}${a.place?`<span class="chip">${esc(a.place)}</span>`:''}<label class="chip" style="cursor:pointer"><input type="checkbox" data-set="autoTimer" ${ST.settings.autoTimer?'checked':''} style="width:16px;height:16px"> Auto rest</label></div><div class="bar" style="margin-top:10px"><i style="width:${tot?100*dn/tot:0}%"></i></div></div>`;
  if(paused)h+=`<div class="note warn" style="margin-bottom:12px">Paused. The clock is stopped.</div>`;
  if(a.skipped&&a.skipped.length)h+=`<div class="note" style="margin-bottom:12px">Left out at ${esc(a.place||'this place')}, no equipment for it or a close swap: ${esc(a.skipped.map(exName).join(', '))}.</div>`;
  if(VW.confirm==='discard')h+=`<div class="note bad row" style="margin-bottom:12px">Discard this workout? Nothing will be saved. <button class="btn sm danger" data-act="sess-discardYes">Discard</button><button class="btn sm" data-act="confirmNo">Keep going</button></div>`;
  if(a.finishing)h+=`<div class="panel hero" style="margin-bottom:14px"><h3>Finish and save?</h3><p class="small" style="margin:8px 0">${dn} of ${tot} sets done. Sets not ticked are not counted.</p>${a.planDay!=null&&ST.plan?(allSetsDone(a)?`<div class="note good" style="margin-bottom:8px">Every set is ticked. Day ${a.planDay+1} gets its check mark and Day ${a.planDay+2>ST.plan.total?'':a.planDay+2} unlocks.</div>`:`<div class="note warn" style="margin-bottom:8px">${tot-dn} set${tot-dn===1?' is':'s are'} not ticked, so Day ${a.planDay+1} won't get its check mark. It stays as your next workout until you finish all of it.</div>`):''}<div class="row"><button class="btn pri" data-act="sess-save">Save workout</button><button class="btn" data-act="sess-keep">Keep training</button></div></div>`;
  h+=a.exs.length?a.exs.map((x,i)=>exCard(x,i,a)).join(''):emptyBox('No exercises yet','Add the first exercise to start logging.');
  h+=`<button class="btn wide" data-act="pickOpen" data-ctx="session">+ Add exercise</button>`;
  h+=`<div class="field" style="margin-top:14px"><label for="sess-note">Workout notes</label><textarea id="sess-note" data-sessnote placeholder="Energy, sleep, anything for next time">${esc(a.note)}</textarea></div><div class="row" style="margin-top:14px"><button class="btn pri" data-act="sess-finish">Finish workout</button></div></div></div>`;
  return h;
}
function logDetail(l){
  return l.exercises.map(e=>{const ds=doneSets(e);return`<div class="hx"><div class="row sb"><b>${esc(e.name)}</b><span class="tiny muted">${ds.length}/${e.sets.length} sets</span></div><div class="chips" style="margin-top:4px">${ds.map(s=>`<span class="chip num">${esc(setText(e.mode,s))}</span>`).join('')||'<span class="tiny muted">No sets done</span>'}</div>${e.note?`<div class="tiny muted" style="margin-top:4px">${esc(e.note)}</div>`:''}</div>`}).join('')+(l.note?`<p class="small muted" style="margin-top:8px">${esc(l.note)}</p>`:'');
}
function summaryHTML(l,a){
  const vol=logVolume(l),r=l.routineId&&ST.routines.find(x=>x.id===l.routineId);
  let h=`<div class="session" id="sess" role="dialog" aria-modal="true" aria-label="Workout summary"><div class="s-wrap" style="padding-top:max(20px,env(safe-area-inset-top,0px))"><div class="lbl">Workout saved</div><h1>${esc(l.name)}</h1><p class="muted">${fmtLong(l.date)}${l.place?' · '+esc(l.place):''}</p>${l.planDay?(l.dayDone?`<div class="panel hero dayok" style="margin-top:14px"><span class="bigck" aria-hidden="true">✓</span><div><h3>Day ${l.planDay} complete</h3><p class="small" style="margin:4px 0 0">${ST.plan&&ST.plan.done.length>=ST.plan.total?'That was the last day of your plan.':'Day '+(l.planDay+1)+' is unlocked.'}</p></div></div>`:`<div class="note warn" style="margin-top:14px">Saved to History, but Day ${l.planDay} is not checked off because some sets weren't ticked. Day ${l.planDay} stays as your next workout.</div>`):''}<div class="grid g4" style="margin:16px 0">${[[mmss(l.durationSec),'Duration'],[logSets(l),'Sets done'],[vol?fmtNum(Math.round(vol)):'–','Volume ('+WU()+')'],[l.prs.length,'New records']].map(c=>`<div class="panel stat"><b class="num">${c[0]}</b><span>${c[1]}</span></div>`).join('')}</div>`;
  if(l.prs.length)h+=`<div class="panel hero" style="margin-bottom:14px"><h3>New personal records</h3><div class="chips" style="margin-top:8px">${l.prs.map(p=>`<span class="chip p">${esc(p)}</span>`).join('')}</div></div>`;
  h+=panel('Exercises',logDetail(l));
  h+=`<div class="row" style="margin-top:16px"><button class="btn pri" data-act="sum-close">Done</button>${r?`<button class="btn" data-act="sum-updR">Update "${esc(r.name)}" to match</button>`:`<button class="btn" data-act="sum-saveR">Save as a routine</button>`}</div></div></div>`;
  return h;
}
function renderSession(){
  const host=$('#sessionHost');
  if(!ST.active||!VW.sessOpen){host.innerHTML='';document.body.style.overflow='';renderRest();renderResume();return}
  const old=$('#sess'),sc=old?old.scrollTop:0,ae=document.activeElement,id=ae&&ae.id,ss=ae&&ae.selectionStart;
  host.innerHTML=sessionHTML();document.body.style.overflow='hidden';
  const n=$('#sess');if(n){n.scrollTop=sc;if(id){const el=document.getElementById(id);if(el&&el!==document.body){try{el.focus({preventScroll:true});if(ss!=null&&el.setSelectionRange)el.setSelectionRange(ss,ss)}catch(e){}}}}
  renderRest();renderResume();
}
function renderResume(){const h=$('#resumeHost');if(!h)return;const a=ST.active;h.innerHTML=a&&!a.summary&&!VW.sessOpen?`<button class="resume" data-act="resume"><span class="dot"></span><span class="rn"><b>${esc(a.name)}</b></span><span class="num" id="elapsed2">${mmss(elapsedSec())}</span><span class="num rmini" id="restMini"></span><span class="btn sm pri">Resume</span></button>`:''}

/* ---------- exercise picker & custom exercises ---------- */
function openPicker(ctx,iid){VW.pick={ctx,iid:iid||null,q:'',g:'All',here:!!curLoc()};renderModal()}
function pickList(){
  const p=VW.pick,q=p.q.toLowerCase();
  const list=Object.values(EX).filter(e=>(p.g==='All'||e.group===p.g||(p.g==='Mine'&&e.custom))&&(!q||(e.name+' '+e.group+' '+e.prim.map(m=>MUSC[m]).join(' ')).toLowerCase().includes(q))&&(!p.here||canDo(e.id)));
  const used=new Set(ST.logs.flatMap(l=>l.exercises.map(e=>e.exId)));
  list.sort((a,b)=>(used.has(b.id)-used.has(a.id))||a.name.localeCompare(b.name));
  return list.length?list.map(e=>`<button class="pitem" data-act="pickEx" data-id="${e.id}"><span><b>${esc(e.name)}</b><span class="tiny muted"> ${esc(e.group)}${e.custom?' · custom':''}</span></span>${!canDo(e.id)?`<span class="tiny muted">needs ${esc(missingFor(e.id).join(', '))}</span>`:used.has(e.id)?'<span class="tiny muted">used</span>':''}</button>`).join(''):`<div class="empty"><b>No match</b>Create it as your own exercise.</div>`;
}
function pickerHTML(){
  const p=VW.pick;
  return`<div class="overlay" data-act="closeModal" data-bg="1"><div class="modal pick" role="dialog" aria-modal="true" aria-label="Choose an exercise"><div class="row sb" style="margin-bottom:10px"><h2>${p.ctx==='session'||p.ctx==='radd'?'Add exercise':'Swap exercise'}</h2><button class="btn sm" data-act="closeModal">Close</button></div><input type="search" id="pickQ" value="${esc(p.q)}" placeholder="Search name or muscle" autocomplete="off" aria-label="Search exercises"><div class="chips" style="margin:10px 0">${['All','Mine',...GROUPS].map(g=>`<button class="chip" data-act="pickG" data-v="${esc(g)}" aria-pressed="${g===p.g}">${esc(g)}</button>`).join('')}</div>${curLoc()?`<label class="check" style="margin-bottom:8px"><input type="checkbox" data-pickhere ${p.here?'checked':''}><span>Only what I can do at ${esc(curLoc().name)}</span></label>`:''}<div id="pickList" class="plist">${pickList()}</div><button class="btn wide" style="margin-top:10px" data-act="customNew">+ Create my own exercise</button></div></div>`;
}
function customHTML(){
  const c=VW.customForm;
  return`<div class="overlay" data-act="closeModal" data-bg="1"><div class="modal" role="dialog" aria-modal="true" aria-label="Custom exercise" style="max-width:520px"><div class="row sb" style="margin-bottom:10px"><h2>${c.id?'Edit':'New'} exercise</h2><button class="btn sm" data-act="closeModal">Close</button></div><form id="customForm" class="stack">
  ${field('cuName','Name',`<input id="cuName" required maxlength="60" value="${esc(c.name||'')}" placeholder="e.g. Hack squat">`)}
  ${field('cuGroup','Muscle group',`<select id="cuGroup">${GROUPS.map(g=>`<option ${g===(c.group||'Chest')?'selected':''}>${esc(g)}</option>`).join('')}</select>`)}
  ${field('cuMode','What you track',`<select id="cuMode">${CUSTOM_TYPES.map(([k,l])=>`<option value="${k}" ${k===(c.mode||'lift')?'selected':''}>${l}</option>`).join('')}</select>`)}
  <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="lbl" style="margin-bottom:6px">Main muscles (for the diagram and weekly totals)</legend><div class="chips">${Object.entries(MUSC).map(([k,v])=>`<label class="chip"><input type="checkbox" name="cuM" value="${k}" ${(c.prim||[]).includes(k)?'checked':''} style="width:16px;height:16px"> ${esc(v)}</label>`).join('')}</div></fieldset>
  <div class="row"><button class="btn pri" type="submit">Save exercise</button></div></form></div></div>`;
}
function saveCustom(){
  const name=$('#cuName').value.trim();if(!name){toast('Give the exercise a name.');return}
  const c={id:VW.customForm.id||'c_'+uid(),name,group:$('#cuGroup').value,mode:$('#cuMode').value,prim:$$('input[name="cuM"]:checked').map(i=>i.value)};
  ST.custom[c.id]=c;registerCustom(c);save();const back=VW.customForm.back;VW.customForm=null;toast('Saved '+name+'.');
  if(back&&VW.pick){choosePicked(c.id)}else{renderModal();route(true)}
}
function choosePicked(id){
  const p=VW.pick;VW.pick=null;renderModal();if(!p||!EX[id])return;
  if(p.ctx==='session'&&ST.active){ST.active.exs.push(makeEx(id,3,'',null));save();renderSession();setTimeout(()=>{const el=$('#sess');if(el)el.scrollTop=el.scrollHeight},30)}
  else if(p.ctx==='swap'&&ST.active){const i=ST.active.exs.findIndex(x=>x.iid===p.iid);if(i>=0){const o=ST.active.exs[i],n=makeEx(id,o.sets.length,o.reps,o.rest);n.iid=o.iid;ST.active.exs[i]=n;save();renderSession()}}
  else if(p.ctx==='radd'){const r=ST.routines.find(x=>x.id===VW.editR);if(r){r.items.push({exId:id,sets:3,reps:EX[id].mode==='lift'?'8–12':'',rest:+ST.settings.defRest||90});save();route(true)}}
  else if(p.ctx==='rswap'){const r=ST.routines.find(x=>x.id===VW.editR);if(r&&r.items[+p.iid]){r.items[+p.iid].exId=id;save();route(true)}}
}
function exModalHTML(id){
  const e=EX[id];if(!e)return'';
  const h=histFor(id),best=e.mode==='lift'?bestFor(id):null,mw=maxWeight(id);
  let s=`<div class="overlay" data-act="closeModal" data-bg="1"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="exT"><div class="row sb" style="margin-bottom:12px"><div><div class="lbl">${esc(e.group)}${e.custom?' · your exercise':''}</div><h2 id="exT">${esc(e.name)}</h2></div><button class="btn sm" data-act="closeModal">Close</button></div>`;
  s+=`<div class="grid g4" style="margin-bottom:14px">${[[h.length,'Sessions'],[best?(best.w?fmtNum(best.w):'BW')+' × '+best.r:'–','Best set'],[best&&best.e?fmtNum(Math.round(best.e)):'–','Est. 1-rep max'],[mw?fmtNum(mw):'–','Heaviest ('+WU()+')']].map(c=>`<div class="stat"><b class="num">${c[0]}</b><span>${c[1]}</span></div>`).join('')}</div>`;
  if(e.mode==='lift'&&h.length>1)s+=lineChart({points:h.slice(-20).map(({log,ex})=>{const b=bestOf(ex);return{x:fmtDate(log.date),y:Math.round(b.e||b.w),tip:`${fmtDate(log.date)}: ${setText('lift',b)} (e1RM ${Math.round(b.e)})`}}),label:'Estimated 1-rep max over time',h:200});
  if(h.length)s+=`<h4 style="margin-top:10px">Recent sessions</h4>${h.slice(-5).reverse().map(({log,ex})=>`<div class="hx"><span class="tiny muted">${fmtDate(log.date)} · ${esc(log.name)}</span><div class="chips" style="margin-top:4px">${doneSets(ex).map(x=>`<span class="chip num">${esc(setText(e.mode,x))}</span>`).join('')}</div></div>`).join('')}`;
  if(e.pat||e.prim.length)s+=`<div class="grid g2" style="margin-top:14px">${e.pat?`<div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div style="flex:1;min-width:0"><div class="lbl">Start</div>${figure(e.pat,'A')}</div><div style="flex:1;min-width:0"><div class="lbl">Finish</div>${figure(e.pat,'B')}</div></div>`:''}<div>${anatomy(e.prim,e.sec)}<div class="chips" style="margin-top:6px">${e.prim.map(m=>`<span class="chip p">${MUSC[m]}</span>`).join('')}${e.sec.map(m=>`<span class="chip on">${MUSC[m]}</span>`).join('')}</div></div></div>`;
  if(e.how.length)s+=`<div class="grid g2" style="margin-top:14px"><div><h4>How to do it</h4><ol style="margin:6px 0 0;padding-left:20px">${e.how.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div><div><h4>Common mistakes</h4><ul style="margin:6px 0 0;padding-left:20px">${e.mist.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>${e.safe?`<div class="note warn small" style="margin-top:10px"><b>Safety.</b> ${esc(e.safe)}</div>`:''}</div></div>`;
  if(e.alts&&e.alts.length)s+=`<div style="margin-top:12px"><h4>Similar exercises</h4><div class="chips" style="margin-top:6px">${e.alts.filter(a=>EX[a]).map(a=>`<button class="chip" data-act="ex" data-id="${a}">${esc(EX[a].name)}</button>`).join('')}</div></div>`;
  s+=`<div class="row" style="margin-top:14px">${e.custom?`<button class="btn sm" data-act="customEdit" data-id="${id}">Edit</button>${VW.confirm==='cdel'+id?`<span class="note bad row">Delete this exercise? Past logs keep its name. <button class="btn sm danger" data-act="customDel" data-id="${id}">Delete</button><button class="btn sm" data-act="confirmNo">Cancel</button></span>`:`<button class="btn sm danger" data-act="customDelAsk" data-id="${id}">Delete</button>`}`:`<a class="btn sm" href="https://www.youtube.com/results?search_query=${encodeURIComponent(e.name+' proper form')}" target="_blank" rel="noopener">Find form videos</a>`}</div></div></div>`;
  return s;
}
function renderModal(){
  const h=$('#modalHost');
  if(VW.customForm)h.innerHTML=customHTML();else if(VW.pick)h.innerHTML=pickerHTML();else if(VW.exOpen)h.innerHTML=exModalHTML(VW.exOpen);else h.innerHTML='';
}
function closeModal(){if(VW.customForm){VW.customForm=null}else if(VW.pick){VW.pick=null}else VW.exOpen=null;if(VW.confirm&&String(VW.confirm).startsWith('cdel'))VW.confirm=null;renderModal()}

/* ---------- views ---------- */
function pageHead(t,sub,right){return`<header class="page-h"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div>${right||''}</header>`}
function panel(title,body,o){o=o||{};return`<section class="panel ${o.cls||''}" ${o.id?`id="${o.id}"`:''}>${title?`<div class="ph"><h3>${title}</h3>${o.right||''}</div>`:''}${body}</section>`}
function field(id,label,inner,help){return`<div class="field"><label for="${id}">${label}</label>${inner}${help?`<span class="tiny muted">${help}</span>`:''}</div>`}
const routineSummary=r=>r.items.length?r.items.map(i=>exName(i.exId)).join(' · '):'No exercises yet';
function heatmap(){
  const weeks=weeksBack(16),days=new Map();ST.logs.forEach(l=>days.set(l.date,(days.get(l.date)||0)+1));
  return`<div class="heat" role="img" aria-label="Training days over the last 16 weeks">${weeks.map(w=>`<div class="hcol">${[0,1,2,3,4,5,6].map(i=>{const d=addDays(w,i),n=days.get(d)||0,fut=d>todayS();return`<span class="hd ${n?'on':''} ${d===todayS()?'today':''} ${fut?'fut':''}" title="${fmtDate(d)}${n?': '+n+' workout'+(n>1?'s':''):''}"></span>`}).join('')}</div>`).join('')}</div><div class="row sb tiny muted" style="margin-top:6px"><span>${fmtDate(weeks[0])}</span><span>Today</span></div>`;
}
function viewHome(){
  const nm=ST.settings.name,wk=weekStart(todayS()),thisWk=logsInWeek(wk),goal=Math.max(1,+ST.settings.goal||3),last=sortedLogs().slice(-1)[0];
  const hr=new Date().getHours(),greet=hr<12?'Good morning':hr<18?'Good afternoon':'Good evening';
  let h=pageHead(`${greet}${nm?', '+esc(nm):''}`,fmtLong(todayS()));
  h+=locBar();
  h+=`<div class="grid home">`+planPanel();
  h+=`<section class="panel c4"><div class="lbl">This week</div><div class="big num">${thisWk.length}<small>/${goal}</small></div><div class="bar" style="margin:8px 0 10px"><i style="width:${Math.min(100,100*thisWk.length/goal)}%"></i></div><div class="grid" style="grid-template-columns:1fr 1fr;gap:10px"><div class="stat"><b class="num">${weekStreak()}</b><span>Week streak</span></div><div class="stat"><b class="num">${fmtNum(Math.round(thisWk.reduce((a,l)=>a+logVolume(l),0)))}</b><span>Volume (${WU()})</span></div></div></section></div>`;
  h+=`<div class="grid g2" style="margin-top:16px"><section class="panel"><div class="lbl">Extra workout</div><p class="tiny muted" style="margin:4px 0 0">Doesn't count toward your plan days.</p><div class="rgrid">${ST.routines.slice(0,6).map(r=>`<button class="rbtn" data-act="startR" data-id="${r.id}"><b>${esc(r.name)}</b><span>${r.items.length} exercises</span></button>`).join('')}<button class="rbtn empty" data-act="startEmpty"><b>+ Empty workout</b><span>Add exercises as you go</span></button></div>${ST.routines.length>6?`<a class="tiny" href="#routines">All ${ST.routines.length} routines</a>`:''}</section>`;
  h+=panel('Training days',heatmap());
  h+=panel('Last workout',last?`<div class="row sb"><div><b>${esc(last.name)}</b><div class="tiny muted">${fmtLong(last.date)} · ${mmss(last.durationSec)} · ${logSets(last)} sets</div></div><button class="btn sm" data-act="repeat" data-id="${last.id}">Repeat</button></div><div style="margin-top:10px">${logDetail(last)}</div>`:emptyBox('No workouts yet','Pick a routine above or start an empty workout.'));
  const prs=sortedLogs().filter(l=>l.prs&&l.prs.length).slice(-4).reverse();
  if(prs.length)h+=panel('Recent records',prs.map(l=>`<div class="hx"><span class="tiny muted">${fmtDate(l.date)}</span><div class="chips" style="margin-top:4px">${l.prs.map(p=>`<span class="chip p">${esc(p)}</span>`).join('')}</div></div>`).join(''));
  const bw=[...ST.bodyweight].sort((a,b)=>a.d<b.d?-1:1),lb=bw[bw.length-1];
  h+=panel('Bodyweight',`<div class="row" style="align-items:flex-end">${lb?`<div class="stat"><b class="num">${fmtNum(lb.w)} <small>${WU()}</small></b><span>${fmtDate(lb.d)}${bw.length>1?` · ${(lb.w-bw[bw.length-2].w>=0?'+':'')+fmtNum(round1(lb.w-bw[bw.length-2].w))} since last`:''}</span></div>`:''}<form class="row" id="bwQuick" style="flex:1;flex-wrap:nowrap;min-width:200px"><input id="bwq" type="number" inputmode="decimal" step="any" min="0" placeholder="Today (${WU()})" aria-label="Today's bodyweight"><button class="btn" type="submit">Log</button></form></div>`);
  h+=`</div>`;
  return h;
}
function viewRoutines(){
  let h=pageHead('Routines','Your saved workouts. Edit them any time, or start one.',`<button class="btn pri" data-act="rNew">+ New routine</button>`);
  if(!ST.routines.length)return h+emptyBox('No routines','Create one, or log an empty workout and save it as a routine.');
  h+=`<div class="stack">${ST.routines.map((r,ri)=>{
    if(VW.editR===r.id)return routineEditor(r);
    return`<section class="panel"><div class="row sb" style="align-items:flex-start"><div style="min-width:0;flex:1"><h3>${esc(r.name)}</h3><p class="small muted" style="margin:4px 0 0">${esc(routineSummary(r))}</p><p class="tiny muted" style="margin:6px 0 0">${r.items.length} exercises · ${r.items.reduce((a,i)=>a+(+i.sets||0),0)} sets</p></div><div class="row"><button class="btn pri sm" data-act="startR" data-id="${r.id}">Start</button><button class="btn sm" data-act="rEdit" data-id="${r.id}">Edit</button><button class="btn sm" data-act="rDup" data-id="${r.id}">Duplicate</button>${VW.confirm==='rdel'+r.id?`<button class="btn sm danger" data-act="rDel" data-id="${r.id}">Confirm delete</button><button class="btn sm" data-act="confirmNo">Cancel</button>`:`<button class="btn sm danger" data-act="rDelAsk" data-id="${r.id}">Delete</button>`}</div></div></section>`}).join('')}</div>`;
  return h;
}
function routineEditor(r){
  return`<section class="panel hero" id="rEditor"><div class="field"><label for="rName">Routine name</label><input id="rName" data-rname="${r.id}" value="${esc(r.name)}" maxlength="50"></div>
  <div class="stack" style="margin-top:12px">${r.items.map((it,i)=>`<div class="ritem"><div class="row sb" style="flex-wrap:nowrap"><button class="linkbtn" data-act="rSwap" data-i="${i}"><b>${i+1}. ${esc(exName(it.exId))}</b></button><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn sm ic" data-act="rUp" data-i="${i}" ${i?'':'disabled'} aria-label="Move up">↑</button><button class="btn sm ic" data-act="rDown" data-i="${i}" ${i<r.items.length-1?'':'disabled'} aria-label="Move down">↓</button><button class="btn sm ic danger" data-act="rRm" data-i="${i}" aria-label="Remove">✕</button></div></div>
    <div class="rfields"><label>Sets<input id="ri-${i}-s" type="number" min="1" max="20" inputmode="numeric" data-ri="${i}.sets" value="${esc(it.sets)}"></label><label>Target<input id="ri-${i}-r" data-ri="${i}.reps" value="${esc(it.reps)}" placeholder="8–12" maxlength="20"></label><label>Rest<select id="ri-${i}-t" data-ri="${i}.rest">${[0,30,45,60,90,120,150,180,240,300].map(v=>`<option value="${v}" ${+it.rest===v?'selected':''}>${v?mmss(v):'off'}</option>`).join('')}</select></label></div></div>`).join('')||'<p class="small muted">No exercises yet.</p>'}</div>
  <div class="row" style="margin-top:12px"><button class="btn" data-act="pickOpen" data-ctx="radd">+ Add exercise</button><button class="btn pri" data-act="rDone">Done</button></div></section>`;
}
function viewExercises(){
  const q=VW.libQ.toLowerCase(),g=VW.libG;
  const list=Object.values(EX).filter(e=>(g==='All'||e.group===g||(g==='Mine'&&e.custom))&&(!q||(e.name+' '+e.group+' '+e.prim.map(m=>MUSC[m]).join(' ')).toLowerCase().includes(q)));
  let h=pageHead('Exercises',`${Object.keys(EX).length} exercises with technique, muscles and your own history.`,`<button class="btn pri" data-act="customNew">+ My own exercise</button>`);
  h+=`<div class="stack" style="margin-bottom:16px"><div class="field"><label for="libQ">Search</label><input type="search" id="libQ" value="${esc(VW.libQ)}" placeholder="Name or muscle, e.g. hamstrings" autocomplete="off"></div><div class="chips" role="group" aria-label="Filter">${['All','Mine',...GROUPS].map(x=>`<button class="chip" data-act="libG" data-v="${esc(x)}" aria-pressed="${x===g}">${esc(x)}</button>`).join('')}</div></div>`;
  h+=`<div id="libList">${libList(list)}</div>`;
  return h;
}
function libList(list){
  return list.length?`<div class="lib">${list.map(e=>{const n=histFor(e.id).length;return`<button class="lcard" data-act="ex" data-id="${e.id}"><span class="lbl">${esc(e.group)}${e.custom?' · mine':''}</span><h3>${esc(e.name)}</h3><span class="muted small">${esc(e.prim.map(m=>MUSC[m]).join(', ')||'—')}</span>${curLoc()&&!canDo(e.id)?`<span class="tiny" style="color:var(--warn)">Not at ${esc(curLoc().name)}: needs ${esc(missingFor(e.id).join(', '))}</span>`:''}${n?`<span class="chip on">${n} session${n>1?'s':''}</span>`:''}</button>`}).join('')}</div>`:emptyBox('No exercises match','Clear the search, or add it as your own exercise.');
}
function viewHistory(){
  const logs=sortedLogs().reverse();
  let h=pageHead('History',`${ST.logs.length} workout${ST.logs.length===1?'':'s'} logged.`);
  const m=VW.histMonth||todayS().slice(0,7),[yy,mm]=m.split('-').map(Number),first=new Date(yy,mm-1,1),startPad=(first.getDay()+6)%7,daysIn=new Date(yy,mm,0).getDate();
  const byDay={};ST.logs.forEach(l=>{(byDay[l.date]=byDay[l.date]||[]).push(l)});
  const prevM=dstr(new Date(yy,mm-2,1)).slice(0,7),nextM=dstr(new Date(yy,mm,1)).slice(0,7);
  let cal=`<div class="row sb" style="margin-bottom:8px"><button class="btn sm" data-act="hMonth" data-v="${prevM}" aria-label="Previous month">‹</button><b>${first.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</b><button class="btn sm" data-act="hMonth" data-v="${nextM}" aria-label="Next month">›</button></div><div class="mcal">${DOWS.map(d=>`<span class="tiny muted">${d[0]}</span>`).join('')}${'<span></span>'.repeat(startPad)}`;
  for(let d=1;d<=daysIn;d++){const ds=`${m}-${pad(d)}`,ls=byDay[ds]||[];cal+=`<span class="mday ${ls.length?'on':''} ${ds===todayS()?'today':''}" title="${ls.map(l=>esc(l.name)).join(', ')}">${d}${ls.some(l=>l.dayDone)?'<i class="ck" aria-label="plan day completed">✓</i>':''}</span>`}
  cal+='</div>';
  h+=`<div class="grid hist"><div>${panel('',cal)}</div><div class="stack">`;
  h+=logs.length?logs.map(l=>{const open=VW.histOpen===l.id;return`<section class="panel"><button class="hhead" data-act="hOpen" data-id="${l.id}" aria-expanded="${open}"><div><b>${esc(l.name)}</b><div class="tiny muted">${fmtLong(l.date)} · ${mmss(l.durationSec)} · ${logSets(l)} sets${logVolume(l)?' · '+fmtNum(Math.round(logVolume(l)))+' '+WU():''}</div></div>${l.dayDone?`<span class="chip p">Day ${l.planDay} ✓</span>`:''}${l.prs&&l.prs.length?`<span class="chip p">${l.prs.length} PR</span>`:''}<span aria-hidden="true">${open?'−':'+'}</span></button>${open?`<div style="margin-top:10px">${logDetail(l)}<div class="row" style="margin-top:10px"><button class="btn sm" data-act="repeat" data-id="${l.id}">Repeat this workout</button>${VW.confirm==='hdel'+l.id?`<button class="btn sm danger" data-act="hDel" data-id="${l.id}">Confirm delete</button><button class="btn sm" data-act="confirmNo">Cancel</button>`:`<button class="btn sm danger" data-act="hDelAsk" data-id="${l.id}">Delete</button>`}</div></div>`:''}</section>`}).join(''):emptyBox('Nothing logged yet','Finished workouts show up here.');
  return h+`</div></div>`;
}
function viewProgress(){
  let h=pageHead('Progress','Everything here comes from the workouts you log.');
  const lifted=[...new Set(sortedLogs().flatMap(l=>l.exercises.filter(e=>e.mode==='lift'&&doneSets(e).length).map(e=>e.exId)))].filter(id=>EX[id]);
  if(!VW.progEx||!lifted.includes(VW.progEx))VW.progEx=lifted[0]||null;
  const weeks=weeksBack(12);
  h+=`<div class="grid g2">`;
  if(VW.progEx){const hist=histFor(VW.progEx),pts=hist.map(({log,ex})=>{const b=bestOf(ex);return{x:fmtDate(log.date),y:Math.round(b.e||b.w),tip:`${fmtDate(log.date)}: ${setText('lift',b)}, est. 1RM ${Math.round(b.e)} ${WU()}`}});
    h+=panel('Strength',`<div class="field" style="margin-bottom:10px"><label for="progEx">Exercise</label><select id="progEx" data-progex>${lifted.map(id=>`<option value="${id}" ${id===VW.progEx?'selected':''}>${esc(exName(id))}</option>`).join('')}</select></div>${pts.length>1?lineChart({points:pts.slice(-30),label:'Estimated one-rep max',h:220}):`<p class="small muted">Log this exercise twice to see a trend.</p>`}<p class="tiny muted">Estimated 1-rep max from your best set each session (Epley formula).</p>`)}
  else h+=panel('Strength',emptyBox('No lifts yet','Log a weighted exercise to see strength trends.'));
  h+=panel('Workouts per week',barChart({bars:weeks.map(w=>({x:fmtDate(w),y:logsInWeek(w).length,tip:`Week of ${fmtDate(w)}: ${logsInWeek(w).length} workouts`})),label:'Workouts per week',h:220})+`<p class="tiny muted">Last 12 weeks. Your goal: ${esc(ST.settings.goal)} per week.</p>`);
  h+=panel('Weekly volume',barChart({bars:weeks.map(w=>{const v=Math.round(logsInWeek(w).reduce((a,l)=>a+logVolume(l),0));return{x:fmtDate(w),y:v,tip:`Week of ${fmtDate(w)}: ${fmtNum(v)} ${WU()}`}}),label:'Weekly volume',h:220,fmt:v=>v>=1000?Math.round(v/1000)+'k':v})+`<p class="tiny muted">Weight × reps of every completed set.</p>`);
  const mus={};logsInWeek(weekStart(todayS())).forEach(l=>l.exercises.forEach(e=>{const x=EX[e.exId];if(!x)return;const n=doneSets(e).length;x.prim.forEach(m=>mus[m]=(mus[m]||0)+n);(x.sec||[]).forEach(m=>mus[m]=(mus[m]||0)+n/2)}));
  const ms=Object.entries(mus).sort((a,b)=>b[1]-a[1]),mx=Math.max(1,...ms.map(m=>m[1]));
  h+=panel('Sets per muscle this week',ms.length?ms.map(([m,v])=>`<div class="mbar"><span>${MUSC[m]}</span><div class="bar"><i style="width:${100*v/mx}%"></i></div><b class="num">${fmtNum(round1(v))}</b></div>`).join('')+'<p class="tiny muted">Main muscles count a full set, assisting muscles half.</p>':emptyBox('Nothing this week yet','Sets you log this week appear here.'));
  h+=`</div>`;
  const prs=lifted.map(id=>({id,b:bestFor(id),mw:maxWeight(id)})).filter(x=>x.b).sort((a,b)=>b.b.e-a.b.e);
  if(prs.length)h+=`<div style="height:16px"></div>`+panel('Personal records',`<div class="scroll"><table class="tbl"><thead><tr><th>Exercise</th><th class="n">Best set</th><th class="n">Est. 1RM</th><th class="n">Heaviest</th><th class="n">Date</th></tr></thead><tbody>${prs.map(p=>`<tr><td><button class="linkbtn" data-act="ex" data-id="${p.id}">${esc(exName(p.id))}</button></td><td class="n">${p.b.w?fmtNum(p.b.w):'BW'} × ${p.b.r}</td><td class="n">${fmtNum(Math.round(p.b.e))}</td><td class="n">${fmtNum(p.mw)}</td><td class="n">${fmtDate(p.b.date)}</td></tr>`).join('')}</tbody></table></div>`);
  const bw=[...ST.bodyweight].sort((a,b)=>a.d<b.d?-1:1);
  h+=`<div style="height:16px"></div>`+panel('Bodyweight',`<form class="row" id="bwForm"><input type="date" id="bwd" value="${todayS()}" aria-label="Date" style="max-width:180px"><input type="number" id="bwv" inputmode="decimal" step="any" min="0" placeholder="${WU()}" aria-label="Weight" style="max-width:140px"><button class="btn" type="submit">Add</button></form>${bw.length>1?lineChart({points:bw.slice(-60).map(b=>({x:fmtDate(b.d),y:b.w,tip:`${fmtDate(b.d)}: ${b.w} ${WU()}`})),label:'Bodyweight',h:200}):''}${bw.length?`<div class="chips" style="margin-top:10px">${bw.slice(-12).reverse().map(b=>`<span class="chip num">${fmtDate(b.d)}: ${fmtNum(b.w)} <button class="x" data-act="bwDel" data-id="${b.id}" aria-label="Delete entry">×</button></span>`).join('')}</div>`:'<p class="small muted" style="margin-top:8px">No entries yet.</p>'}`);
  return h;
}

/* ---------- AI coach (your own Anthropic API key, called straight from the browser) ---------- */
const AI={busy:false,ctrl:null};
function coachContext(){
  const s=ST.settings,L=[],t=todayS();
  L.push(`Today: ${fmtLong(t)}. Units: ${WU()}. Name: ${s.name||'not given'}. Weekly workout goal: ${s.goal}.`);
  L.push(`This week: ${logsInWeek(weekStart(t)).length} workouts. Week streak meeting goal: ${weekStreak()}.`);
  L.push('Routines:\n'+(ST.routines.map(r=>`- ${r.name}: `+r.items.map(i=>`${exName(i.exId)} ${i.sets}x${i.reps||'?'}`).join('; ')).join('\n')||'none'));
  const lc=curLoc();L.push(lc?`Training at: ${lc.name}. Equipment there: ${lc.equip.map(x=>EQN[x]).join(', ')||'none (bodyweight only)'}. Only suggest exercises possible with that equipment.`:'Training place not set.');
  if(ST.plan)L.push(`Plan: ${ST.plan.weeks} weeks, ${ST.plan.perWeek} days/week, days done in order. Completed ${ST.plan.done.length} of ${ST.plan.total}. Next: Day ${ST.plan.done.length+1}${planDayRoutine(ST.plan.done.length)?' ('+planDayRoutine(ST.plan.done.length).name+')':''}.`);
  if(ST.active&&!ST.active.summary)L.push(`Workout IN PROGRESS (${ST.active.name}, ${mmss(elapsedSec())}): `+ST.active.exs.map(x=>`${x.name} `+(x.sets.filter(z=>z.done).map(z=>setText(x.mode,z)).join(', ')||'not started')).join('; '));
  const logs=sortedLogs().slice(-12);
  L.push(logs.length?'Recent workouts (oldest first):\n'+logs.map(l=>`- ${l.date} ${l.name} (${Math.round(l.durationSec/60)} min${l.prs&&l.prs.length?'; PRs: '+l.prs.join(', '):''}): `+l.exercises.map(e=>`${e.name} [${doneSets(e).map(z=>setText(e.mode,z)).join(', ')}]`).join('; ')+(l.note?` Note: ${l.note}`:'')).join('\n'):'No workouts logged yet.');
  const lifted=[...new Set(ST.logs.flatMap(l=>l.exercises.filter(e=>e.mode==='lift').map(e=>e.exId)))].filter(id=>EX[id]);
  const pr=lifted.map(id=>{const b=bestFor(id);return b?`${exName(id)} ${setText('lift',b)} (e1RM ${Math.round(b.e)}, ${b.date})`:null}).filter(Boolean);
  if(pr.length)L.push('Best sets: '+pr.join('; '));
  const bw=[...ST.bodyweight].sort((a,b)=>a.d<b.d?-1:1).slice(-8);if(bw.length)L.push('Bodyweight: '+bw.map(b=>`${b.d} ${b.w}`).join(', '));
  return L.join('\n');
}
const COACH_SYSTEM=`You are a strength and fitness coach inside the person's private workout log app. Use their logged data (in <training_data>) to give specific, practical answers about their own training: what weight to use, how to progress, programming and routine changes, exercise technique and swaps, recovery and nutrition basics.
- Be concrete and refer to their actual numbers. Use their units.
- Keep answers short: usually under 150 words. Plain text; for lists use short lines starting with "- ". No tables or headings.
- Safety: never advise training through sharp or joint pain, chest pain or dizziness; tell them to stop and see a doctor or physio. Do not diagnose. No extreme diets.
- If the data doesn't answer something, say so briefly and give general best practice.`;
function mdLite(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm,'<b>$1</b>').replace(/^\s*[-*]\s+/gm,'• ')}
function paintLast(){const m=$('#msgs');if(!m)return;const el=m.lastElementChild,last=ST.chat[ST.chat.length-1];if(el&&last){el.innerHTML=mdLite(last.t);m.scrollTop=m.scrollHeight}}
async function ask(q){
  q=String(q||'').trim();if(!q||AI.busy)return;const key=ST.settings.aiKey;if(!key){toast('Add your API key first.');return}
  ST.chat.push({r:'u',t:q});const msg={r:'a',t:'Thinking…'};ST.chat.push(msg);AI.busy=true;route(true);
  const messages=[];ST.chat.slice(0,-1).slice(-16).forEach(m=>{if(m.err)return;const role=m.r==='u'?'user':'assistant';if(messages.length&&messages[messages.length-1].role===role)messages[messages.length-1].content+='\n\n'+m.t;else messages.push({role,content:m.t})});
  while(messages.length&&messages[0].role!=='user')messages.shift();
  AI.ctrl=new AbortController();
  try{
    const res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AI.ctrl.signal,headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2026-10-21','anthropic-beta':'server-side-fallback-2026-07-01','anthropic-dangerous-direct-browser-access':'true'},
      body:JSON.stringify({model:ST.settings.aiModel||'claude-opus-5-6',max_tokens:16000,stream:true,output_config:{effort:'low'},fallbacks:'default',
        system:COACH_SYSTEM+'\n\n<training_data>\n'+coachContext()+'\n</training_data>',messages})});
    if(!res.ok){let m='';try{const j=await res.json();m=j.error&&j.error.message}catch(e){}
      throw new Error(res.status===401?'The API key was rejected. Check it in Settings.':res.status===429?'Rate limited or out of credit. Try again shortly.':res.status===529?'The API is overloaded. Try again in a minute.':(m||'Request failed ('+res.status+').'))}
    const rd=res.body.getReader(),dec=new TextDecoder();let buf='',text='',stop=null;
    for(;;){const {done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
      while((i=buf.indexOf('\n\n'))>=0){const chunk=buf.slice(0,i);buf=buf.slice(i+2);const line=chunk.split('\n').find(l=>l.startsWith('data:'));if(!line)continue;let ev;try{ev=JSON.parse(line.slice(5))}catch(e){continue}
        if(ev.type==='content_block_delta'&&ev.delta&&ev.delta.type==='text_delta'){text+=ev.delta.text;msg.t=text;paintLast()}
        else if(ev.type==='message_delta'&&ev.delta&&ev.delta.stop_reason)stop=ev.delta.stop_reason;
        else if(ev.type==='error')throw new Error((ev.error&&ev.error.message)||'Stream error')}}
    msg.t=text||(stop==='refusal'?'The coach declined to answer that one. Try rephrasing.':'(No answer.)');
  }catch(e){if(AI.ctrl.signal.aborted)msg.t=msg.t==='Thinking…'?'Stopped.':msg.t;else{msg.t=(e&&e.message)||'Could not reach the coach. Check your connection.';msg.err=1}}
  AI.busy=false;AI.ctrl=null;ST.chat=ST.chat.slice(-40);save();route(true);const i=$('#asInput');if(i)i.focus();
}
function viewCoach(){
  let h=pageHead('AI Coach','Ask about your own training. It reads your logs each time you ask.');
  if(!ST.settings.aiKey)return h+panel('Connect your coach',`<p>The coach uses Claude through your own Anthropic API account, billed per question (usually well under a cent with the default settings, more with long chats).</p><ol class="small" style="padding-left:20px"><li>Create a key at <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">platform.claude.com</a> (sign in, then API keys).</li><li>Paste it below. It is stored only in this browser and sent only to Anthropic.</li></ol><form id="keyForm" class="row" style="flex-wrap:nowrap"><input id="keyIn" type="password" autocomplete="off" placeholder="sk-ant-…" aria-label="Anthropic API key"><button class="btn pri" type="submit">Save key</button></form><p class="tiny muted" style="margin-top:8px">Everything else in the app works without a key.</p>`);
  const chips=['How is my progress?','What should I lift next session?','My bench is stuck. Ideas?','Suggest a better routine split','How many sets per muscle should I do?'];
  h+=`<section class="panel chat"><div class="chips" style="margin-bottom:10px">${chips.map(c=>`<button class="chip" data-act="askChip" data-q="${esc(c)}" ${AI.busy?'disabled':''}>${esc(c)}</button>`).join('')}</div><div class="msgs" id="msgs" aria-live="polite">${ST.chat.length?ST.chat.map(m=>`<div class="msg ${m.r} ${m.err?'err':''}">${m.r==='a'?mdLite(m.t):esc(m.t)}</div>`).join(''):`<div class="msg a">Hi${ST.settings.name?' '+esc(ST.settings.name):''}. I can see your routines, workouts and records. What do you want to work on?</div>`}</div><form id="asForm" class="row" style="flex-wrap:nowrap;margin-top:10px"><input type="text" id="asInput" placeholder="Ask your coach" autocomplete="off" maxlength="800" aria-label="Ask your coach">${AI.busy?'<button class="btn" type="button" data-act="askStop">Stop</button>':'<button class="btn pri" type="submit">Ask</button>'}</form><div class="row sb tiny muted" style="margin-top:8px"><span>${esc((AI_MODELS.find(m=>m[0]===ST.settings.aiModel)||[0,ST.settings.aiModel])[1])} · not medical advice</span>${ST.chat.length&&!AI.busy?'<button class="linkbtn tiny" data-act="chatClear">Clear chat</button>':''}</div></section>`;
  return h;
}

/* ---------- settings ---------- */
const INST={pwa:null};
const standalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){return false}};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST.pwa=e;const b=$('#installBtn');if(b)b.hidden=false;if(curRoute()==='settings')route(true)});
window.addEventListener('appinstalled',()=>{INST.pwa=null;const b=$('#installBtn');if(b)b.hidden=true;toast('Installed.')});
function viewSettings(){
  const s=ST.settings,sel=(k,opts)=>`<select id="set-${k}" data-set="${k}">${opts.map(([v,l])=>`<option value="${v}" ${String(s[k])===String(v)?'selected':''}>${l}</option>`).join('')}</select>`;
  let h=pageHead('Settings','Everything is saved in this browser on this device.');
  h+=`<div class="grid g2">`;
  h+=panel('You',field('set-name','Name',`<input id="set-name" data-set="name" value="${esc(s.name)}" maxlength="40" placeholder="Optional">`)+field('set-goal','Workouts per week goal',sel('goal',[1,2,3,4,5,6,7].map(n=>[n,n]))));
  h+=panel('Units and look',field('set-units','Units',sel('units',[['lb','Pounds (lb)'],['kg','Kilograms (kg)']]),'Switching converts weights you have logged.')+field('set-theme','Theme',sel('theme',[['dark','Dark'],['light','Light'],['system','Match device']])));
  h+=panel('Workout',field('set-defRest','Default rest timer',sel('defRest',[30,45,60,90,120,150,180,240].map(v=>[v,mmss(v)])))+field('set-inc','Weight jump when progressing',`<input id="set-inc" data-set="inc" type="number" step="any" min="0" inputmode="decimal" value="${esc(s.inc)}" placeholder="${WU()==='kg'?'2.5':'5'}">`,WU())+`<label class="check"><input type="checkbox" data-set="autoTimer" ${s.autoTimer?'checked':''}><span>Start the rest timer when I tick a set</span></label><label class="check"><input type="checkbox" data-set="sound" ${s.sound?'checked':''}><span>Beep and vibrate when rest is over</span></label>`);
  h+=panel('Your plan',(ST.plan?`<p class="small">${ST.plan.done.length} of ${ST.plan.total} days done (${ST.plan.weeks} weeks, ${ST.plan.perWeek} a week).</p>`:'<p class="small muted">No plan set up.</p>')+`<div class="row">${ST.plan?(VW.confirm==='preset'?`<span class="note bad row">Clear every check mark and go back to Day 1? History is kept. <button class="btn sm danger" data-act="planRestart">Back to Day 1</button><button class="btn sm" data-act="confirmNo">Cancel</button></span>`:`<button class="btn sm" data-act="planResetAsk">Start over from Day 1</button>`):''}<button class="btn sm" data-act="setupAgain">Run setup again</button><a class="btn sm" href="#places">Places &amp; equipment</a></div>`);
  h+=panel('AI coach',s.aiKey?`<p class="small">API key saved (ends in …${esc(s.aiKey.slice(-4))}).</p>${field('set-aiModel','Model',sel('aiModel',AI_MODELS))}<p class="tiny muted">Opus 5.6 needs 30-day data retention on your API account. If you get errors about retention, pick Sonnet or Haiku.</p><div class="row"><button class="btn sm danger" data-act="keyClear">Remove key</button></div>`:`<p class="small muted">Optional. Add an Anthropic API key on the AI Coach page.</p><a class="btn sm" href="#coach">Set up coach</a>`);
  h+=panel('Your data',`<p class="small muted">${ST.logs.length} workouts, ${ST.routines.length} routines, ${ST.bodyweight.length} bodyweight entries. Clearing browser data deletes them, so export a backup now and then.</p><div class="row"><button class="btn" data-act="exportjson">Export backup (JSON)</button><button class="btn" data-act="exportcsv">Export sets (CSV)</button><label class="btn" for="impfile" style="cursor:pointer">Import backup</label><input type="file" id="impfile" accept=".json,application/json" hidden></div>${VW.importMsg?`<div class="note ${VW.importMsg.startsWith('Imported')?'':'bad'}" style="margin-top:10px">${esc(VW.importMsg)}</div>`:''}<div style="margin-top:14px">${VW.confirm==='reset'?`<div class="note bad row">Delete every workout, routine and setting? <button class="btn sm danger" data-act="resetYes">Delete everything</button><button class="btn sm" data-act="confirmNo">Cancel</button></div>`:`<button class="btn danger sm" data-act="resetAsk">Reset all data</button>`}</div>`);
  h+=panel('Install as an app',standalone()?'<p class="small">You are using the installed app.</p>':`<p class="small muted">Open full screen from your home screen or dock, with its own icon. Works offline.</p>${INST.pwa?'<button class="btn pri" data-act="install">Install app</button>':''}<ul class="small" style="margin:10px 0 0;padding-left:18px"><li><b>iPhone / iPad (Safari):</b> Share → Add to Home Screen.</li><li><b>Android (Chrome):</b> menu → Install app.</li><li><b>Desktop Chrome or Edge:</b> the install icon in the address bar.</li></ul><p class="tiny muted">Install needs the app served from a web address (https or localhost), not opened as a file.</p>`);
  return h+`</div>`;
}

/* ---------- data ---------- */
function convertUnits(to){
  const from=ST.settings.units;if(from===to)return;const f=to==='kg'?0.45359237:2.20462262,r=v=>{const n=num(v);return n==null?v:String(Math.round(n*f*2)/2)};
  ST.logs.forEach(l=>l.exercises.forEach(e=>e.sets.forEach(s=>{if(['lift','carry','power'].includes(e.mode))s.w=r(s.w)})));
  if(ST.active)ST.active.exs.forEach(e=>e.sets.forEach(s=>{if(['lift','carry','power'].includes(e.mode))s.w=r(s.w)}));
  ST.bodyweight.forEach(b=>{b.w=num(r(b.w))});ST.settings.inc='';ST.settings.units=to;save();
}
const csvEsc=v=>{v=v==null?'':String(v);return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
function logsCSV(){const rows=[['date','workout','exercise','set','weight_'+WU(),'reps','seconds','done','duration_min','notes']];sortedLogs().forEach(l=>l.exercises.forEach(e=>e.sets.forEach((s,i)=>rows.push([l.date,l.name,e.name,i+1,s.w,s.r,s.t,s.done?'yes':'no',Math.round(l.durationSec/60),e.note]))));return rows.map(r=>r.map(csvEsc).join(',')).join('\n')}
function saveFile(name,data){try{const u=URL.createObjectURL(new Blob([data],{type:/\.csv$/.test(name)?'text/csv':'application/json'}));const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);toast('Saved '+name)}catch(e){toast('Could not save the file.')}}
function importData(text){
  let o;try{o=JSON.parse(text)}catch(e){return'That file is not valid JSON.'}
  if(!o||typeof o!=='object'||!Array.isArray(o.logs))return'That does not look like an Athlete 360 backup.';
  const key=ST.settings.aiKey;
  if(o.v===2)ST=normalize(o);else{ST=defaults();ST.logs=o.logs;ST.bodyweight=o.bodyweight||[];if(o.settings)['units','theme','name'].forEach(k=>{if(o.settings[k])ST.settings[k]=o.settings[k]})}
  if(!ST.settings.aiKey)ST.settings.aiKey=key;Object.values(ST.custom).forEach(registerCustom);save();applyTheme();return null;
}

/* ---------- router & theme ---------- */
const PAGES={places:viewPlaces,home:viewHome,routines:viewRoutines,exercises:viewExercises,history:viewHistory,progress:viewProgress,coach:viewCoach,settings:viewSettings};
function curRoute(){const h=(location.hash||'').replace('#','');return PAGES[h]?h:'home'}
function route(keep){
  const name=curRoute(),main=$('#main'),sy=window.scrollY,ae=document.activeElement,id=ae&&ae.id&&main.contains(ae)?ae.id:null,ss=id&&ae.selectionStart;
  document.body.classList.toggle('onb',!ST.onboarded);
  main.innerHTML='<div class="view">'+(ST.onboarded?PAGES[name]():onbHTML())+'</div>';
  $$('#nav a,#tabs a').forEach(a=>{if(a.dataset.nav===name)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  document.title='Athlete 360 · '+ROUTES.find(r=>r[0]===name)[1];
  if(keep){window.scrollTo(0,sy);if(id){const el=document.getElementById(id);if(el){try{el.focus({preventScroll:true});if(ss!=null&&el.setSelectionRange)el.setSelectionRange(ss,ss)}catch(e){}}}}else window.scrollTo(0,0);
  const m=$('#msgs');if(m)m.scrollTop=m.scrollHeight;
  const imp=$('#impfile');if(imp)imp.onchange=()=>{const f=imp.files&&imp.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{const err=importData(String(r.result));VW.importMsg=err||'Imported. Your data was replaced with the backup.';route(true);renderSession()};r.readAsText(f)};
  if(ST.onboarded)renderResume();else{const h=$('#resumeHost');if(h)h.innerHTML=''}
}
function applyTheme(){const t=ST.settings.theme,r=document.documentElement;if(t==='system')r.removeAttribute('data-theme');else r.setAttribute('data-theme',t);const m=$('meta[name="theme-color"]');if(m)m.content=getComputedStyle(document.body).backgroundColor||'#0a0b0a'}

/* ---------- ticking ---------- */
setInterval(()=>{
  if(ST&&ST.active&&!ST.active.summary){const t=mmss(elapsedSec());const a=$('#elapsed'),b=$('#elapsed2');if(a)a.textContent=t;if(b)b.textContent=t;const rm=$('#restMini');if(rm)rm.textContent=REST?'Rest '+mmss(Math.max(0,Math.ceil((REST.end-Date.now())/1000))):''}
  if(REST){const left=Math.max(0,Math.ceil((REST.end-Date.now())/1000)),t=$('#restTime');if(t)t.textContent=mmss(left);const f=$('#restFill');if(f)f.style.width=(100*(1-left/REST.total))+'%';
    if(left<=0&&!restFired){restFired=true;beep();REST.label='Rest over. Next set when ready';renderRest();setTimeout(()=>{if(REST&&restFired)stopRest()},8000)}}
},500);

/* ---------- events ---------- */
const findX=iid=>ST.active&&ST.active.exs.find(x=>x.iid===iid);
function moveIn(arr,i,d){const j=i+d;if(j<0||j>=arr.length)return;[arr[i],arr[j]]=[arr[j],arr[i]]}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(e.target.closest('#nav a')&&document.body.classList.contains('menu'))toggleMenu(false);
  if(!el)return;const act=el.dataset.act,a=ST.active,x=el.dataset.iid?findX(el.dataset.iid):null;
  if(act==='closeModal'){if(el.dataset.bg&&e.target!==el)return;closeModal();return}
  const R=()=>ST.routines.find(r=>r.id===VW.editR);
  switch(act){
    case'menu':toggleMenu();break;
    case'ex':VW.exOpen=el.dataset.id;VW.pick=null;renderModal();break;
    case'startR':startWorkout({routine:el.dataset.id});break;
    case'startEmpty':startWorkout(null);break;
    case'repeat':startWorkout({log:el.dataset.id});break;
    case'resume':openSession();keepAwake(true);break;
    case'pickOpen':openPicker(el.dataset.ctx);break;
    case'pickG':VW.pick.g=el.dataset.v;renderModal();{const q=$('#pickQ');if(q)q.focus()}break;
    case'pickEx':choosePicked(el.dataset.id);break;
    case'customNew':VW.customForm={back:!!VW.pick};renderModal();setTimeout(()=>{const i=$('#cuName');if(i)i.focus()},30);break;
    case'customEdit':VW.customForm=Object.assign({},ST.custom[el.dataset.id]);VW.exOpen=null;renderModal();break;
    case'customDelAsk':VW.confirm='cdel'+el.dataset.id;renderModal();break;
    case'customDel':delete ST.custom[el.dataset.id];delete EX[el.dataset.id];ST.routines.forEach(r=>{r.items=r.items.filter(i=>i.exId!==el.dataset.id)});VW.confirm=null;VW.exOpen=null;save();renderModal();route(true);toast('Exercise deleted.');break;
    case'confirmNo':VW.confirm=null;renderModal();renderSession();route(true);break;
    // session
    case'sess-pause':if(a.pausedAt){a.pausedMs+=Date.now()-a.pausedAt;a.pausedAt=null}else a.pausedAt=Date.now();save();renderSession();break;
    case'sess-finish':a.finishing=true;save();renderSession();{const s=$('#sess');if(s)s.scrollTop=0}break;
    case'sess-keep':a.finishing=false;save();renderSession();break;
    case'sess-save':finishWorkout();renderSession();{const s=$('#sess');if(s)s.scrollTop=0}break;
    case'sess-min':closeSession();break;
    case'sess-discardAsk':VW.confirm='discard';renderSession();{const s=$('#sess');if(s)s.scrollTop=0}break;
    case'sess-discardYes':VW.confirm=null;ST.active=null;REST=null;save();keepAwake(false);closeSession();toast('Workout discarded.');break;
    case'sum-close':ST.active=null;save();closeSession();break;
    case'sum-updR':{const r=ST.routines.find(z=>z.id===a.routineId);if(r){r.items=routineFromActive();save();toast('Routine updated.')}ST.active=null;save();closeSession();break}
    case'sum-saveR':{ST.routines.push({id:'r'+uid(),name:a.name||'My routine',items:routineFromActive()});ST.active=null;save();closeSession();toast('Saved as a routine.');break}
    case'addset':if(x){const l=x.sets[x.sets.length-1];x.sets.push({w:l?l.w:'',r:'',t:'',done:false});save();renderSession()}break;
    case'rmset':if(x&&x.sets.length>1){x.sets.pop();save();renderSession()}break;
    case'applysug':if(x){x.sets.forEach(s=>{if(!s.done)s.w=el.dataset.w});save();renderSession()}break;
    case'copyprev':if(x){const h=histFor(x.exId,a.id);if(h.length){const p=doneSets(h[h.length-1].ex)[+el.dataset.i];if(p){const s=x.sets[+el.dataset.i];s.w=p.w||'';s.r=p.r||'';s.t=p.t||'';save();renderSession()}}}break;
    case'exup':case'exdown':{const i=a.exs.indexOf(x);moveIn(a.exs,i,act==='exup'?-1:1);save();renderSession();break}
    case'exswap':openPicker('swap',el.dataset.iid);break;
    case'exrmAsk':VW.confirm='rm'+el.dataset.iid;renderSession();break;
    case'exrm':a.exs=a.exs.filter(z=>z.iid!==el.dataset.iid);VW.confirm=null;save();renderSession();break;
    case'rest-add':if(REST){REST.end+=+el.dataset.v*1000;REST.total=Math.max(15,REST.total+ +el.dataset.v);if(REST.end>Date.now())restFired=false;renderRest()}break;
    case'rest-stop':stopRest();break;
    // routines
    case'rNew':{const r={id:'r'+uid(),name:'New routine',items:[]};ST.routines.unshift(r);VW.editR=r.id;save();route(true);setTimeout(()=>{const i=$('#rName');if(i){i.focus();i.select()}},30);break}
    case'rEdit':VW.editR=el.dataset.id;route(true);break;
    case'rDone':VW.editR=null;route(true);break;
    case'rDup':{const r=ST.routines.find(z=>z.id===el.dataset.id);if(r){ST.routines.splice(ST.routines.indexOf(r)+1,0,{id:'r'+uid(),name:r.name+' (copy)',items:JSON.parse(JSON.stringify(r.items))});save();route(true)}break}
    case'rDelAsk':VW.confirm='rdel'+el.dataset.id;route(true);break;
    case'rDel':ST.routines=ST.routines.filter(z=>z.id!==el.dataset.id);VW.confirm=null;save();route(true);toast('Routine deleted.');break;
    case'rUp':case'rDown':{const r=R();if(r){moveIn(r.items,+el.dataset.i,act==='rUp'?-1:1);save();route(true)}break}
    case'rRm':{const r=R();if(r){r.items.splice(+el.dataset.i,1);save();route(true)}break}
    case'rSwap':openPicker('rswap',el.dataset.i);break;
    // library / history / progress
    case'libG':VW.libG=el.dataset.v;route(true);break;
    case'hMonth':VW.histMonth=el.dataset.v;route(true);break;
    case'hOpen':VW.histOpen=VW.histOpen===el.dataset.id?null:el.dataset.id;VW.confirm=null;route(true);break;
    case'hDelAsk':VW.confirm='hdel'+el.dataset.id;route(true);break;
    case'hDel':ST.logs=ST.logs.filter(l=>l.id!==el.dataset.id);VW.confirm=null;save();route(true);toast('Workout deleted.');break;
    case'bwDel':ST.bodyweight=ST.bodyweight.filter(b=>b.id!==el.dataset.id);save();route(true);break;
    // coach
    case'askChip':ask(el.dataset.q);break;
    case'askStop':if(AI.ctrl)AI.ctrl.abort();break;
    case'chatClear':ST.chat=[];save();route(true);break;
    case'keyClear':ST.settings.aiKey='';save();route(true);toast('API key removed from this browser.');break;
    // settings
    case'install':if(INST.pwa){INST.pwa.prompt();INST.pwa.userChoice.then(()=>{INST.pwa=null;route(true)})}break;
    case'exportjson':saveFile('athlete360-backup-'+todayS()+'.json',JSON.stringify(Object.assign({},ST,{settings:Object.assign({},ST.settings,{aiKey:''})}),null,2));break;
    case'exportcsv':if(!ST.logs.length)toast('No workouts to export yet.');else saveFile('athlete360-sets-'+todayS()+'.csv',logsCSV());break;
    case'resetAsk':VW.confirm='reset';route(true);break;
    case'resetYes':ST=defaults();VW.confirm=null;VW.onb=0;VW.onbPlan=null;REST=null;save();applyTheme();VW.sessOpen=false;renderSession();route(true);toast('All data deleted.');break;
  }
});
function toggleMenu(f){const on=f==null?!document.body.classList.contains('menu'):f;document.body.classList.toggle('menu',on);$('#scrimHost').innerHTML=on?'<div class="scrim" data-act="menu"></div>':'';const b=$('.menu-btn');if(b)b.setAttribute('aria-expanded',on)}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#modalHost').innerHTML){closeModal();return}if(document.body.classList.contains('menu'))toggleMenu(false)}});
document.addEventListener('submit',e=>{
  const id=e.target.id;if(!['asForm','keyForm','bwForm','bwQuick','customForm'].includes(id))return;e.preventDefault();
  if(id==='asForm'){const i=$('#asInput');const v=i.value;i.value='';ask(v)}
  if(id==='keyForm'){const v=$('#keyIn').value.trim();if(!/^sk-ant-/.test(v)){toast('That does not look like an Anthropic API key (sk-ant-…).');return}ST.settings.aiKey=v;save();route(true);toast('Key saved in this browser.')}
  if(id==='bwForm'||id==='bwQuick'){const d=id==='bwForm'?$('#bwd').value:todayS(),v=num($(id==='bwForm'?'#bwv':'#bwq').value);if(!d||v==null||v<=0){toast('Enter a weight.');return}ST.bodyweight=ST.bodyweight.filter(b=>b.d!==d);ST.bodyweight.push({id:uid(),d,w:v});save();route(true);toast('Bodyweight logged.')}
  if(id==='customForm')saveCustom();
});
document.addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(t.id==='libQ'){VW.libQ=t.value;const q=t.value.toLowerCase(),g=VW.libG;$('#libList').innerHTML=libList(Object.values(EX).filter(x=>(g==='All'||x.group===g||(g==='Mine'&&x.custom))&&(!q||(x.name+' '+x.group+' '+x.prim.map(m=>MUSC[m]).join(' ')).toLowerCase().includes(q))));return}
  if(t.id==='pickQ'&&VW.pick){VW.pick.q=t.value;$('#pickList').innerHTML=pickList();return}
  if(ST.active&&d.f&&d.iid){const x=findX(d.iid);if(x&&x.sets[+d.i]){x.sets[+d.i][d.f]=t.value;save()}return}
  if(d.note&&ST.active){const x=findX(d.note);if(x){x.note=t.value;save()}return}
  if('sessnote' in d&&ST.active){ST.active.note=t.value;save();return}
  if('sessname' in d&&ST.active){ST.active.name=t.value.slice(0,60)||'Workout';save();return}
  if(d.rname){const r=ST.routines.find(z=>z.id===d.rname);if(r){r.name=t.value.slice(0,50);save()}return}
  if(d.ri){const[i,k]=d.ri.split('.'),r=ST.routines.find(z=>z.id===VW.editR);if(r&&r.items[+i]){r.items[+i][k]=k==='sets'?Math.max(1,Math.min(20,parseInt(t.value)||1)):k==='rest'?+t.value:t.value;save()}return}
  if(d.set==='name'||d.set==='inc'){ST.settings[d.set]=t.value;save();return}
});
document.addEventListener('change',e=>{
  const t=e.target,d=t.dataset;
  if('sdone' in d&&ST.active){const x=findX(d.iid),s=x&&x.sets[+d.i];if(s){s.done=t.checked;
      if(t.checked){const f=MODE_FIELDS[x.mode]||[];if(s.w!==''&&s.w!=null)x.sets.slice(+d.i+1).forEach(n=>{if(!n.done&&(n.w===''||n.w==null))n.w=s.w});if(f.some(([k])=>k==='r')&&!s.r){const rp=parseReps(x.reps);if(rp.hi)s.r=String(rp.hi)}
        const lastEx=ST.active.exs[ST.active.exs.length-1]===x,lastSet=+d.i===x.sets.length-1;if(ST.settings.autoTimer&&x.rest&&!(lastEx&&lastSet))startRest(x.rest,'Rest · '+x.name)}
      save();renderSession()}return}
  if('pickhere' in d&&VW.pick){VW.pick.here=t.checked;$('#pickList').innerHTML=pickList();return}
  if(d.rest&&ST.active){const x=findX(d.rest);if(x){x.rest=+t.value;save()}return}
  if('progex' in d){VW.progEx=t.value;route(true);return}
  if(d.set!=null){const k=d.set;let v=t.type==='checkbox'?t.checked:t.value;
    if(k==='name'||k==='inc')return;
    if(k==='units'){convertUnits(v);route(true);renderSession();toast('Units changed. Logged weights were converted.');return}
    if(['goal','defRest'].includes(k))v=+v;ST.settings[k]=v;save();if(k==='theme')applyTheme();if(k==='autoTimer'&&VW.sessOpen)renderSession();route(true);return}
});
window.addEventListener('hashchange',()=>{toggleMenu(false);route(false)});

/* ---------- init ---------- */
ST=loadState();applyTheme();
const navHTML=ROUTES.map(([k,l])=>`<a href="#${k}" data-nav="${k}">${navIco(k)}<span>${l}</span></a>`).join('');
$('#nav').innerHTML=navHTML;
$('#tabs').innerHTML=ROUTES.filter(r=>['home','places','history','progress','coach'].includes(r[0])).map(([k,l])=>`<a href="#${k}" data-nav="${k}">${navIco(k)}<span>${l.replace('AI ','')}</span></a>`).join('');
route(false);if(ST.active&&!ST.active.summary)renderRest();if(ST.active&&ST.active.summary){ST.active=null;save()}
autoLocate();
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){navigator.serviceWorker.register('sw.js').catch(()=>{})}
