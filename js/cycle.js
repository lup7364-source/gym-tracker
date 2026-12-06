/* ============ WORKOUT CYCLES (standard / men's profile) ============
   A cycle = every active exercise dealt across 6 days. It does NOT restart on a calendar date:
   • Exercises scheduled for days that already passed and weren't done go to the "Pending" section.
   • BALANCE: all exercises must end up with the SAME number of days done (counting your whole history).
     An exercise that is behind gets an extra day in Pending ("extra day to balance") until it catches up.
   • Only when every exercise has been done in this cycle AND all have the same number of days, the cycle
     ends. The next one (new random mix, avoiding the previous day-groupings) starts the day after.
   Stored in the table "workout_cycles" (layout + base_counts per cycle).
   Needs: app.js (db, user, EX, helpers, dealCycle, cycleDays). */
let CYC=null,CYC_ERR=false;
function resetCycles(){CYC=null;CYC_ERR=false}

async function loadCycles(){
  const r=await db.from("workout_cycles").select("*").order("start_day");
  if(r.error){CYC_ERR=true;return false}
  CYC=r.data||[];CYC_ERR=false;return true;
}
async function pagedLogs(build){
  let all=[];
  for(let o=0;;o+=1000){
    const {data,error}=await build(db.from("sets").select("day,exercise_id")).range(o,o+999);
    if(error)return null;
    all=all.concat(data||[]);if(!data||data.length<1000)break;
  }
  return all;
}
const fetchLogs=(from,to)=>pagedLogs(q=>q.gte("day",from).lte("day",to));
const fetchBefore=day=>pagedLogs(q=>q.lt("day",day));
const activeEx=id=>EX.find(e=>e.id===id&&e.active);
const reqIds=c=>[...new Set(c.layout.flat())].filter(id=>activeEx(id));

/* days each exercise has been done before a given day (distinct days) → {id: count} for all active exercises */
async function historyCounts(before){
  const logs=await fetchBefore(before);if(!logs)return null;
  const seen={};logs.forEach(s=>{(seen[s.exercise_id]||(seen[s.exercise_id]=new Set())).add(s.day)});
  const out={};EX.filter(e=>e.active).forEach(e=>{out[e.id]=seen[e.id]?seen[e.id].size:0});
  return out;
}
async function ensureBase(c){                       // cycles created before this feature get their baseline once
  if(c.base_counts)return;
  const b=await historyCounts(c.start_day);if(!b)return;
  c.base_counts=b;
  await db.from("workout_cycles").update({base_counts:b}).eq("id",c.id);   // best effort
}
async function addCycle(start,layout,base){
  let r=await db.from("workout_cycles").insert({user_id:user.id,start_day:start,layout,base_counts:base}).select();
  if(r.error&&/base_counts/.test(r.error.message||""))r=await db.from("workout_cycles").insert({user_id:user.id,start_day:start,layout}).select();
  if(r.error||!r.data||!r.data[0])await loadCycles();      // another device may have created it first
  else{CYC.push({...r.data[0],base_counts:r.data[0].base_counts||base})}
}
/* first time: the cycle starts at the beginning of the current 6-day block, with the plan you already had */
async function createFirst(){
  const cyc=Math.floor(dayNum(todayStr())/CYCLE),start=dayStr(cyc*CYCLE);
  await addCycle(start,cycleDays(cyc).map(l=>l.map(e=>e.id)),await historyCounts(start));
}

/* counts of days done per exercise inside the cycle, up to and including "upto" */
function stateAt(c,logs,upto){
  const ids=reqIds(c),base=c.base_counts||{},mb=ids.length?Math.max(...ids.map(id=>base[id]||0)):0;
  const days={};
  logs.forEach(s=>{if(s.day>=c.start_day&&s.day<=upto)(days[s.exercise_id]||(days[s.exercise_id]=new Set())).add(s.day)});
  const k={},cnt={};
  ids.forEach(id=>{k[id]=days[id]?days[id].size:0;cnt[id]=(id in base?base[id]:mb)+k[id]});   // exercises added mid-cycle start level with the leaders
  return {ids,k,cnt,M:ids.length?Math.max(...ids.map(id=>cnt[id])):0};
}
const balanced=st=>st.ids.length>0&&st.ids.every(id=>st.k[id]>=1&&st.cnt[id]===st.M);
/* first day on which every exercise was done in the cycle and all have the same number of days, or null */
function completionDay(c,logs){
  const ds=[...new Set(logs.filter(s=>s.day>=c.start_day).map(s=>s.day))].sort();
  for(const d of ds)if(balanced(stateAt(c,logs,d)))return d;
  return null;
}
async function closeCycle(c,fin,logs){
  await db.from("workout_cycles").update({finished_day:fin}).eq("id",c.id);c.finished_day=fin;
  const M=stateAt(c,logs,fin).M,base={};
  EX.filter(e=>e.active).forEach(e=>{base[e.id]=M});                       // everyone starts the next cycle level
  const prev=c.layout.map(l=>l.map(id=>({id})));
  const layout=dealCycle(Math.floor(Math.random()*1e9),prev).map(l=>l.map(e=>e.id));   // new random mix
  await addCycle(addDays(fin,1),layout,base);
}

