/* ============ ROUTINE SELECTOR (standard / men's profile) ============
   Routine 1 = the 6-day rotation with Pending and balance (js/cycle.js).
   Routine 2 = the weekly routine below. Exercises that already exist in your list are reused (photo, notes and
   history are kept); the missing ones are created once. A routine can only be switched once the current one is
   finished (or hasn't been started yet).
   Needs: app.js, cycle.js (fetchLogs, planCycle, CYC, historyCounts). */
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
let MODE={ok:false,routine:1,started:null,prog:null},PICK2={},R2EMPTY="";
const routine2Active=()=>!PLAN&&MODE.ok&&MODE.routine===2;

/* ---------- state ---------- */
async function loadMode(){
  MODE={ok:false,routine:1,started:null,prog:null};PICK2={};
  if(PLAN)return;
  const r=await db.from("workout_mode").select("*").limit(1);
  if(r.error)return;                                   // table missing: selector stays hidden, app works as before
  MODE.ok=true;
  if(r.data&&r.data[0]){MODE.routine=r.data[0].routine;MODE.started=r.data[0].started_day}
  if(MODE.routine===2){if(!MODE.started)MODE.started=todayStr();await ensureRoutine2()}
}
/* reuse what exists, create only what is missing (routine-2-only exercises stay out of Routine 1's rotation) */
async function ensureRoutine2(){
  const missing=[];
  ROUTINE2.days.forEach(d=>d.items.forEach(it=>{if(!findEx(it)&&!missing.some(m=>m.name===it.name))missing.push(it)}));
  if(!missing.length)return true;
  const r=await db.from("exercises").insert(missing.map(it=>({name:it.name,muscle_group:it.group,type:it.type,sets:it.sets,reps:it.reps,default_weight:0,instructions:it.tip||null,active:false})));
  if(r.error)return false;
  return await loadEx();
}
const r2Items=i=>ROUTINE2.days[i].items.map(it=>{const e=findEx(it);return e&&{...e,sets:it.sets,reps:it.reps}}).filter(Boolean);

/* progress of the current round: exercises logged since it started */
async function r2Progress(){
  const ids=[...new Set(ROUTINE2.days.flatMap(d=>d.items.map(it=>{const e=findEx(it);return e&&e.id}).filter(Boolean)))];
  const logs=(await fetchLogs(MODE.started||todayStr(),todayStr()))||[],seen=new Set(logs.map(s=>s.exercise_id));
  const dayDone=ROUTINE2.days.map(d=>d.items.every(it=>{const e=findEx(it);return !e||seen.has(e.id)}));
  const done=ids.filter(id=>seen.has(id)).length;
  return {total:ids.length,done,dayDone,complete:ids.length>0&&done===ids.length};
}

/* ---------- selector ---------- */
function paintSelector(){
  const box=$("rsel");
  if(PLAN||!MODE.ok){box.classList.add("hide");return}
  box.classList.remove("hide");
  const p=MODE.prog,locked=!!(p&&p.done>0&&!p.complete);
  [...$("rseg").children].forEach(b=>{const n=+b.dataset.r;b.classList.toggle("on",n===MODE.routine);b.classList.toggle("lock",n!==MODE.routine&&locked)});
  const prog=p?` · ${p.done}/${p.total} done`:"";
  $("rhint").textContent=MODE.routine===1?`Routine 1 · 6-day rotation${prog}${locked?" · finish it to switch":""}`
    :p&&p.complete?"Routine 2 complete! Pick Routine 1 or Routine 2 to start again.":`Routine 2 · weekly routine${prog}${locked?" · finish it to switch":""}`;
}
function routine1Info(cp){MODE.prog={done:cp.done,total:cp.total,complete:false};paintSelector()}

async function planRoutine2(day){
  const p=await r2Progress();MODE.prog=p;paintSelector();
  R2EMPTY="";
  if(p.complete){
    $("dpick").classList.add("hide");
    R2EMPTY='<div class="rest"><h2>Routine 2 complete ✓</h2><p class="mute">Choose Routine 1 or Routine 2 above to continue.</p></div>';
    return {plan:[],label:"Routine 2 complete ✓"};
  }
  let di=PICK2[day];
  if(di===undefined)di=ROUTINE2.weekdays[new Date(day+"T12:00:00").getDay()];
  $("dpick").innerHTML=ROUTINE2.days.map((d,i)=>`<button data-i="${i}" class="${i===di?"on":""}">Day ${i+1}${p.dayDone[i]?" ✓":""}</button>`).join("");
  $("dpick").classList.remove("hide");
  if(di===undefined){
    R2EMPTY='<div class="rest"><h2>Rest day</h2><p class="mute">Recovery day. Want to train anyway? Pick a day above.</p></div>';
    return {plan:[],label:`Rest day · ${p.done}/${p.total} done`};
  }
  return {plan:r2Items(di),label:`Day ${di+1} · ${ROUTINE2.days[di].title} · ${p.done}/${p.total} done`};
}
const routine2Empty=()=>R2EMPTY;
function dayPick2(i){if(!routine2Active())return false;PICK2[cur]=i;return true}

/* after saving in Routine 2: did that finish the round? */
async function routine2AfterSave(){
  if(!routine2Active())return false;
  const p=await r2Progress();MODE.prog=p;paintSelector();return p.complete;
}

/* ---------- switching ---------- */
async function refreshProg(){
  if(MODE.routine===2){MODE.prog=await r2Progress()}
  else{const cp=await planCycle(todayStr());if(cp)MODE.prog={done:cp.done,total:cp.total,complete:false}}
}
/* coming back to Routine 1: restart its (untouched) cycle today so old days don't show up as pending */
async function rebaseCycle(){
  if(typeof CYC==="undefined"||!CYC||!CYC.length)return;
  const cur=CYC[CYC.length-1],T=todayStr();
  if(cur.finished_day||cur.start_day>=T)return;
  const b=await historyCounts(T);
  const r=await db.from("workout_cycles").update({start_day:T,...(b?{base_counts:b}:{})}).eq("id",cur.id);
  if(!r.error){cur.start_day=T;if(b)cur.base_counts=b}
}
async function startRoutine(n){
  if(n===2&&!(await ensureRoutine2())){alert("Couldn’t create the new exercises. Did you run the routine SQL in Supabase?");return}
  if(n===1)await rebaseCycle();
  const {error}=await db.from("workout_mode").upsert({user_id:user.id,routine:n,started_day:todayStr()},{onConflict:"user_id"});
  if(error){alert("Couldn’t save your choice. Did you run the routine SQL in Supabase?");return}
  MODE.routine=n;MODE.started=todayStr();MODE.prog=null;PICK2={};TM={};
  render();
}
$("rseg").addEventListener("click",async ev=>{
  const b=ev.target.closest("button");if(!b||!MODE.ok)return;
  const n=+b.dataset.r;
  await refreshProg();
  const p=MODE.prog,locked=!!(p&&p.done>0&&!p.complete);
  if(n===MODE.routine){if(n===2&&p&&p.complete)await startRoutine(2);return}   // Routine 2 finished: tap it again for a new round
  if(locked){alert(`Finish your current routine first (${p.done}/${p.total} done). Then you can switch.`);paintSelector();return}
  await startRoutine(n);
});