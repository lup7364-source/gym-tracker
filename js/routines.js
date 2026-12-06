/* ============ ROUTINE SELECTOR (standard / men's profile) ============
   Routine 1 = the 6-day rotation with Pending and balance (js/cycle.js).
   Routine 2 = the weekly routine below. Exercises that already exist in your list are reused (photo, notes and
   history are kept); the missing ones are created once.
   When a routine is finished (cycle complete / all 22 exercises done) the two buttons appear on the Workout
   page: pick Routine 1 (a new mix) or Routine 2. While a routine is in progress only its exercises show.
   If the previous routine finished today, the new one starts tomorrow so today's logs don't get mixed in.
   Needs: app.js, cycle.js (fetchLogs, planCycle, CYC, historyCounts, loadCycles). */
const ROUTINE2 = {
  weekdays: { 1: 0, 3: 1, 5: 2, 6: 3 },            // Mon, Wed, Fri, Sat → day index (Tue, Thu, Sun = rest)
  days: [
    { title: "Chest, shoulders & biceps", items: [
      { name: "Seated chest press", sets: 3, reps: "12", group: "chest", type: "compound", tip: "Back flat against the pad, handles at mid-chest height. Press forward until your arms are almost straight, then return slowly." },
      { name: "Pec deck fly", sets: 3, reps: "12", group: "chest", type: "isolation" },
      { name: "Shoulder press machine", sets: 3, reps: "10", group: "shoulders", type: "compound", tip: "Adjust the seat so the handles start at shoulder height. Press up without locking your elbows and lower slowly." },
      { name: "Lateral raise machine", sets: 3, reps: "15", group: "shoulders", type: "isolation", tip: "Elbows slightly bent, raise your arms out to shoulder height and lower with control. Don't shrug." },
      { name: "Biceps curl machine", sets: 3, reps: "12", group: "arms", type: "isolation", tip: "Upper arms resting on the pad. Curl up, squeeze at the top and lower slowly without swinging." },
      { name: "Cable biceps curl", sets: 2, reps: "12", group: "arms", type: "isolation", tip: "Elbows pinned to your sides, curl the handle up and lower slowly. Keep your torso still." }
    ]},
    { title: "Back & triceps", items: [
      { name: "Lat pulldown", sets: 3, reps: "12", group: "back", type: "compound" },
      { name: "Seated cable row", sets: 3, reps: "12", group: "back", type: "compound" },
      { name: "Chest-supported row machine", sets: 3, reps: "12", group: "back", type: "compound", tip: "Chest against the pad. Pull the handles toward your ribs, squeeze your shoulder blades and return slowly." },
      { name: "Face pull", match: "Face pulls", sets: 3, reps: "15", group: "shoulders", type: "isolation" },
      { name: "Cable triceps pushdown", match: "Pulley triceps pushdown", sets: 3, reps: "12", group: "arms", type: "isolation" },
      { name: "Rope triceps extension", sets: 2, reps: "12", group: "arms", type: "isolation", tip: "Elbows close to your sides, extend your arms until straight and spread the rope apart at the bottom." }
    ]},
    { title: "Upper body & abs", items: [
      { name: "Incline chest press machine", sets: 3, reps: "12", group: "chest", type: "compound", tip: "Set the seat so the handles are at upper-chest height. Press up and forward, return slowly." },
      { name: "Neutral-grip lat pulldown", sets: 3, reps: "12", group: "back", type: "compound", tip: "Palms facing each other. Pull the handles to your upper chest with your elbows down and back." },
      { name: "Reverse pec deck", sets: 3, reps: "15", group: "shoulders", type: "isolation" },
      { name: "Cable lateral raise", sets: 2, reps: "15", group: "shoulders", type: "isolation", tip: "Stand sideways to the cable, raise your arm to shoulder height with a slight elbow bend and lower slowly." },
      { name: "Abdominal crunch machine", sets: 3, reps: "15", group: "core", type: "isolation", tip: "Curl your ribs toward your hips, exhale at the top and return slowly. Don't pull with your arms." },
      { name: "Pallof press", sets: 3, reps: "12 per side", group: "core", type: "isolation", tip: "Stand side-on to the cable with your hands at your chest. Press straight out and resist the rotation, then return." },
      { name: "Plank", sets: 2, reps: "20–30 sec", group: "core", type: "isolation", tip: "Forearms on the floor, body in a straight line. Squeeze abs and glutes and breathe steadily." }
    ]},
    { title: "Cardio & mobility", items: [
      { name: "Upper body ergometer", sets: 1, reps: "15–20 min", group: "arms", type: "isolation", tip: "Arm-crank cardio. Keep an easy to moderate pace with relaxed shoulders, and change direction halfway." },
      { name: "Shoulder mobility", sets: 1, reps: "5 min", group: "shoulders", type: "isolation", tip: "Slow arm circles, wall slides and gentle stretches. Stay pain-free." },
      { name: "Spinal mobility", sets: 1, reps: "5 min", group: "back", type: "isolation", tip: "Cat–cow, gentle rotations and side bends. Move slowly and breathe." }
    ]}
  ]
};

