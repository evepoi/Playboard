<script setup>
import {ref,computed,onMounted,onUnmounted,watch} from 'vue'
const KEY='playboard-world-v1', MINUTE=60000, DAY_MINUTES=1440
const BASE_MAX_EARNED=5505013000000, AUTO_COST=100000000, MAX_EARNED=BASE_MAX_EARNED+AUTO_COST
const props=defineProps({readOnly:Boolean,accountMode:Boolean,initialSave:Object,serverClock:Function})
const emit=defineEmits(['save'])
const clockNow=()=>props.serverClock?props.serverClock():Date.now()
const now=ref(clockNow()),world=ref(null)
const balance=computed(()=>world.value?.logistics?.balance??0)
const offers=computed(()=>world.value?.logistics?.offers??[])
const active=computed(()=>world.value?.logistics?.active??[])
const sortKey=ref('time'),sortAsc=ref(true)
const sortOptions=computed(()=>[{id:'time',label:'시간'},{id:'field',label:'분야'},...(companyLevel.value<20?[{id:'profit',label:'보상'}]:[])])
function changeSort(key){if(sortKey.value===key)sortAsc.value=!sortAsc.value;else{sortKey.value=key;sortAsc.value=key!=='profit'}}
const sortedMissions=computed(()=>{
 return [...offers.value].sort((a,b)=>{
  const diff=sortKey.value==='field'?a.field.localeCompare(b.field,'ko'):sortKey.value==='profit'?reward(a)-reward(b):a.minutes-b.minutes
  return diff*(sortAsc.value?1:-1)||a.id-b.id
 })
})
const companyLevel=computed(()=>world.value?.logistics?.level??1)
const transportMinutes=computed(()=>(world.value?.logistics?.transportMinutes??0)+active.value.reduce((sum,m)=>sum+Math.max(0,Math.min(m.end,gameTime.value)-m.start)/MINUTE,0))
const autoUnlocked=computed(()=>world.value?.logistics?.autoUnlocked===true)
const autoEnabled=computed(()=>world.value?.logistics?.autoEnabled===true)
const autoPriority=computed(()=>world.value?.logistics?.autoPriority??'profit')
function unlockAuto(){if(props.readOnly)return;
 const l=world.value?.logistics
 if(!l||l.autoUnlocked||(l.level<20&&l.balance<AUTO_COST))return
 if(l.level<20)l.balance-=AUTO_COST
 l.autoUnlocked=true;l.autoEnabled=true;l.autoCursor=gameTime.value;logisticsTick();persist(world.value)
}
function toggleAuto(){if(props.readOnly)return;const l=world.value?.logistics;if(!l?.autoUnlocked)return;l.autoEnabled=!l.autoEnabled;l.autoCursor=gameTime.value;logisticsTick();persist(world.value)}
function setAutoPriority(value){if(props.readOnly)return;const l=world.value?.logistics;if(!l)return;l.autoPriority=value;persist(world.value)}
const rewardRate=computed(()=>world.value?.logistics?.rewardRate??20)
const earned=computed(()=>world.value?.logistics?.earned??0)
const rewardCost=computed(()=>100000*2**Math.floor((rewardRate.value-20)/10))
function reward(m){return Math.round(m.total*rewardRate.value/100)}
function upgradeReward(){if(props.readOnly)return;
 now.value=clockNow();logisticsTick()
 const l=world.value?.logistics
 if(!l||l.level>=20||l.rewardRate>=200||l.balance<rewardCost.value)return
 l.balance-=rewardCost.value;l.rewardRate++;persist(world.value)
}
const requiredMinutes=computed(()=>500*companyLevel.value**2*60)
const upgradeCost=computed(()=>10000000*2**(companyLevel.value-1))
const pendingReward=computed(()=>Math.min(Math.max(0,MAX_EARNED-earned.value),active.value.reduce((sum,m)=>sum+reward(m),0)))
const canUpgrade=computed(()=>companyLevel.value<20&&balance.value>=upgradeCost.value&&transportMinutes.value>=requiredMinutes.value&&(companyLevel.value!==19||(rewardRate.value===200&&autoUnlocked.value)))
function upgrade(){if(props.readOnly)return;
 now.value=clockNow();logisticsTick()
 if(!canUpgrade.value)return
 const l=world.value.logistics
 l.balance-=upgradeCost.value;l.level++
 if(l.level===20){l.balance=0;l.autoPriority='long';sortKey.value='time';sortAsc.value=true}
 persist(world.value)
}
function hours(m){const n=Math.floor(m);return Math.floor(n/60).toLocaleString('ko-KR')+'시간 '+String(n%60).padStart(2,'0')+'분'}
const missionLimit=computed(()=>companyLevel.value*5)
const missionPool=[]
let fetchingMissions=false
const missionStatus=ref('서버 임무 연결 중')
async function refillMissions(){
 if(props.readOnly||fetchingMissions||missionPool.length>=64)return
 fetchingMissions=true
 try{
  const response=await fetch('https://playboard-api.evepoi.workers.dev/api/missions')
  if(!response.ok)throw Error('mission server')
  const data=await response.json()
  if(!Array.isArray(data.missions)||!data.missions.length)throw Error('empty missions')
  missionPool.push(...data.missions);missionStatus.value='서버 임무'
 }catch{missionStatus.value='서버 임무 연결 대기'}
 finally{fetchingMissions=false}
}
function newOffer(l,t){
 const {lifetime,interval,...mission}=missionPool.shift()
 l.nextOffer=t+interval*MINUTE
 return {...mission,id:++l.seq,expires:t+lifetime*MINUTE}
}
function generateOffers(l,t){
 if(l.seq===0){
  if(missionPool.length<10)return false
  for(let i=0;i<10;i++)l.offers.push(newOffer(l,t))
  return true
 }
 if(t>=l.nextOffer&&l.offers.length<20&&missionPool.length){l.offers.push(newOffer(l,t));return true}
 return false
}
function logisticsTick(){
 if(props.readOnly||!world.value)return
 const w=world.value,t=gameTime.value
 let changed=false
 if(!w.logistics){w.logistics={balance:0,offers:[],active:[],seq:0,nextOffer:t};changed=true}
 const l=w.logistics
 if(!Number.isInteger(l.level)){l.level=1;changed=true}
 if(!Number.isFinite(l.transportMinutes)){l.transportMinutes=0;changed=true}
 if(!Number.isInteger(l.rewardRate)){l.rewardRate=l.level===20?200:20;changed=true}
 if(!Number.isFinite(l.earned)){l.earned=l.level===20?MAX_EARNED:Math.min(MAX_EARNED,Math.max(0,l.balance)+10000000*(2**(l.level-1)-1));changed=true}
 if(l.level===20&&!l.autoUnlocked){l.autoUnlocked=true;changed=true}
 if(!l.autoPriority){l.autoPriority=l.level===20?'long':'profit';changed=true}
 if(l.level===20&&l.autoPriority==='profit'){l.autoPriority='long';changed=true}
 if(l.autoEnabled&&l.autoUnlocked){
  let cursor=Number.isFinite(l.autoCursor)?Math.min(t,l.autoCursor):t
  const limit=l.level*5
  const settle=(at)=>{
   const done=l.active.filter(m=>m.end<=at)
   if(!done.length)return
   if(l.level<20){const paid=Math.min(Math.max(0,MAX_EARNED-l.earned),done.reduce((sum,m)=>sum+reward(m),0));l.balance+=paid;l.earned+=paid}
   l.transportMinutes+=done.reduce((sum,m)=>sum+m.minutes,0);l.active=l.active.filter(m=>m.end>at);changed=true
  }
  const fill=(at)=>{
   const valid=l.offers.filter(m=>!Number.isFinite(m.expires)||m.expires>at)
   if(valid.length!==l.offers.length){l.offers=valid;changed=true}
   if(generateOffers(l,at))changed=true
   while(l.active.length<limit&&l.offers.length){
    const p=l.autoPriority
    const i=p==='random'?Math.floor(Math.random()*l.offers.length):l.offers.reduce((best,m,i,a)=>((p==='short'?m.minutes<a[best].minutes:p==='long'?m.minutes>a[best].minutes:reward(m)>reward(a[best]))?i:best),0)
    const [m]=l.offers.splice(i,1);l.active.push({...m,start:at,end:at+m.minutes*MINUTE});changed=true
   }
  }
  for(let n=0;n<10000;n++){
   settle(cursor);fill(cursor)
   if(!missionPool.length && cursor>=l.nextOffer && l.offers.length<20)break
   if(cursor>=t)break
   const next=Math.min(t,l.nextOffer>cursor?l.nextOffer:Infinity,...l.active.map(m=>m.end).filter(end=>end>cursor))
   cursor=next
  }
  l.autoCursor=cursor
  if(changed)persist(w)
  return
 }
 l.autoCursor=t
 const done=l.active.filter(m=>m.end<=t)
 if(done.length){if(l.level<20){const paid=Math.min(Math.max(0,MAX_EARNED-l.earned),done.reduce((sum,m)=>sum+reward(m),0));l.balance+=paid;l.earned+=paid;}l.transportMinutes+=done.reduce((sum,m)=>sum+m.minutes,0);l.active=l.active.filter(m=>m.end>t);changed=true}
 for(const m of l.offers){if(!Number.isFinite(m.expires)){m.expires=t+60*MINUTE;changed=true}}
 const valid=l.offers.filter(m=>m.expires>t)
 if(valid.length!==l.offers.length){l.offers=valid;changed=true}
 if(generateOffers(l,t))changed=true
 if(changed)persist(w)
}
function confirmAccept(m){if(props.readOnly)return;
 if(active.value.length>=missionLimit.value)return
 if(confirm(m.name+' 운송\n운송시간: '+duration(m.minutes*MINUTE)+(companyLevel.value<20?'\n보상: '+money(reward(m)):'')+'\n수락하시겠습니까?'))accept(m.id)
}
function accept(id){if(props.readOnly)return;
 now.value=clockNow();logisticsTick()
 const l=world.value?.logistics
 if(!l||l.active.length>=missionLimit.value)return
 const i=l.offers.findIndex(m=>m.id===id)
 if(i<0)return
 const [m]=l.offers.splice(i,1),start=gameTime.value
 l.active.push({...m,start,end:start+m.minutes*MINUTE})
 persist(world.value)
}
function duration(ms){const m=Math.max(0,Math.ceil(ms/MINUTE)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return [d?d+'일':'',h?h+'시간':'',m%60?m%60+'분':''].filter(Boolean).join(' ')||'0분'}
function money(n){return n.toLocaleString('ko-KR')+'원'}
function progress(m){return Math.max(0,Math.min(100,(gameTime.value-m.start)/(m.end-m.start)*100))}

const KST_OFFSET=9*60*MINUTE
function yearsAgo(t, years=10){
 const z=new Date(t+KST_OFFSET), month=z.getUTCMonth(), day=z.getUTCDate(), year=z.getUTCFullYear()-years
 z.setUTCDate(1)
 z.setUTCFullYear(year)
 const end=new Date(0)
 end.setUTCFullYear(year,month+1,0)
 z.setUTCDate(Math.min(day,end.getUTCDate()))
 return z.getTime()-KST_OFFSET
}
function firstNormalTick(real,game){
 if(game>=yearsAgo(real))return 0
 const dayMs=DAY_MINUTES*MINUTE, gap=real-game
 // Local calendar anniversaries can shift the cutoff at midnight.
 // The possible crossing is within a short window, split at those midnights.
 const first=Math.max(0,Math.ceil((gap-3654*dayMs)/47))
 const last=Math.ceil((gap-3650*dayMs)/47)
 for(let elapsed=first;elapsed<=last;){
  const t=real+elapsed
  const nextDay=(Math.floor((t+KST_OFFSET)/dayMs)+1)*dayMs-KST_OFFSET
  const next=elapsed+Math.max(0,Math.ceil((yearsAgo(t)-(game+elapsed*48))/47))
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
watch(()=>props.initialSave,(save)=>{if(props.accountMode&&save){world.value=JSON.parse(JSON.stringify(save));now.value=clockNow()}},{flush:'sync'})
function fresh(){const t=clockNow();return {startedAt:yearsAgo(t,30),realStart:t,clockAnchor:{real:t,game:yearsAgo(t,30)}}}
function persist(w){if(props.readOnly)return;if(props.accountMode)emit('save',JSON.parse(JSON.stringify(w)));else localStorage.setItem(KEY,JSON.stringify(w))}
function reset(){
 if(props.readOnly||!world.value)return
 if(!confirm('세계시간은 유지하고 게임 진행 데이터만 초기화할까요?'))return
 const previous=world.value
 const w={startedAt:previous.startedAt,realStart:previous.realStart}
 if(previous.clockAnchor)w.clockAnchor={...previous.clockAnchor}
 world.value=w;now.value=clockNow();logisticsTick();persist(world.value)
}
function fmt(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(t)}
let timer,frame,missionTimer
function animateClock(){now.value=clockNow();frame=requestAnimationFrame(animateClock)}
onMounted(()=>{try{
 if(props.accountMode){world.value=props.initialSave?JSON.parse(JSON.stringify(props.initialSave)):fresh()}else{
 const oldKey='playboard-projects-v1'
 const old=JSON.parse(localStorage.getItem(oldKey)||'null')
 world.value=JSON.parse(localStorage.getItem(KEY)||'null')||old?.world||fresh()
 persist(world.value)
 localStorage.removeItem(oldKey)
 localStorage.removeItem(oldKey+'-sample-20261223')
 }
}catch(e){console.error(e);if(!world.value)world.value=fresh()}
refillMissions();missionTimer=setInterval(refillMissions,15000);logisticsTick();frame=requestAnimationFrame(animateClock);timer=setInterval(()=>{now.value=clockNow();logisticsTick()},1000)})
onUnmounted(()=>{clearInterval(timer);clearInterval(missionTimer);cancelAnimationFrame(frame)})
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><div v-if="worldClock.rate > 1" class="clock-row world-row"><span>세계시간 :</span><strong>{{fmt(gameTime).replaceAll("-", ".")}}</strong><span class="clock-rate">×{{worldClock.rate}}</span></div><div class="clock-row standard-row"><span>표준시간 :</span><strong>{{fmt(now).replaceAll("-", ".")}}</strong></div></div></header><slot name="account" /><main :class="{'read-only':readOnly}">
  <div class="idle-header">
    <div class="funds-row"><span>{{companyLevel<20?'보유 자금':'누적 운송시간'}}</span><strong>{{companyLevel<20?money(balance):hours(transportMinutes)}}</strong></div>
    <div class="company-level"><strong>회사 Lv.{{companyLevel}}</strong><span v-if="companyLevel<20">정산 예정 +{{money(pendingReward)}}</span><span v-else>최고 레벨</span></div>
    <template v-if="companyLevel<20">
      <div class="upgrade-line"><span>누적 운송시간</span><span>{{hours(transportMinutes)}} / {{hours(requiredMinutes)}}</span></div>
      <div class="smooth-progress" role="progressbar" aria-label="운송시간 조건" :aria-valuenow="Math.min(transportMinutes,requiredMinutes)" :aria-valuemax="requiredMinutes" aria-valuemin="0"><i :style="{transform:'scaleX('+Math.max(0,Math.min(1,(Math.min(transportMinutes,requiredMinutes))/(requiredMinutes)))+')'}"></i></div>
      <div class="upgrade-line"><span>승급 자금</span><span>{{money(balance)}} / {{money(upgradeCost)}}</span></div>
      <div class="smooth-progress" role="progressbar" aria-label="승급 자금 조건" :aria-valuenow="Math.min(balance,upgradeCost)" :aria-valuemax="upgradeCost" aria-valuemin="0"><i :style="{transform:'scaleX('+Math.max(0,Math.min(1,(Math.min(balance,upgradeCost))/(upgradeCost)))+')'}"></i></div>
      <button class="upgrade-button" :disabled="!canUpgrade" @click="upgrade">회사 승급 · 임무 한도 +5</button>
      <div v-if="companyLevel===19&&(rewardRate<200||!autoUnlocked)" class="upgrade-line">최종 승급 조건: 수익 강화 200% · 자동 수락 해금</div>
      <div class="upgrade-line"><span>누적 수익</span><span>{{money(earned)}} / {{money(MAX_EARNED)}}</span></div>
      <div class="smooth-progress" role="progressbar" aria-label="누적 수익 한도" :aria-valuenow="earned" :aria-valuemax="MAX_EARNED" aria-valuemin="0"><i :style="{transform:'scaleX('+Math.max(0,Math.min(1,(earned)/(MAX_EARNED)))+')'}"></i></div>
      <div class="upgrade-line"><span>기본 수익률 {{Math.min(rewardRate,100)}}%</span><span v-if="rewardRate>=100">추가 보상 {{rewardRate-100}}%</span></div>
      <button v-if="rewardRate<200" class="upgrade-button" :disabled="balance<rewardCost" @click="upgradeReward">{{rewardRate<100?'기본 수익':'추가 보상'}} +1% · {{money(rewardCost)}}</button>
      <div v-else class="upgrade-line">수익 강화 완료 · 총 200%</div>
    </template>
  </div>
  <section class="logistics-content" aria-label="임무 목록">
    <div class="mission-toolbar"><strong>자동 임무 수락</strong><button v-if="!autoUnlocked" class="upgrade-button" :disabled="balance<100000000&&companyLevel<20" @click="unlockAuto">해금 · 1억 원</button><button v-else class="upgrade-button" @click="toggleAuto">{{autoEnabled?'ON':'OFF'}}</button></div>
    <div v-if="autoUnlocked" class="sort-buttons"><button v-for="p in (companyLevel<20?['profit','short','long','random']:['short','long','random'])" :key="p" :class="{chosen:autoPriority===p}" @click="setAutoPriority(p)">{{({profit:'높은 보상',short:'짧은 임무',long:'긴 임무',random:'무작위'})[p]}}</button></div>
    <div class="mission-toolbar"><strong>신규 임무 · {{missionStatus}}</strong><span class="mission-count">수락 가능 {{Math.max(0,missionLimit-active.length)}}건</span></div>
    <div class="sort-buttons" role="group" aria-label="신규 임무 정렬"><button v-for="s in sortOptions" :key="s.id" type="button" :class="{chosen:sortKey===s.id}" :aria-pressed="sortKey===s.id" @click="changeSort(s.id)">{{s.label}}<span v-if="sortKey===s.id"> {{sortAsc?'↑':'↓'}}</span></button></div>
    <article v-for="m in sortedMissions" :key="m.id" class="mission">
      <div class="mission-summary"><div class="mission-info"><div class="mission-title"><span class="field-tag" :data-field="m.field">{{m.field}}</span><strong>{{m.name}} 운송</strong><span class="offer-expiry">{{duration(m.expires-gameTime)}} 후 마감</span></div><div class="mission-meta"><span>{{duration(m.minutes*MINUTE)}}</span><strong v-if="companyLevel<20" class="profit">{{money(reward(m))}}</strong></div></div><button class="accept" :disabled="active.length>=missionLimit" @click="confirmAccept(m)">수락</button></div>
    </article>
    <p v-if="!offers.length" class="idle-empty">신규 임무 없음</p>
    <div class="mission-toolbar"><strong>진행 중 임무</strong><span class="mission-count">{{active.length}} / {{missionLimit}}</span></div>
    <article v-for="m in [...active].sort((a,b)=>a.end-b.end)" :key="m.id" class="mission mission-active">
      <div class="active-heading"><span class="field-tag" :data-field="m.field">{{m.field}}</span><strong>{{m.name}} 운송</strong><span v-if="companyLevel<20" class="profit active-status">{{money(reward(m))}}</span></div>
      <div class="active-progress"><div class="smooth-progress" role="progressbar" aria-label="운송 진행률" :aria-valuenow="progress(m)" aria-valuemin="0" aria-valuemax="100"><i :style="{transform:'scaleX('+progress(m)/100+')'}"></i></div><span>{{Math.floor(progress(m))}}%</span></div>
      <div class="active-footer"><span>{{duration(m.end-gameTime)}} 남음</span><span>완료 {{fmt(m.end).replaceAll('-', '.')}}</span></div>
    </article>
    <p v-if="!active.length" class="idle-empty">진행 중인 임무 없음</p>
  </section>
</main><footer><button :disabled="readOnly" class="reset" @click="reset">게임 초기화</button></footer></div>
</template>
<style scoped>
.board{position:fixed;inset:0;background:#101722;color:#e8edf5;display:flex;flex-direction:column;font:14px/1.45 system-ui,sans-serif}
.board header,.board main,.board footer{border:0!important;box-shadow:none!important;border-radius:0!important;width:100%;box-sizing:border-box}
.board header.game-head{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;background:#202c3d!important;border-bottom:1px solid #39485c!important}
.game-brand{display:flex;align-items:center;gap:8px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:15px;letter-spacing:.1em;color:#f2e3c2}
.game-clock{font-variant-numeric:tabular-nums}
.board main{flex:1;min-height:0;overflow:auto;scrollbar-width:none;background:transparent!important;position:relative!important;inset:auto!important}
.board footer{display:flex;justify-content:flex-end;padding:8px 18px calc(8px + env(safe-area-inset-bottom));background:transparent!important}
.reset{color:#b7a5a5;border:0;background:transparent;cursor:pointer;font:12px system-ui;min-height:44px}
.board header.game-head{padding:calc(7px + env(safe-area-inset-top)) 12px 7px;gap:8px}
.board .game-clock{display:grid;gap:3px;line-height:1.35;text-align:left;flex:none}
.board .clock-row{display:grid;grid-template-columns:auto auto 30px;align-items:baseline;column-gap:5px;white-space:nowrap;font-size:12px}
.board .clock-row strong{font-size:13px;font-weight:600;color:inherit}
.board .world-row{color:#f2e3c2}
.board .standard-row{color:#aab8ca}
.board .clock-rate{font-size:11px;text-align:right;color:#e8cf9b}
@media(max-width:400px){.board .game-brand{gap:3px}.board .game-brand strong{font-size:12px;letter-spacing:0}.board .game-logo{width:22px;height:22px}.board .game-logo svg{width:21px;height:21px}.board header.game-head{padding-left:8px;padding-right:8px;gap:4px}.board .clock-row{column-gap:3px;font-size:11px;grid-template-columns:auto auto 25px}.board .clock-row strong{font-size:12px}}
@media(max-width:340px){.board .game-brand strong{display:none}}

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;padding:12px;gap:12px}
.funds-row{display:flex;align-items:center;justify-content:space-between;padding:4px 0 12px;border-bottom:1px solid #36465a;color:#aab8ca}
.funds-row strong{font-size:20px;color:#f2e3c2;font-variant-numeric:tabular-nums}
.logistics-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
.logistics-tabs button{width:100%;min-width:0;min-height:42px;padding:8px 2px;border:0;border-radius:5px;background:#192332;color:#aab8ca;font:600 clamp(11px,3.3vw,14px)/1.3 system-ui;white-space:nowrap;cursor:pointer}
.logistics-tabs button.selected{background:#d9bd83;color:#18202b}
.logistics-content{display:grid;place-items:center;min-height:250px;color:#aab8ca}
.logistics-content p{margin:0;font-size:13px}
.logistics-content{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:8px}
.logistics-content>p{text-align:center;padding:60px 0}
.mission-count{text-align:right;font-size:12px}
.mission{display:flex;flex-direction:column;gap:6px;background:#192332;padding:12px;border-radius:6px;color:#e8edf5}
.mission small,.mission-line span:first-child{color:#aab8ca}
.mission-line{display:flex;justify-content:space-between;gap:8px}
.profit{color:#83c9a2}
.accept{align-self:flex-end;background:#d9bd83;color:#18202b;border:0;border-radius:4px;padding:8px 22px;cursor:pointer}
.accept:disabled{opacity:.4;cursor:default}
.mission progress{width:100%;accent-color:#83c9a2;height:8px}
.mission{padding:8px 10px;gap:4px}
.mission-summary{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mission-info{min-width:0;display:flex;flex-direction:column;gap:3px}
.mission-title,.mission-meta{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px}
.mission-title strong{font-size:14px}
.mission-meta{font-size:12px;color:#aab8ca}
.mission-meta .profit{font-size:14px;font-variant-numeric:tabular-nums}
.mission-summary .accept{align-self:center;flex:none;padding:7px 14px;min-height:34px}
.logistics-content{gap:5px}
.mission-line{font-size:12px}

.board .logistics-content{display:flex!important;align-items:stretch!important;justify-content:flex-start!important;padding:0!important;margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important}
.board article.mission{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:center!important;box-sizing:border-box;width:100%;min-height:0!important;height:auto!important;margin:0!important;padding:8px 10px!important;border:0!important;box-shadow:none!important;background:#192332!important}
.board .mission-summary{display:grid!important;grid-template-columns:minmax(0,1fr) auto;align-items:center!important;gap:10px;margin:0!important;padding:0!important}
.board .mission-info{display:grid!important;grid-template-rows:auto auto;align-content:center!important;gap:4px;margin:0!important;padding:0!important;min-height:0!important}
.board .mission-title,.board .mission-meta{display:flex!important;align-items:center!important;flex-wrap:nowrap;gap:8px;line-height:1.25;margin:0!important;padding:0!important;min-height:0!important}
.board .mission-title>strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0!important;line-height:1.3}
.board .mission-meta>span,.board .mission-meta>strong{margin:0!important;line-height:1.3}
.board .mission-summary .accept{align-self:center!important;justify-self:end;margin:0!important;min-height:34px!important;height:auto!important;line-height:1.2}
.field-tag{flex:none;display:inline-flex;align-items:center;border-radius:4px;padding:2px 6px;font-size:10px;font-weight:600;line-height:1.2;background:#344358;color:#c5d5e9;white-space:nowrap}
.field-tag[data-field="농업"],.field-tag[data-field="축산"],.field-tag[data-field="식품"]{background:#25453b;color:#a7dfb7}
.field-tag[data-field="건설"],.field-tag[data-field="중공업"],.field-tag[data-field="에너지"]{background:#493c28;color:#efd19a}
.field-tag[data-field="전자"],.field-tag[data-field="의료"],.field-tag[data-field="제조"]{background:#393653;color:#cfc5f4}
.field-tag[data-field="수산"],.field-tag[data-field="유통"],.field-tag[data-field="택배"]{background:#253e55;color:#acd8f5}
.board .field-tag{box-sizing:border-box;width:48px;justify-content:center;padding:3px 2px}
.board .mission-meta{justify-content:space-between!important;font-variant-numeric:tabular-nums}
.board .mission-summary .accept{width:60px;box-sizing:border-box}
.board .mission-title{gap:8px}

.board main{overflow:hidden!important}
.board .funds-row,.board .logistics-tabs{flex:0 0 auto!important}
.board .logistics-content{flex:1 1 0!important;min-height:0!important;max-height:100%;overflow-y:auto!important;overflow-x:hidden!important;scrollbar-width:none;-ms-overflow-style:none;overscroll-behavior-y:contain}
.board .logistics-content::-webkit-scrollbar{display:none;width:0;height:0}
.board .logistics-content>article.mission,.board .logistics-content>.mission-count,.board .logistics-content>p{flex:0 0 auto!important}
.board .logistics-content>article.mission{min-height:58px!important}
.board footer{flex-shrink:0}

.board .mission-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto;margin:0;padding:0}
.board .sort-buttons{display:flex;align-items:center;gap:4px}
.board .sort-buttons button{border:1px solid #36465a;border-radius:4px;background:transparent;color:#aab8ca;padding:5px 10px;min-height:30px;font:12px system-ui;cursor:pointer;white-space:nowrap}
.board .sort-buttons button.chosen{border-color:#d9bd83;color:#f2e3c2;background:#293345}
.board .mission-toolbar .mission-count{white-space:nowrap;color:#aab8ca}

.board .company-level{display:flex;justify-content:space-between;align-items:center;gap:8px;flex:0 0 auto;font-size:12px;color:#aab8ca}
.board .company-level strong{color:#d9bd83}
.board .offer-expiry{margin-left:auto;flex:none;font-size:10px;color:#aab8ca;white-space:nowrap}

.board article.mission.mission-active{gap:6px;padding:10px 12px!important}
.active-heading,.active-details,.active-footer,.active-progress{display:flex;align-items:center;gap:8px;min-width:0;font-variant-numeric:tabular-nums}
.active-heading>strong{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.active-status{margin-left:auto;flex:none;color:#aab8ca;font-size:10px;white-space:nowrap}
.active-details,.active-footer{justify-content:space-between;font-size:11px;color:#aab8ca}
.active-details strong{font-size:13px;color:#e8edf5}
.active-details .profit{color:#83c9a2;white-space:nowrap}
.active-progress progress{flex:1;min-width:0;height:5px;appearance:none;border:0;border-radius:5px;background:#344358;overflow:hidden}
.active-progress progress::-webkit-progress-bar{background:#344358;border-radius:5px}
.active-progress progress::-webkit-progress-value{background:#83c9a2;border-radius:5px}
.active-progress progress::-moz-progress-bar{background:#83c9a2;border-radius:5px}
.active-progress>span{width:34px;text-align:right;font-size:11px;color:#83c9a2}
.active-footer{font-size:10px}

.board .idle-header{display:flex;flex-direction:column;gap:5px;flex:0 0 auto;min-width:0}
.board .idle-header .funds-row{padding:0 0 5px}
.board .upgrade-line{display:flex;justify-content:space-between;gap:4px;font-size:11px;color:#aab8ca;font-variant-numeric:tabular-nums}
.board .idle-header progress{width:100%;height:5px;accent-color:#d9bd83}
.board .upgrade-button{background:#d9bd83;color:#18202b;border:0;border-radius:4px;padding:6px;font-size:12px;cursor:pointer}
.board .upgrade-button:disabled{background:#293345;color:#aab8ca;cursor:default}
.board .logistics-content>.mission-toolbar{padding:6px 0;flex-shrink:0}
.board .logistics-content>.sort-buttons{flex-shrink:0}
.board .logistics-content>p.idle-empty{padding:12px 0}
.board .active-status.profit{color:#83c9a2}
.smooth-progress{width:100%;height:5px;min-width:0;overflow:hidden;border-radius:5px;background:#344358;flex-shrink:0}
.smooth-progress>i{display:block;width:100%;height:100%;background:#d9bd83;transform-origin:left center;transition:transform 100ms linear;border-radius:5px}
.active-progress .smooth-progress{flex:1;width:auto;flex-shrink:1}
.active-progress .smooth-progress>i{background:#83c9a2}
@media(prefers-reduced-motion:reduce){.smooth-progress>i{transition:none}}
.read-only .upgrade-button,.read-only .accept,.read-only .sort-buttons button{pointer-events:none;opacity:.5}
</style>
