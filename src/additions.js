
/* ========== CLOUD SYNC (claude.ai account, private per person) ========== */
const CLOUD={db:null,uid:null,ready:false,lastState:null,lastLogs:{},busy:false,dirty:false,timer:null,status:'local',pulling:false};
const logKey=id=>'l_'+String(id).replace(/[^A-Za-z0-9_-]/g,'_');
function splitState(){const o=Object.assign({},ST);delete o.logs;return JSON.stringify(o)}
function normalizeState(s){
  const d=defaults();if(!s||typeof s!=='object')return d;
  s.settings=Object.assign(d.settings,s.settings||{});s.settings.remind=Object.assign(d.settings.remind,(s.settings||{}).remind||{});
  for(const k of Object.keys(d)){if(k!=='settings'&&s[k]==null)s[k]=d[k]}return s;
}
function setCloudStatus(s){CLOUD.status=s;updateStoreNote()}
function cloudQueue(){if(!CLOUD.ready)return;clearTimeout(CLOUD.timer);CLOUD.timer=setTimeout(cloudFlush,1200)}
async function cloudFlush(){
  if(!CLOUD.ready)return;if(CLOUD.busy){CLOUD.dirty=true;return}
  CLOUD.busy=true;CLOUD.dirty=false;CLOUD.timer=null;
  try{
    const col=CLOUD.db.collection('data/users/'+CLOUD.uid),lc=CLOUD.db.collection('data/users/'+CLOUD.uid+'/lists/logs');
    const s=splitState();
    if(s!==CLOUD.lastState){await col.doc('state').set({json:s,updatedAt:ST.updatedAt||Date.now()});CLOUD.lastState=s}
    const seen=new Set();
    for(const l of ST.logs){const k=logKey(l.id);seen.add(k);const j=JSON.stringify(l);if(CLOUD.lastLogs[k]!==j){await lc.doc(k).set({json:j});CLOUD.lastLogs[k]=j}}
    for(const k of Object.keys(CLOUD.lastLogs))if(!seen.has(k)){await lc.doc(k).delete();delete CLOUD.lastLogs[k]}
    setCloudStatus('synced');
  }catch(e){setCloudStatus('error')}
  CLOUD.busy=false;if(CLOUD.dirty)cloudQueue();
}
async function cloudPull(){
  if(!CLOUD.db||CLOUD.busy||CLOUD.timer||CLOUD.pulling)return;
  CLOUD.pulling=true;
  try{
    const col=CLOUD.db.collection('data/users/'+CLOUD.uid),lc=CLOUD.db.collection('data/users/'+CLOUD.uid+'/lists/logs');
    let tm;const timeout=new Promise((_,rej)=>{tm=setTimeout(()=>rej(new Error('timeout')),10000)});
    const [snap,lsnap]=await Promise.race([Promise.all([col.doc('state').get(),lc.get()]),timeout]);clearTimeout(tm);
    const fromCache=!!(snap.metadata&&snap.metadata.fromCache);
    const remoteLogs={};(lsnap.docs||[]).forEach(d=>{const v=d.data();if(v&&typeof v.json==='string')remoteLogs[d.id]=v.json});
    if(!snap.exists){
      if(fromCache){setCloudStatus('local');CLOUD.pulling=false;setTimeout(cloudPull,15000);return}
      CLOUD.lastLogs=remoteLogs;CLOUD.ready=true;
      if(ST.updatedAt||ST.logs.length)cloudFlush();else setCloudStatus('synced');
      CLOUD.pulling=false;return;
    }
    const v=snap.data(),rAt=+v.updatedAt||0,lAt=+ST.updatedAt||0;
    if(rAt>lAt){
      let rs;try{rs=JSON.parse(v.json)}catch(e){rs=null}
      if(rs){
        const legacy=!ST.updatedAt,localLogs=ST.logs;
        const ns=normalizeState(rs);ns.logs=Object.values(remoteLogs).map(j=>{try{return JSON.parse(j)}catch(e){return null}}).filter(Boolean);
        if(legacy){const ids=new Set(ns.logs.map(l=>l.id));localLogs.forEach(l=>{if(!ids.has(l.id))ns.logs.push(l)})}
        ST=ns;CLOUD.lastState=splitState();CLOUD.lastLogs=remoteLogs;
        try{localStorage.setItem(KEY,JSON.stringify(ST))}catch(e){}
        applyTheme();route(true);if(VW.sessOpen&&ST.active)renderSession();else if(VW.sessOpen)closeSessionUI();renderRest();if(VW.drawer)renderDrawer();
        CLOUD.ready=true;if(legacy)cloudFlush();else setCloudStatus('synced');CLOUD.pulling=false;return;
      }
    }
    CLOUD.lastLogs=remoteLogs;CLOUD.lastState=v.json;CLOUD.ready=true;
    if(lAt>rAt)cloudFlush();else setCloudStatus('synced');
  }catch(e){setCloudStatus(CLOUD.ready?'error':'local')}
  CLOUD.pulling=false;
}
async function cloudInit(){
  if(!window.claude||!claude.use)return;
  try{
    const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
    if(!db||!user)return;const id=await user.id();if(!id)return;
    CLOUD.db=db;CLOUD.uid=id;setCloudStatus('syncing');await cloudPull();
  }catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&CLOUD.ready&&!ST.active)cloudPull()});