const n2=s=>String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
const r2Names=new Set(ROUTINE2.days.flatMap(d=>d.items.map(i=>n2(i.name))));
const isR2Name=name=>r2Names.has(n2(name));
const findEx=it=>EX.find(e=>n2(e.name)===n2(it.match||it.name));
const RESET_DAY="1970-01-01";   // started_day = this means "cycle restarted: the next routine must be chosen"
let MODE={ok:false,routine:1,started:null,prog:null,awaiting:false,force:false,complete:false,error:false},PICK2={},REMPTY="";
const routine2Active=()=>!PLAN&&MODE.ok&&MODE.routine===2;

/* ---------- state ---------- */
async function loadMode(){
  MODE={ok:false,routine:1,started:null,prog:null,awaiting:false,force:false,complete:false,error:false};PICK2={};REMPTY="";
  if(PLAN)return;
  const q=await db.from("workout_mode").select("*").limit(1);
  if(q.error){MODE.error=true;return}                                   // table missing: no selector, app works as before
  MODE.ok=true;
  if(q.data&&q.data[0]){MODE.routine=q.data[0].routine;MODE.started=q.data[0].started_day}
  if(MODE.routine===2){if(!MODE.started)MODE.started=todayStr();await ensureRoutine2()}
}
/* reuse what exists, create only what is missing (routine-2-only exercises stay out of Routine 1's rotation) */
async function ensureRoutine2(){
  const missing=[];
  ROUTINE2.days.forEach(d=>d.items.forEach(it=>{if(!findEx(it)&&!missing.some(m=>m.name===it.name))missing.push(it)}));
  if(!missing.length)return true;
  const q=await db.from("exercises").insert(missing.map(it=>({name:it.name,muscle_group:it.group,type:it.type,sets:it.sets,reps:it.reps,default_weight:0,instructions:it.tip||null,active:false})));
  if(q.error)return false;
  return await loadEx();
}
const r2Items=i=>ROUTINE2.days[i].items.map(it=>{const e=findEx(it);return e&&{...e,sets:it.sets,reps:it.reps}}).filter(Boolean);

/* progress of the current round: exercises logged since it started */
async function r2Progress(){
  const ids=[...new Set(ROUTINE2.days.flatMap(d=>d.items.map(it=>{const e=findEx(it);return e&&e.id}).filter(Boolean)))];
  const logs=(await fetchLogs(MODE.started||todayStr(),todayStr()))||[],first={};
  logs.forEach(s=>{if(!(s.exercise_id in first)||s.day<first[s.exercise_id])first[s.exercise_id]=s.day});
  const dayDone=ROUTINE2.days.map(d=>d.items.every(it=>{const e=findEx(it);return !e||(e.id in first)}));
  const done=ids.filter(id=>id in first).length,complete=ids.length>0&&done===ids.length;
  return {total:ids.length,done,dayDone,complete,lastDay:complete?ids.map(id=>first[id]).reduce((a,b)=>a>b?a:b):null};
}

/* ---------- when does the next routine start? ---------- */
function effStart(){
  const T=todayStr(),prevFin=CYC&&[...CYC].reverse().find(c=>c.finished_day);
  const finishedToday=(MODE.routine===2&&MODE.prog&&MODE.prog.complete&&MODE.prog.lastDay===T)||(MODE.routine===1&&prevFin&&prevFin.finished_day===T);
  return finishedToday?addDays(T,1):T;
}

