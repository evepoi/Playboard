<script setup>
import { adjustTerrain, randomTerrain, validTerrain } from '../lib/terrain.js'
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
const KEY='playboard-main-zero-v3'
const now=ref(Date.now()), world=ref(null)
const MINUTE=60_000, DAY_MINUTES=1440
const terrainTypes=[
 {key:'land',label:'평지',color:'#80ad83'},
 {key:'mountain',label:'산악',color:'#c4a47f'},
 {key:'water',label:'해상',color:'#73a6db'}
]
const terrain=ref(randomTerrain())
function rerollTerrain(){terrain.value=randomTerrain(terrain.value)}
function editTerrain(key,event){
 terrain.value=adjustTerrain(terrain.value,key,event.target.value)
 event.target.value=terrain.value[key]
}
const restarting=ref(false), choosingPast=ref(false), date=ref(kdate(Date.now())), time=ref(ktime(Date.now()).slice(0,5))
const error=ref('')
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
// First facility: one production line, a provisional one-world-day cycle.
const facilityPage=ref('campus'), production=ref(null), productionBusy=ref(false), productionError=ref('')
const PRODUCTION_MS=24*60*MINUTE
let facilityDb
function openFacilityDb(){
 if(facilityDb)return facilityDb
 facilityDb=new Promise((resolve,reject)=>{
  const request=indexedDB.open('playboard-facilities',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('production')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 }).catch(e=>{facilityDb=null;throw e})
 return facilityDb
}
async function facilityRecord(key,value){
 const db=await openFacilityDb()
 return new Promise((resolve,reject)=>{
  const writing=value!==undefined
  const tx=db.transaction('production',writing?'readwrite':'readonly')
  const store=tx.objectStore('production')
  const request=writing?store.put(value,key):store.get(key)
  tx.oncomplete=()=>resolve(request.result)
  tx.onerror=()=>reject(tx.error)
  tx.onabort=()=>reject(tx.error)
 })
}
const worldKey=computed(()=>world.value?String(world.value.realStart):null)
watch(worldKey,async key=>{
 facilityPage.value='campus'
 production.value=null
 productionError.value=''
 if(!key)return
 try{
  const stored=await facilityRecord(key)
  if(worldKey.value===key)production.value=stored??{completed:0,startedAt:null,finishAt:null}
 }catch{if(worldKey.value===key)productionError.value='생산 상태를 불러오지 못했습니다.'}
},{immediate:true})
const producing=computed(()=>production.value?.finishAt!=null&&gameTime.value<production.value.finishAt)
const produced=computed(()=>production.value?(production.value.completed+(production.value.finishAt!=null&&!producing.value?1:0)):0)
const productionProgress=computed(()=>producing.value?Math.max(0,Math.min(100,(gameTime.value-production.value.startedAt)/PRODUCTION_MS*100)):0)
async function startProduction(){
 if(!production.value||producing.value||productionBusy.value)return
 const key=worldKey.value, start=gameTime.value
 const next={completed:produced.value,startedAt:start,finishAt:start+PRODUCTION_MS}
 productionBusy.value=true
 productionError.value=''
 try{
  await facilityRecord(key,next)
  if(worldKey.value===key)production.value=next
 }catch{if(worldKey.value===key)productionError.value='생산 요청을 저장하지 못했습니다.'}
 finally{productionBusy.value=false}
}
function openProduction(){facilityPage.value='production'}
function closeProduction(){facilityPage.value='campus'}
function save(){try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');localStorage.setItem(KEY,JSON.stringify({...saved,world:world.value}));error.value='';return true}catch{error.value='저장에 실패했습니다. 저장 공간을 확인해주세요.';return false}}
function openRestart(){
 if(!world.value)return
 const t=world.value.startedAt
 date.value=kdate(t)
 time.value=ktime(t).slice(0,5)
 choosingPast.value=false
 terrain.value=randomTerrain(world.value.terrain)
 restarting.value=true
 error.value=''
}
function cancelRestart(){restarting.value=false;choosingPast.value=false;error.value=''}
function startWorld(mode){
 if(world.value&&!restarting.value)return
 const t=Date.now(),start=mode==='past'?chosen.value:t
 if(!validTerrain(terrain.value)||!Number.isFinite(start)||(mode==='past'&&start>=t))return
 const previous=world.value
 now.value=t
 world.value={startedAt:start,realStart:t,clockAnchor:{real:t,game:start},terrain:{...terrain.value}}
 if(!save()){world.value=previous;return}
 restarting.value=false
 choosingPast.value=false
}
let timer
onMounted(()=>{
 try{
  const saved=JSON.parse(localStorage.getItem(KEY)||'null')
  if(saved?.world&&validTerrain(saved.world.terrain)){
   world.value=saved.world
   terrain.value={...world.value.terrain}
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
    <button type="button" class="start-choice start-now" :aria-pressed="!choosingPast" :class="{active:!choosingPast}" @click="choosingPast=false">
     <strong>지금 시작</strong><small>현재 표준 시간에서 실시간으로 시작</small>
    </button>
    <button type="button" class="start-choice start-past" :aria-pressed="choosingPast" :aria-expanded="choosingPast" aria-controls="past-start" :class="{active:choosingPast}" @click="choosingPast=true">
     <strong>과거에서 시작</strong><small>10년 넘게 과거면 48배속, 그 이내는 24배속</small>
    </button>
   </div>
   <form v-if="choosingPast" id="past-start" class="past-start" @submit.prevent>
    <div class="date-row">
     <label>시작 날짜<input type="date" v-model="date" :max="kdate(now)" required></label>
     <label>시작 시각<input type="time" v-model="time" :max="date===kdate(now)?ktime(now).slice(0,5):undefined" required></label>
    </div>
   </form>
   <section class="terrain-section" aria-labelledby="terrain-title">
    <div class="terrain-heading"><h2 id="terrain-title">도시 지형</h2><button type="button" class="terrain-random" @click="rerollTerrain">랜덤 생성</button></div>
    <div class="terrain-bar" aria-hidden="true"><span v-for="item in terrainTypes" :key="item.key" :style="{width:terrain[item.key]+'%',background:item.color}"></span></div>
    <div v-for="item in terrainTypes" :key="item.key" class="terrain-row">
     <label :for="'terrain-'+item.key"><span class="terrain-dot" :style="{background:item.color}"></span>{{ item.label }}</label>
     <input type="range" min="0" max="100" step="1" :aria-label="item.label+' 비율 슬라이더'" :value="terrain[item.key]" :style="{accentColor:item.color}" @input="editTerrain(item.key,$event)">
     <div class="terrain-number"><input :id="'terrain-'+item.key" type="number" min="0" max="100" step="1" inputmode="numeric" :value="terrain[item.key]" @change="editTerrain(item.key,$event)"><span>%</span></div>
    </div>
    <p class="terrain-total">합계 <strong>100%</strong></p>
   </section>
   <button type="button" class="primary start-confirm" :disabled="choosingPast&&!pastStartValid" @click="startWorld(choosingPast?'past':'now')">게임 시작</button>
   <button v-if="restarting" type="button" class="secondary restart-cancel" @click="cancelRestart">취소</button>
  </template>
  <template v-else>
   <div class="intro"><h1>{{ facilityPage==='production' ? '차량 생산시설' : '사옥 단지' }}</h1></div>
   <div class="world-time"><small>세계 시간 <span v-if="worldClock.rate>1"> · {{ worldClock.rate }}배속</span></small><strong>{{ kdate(gameTime).replaceAll('-','.') }} {{ ktime(gameTime).slice(0,5) }}</strong></div>
   <template v-if="facilityPage==='campus'">
   <section class="terrain-section" aria-labelledby="current-terrain-title">
    <div class="terrain-heading"><h2 id="current-terrain-title">현재 도시 지형</h2></div>
    <div class="terrain-bar" aria-hidden="true"><span v-for="item in terrainTypes" :key="item.key" :style="{width:world.terrain[item.key]+'%',background:item.color}"></span></div>
    <div v-for="item in terrainTypes" :key="item.key" class="terrain-current"><span><i class="terrain-dot" :style="{background:item.color}"></i>{{ item.label }}</span><strong>{{ world.terrain[item.key] }}%</strong></div>
   </section>
   <section class="facility-section" aria-labelledby="facility-title">
    <h2 id="facility-title">단지 시설</h2>
    <button type="button" class="facility-link" @click="openProduction">
     <span class="facility-icon" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M4 27V13l8-5v8l8-5v5l8-5v16H4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 22h3m3 0h3m3 0h3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></span>
     <span class="facility-info"><strong>차량 생산시설</strong><small>Lv.1 · {{ production ? (producing ? '생산 중' : '생산 대기') : '상태 확인 중' }}</small></span><span aria-hidden="true" class="facility-arrow">›</span>
    </button>
   </section>
   <button type="button" class="secondary restart-world" @click="openRestart">세계 시간 다시 시작하기</button>
   </template>
   <template v-else>
    <p class="facility-location">사옥 단지 / 차량 생산시설</p>
    <section class="facility-section" aria-labelledby="production-title">
     <div class="production-heading"><h2 id="production-title">생산 현황</h2><span>Lv.1</span></div>
     <div class="production-row"><span>동시 생산 능력</span><strong>1대</strong></div>
     <div class="production-row"><span>차량 1대 생산 시간</span><strong>세계 시간 24시간</strong></div>
     <div class="production-row"><span>생산 완료 · 출고 대기</span><strong>{{ produced }}대</strong></div>
     <div v-if="producing" class="production-progress">
      <div class="production-heading"><strong>생산 중</strong><span>{{ Math.floor(productionProgress) }}%</span></div>
      <progress :value="productionProgress" max="100" aria-label="차량 생산 진행률"></progress>
      <small>완료 예정 {{ kdate(production.finishAt).replaceAll('-','.') }} {{ ktime(production.finishAt).slice(0,5) }}</small>
     </div>
     <button type="button" class="primary" :disabled="!production||producing||productionBusy" @click="startProduction">{{ producing?'생산 진행 중':'차량 1대 생산' }}</button>
     <p v-if="productionError" class="error" role="alert">{{ productionError }}</p>
     <small class="production-note">차고지 연결 전까지 완성 차량은 출고 대기로 유지됩니다.</small>
    </section>
    <button type="button" class="secondary" @click="closeProduction">사옥 단지로 돌아가기</button>
   </template>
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

/* A single flat start screen: time, terrain, then entry. */
.world-preview .start-choice{background:transparent;border:1px solid #46556a;color:#edf1f7}
.world-preview .start-choice small{color:#aab8ca}
.world-preview .start-choice.active{border-color:#e8cf9b;background:#25251f;color:#f1d8a5}
.world-preview .start-choice.active small{color:#d9c6a1}
.terrain-section{margin:20px 0 12px}
.terrain-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
.terrain-heading h2{margin:0;font-size:16px;font-weight:700}
.world-preview .terrain-random{color:#e8cf9b;border:1px solid #8e7955;border-radius:7px;padding:8px 12px;min-height:40px}
.terrain-bar{display:flex;height:12px;overflow:hidden;border-radius:4px;background:#202c3b;margin-bottom:12px}
.terrain-bar span{display:block;height:100%;transition:width .15s ease}
.terrain-row{display:flex;align-items:center;gap:8px;margin:5px 0}
.terrain-row label{display:flex;align-items:center;gap:5px;flex:0 0 52px;color:#c5d0dd}
.terrain-dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none}
.world-preview .terrain-row input[type=range]{min-width:0;width:auto;flex:1;min-height:40px;border:0;background:transparent;padding:0}
.terrain-number{display:flex;align-items:center;gap:4px;width:70px;flex:none;color:#aab8ca}
.world-preview .terrain-number input{width:50px;min-height:40px;padding:4px;text-align:center;font-variant-numeric:tabular-nums;appearance:textfield}
.terrain-number input::-webkit-inner-spin-button,.terrain-number input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
.terrain-total{text-align:right;color:#aab8ca;font-size:12px;margin:6px 0}
.terrain-total strong{color:#edf1f7}
.world-preview .start-confirm{margin-top:8px}
.terrain-current{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #303c4c;padding:9px 0}
.terrain-current span{display:flex;align-items:center;gap:8px;color:#c5d0dd}
.terrain-current strong{font-variant-numeric:tabular-nums}
@media(prefers-reduced-motion:reduce){.terrain-bar span{transition:none}}
/* First campus facility: compact list and a separate detail screen. */
.facility-section{margin:20px 0 18px}
.facility-section h2{font-size:16px;margin:0 0 8px}
.world-preview .facility-link{display:flex;align-items:center;gap:12px;width:100%;min-height:68px;padding:10px 0;text-align:left;color:#edf1f7;border-top:1px solid #303c4c;border-bottom:1px solid #303c4c}
.facility-icon{display:grid;place-items:center;width:42px;height:42px;color:#e8cf9b;flex:none}
.facility-icon svg{width:32px;height:32px}
.facility-info{display:grid;gap:4px;flex:1}.facility-info small,.facility-location,.production-note,.production-progress small{color:#aab8ca;font-size:12px}
.facility-arrow{font-size:26px;color:#e8cf9b;padding-right:4px}
.facility-location{margin:8px 0 18px}
.production-heading,.production-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
.production-heading span{color:#e8cf9b;font-size:13px}.production-row{padding:12px 0;border-bottom:1px solid #303c4c}
.production-row span{color:#aab8ca}.production-row strong{text-align:right}
.production-progress{display:grid;gap:8px;margin:16px 0}
.production-progress progress{width:100%;height:10px;accent-color:#e8cf9b}
.production-note{display:block;margin-top:10px;line-height:1.5}
</style>