/* plan for day V → {today, pending, done, total, balance, ...}  (null = use the old date-based plan) */
async function planCycle(V){
  if(CYC===null&&!(await loadCycles()))return null;
  if(!CYC.length)await createFirst();
  if(!CYC.length)return null;
  const last=CYC[CYC.length-1];
  if(last.finished_day){                                   // safety: always keep one open cycle
    const nl=dealCycle(Math.floor(Math.random()*1e9),last.layout.map(l=>l.map(id=>({id})))).map(l=>l.map(e=>e.id));
    await addCycle(addDays(last.finished_day,1),nl,await historyCounts(addDays(last.finished_day,1)));
    if(CYC[CYC.length-1].finished_day)return null;
  }
  const T=todayStr();
  let logs=null;
  for(let i=0;i<4;i++){                                  // close finished cycles (normally 0 or 1)
    const cur=CYC[CYC.length-1];
    await ensureBase(cur);
    logs=await fetchLogs(cur.start_day,T);if(!logs)return null;
    const fin=completionDay(cur,logs);if(fin===null)break;
    await closeCycle(cur,fin,logs);logs=null;
  }
  const cur=CYC[CYC.length-1];
  await ensureBase(cur);
  if(!logs){logs=await fetchLogs(cur.start_day,T);if(!logs)return null}
  if(V===T&&cur.start_day>T)                              // the new mix was chosen and starts tomorrow
    return {today:[],pending:[],total:reqIds(cur).length,done:0,balance:0,slot:-1,finished:false,waiting:true};
  const c=[...CYC].reverse().find(x=>x.start_day<=V);
  if(!c)return null;                                     // before the first cycle: old plan
  const slot=dayNum(V)-dayNum(c.start_day);
  const today=slot>=0&&slot<CYCLE?c.layout[slot].map(activeEx).filter(Boolean):[];
  const pending=[];
  if(V===T&&c===cur){
    const sB=stateAt(cur,logs,addDays(T,-1)),have=new Set();
    for(let k=0;k<CYCLE&&dayNum(c.start_day)+k<dayNum(T);k++)          // (a) scheduled on a past day and not done yet
      c.layout[k].forEach(id=>{const e=activeEx(id);if(e&&!sB.k[id]&&!have.has(id)){have.add(id);pending.push({...e,pending:true})}});
    sB.ids.forEach(id=>{                                                // (b) done, but still fewer days than the others
      const e=activeEx(id);if(e&&sB.k[id]>=1&&sB.cnt[id]<sB.M&&!have.has(id)){have.add(id);pending.push({...e,pending:true,balance:true})}
    });
  }
  const sT=stateAt(cur,logs,T);
  return {today,pending,total:sT.ids.length,done:sT.ids.filter(id=>sT.k[id]>=1).length,
          balance:sT.ids.filter(id=>sT.cnt[id]<sT.M).length,slot,finished:!!c.finished_day&&V===T};
}
/* after saving a workout: did that complete the cycle? */
async function cycleAfterSave(){
  if(!CYC||!CYC.length)return false;
  const cur=CYC[CYC.length-1],logs=await fetchLogs(cur.start_day,todayStr());
  if(!logs)return false;
  await ensureBase(cur);
  const fin=completionDay(cur,logs);if(fin===null)return false;
  await closeCycle(cur,fin,logs);return true;
}

$("pendhead").onclick=()=>{const hidden=$("pendlist").classList.toggle("hide");$("pendhead").classList.toggle("open",!hidden)};