/* ---------- screen ---------- */
const awaitingChoice=()=>!!(MODE.ok&&!PLAN&&(MODE.awaiting||MODE.force));
function paintRoutineUI(){
  const ch=$("rchoose"),st=$("rstat");
  if(PLAN){ch.classList.add("hide");st.classList.add("hide");$("wk").classList.remove("hide");return}
  if(!MODE.ok){
    ch.classList.add("hide");$("wk").classList.remove("hide");
    if(MODE.error){st.classList.remove("hide");st.textContent="Routine selection is off. Run the workout_mode SQL in Supabase, then reload."}else st.classList.add("hide");
    return;
  }
  const aw=awaitingChoice(),p=MODE.prog;
  ch.classList.toggle("hide",!aw);$("wk").classList.toggle("hide",aw);
  if(aw){
    const eff=effStart(),later=eff>todayStr();
    $("rchead").textContent=MODE.complete?(MODE.routine===2?"Routine 2 complete ✓":"Cycle complete ✓"):"Choose your routine";
    $("rcmsg").textContent=`Pick what you'll do next${later?". It starts tomorrow":""}.`;
    st.classList.add("hide");$("saveWrap").classList.add("hide");return;
  }
  st.classList.remove("hide");
  st.innerHTML=(MODE.routine===1?"Routine 1 · 6-day rotation":"Routine 2 · weekly routine")+(p?` · ${p.done}/${p.total} done`:"")+(p&&p.done===0?' · <a id="rchg">Change</a>':"")+' · <a id="rrst">Restart</a>';
}
/* Routine 1: called by render() with the cycle info; returns true when the two buttons must be shown instead */
function routine1Info(cp){
  MODE.prog={done:cp.done,total:cp.total,complete:false};REMPTY="";
  const cur=CYC&&CYC[CYC.length-1],prevFin=CYC&&[...CYC].reverse().find(c=>c.finished_day&&c!==cur);
  const reset=MODE.started===RESET_DAY;
  MODE.awaiting=!!(MODE.ok&&MODE.routine===1&&cur&&!cur.finished_day&&(reset||(prevFin&&cp.done===0&&!(MODE.started&&MODE.started>=cur.start_day))));
  MODE.complete=MODE.awaiting&&!reset;
  if(cp.waiting&&!MODE.awaiting)REMPTY='<div class="rest"><h2>New mix starts tomorrow</h2><p class="mute">Rest up. Your new routine begins tomorrow.</p></div>';
  paintRoutineUI();
  return awaitingChoice();
}
async function planRoutine2(day){
  if(MODE.started===RESET_DAY){                                  // restarted: choose again
    MODE.awaiting=true;MODE.complete=false;MODE.prog=null;REMPTY="";paintRoutineUI();$("dpick").classList.add("hide");
    return {plan:[],label:"Choose your next routine"};
  }
  const T=todayStr(),p=await r2Progress();MODE.prog=p;MODE.complete=false;REMPTY="";
  if(p.complete){
    MODE.awaiting=true;MODE.complete=true;paintRoutineUI();$("dpick").classList.add("hide");
    return {plan:[],label:"Routine 2 complete ✓"};
  }
  MODE.awaiting=false;paintRoutineUI();
  if(MODE.started>T){
    REMPTY='<div class="rest"><h2>Routine 2 starts tomorrow</h2><p class="mute">Rest up. Your first day is tomorrow.</p></div>';
    $("dpick").classList.add("hide");
    return {plan:[],label:"Routine 2 starts tomorrow"};
  }
  let di=PICK2[day];
  if(di===undefined)di=ROUTINE2.weekdays[new Date(day+"T12:00:00").getDay()];
  $("dpick").innerHTML=ROUTINE2.days.map((d,i)=>`<button data-i="${i}" class="${i===di?"on":""}">Day ${i+1}${p.dayDone[i]?" ✓":""}</button>`).join("");
  $("dpick").classList.remove("hide");
  if(di===undefined){
    REMPTY='<div class="rest"><h2>Rest day</h2><p class="mute">Recovery day. Want to train anyway? Pick a day above.</p></div>';
    return {plan:[],label:`Rest day · ${p.done}/${p.total} done`};
  }
  return {plan:r2Items(di),label:`Day ${di+1} · ${ROUTINE2.days[di].title} · ${p.done}/${p.total} done`};
}
const routineEmpty=()=>REMPTY;
function dayPick2(i){if(!routine2Active())return false;PICK2[cur]=i;return true}
/* after saving: did that finish the round? */
async function routine2AfterSave(){
  if(!routine2Active())return false;
  const p=await r2Progress();MODE.prog=p;return p.complete;
}