/* ========== FILE SAVE (artifact downloads, or a normal browser download) ========== */
async function saveFile(filename,data){
  if(window.claude&&claude.use){
    try{const dl=await claude.use('downloads');if(dl){await dl.save({filename,data});toast('Saved '+filename);return}}
    catch(e){const c=e&&e.code;if(c==='declined')return}
  }
  try{
    const type=/\.csv$/.test(filename)?'text/csv':'application/json',u=URL.createObjectURL(new Blob([data],{type}));
    const a=document.createElement('a');a.href=u;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),5000);toast('Saved '+filename);
  }catch(e){toast('Could not save the file here.')}
}

/* ========== AI COACH (Claude), with the rule-based assistant as fallback ========== */
const AI={sample:null,off:false,busy:false,ctrl:null};
async function aiInit(){if(!window.claude||!claude.use)return;try{AI.sample=await claude.use('sample')}catch(e){}if(VW.drawer)renderDrawer()}
const aiOn=()=>!!AI.sample&&!AI.off;
function topSetText(e){
  const ds=doneSets(e);if(!ds.length)return null;
  if(e.mode==='lift'||e.mode==='carry'){const b=ds.reduce((a,s)=>((num(s.w)||0)>(num(a.w)||0)||((num(s.w)||0)===(num(a.w)||0)&&(num(s.r)||0)>(num(a.r)||0)))?s:a,ds[0]);
    return `${e.name} ${ds.length} sets, best ${num(b.w)?b.w+' '+WU():'bodyweight'} x ${b.r||'?'}${b.rir!==''&&b.rir!=null?' @'+b.rir+' RIR':''}${e.form===false?' (form slipped)':''}`}
  return `${e.name} ${ds.length} sets${ds[0].t?' ('+ds.map(s=>s.t).filter(Boolean).join(', ')+')':''}`;
}
function coachContext(){
  const s=ST.settings,t=todayS(),wk=curWeek(),w=WK[wk-1],info=progInfo(t),ph=phaseOf(wk),L=[];
  L.push(`Date: ${fmtLong(t)}. Program ${info.idx<0?'starts '+fmtLong(s.startDate):info.idx>=84?'finished (all 12 weeks done)':'week '+wk+' of 12'}; phase ${ph.n}: ${ph.name}. Week goal: ${w.obj}. Target RIR: ${w.rir||'n/a'}.${w.deload?' DELOAD WEEK.':''}`);
  L.push(`Mode: ${modeObj().label}. Units: ${WU()} / ${LU()}.`);
  L.push(`Profile: name ${s.name||'not given'}; age ${s.age||'not given'}; height ${s.height?s.height+' '+LU():'not given'}; experience ${s.exp}; sport ${s.sport||'n/a'}; goals: ${s.goals||'n/a'}; injuries/limits: ${s.injuries||'none listed'}; training times: ${s.times||'n/a'}.`);
  L.push(`Equipment: ${s.equipment.join(', ')||'none listed'}. Sport practice days: ${DOWS.filter((d,i)=>s.practice[i]).join(', ')||'none set'}.`);
  const fmtPlan=p=>p.type==='rest'?'Rest day':`${p.name}${p.def&&p.def.focus?' ('+p.def.focus+')':''}: `+(p.exs||[]).map(x=>`${EX[x.id]?EX[x.id].name:x.id} ${x.sets}x${x.reps}${x.rir?' @'+x.rir+' RIR':''}${x.rest?' rest '+mmss(x.rest):''}`).join('; ');
  try{L.push('Today: '+fmtPlan(planFor(t)))}catch(e){}
  const nxt=[];for(let i=1;i<=6;i++){const d=addDays(t,i);try{const p=planFor(d);nxt.push(`${DOWS[wdIdx(d)]} ${fmtDate(d)}: ${p.type==='rest'?'rest':p.name}`)}catch(e){}}
  L.push('Next days: '+nxt.join(' | '));
  if(ST.active){const a=ST.active;L.push(`Workout IN PROGRESS: ${a.name}, ${mmss(elapsedSec())} elapsed. `+a.exs.map(e=>topSetText(e)||e.name+' (not started)').join('; '))}
  const rd=ST.readiness[t];
  if(rd){try{const today=planFor(t),ev=readinessEval(rd,today.type,today.key);L.push(`Today's check-in: sleep ${rd.hours}h (quality ${rd.sleepQ}/5), tiredness ${rd.tired}/5, soreness ${rd.sore}/5, pain ${rd.pain}, practice today ${rd.practice}, motivation ${rd.motiv}/5. App verdict: ${ev.title} (${ev.score}/100).`)}catch(e){}}
  else L.push("Today's recovery check-in: not done yet.");
  try{const ws=weekSummary(wk);L.push(`This week: ${ws.sessions}/${ws.planned} lifting sessions done, volume ${Math.round(ws.vol||0)} ${WU()}, ${ws.prs} PRs.`)}catch(e){}
  const logs=sortedLogs().slice(-8);
  L.push(logs.length?'Recent workouts:\n'+logs.map(l=>`- ${l.date} ${l.name} (${Math.round(l.durationSec/60)} min${l.prs&&l.prs.length?', PRs: '+l.prs.join(', '):''}): `+l.exercises.map(topSetText).filter(Boolean).join('; ')+(l.note?` Note: ${l.note}`:'')).join('\n'):'No workouts logged yet.');
  const bw=[...ST.bodyweight].sort((a,b)=>a.d<b.d?-1:1).slice(-5);if(bw.length)L.push('Bodyweight: '+bw.map(b=>`${b.d} ${b.w} ${WU()}`).join(', '));
  const tests=Object.entries(ST.tests).filter(([k,v])=>v&&Object.values(v).some(x=>x!==''&&x!=null));if(tests.length)L.push('Athletic tests: '+tests.map(([k,v])=>`week ${k}: `+Object.entries(v).filter(([a,b])=>b!==''&&b!=null).map(([a,b])=>a+'='+b).join(', ')).join(' | '));
  const wt=ST.water[t];if(wt)L.push(`Water today: ${wt} glasses.`);
  return L.join('\n');
}
const COACH_RULES=`You are the AI coach inside ATHLETE 360, a 12-week strength, muscle-building and speed/jump program app. Answer the athlete's message using their data below.
- Be specific: use their actual plan, exercises, weights, check-ins and schedule. Use their units.
- Keep it short and practical: usually under 150 words. Plain text. For lists, use short lines that start with "- ". No tables, no headings.
- Work within the program (its phases, RIR targets, deloads and exercise library). Adjust it; do not replace it.
- Use the tools to look up exercise technique, substitutes, history or a weight suggestion when that helps.
- Safety: never advise training through sharp or joint pain, dizziness, chest pain or an injury. Tell them to stop that movement and see a doctor, physio or athletic trainer. Do not diagnose.
- If age is under 18 or not given: food-first nutrition, no supplement recommendations, no weight cutting, and suggest involving a parent, coach or doctor on medical questions. Never suggest extreme diets for anyone.
- If you do not know something from the data, say so briefly and give the general best practice.`;
const COACH_TOOLS=[
  {name:'lookup_exercise',description:'Technique steps, common mistakes, safety cue, muscles and substitute exercises for an exercise in the app library.',
   inputSchema:{type:'object',properties:{exercise:{type:'string',description:'Exercise name, e.g. "Romanian deadlift"'}},required:['exercise']},
   execute:({exercise})=>{const id=findEx(String(exercise||'').toLowerCase());if(!id)throw new Error('Not in the library. Library: '+Object.values(EX).map(e=>e.name).join(', '));const e=EX[id];
     return{name:e.name,how:e.how,mistakes:e.mist,safety:e.safe,why:e.why,primary:e.prim.map(m=>MUSC[m]),secondary:(e.sec||[]).map(m=>MUSC[m]),substitutes:(e.alts||[]).map(a=>EX[a]&&EX[a].name).filter(Boolean),equipment:e.equip}}},
  {name:'exercise_history',description:"The athlete's logged sessions for one exercise (most recent last) and the app's next-session weight suggestion.",
   inputSchema:{type:'object',properties:{exercise:{type:'string'}},required:['exercise']},
   execute:({exercise})=>{const id=findEx(String(exercise||'').toLowerCase());if(!id)throw new Error('Exercise not found');
     const h=histFor(id).slice(-8).map(({log,ex})=>({date:log.date,week:log.week,sets:doneSets(ex).map(s=>({weight:s.w,reps:s.r,rir:s.rir,time:s.t})),formSolid:ex.form!==false}));
     let sug=null;try{sug=EX[id].mode==='lift'?suggest(id,WK[curWeek()-1].deload).text:null}catch(e){}
     return{exercise:EX[id].name,units:WU(),sessions:h,suggestion:sug}}}
];
function mdLite(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^#{1,4}\s*(.+)$/gm,'<b>$1</b>').replace(/^\s*[-*]\s+/gm,'• ')}
function paintLast(){const m=$('#msgs');if(!m)return;const el=m.lastElementChild,last=ST.assist[ST.assist.length-1];if(el&&last){el.innerHTML=mdLite(last.t);m.scrollTop=m.scrollHeight}}
async function ask(q){
  q=String(q||'').trim();if(!q||AI.busy)return;
  ST.assist.push({r:'u',t:q});
  if(!aiOn()){ST.assist.push({r:'a',t:assistantReply(q)});ST.assist=ST.assist.slice(-40);save();renderDrawer();const i=$('#asInput');if(i)i.focus();return}
  const msg={r:'a',t:'Thinking…',ai:1};ST.assist.push(msg);AI.busy=true;renderDrawer();
  const hist=[];ST.assist.slice(0,-1).slice(-13).forEach(m=>{const role=m.r==='u'?'user':'assistant';if(hist.length&&hist[hist.length-1].role===role)hist[hist.length-1].content+='\n\n'+m.t;else hist.push({role,content:m.t})});
  while(hist.length&&hist[0].role!=='user')hist.shift();
  hist[hist.length-1]={role:'user',content:COACH_RULES+'\n\n<athlete_data>\n'+coachContext()+'\n</athlete_data>\n\nAthlete: '+q};
  AI.ctrl=new AbortController();
  try{
    const r=await AI.sample(hist,{cache:false,signal:AI.ctrl.signal,tools:COACH_TOOLS,onText:({text})=>{msg.t=text||'Thinking…';paintLast()}});
    msg.t=(r&&r.text)||msg.t;
  }catch(e){
    const c=e&&e.code;
    if(AI.ctrl.signal.aborted)msg.t=(e&&e.text)||(msg.t==='Thinking…'?'Stopped.':msg.t);
    else if(c==='not_granted'){AI.off=true;msg.ai=0;msg.t=assistantReply(q)}
    else if(c==='rate_limited'){msg.ai=0;msg.t='The AI coach is busy. Here is the quick offline answer:\n\n'+assistantReply(q)}
    else{msg.ai=0;msg.t=((e&&e.text)?e.text+'\n\n':'')+'(Could not reach the AI coach. Offline answer:)\n'+assistantReply(q)}
  }
  AI.busy=false;AI.ctrl=null;ST.assist=ST.assist.slice(-30);save();renderDrawer();const i=$('#asInput');if(i)i.focus();
}
function renderDrawer(){
  const h=$('#drawerHost');if(!VW.drawer){h.innerHTML='';return}
  const on=aiOn(),chips=on?['How am I progressing?','Should I train hard today?','What should I eat today?','Fix my squat form','I have practice today']:['Summarize my week','Is a deload coming?','Make today lighter','I have practice today','Explain RIR'];
  const intro=on?'I am your AI coach. I can see your plan, logged workouts and check-ins. Ask about weights, technique, swaps, recovery, food or how to fit training around practice.':'Ask me about weights, technique, substitutions, deloads, practice days or how recovered you are.';
  h.innerHTML=`<div class="drawer" role="dialog" aria-label="Training coach"><div class="row sb" style="flex-wrap:nowrap;align-items:flex-start"><div><h3>${on?'AI coach':'Training assistant'}</h3><div class="tiny muted">${on?'Powered by Claude. It reads your plan and logs on each question. Not medical advice.':'Offline, rule-based mode. It follows fixed rules and your logs.'}</div></div><div class="row" style="flex-wrap:nowrap;gap:6px">${ST.assist.length&&!AI.busy?'<button class="btn sm" data-act="assistClear">Clear</button>':''}<button class="btn sm" data-act="assistClose">Close</button></div></div><div class="chips" style="margin:10px 0">${chips.map(c=>`<button class="chip" data-act="assistChip" data-q="${esc(c)}" ${AI.busy?'disabled':''}>${esc(c)}</button>`).join('')}</div><div class="msgs" id="msgs" aria-live="polite">${ST.assist.length?ST.assist.map(m=>`<div class="msg ${m.r}">${m.r==='a'?mdLite(m.t):esc(m.t)}</div>`).join(''):`<div class="msg a">${esc(intro)}</div>`}</div><form id="asForm" class="row" style="flex-wrap:nowrap"><label for="asInput" style="position:absolute;left:-9999px">Ask the coach</label><input type="text" id="asInput" placeholder="${on?'Ask your coach anything':'Ask a question'}" autocomplete="off" maxlength="600">${AI.busy?'<button class="btn" type="button" data-act="assistStop">Stop</button>':'<button class="btn pri" type="submit">Ask</button>'}</form></div>`;
  const m=$('#msgs');m.scrollTop=m.scrollHeight;
}

/* ========== INSTALL (phone/desktop PWA, or Claude desktop app) ========== */
const INST={pwa:null,desk:null,state:null};
const standalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){return false}};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST.pwa=e;renderInstall()});
window.addEventListener('appinstalled',()=>{INST.pwa=null;renderInstall();toast('ATHLETE 360 installed.')});
function iconPNG(size){
  const c=document.createElement('canvas');c.width=c.height=size||256;const x=c.getContext('2d'),s=c.width/256;x.scale(s,s);
  x.fillStyle='#0a0b0a';x.fillRect(0,0,256,256);
  x.strokeStyle='#3dff72';x.lineWidth=18;x.lineCap='round';x.beginPath();x.arc(128,128,82,-0.35*Math.PI,1.35*Math.PI);x.stroke();
  x.fillStyle='#3dff72';x.beginPath();[[140,52],[86,140],[124,140],[112,204],[170,112],[132,112],[150,52]].forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();
  return c.toDataURL('image/png');
}
async function installInit(){
  if(window.claude&&claude.use){try{const d=await claude.use('desktop');if(d){INST.desk=d;
    if(d.window){INST.state='app';d.app&&d.app.dock&&d.app.dock.setIcon(iconPNG(256)).catch(()=>{})}
    else if(d.install)INST.state=await d.install.state()}}catch(e){}}
  renderInstall();
}
function installLabel(){
  if(standalone()||INST.state==='app')return null;
  if(INST.state==='available')return'Install as desktop app';
  if(INST.state==='installed'&&INST.desk&&INST.desk.install.open)return'Open desktop app';
  if(INST.pwa)return'Install app';
  return null;
}
function renderInstall(){const b=$('#installBtn');if(!b)return;const l=installLabel();b.hidden=!l;if(l)b.textContent=l;if(curRoute()==='prefs'&&$('#installPanel'))$('#installPanel').outerHTML=installPanel()}
async function doInstall(){
  try{
    if(INST.state==='available'){const r=await INST.desk.install.request();if(r==='installed'){INST.state='installed';toast('Installing ATHLETE 360 as an app.')}}
    else if(INST.state==='installed'&&INST.desk.install.open){await INST.desk.install.open()}
    else if(INST.pwa){INST.pwa.prompt();const c=await INST.pwa.userChoice;if(c&&c.outcome==='accepted')INST.pwa=null}
  }catch(e){toast('Install is not available here.')}
  renderInstall();
}
function installPanel(){
  const l=installLabel(),inApp=standalone()||INST.state==='app';
  return `<section class="panel" id="installPanel"><div class="ph"><h3>Get the app</h3></div>${inApp?'<p class="small">You are using the installed app. It works offline and keeps your data on this device.</p>':`<p class="small muted">Install ATHLETE 360 so it opens full screen from your home screen or dock, with its own icon.</p>${l?`<button class="btn pri" data-act="install">${esc(l)}</button>`:''}<ul class="small" style="margin:10px 0 0;padding-left:18px"><li><b>iPhone or iPad (Safari):</b> tap Share, then Add to Home Screen.</li><li><b>Android (Chrome):</b> tap the menu, then Install app.</li><li><b>Claude desktop app:</b> open this artifact there and choose Install as app.</li></ul>`}</section>`;
}
function desktopNotify(msg){try{if(INST.state==='app'&&INST.desk.notification){INST.desk.notification.show({body:msg}).catch(()=>{});return true}}catch(e){}return false}
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){try{navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
