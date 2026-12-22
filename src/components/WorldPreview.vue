<script setup>
import MissionBoard from './MissionBoard.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
const KEY='playboard-main-zero-v2', OLD='playboard-main-zero-v1'
const now=ref(Date.now()), world=ref(null), familyNpcs=ref([])
const MINUTE=60_000, DAY_MINUTES=1440, EXTRA_COUNT=5
const surnames=['김','이','박','최','정','강','윤','한','오','서','신','임']
const givenFirst=['서','지','도','민','하','수','유','현','정','시','재','다']
const givenLast=['윤','우','현','아','준','은','진','연','훈','영','희','율']
const EXTRA_MIN_AGE=20, EXTRA_MAX_AGE=65
function mixExtra(n){
 n=Math.imul(n^(n>>>16),0x21f0aaad)
 n=Math.imul(n^(n>>>15),0x735a2d97)
 return (n^(n>>>15))>>>0
}
function extraIdentity(seed,id){
 const count=surnames.length*givenFirst.length*givenLast.length
 // A coprime step assigns each cast member a distinct name combination.
 const index=(mixExtra(seed)%count+id*101)%count
 const front=Math.floor(index/givenLast.length)%givenFirst.length
 const last=index%givenLast.length
 const surname=Math.floor(index/(givenFirst.length*givenLast.length))
 const age=EXTRA_MIN_AGE+mixExtra(seed^Math.imul(index+1,0x9e3779b1))%(EXTRA_MAX_AGE-EXTRA_MIN_AGE+1)
 return {name:surnames[surname]+givenFirst[front]+givenLast[last],age,id}
}
const normalExtraWindows=[[0,40],[55,145],[155,320],[300,610],[600,1120]]
function extraSchedule(worldStart,day){
 const seed=Math.floor(worldStart/1000)
 const daySeed=seed^Math.imul(day+1,0x9e3779b1)
 const busy=day>0&&mixExtra(daySeed)%5===0
 const gathering=180+mixExtra(daySeed^0x5e331651)%900
 return Array.from({length:EXTRA_COUNT},(_,id)=>{
  const key=daySeed^Math.imul(id+1,0x45d9f3b)
  const [low,high]=normalExtraWindows[id]
  const start=busy?gathering+id*8+mixExtra(key)%8:
   id===0&&day===0?0:low+mixExtra(key)%(high-low+1)
  const stay=60+mixExtra(key^0x2c97831b)%61
  return {...extraIdentity(seed,id),start,end:start+stay}
 })
}
const extraDay=computed(()=>world.value?Math.floor(Math.max(0,gameTime.value-world.value.startedAt)/MINUTE/DAY_MINUTES):0)
const extraRoster=computed(()=>world.value?extraSchedule(world.value.startedAt,extraDay.value):[])
const visibleExtras=computed(()=>{
 if(!world.value)return []
 const minute=Math.floor(Math.max(0,gameTime.value-world.value.startedAt)/MINUTE)%DAY_MINUTES
 return extraRoster.value.filter(person=>person.start<=minute&&minute<person.end)
})
const restarting=ref(false), choosingPast=ref(false), date=ref(kdate(Date.now())), time=ref(ktime(Date.now()).slice(0,5))
const error=ref('')
function missionDate(ms){return kdate(ms).slice(5).replace('-','.')+' '+ktime(ms).slice(0,5)}
function kdate(ms){return new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})}
function ktime(ms){return new Date(ms).toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour12:false})}
const chosen=computed(()=>Date.parse(date.value+'T'+time.value+':00+09:00'))
const pastStartValid=computed(()=>Number.isFinite(chosen.value)&&chosen.value<now.value)
const KST_OFFSET=9*60*MINUTE
function tenYearsAgo(t){
 const z=new Date(t+KST_OFFSET), month=z.getUTCMonth(), day=z.getUTCDate(), year=z.getUTCFullYear()-10
 z.setUTCDate(1)
 z.setUTCFullYear(year)
 const end=new Date(0)
 end.setUTCFullYear(year,month+1,0)
 z.setUTCDate(Math.min(day,end.getUTCDate()))
 return z.getTime()-KST_OFFSET
}
function firstNormalTick(real,game){
 if(game>=tenYearsAgo(real))return 0
 const dayMs=DAY_MINUTES*MINUTE, gap=real-game
 // Local calendar anniversaries can shift the cutoff at midnight.
 // The possible crossing is within a short window, split at those midnights.
 const first=Math.max(0,Math.ceil((gap-3654*dayMs)/47))
 const last=Math.ceil((gap-3650*dayMs)/47)
 for(let elapsed=first;elapsed<=last;){
  const t=real+elapsed
  const nextDay=(Math.floor((t+KST_OFFSET)/dayMs)+1)*dayMs-KST_OFFSET
  const next=elapsed+Math.max(0,Math.ceil((tenYearsAgo(t)-(game+elapsed*48))/47))
  if(next<nextDay-real)return next
  elapsed=nextDay-real
 }
 return last
}
function legacyGameTime(w,t){
 return w.startedAt===w.realStart?t:Math.min(t,w.startedAt+Math.max(0,t-w.realStart)*24)
}
const clockPlan=computed(()=>{
 const a=world.value?.clockAnchor
 if(!a||!Number.isFinite(a.real)||!Number.isFinite(a.game))return null
 return {...a,fastMs:firstNormalTick(a.real,a.game)}
})
const worldClock=computed(()=>{
 const t=now.value,w=world.value,p=clockPlan.value
 if(!w)return {time:t,rate:1}
 if(!p){
  const time=legacyGameTime(w,t)
  return {time,rate:time>=t?1:24}
 }
 const elapsed=Math.max(0,t-p.real)
 const fast=Math.min(elapsed,p.fastMs)
 const time=Math.min(t,p.game+fast*48+(elapsed-fast)*24)
 return {time,rate:time>=t?1:elapsed<p.fastMs?48:24}
})
const gameTime=computed(()=>worldClock.value.time)
function save(){try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');localStorage.setItem(KEY,JSON.stringify({...saved,world:world.value,characters:[],familyNpcs:familyNpcs.value}));error.value='';return true}catch{error.value='저장에 실패했습니다. 저장 공간을 확인해주세요.';return false}}
function openRestart(){
 if(!world.value)return
 const t=world.value.startedAt
 date.value=kdate(t)
 time.value=ktime(t).slice(0,5)
 choosingPast.value=false
 restarting.value=true
 error.value=''
}
function cancelRestart(){restarting.value=false;choosingPast.value=false;error.value=''}
function startWorld(mode){
 if(world.value&&!restarting.value)return
 const t=Date.now(),start=mode==='past'?chosen.value:t
 if(!Number.isFinite(start)||(mode==='past'&&start>=t))return
 const previous=world.value
 now.value=t
 world.value={startedAt:start,realStart:t,clockAnchor:{real:t,game:start}}
 if(!save()){world.value=previous;return}
 restarting.value=false
 choosingPast.value=false
}
let timer
onMounted(()=>{
 try{
  const saved=JSON.parse(localStorage.getItem(KEY)||'null')
  if(saved){
   world.value=saved.world||null
   familyNpcs.value=Array.isArray(saved.familyNpcs)?saved.familyNpcs:[]
   // The revised start no longer uses manually created characters.
   if(Array.isArray(saved.characters)&&saved.characters.length){
    localStorage.setItem(KEY,JSON.stringify({...saved,characters:[]}))
   }
  }
  const oldValue=localStorage.getItem(OLD)
  if(oldValue){
   const legacy=JSON.parse(oldValue)
   if(!saved&&Number.isFinite(legacy?.startedAt)&&Number.isFinite(legacy?.realStart)){
    world.value={startedAt:legacy.startedAt,realStart:legacy.realStart}
    if(save())localStorage.removeItem(OLD)
   }else if(legacy&&typeof legacy==='object'&&(legacy.name||legacy.gender||legacy.birth)){
    const {name,gender,birth,...rest}=legacy
    localStorage.setItem(OLD,JSON.stringify(rest))
   }
  }
  if(world.value&&!clockPlan.value){
   const t=Date.now(), previous=world.value
   now.value=t
   world.value={...previous,clockAnchor:{real:t,game:legacyGameTime(previous,t)}}
   if(!save())world.value=previous
  }
 }catch{error.value='기존 저장 데이터를 갱신하지 못했습니다.'}
 timer=setInterval(()=>{now.value=Date.now()},100)
})
onUnmounted(()=>clearInterval(timer))
</script>

<template>
<section class="world-preview">
 <header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><small>{{ kdate(now).replaceAll('-','.') }}</small><strong>{{ ktime(now).slice(0,5) }}</strong></div></header>
 <main class="main-zero">
  <template v-if="!world||restarting">
   <div class="intro"><h1>{{ restarting ? '세계 시간 다시 시작하기' : '세계 시작' }}</h1></div>
   <p class="start-intro">어느 시간에서 시작할까요?</p>
   <div class="start-options">
    <button type="button" class="start-choice start-now" @click="startWorld('now')">
     <strong>지금 시작</strong><small>현재 표준 시간에서 실시간으로 시작</small>
    </button>
    <button type="button" class="start-choice start-past" :aria-expanded="choosingPast" aria-controls="past-start" @click="choosingPast=!choosingPast">
     <strong>과거에서 시작</strong><small>10년 넘게 과거면 48배속, 그 이내는 24배속</small>
    </button>
   </div>
   <form v-if="choosingPast" id="past-start" class="past-start" @submit.prevent="startWorld('past')">
    <div class="date-row">
     <label>시작 날짜<input type="date" v-model="date" :max="kdate(now)" required></label>
     <label>시작 시각<input type="time" v-model="time" :max="date===kdate(now)?ktime(now).slice(0,5):undefined" required></label>
    </div>
    <button class="primary" type="submit" :disabled="!pastStartValid">선택한 시간에서 시작</button>
   </form>
   <button v-if="restarting" type="button" class="secondary restart-cancel" @click="cancelRestart">취소</button>
  </template>
  <template v-else>
   <div class="intro"><h1>게임 세계</h1></div>
   <div class="world-time"><small>세계 시간 <span v-if="worldClock.rate>1"> · {{ worldClock.rate }}배속</span></small><strong>{{ kdate(gameTime).replaceAll('-','.') }} {{ ktime(gameTime).slice(0,5) }}</strong></div>
   <MissionBoard :world="world" :time="gameTime" :format="missionDate" />
   <button type="button" class="secondary restart-world" @click="openRestart">세계 시간 다시 시작하기</button>
    <div class="passerby-slot" role="status">
     <TransitionGroup name="passerby"><div v-for="person in visibleExtras" :key="person.id" class="passerby"><strong>{{ person.name }} · {{ person.age }}세</strong></div></TransitionGroup>
    </div>
  </template>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
 </main>
</section>
</template>

<style scoped>
.world-preview{position:fixed;inset:0;display:flex;flex-direction:column;background:#0b111b;color:#edf2f8;font:14px system-ui}
.game-head{display:flex;align-items:center;justify-content:space-between;padding:calc(12px + env(safe-area-inset-top)) 16px 12px;border-bottom:1px solid #2a394a}
.game-brand{display:flex;align-items:center;gap:9px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:17px}.game-brand small,.game-clock small{display:block;color:#91a5bb;font-size:10px}.game-clock{text-align:right;font-variant-numeric:tabular-nums}.game-clock strong{font-size:19px;color:#e8cf9b}
.main-zero{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;padding:20px 16px max(24px,env(safe-area-inset-bottom))}.main-zero::-webkit-scrollbar{display:none}.intro small{color:#d8b97e;font-size:11px;letter-spacing:1px}.intro h1{margin:5px 0 20px;font-size:25px}.hint{color:#91a5bb;line-height:1.7;font-size:13px}.field-row,.character,.section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid #2a394a;padding:12px 0}.segments{display:flex;gap:18px}button{font:inherit;cursor:pointer}.segments button,.delete{border:0;background:none;color:#91a5bb;padding:8px 0}.segments .selected{color:#e8cf9b;font-weight:700}.delete{color:#d7a4a4}.date-row{display:flex;gap:10px;margin-top:12px}.date-row input{min-width:0;flex:1}.current-start,.world-time strong{font-variant-numeric:tabular-nums}.current-start{font-size:22px;margin:20px 0}.world-time{display:grid;gap:6px;margin-bottom:22px}.world-time strong{font-size:clamp(21px,5.8vw,29px);color:#e8cf9b;font-weight:650}.world-time small,.character small{color:#91a5bb}.section-title{margin-top:12px}.section-title span{color:#d8b97e}.character strong,.character small{display:block}.character small{margin-top:5px;font-size:12px}form{display:grid;gap:12px;margin-top:22px}form label{display:grid;gap:8px;color:#c5d0dd}input{box-sizing:border-box;width:100%;min-height:44px;background:transparent;color:#edf2f8;border:1px solid #34465b;border-radius:7px;padding:9px;font:inherit;color-scheme:dark}.primary,.secondary{width:100%;min-height:48px;border-radius:8px;margin-top:20px;font-weight:700}.primary{background:#e8cf9b;color:#17202c;border:0}.secondary{background:transparent;color:#e8cf9b;border:1px solid #a48a60;margin-top:4px}button:disabled{opacity:.4;cursor:not-allowed}.error{color:#eaa}

/* Flat onboarding: no nested panels, outlines or colored surfaces. */
.world-preview{background:#0b111b}
.world-preview .game-head,.world-preview .main-zero,.world-preview .intro,.world-preview .world-time,.world-preview .field-row,.world-preview .section-title,.world-preview .character,.world-preview form,.world-preview label,.world-preview .segments,.world-preview .date-row,.world-preview .current-start{background:transparent;border:0;box-shadow:none;border-radius:0}
.world-preview .main-zero{width:100%;max-width:none;box-sizing:border-box;margin:0}
.world-preview input,.world-preview button{background:transparent;border:0;box-shadow:none;border-radius:0}
.world-preview input{padding:9px 0}
.world-preview .primary,.world-preview .secondary{color:#e8cf9b;background:transparent;border:0}
.world-preview input:focus-visible,.world-preview button:focus-visible{outline:1px solid #e8cf9b;outline-offset:2px}

/* Keep the top navigation visually distinct; content remains flat. */
.world-preview .game-head{background:#171e29;border-bottom:1px solid #303946;flex-shrink:0}

/* Consistent mobile typography and vertical rhythm. */
.world-preview{line-height:1.5;letter-spacing:.01em}
.world-preview .main-zero{padding:24px 20px max(24px,env(safe-area-inset-bottom))}
.world-preview .intro h1{margin:6px 0 24px;line-height:1.3}
.world-preview .field-row,.world-preview .section-title,.world-preview .character{padding:14px 0;gap:16px}
.world-preview .segments{gap:24px}
.world-preview .world-time{gap:8px;margin-bottom:24px}
.world-preview form{gap:18px;margin-top:24px}
.world-preview form label{gap:6px}
.world-preview .character small{margin-top:6px}
.world-preview .current-start{margin:18px 0 24px}
.world-preview .primary,.world-preview .secondary{letter-spacing:.025em}
.world-preview .game-brand{gap:8px}
.world-preview .game-clock{line-height:1.3}

/* Compact content; preserve the distinct top bar and touch targets. */
.world-preview .main-zero{padding:12px 16px max(12px,env(safe-area-inset-bottom));line-height:1.35}
.world-preview .intro h1{font-size:21px;margin:3px 0 8px}
.world-preview .field-row,.world-preview .section-title,.world-preview .character{padding:3px 0;gap:10px}
.world-preview .segments{gap:16px}
.world-preview .segments button,.world-preview .delete{min-height:44px;padding:4px 0}
.world-preview .current-start{font-size:18px;margin:4px 0 6px}
.world-preview .world-time{gap:3px;margin-bottom:8px}
.world-preview .world-time strong{font-size:22px}
.world-preview .section-title{margin-top:4px}
.world-preview form{gap:4px;margin-top:8px}
.world-preview form label{gap:0}
.world-preview input{min-height:44px;padding:4px 0}
.world-preview .date-row{margin-top:2px}
.world-preview .primary,.world-preview .secondary{min-height:44px;margin-top:4px;padding:4px 0}
.world-preview .character small{margin-top:2px}

/* Delineate interactive controls only, without adding content panels. */
.world-preview input{background:#141d29;border:1px solid #354456;border-radius:6px;padding:6px 10px}
.world-preview .segments{gap:6px}
.world-preview .segments button{border:1px solid #354456;border-radius:6px;padding:4px 12px;min-height:36px}
.world-preview .segments .selected{border-color:#d8b97e;background:#24251f}
.world-preview .primary{background:#e8cf9b;color:#17202c;border-radius:6px}
.world-preview .secondary{border:1px solid #a48a60;border-radius:6px}
.world-preview form label{gap:4px}
.world-preview form{gap:8px}

/* Refined compact mobile UI: one canvas, distinct header, clear controls. */
.world-preview{background:#0d131d;color:#edf1f7;letter-spacing:0}
.world-preview .game-head{background:#192230;border-bottom:1px solid #303c4c;padding:calc(10px + env(safe-area-inset-top)) 16px 10px}
.world-preview .game-brand strong{font-size:15px;letter-spacing:.045em}
.world-preview .game-clock strong{font-size:19px}
.world-preview .main-zero{padding:14px 16px max(14px,env(safe-area-inset-bottom))}
.world-preview .intro h1{font-size:21px;font-weight:700;margin:0 0 12px}
.world-preview .world-time{gap:3px;margin-bottom:14px}
.world-preview .world-time small{font-size:11px}
.world-preview .world-time strong{font-size:23px;letter-spacing:-.025em}
.world-preview .section-title{padding:5px 0;font-size:13px}
.world-preview .section-title span{font-size:12px}
.world-preview .character{padding:5px 0}
.world-preview form{gap:9px;margin-top:10px}
.world-preview form label{font-size:12px;font-weight:500;gap:4px}
.world-preview input{font-size:14px;background:#151e2b;border:1px solid #344254;border-radius:7px;min-height:42px}
.world-preview input::placeholder{color:#8291a5}
.world-preview .field-row>span{font-size:12px;color:#c5d0dd}
.world-preview .segments button{min-height:40px;padding:4px 14px;border-radius:7px;color:#aab8ca}
.world-preview .segments .selected{color:#f1d8a5;background:#28261f;border-color:#c7a66e}
.world-preview .primary,.world-preview .secondary{min-height:44px;border-radius:7px;font-size:14px;margin-top:6px}
.world-preview .primary{background:#e8cf9b;color:#17202c}
.world-preview .secondary{border-color:#8e7955;color:#e8cf9b}
.world-preview .primary:disabled,.world-preview .secondary:disabled{opacity:.45}

.passerby-slot{min-height:26px;margin:10px 0 12px}
.passerby{display:grid;gap:3px}
.passerby strong{color:#edf2f8}
.passerby-enter-active,.passerby-leave-active{transition:opacity .22s ease,transform .22s ease}
.passerby-enter-from,.passerby-leave-to{opacity:0;transform:translateY(4px)}
@media(prefers-reduced-motion:reduce){.passerby-enter-active,.passerby-leave-active{transition:none}}
.start-intro{color:#aab8ca;margin:0 0 18px}
.start-options{display:grid;gap:9px}
.world-preview .start-choice{width:100%;display:grid;gap:4px;min-height:64px;border-radius:8px;text-align:left;padding:12px 14px}
.start-choice strong{font-size:16px}
.start-choice small{font-size:12px}
.world-preview .start-now{background:#e8cf9b;color:#17202c}
.world-preview .start-past{border:1px solid #46556a;color:#edf1f7}
.start-past small{color:#aab8ca}
.world-preview .past-start{margin:12px 0 0}
.past-start .date-row label{flex:1;min-width:0}
.world-preview .restart-world,.world-preview .restart-cancel{border:1px solid #46556a;max-width:300px}
.world-preview .restart-cancel{margin-top:14px}
</style>