/* ---------- choosing ---------- */
/* Routine 1: the (untouched) open cycle gets a brand-new mix and starts on the chosen day */
async function newMixCycle(eff){
  if(CYC===null)await loadCycles();
  if(!CYC||!CYC.length)return;
  const cur=CYC[CYC.length-1];if(cur.finished_day)return;
  const prevFin=[...CYC].reverse().find(c=>c.finished_day&&c!==cur);
  const prev=(prevFin||cur).layout.map(l=>l.map(id=>({id})));
  const layout=dealCycle(Math.floor(Math.random()*1e9),prev).map(l=>l.map(e=>e.id));
  const b=await historyCounts(eff);
  const q=await db.from("workout_cycles").update({start_day:eff,layout,...(b?{base_counts:b}:{})}).eq("id",cur.id);
  if(!q.error){cur.start_day=eff;cur.layout=layout;if(b)cur.base_counts=b}
}
async function startRoutine(n){
  const eff=effStart();
  if(n===2&&!(await ensureRoutine2())){alert("Couldn’t create the new exercises. Did you run the routine SQL in Supabase?");return}
  if(n===1)await newMixCycle(eff);
  const {error}=await db.from("workout_mode").upsert({user_id:user.id,routine:n,started_day:eff},{onConflict:"user_id"});
  if(error){alert("Couldn’t save your choice. Did you run the routine SQL in Supabase?");return}
  MODE.routine=n;MODE.started=eff;MODE.prog=null;MODE.force=false;MODE.awaiting=false;MODE.complete=false;PICK2={};TM={};
  render();
}
/* Restart: drop the current cycle / round (logged weights stay) and pick a new routine that starts today */
async function restartRoutine(){
  if(!MODE.ok)return;
  if(!confirm("Restart your routine?\n\nThe exercises you haven’t done yet are dropped, your logged weights stay, and you’ll pick a new routine that starts today."))return;
  const T=todayStr();
  if(MODE.routine===1){
    if(CYC===null)await loadCycles();
    const cur=CYC&&CYC[CYC.length-1];
    if(cur&&!cur.finished_day){
      const mix=()=>dealCycle(Math.floor(Math.random()*1e9),cur.layout.map(l=>l.map(id=>({id})))).map(l=>l.map(e=>e.id));
      if(cur.start_day>=T){                                       // cycle began today (or later): just give it a new mix
        const layout=mix(),b=await historyCounts(T),q=await db.from("workout_cycles").update({layout,...(b?{base_counts:b}:{})}).eq("id",cur.id);
        if(!q.error){cur.layout=layout;if(b)cur.base_counts=b}
      }else{                                                      // close it yesterday and open a fresh one today
        const fin=addDays(T,-1);
        await db.from("workout_cycles").update({finished_day:fin}).eq("id",cur.id);cur.finished_day=fin;
        await addCycle(T,mix(),await historyCounts(T));
      }
    }
  }
  const {error}=await db.from("workout_mode").upsert({user_id:user.id,routine:MODE.routine,started_day:RESET_DAY},{onConflict:"user_id"});
  if(error){alert("Couldn’t restart. Did you run the routine SQL in Supabase?");return}
  MODE.started=RESET_DAY;MODE.force=false;MODE.prog=null;TM={};
  render();
}
$("rchoose").addEventListener("click",ev=>{const b=ev.target.closest(".rbtn");if(b&&MODE.ok)startRoutine(+b.dataset.r)});
$("rstat").addEventListener("click",ev=>{
  if(ev.target.closest("#rchg")){MODE.force=true;render()}          // only offered while nothing has been done yet
  else if(ev.target.closest("#rrst"))restartRoutine();
});