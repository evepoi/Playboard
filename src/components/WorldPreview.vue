<script setup>
import {ref,computed,onMounted,onUnmounted,watch} from 'vue'
import PropertyBoard from './PropertyBoard.vue'
import {freshEstate,settleEstate,buyProperty,renovate,toggleRent,listProperty,cancelSale} from '../../worker/src/property-market.mjs'
import {normalizeSave,TIME_MODEL} from '../../worker/src/time-model.mjs'
import {MAX_FLEET,levelThreshold,personalLevelFor,vehicleCountFor,initializeGrowth,VEHICLE_MODELS,vehicleCostFor,requiredVehicleLevel,canBuyVehicle,buyVehicle,vehiclesFor,availableVehicles,dispatchVehicle,settleCompleted,MAX_FORMATION_CARS,couplingCost,couplingLevel,canCouple,addCar} from '../lib/fleet-growth.mjs'
import {MAX_LOAD_TONS,offerTons,availableTons,npcTakenTons,initializeNpc,nextLoadTons,tripGross} from '../../worker/src/transport-quantity.mjs'
const KEY='playboard-world-v1', MINUTE=60000, DAY_MINUTES=1440
const BASE_MAX_EARNED=5505013000000, AUTO_COST=100000000, MAX_EARNED=BASE_MAX_EARNED+AUTO_COST
const props=defineProps({readOnly:Boolean,accountMode:Boolean,initialSave:Object,serverClock:Function,propertyRequest:Function})
const emit=defineEmits(['save'])
const clockNow=()=>props.serverClock()
const now=ref(clockNow()),world=ref(null)
const mode=ref('transport'),propertyMessage=ref(''),serverEstate=ref(null),propertyBusy=ref(false)
const propertyFetching=ref(false)
let lastPropertyFetch=0
const propertyState=computed(()=>props.accountMode?serverEstate.value:world.value?.propertyGame)
async function refreshEstate(){
 if(!props.accountMode||propertyFetching.value||propertyBusy.value)return
 propertyFetching.value=true;lastPropertyFetch=clockNow()
 try{const data=await props.propertyRequest('/api/property/state');serverEstate.value=data.state}
 catch{propertyMessage.value='서버 부동산 연결 재시도 중'}
 finally{propertyFetching.value=false}
}
function changeMode(value){
 mode.value=value;propertyMessage.value=''
 if(value==='property'&&world.value){
  if(props.accountMode){refreshEstate();return}
  if(!props.readOnly&&!world.value.propertyGame){world.value.propertyGame=freshEstate();persist(world.value)}
  estateTick()
 }
}
function estateTick(){
 if(props.accountMode){if(mode.value==='property'&&clockNow()-lastPropertyFetch>=15000)refreshEstate();return}
 if(props.readOnly||!world.value?.propertyGame)return
 if(settleEstate(world.value.propertyGame,clockNow()))persist(world.value)
}
async function propertyAction(action,id,price){
 if(props.readOnly||propertyBusy.value||!world.value)return
 const messages={buy:'매입 완료',renovate:'리모델링 시작 · 접속하지 않아도 진행됩니다',rentStart:'임대 시작',rentStop:'임대 종료',list:'매각 매물 등록 완료 · 매수자 대기 중',cancel:'매각 등록 취소 완료',reset:'부동산 초기화 완료'}
 if(props.accountMode){
  if(propertyFetching.value)return
  propertyBusy.value=true
  try{
   const data=await props.propertyRequest('/api/property/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,price})})
   serverEstate.value=data.state
   propertyMessage.value=data.ok?messages[action]:'거래 조건이 변경되었거나 매각 중인 매물이 있습니다.'
  }catch{propertyMessage.value='서버 거래 결과 확인 필요 · 잠시 후 새로고침'}
  finally{propertyBusy.value=false;refreshEstate()}
  return
 }
 if(!world.value.propertyGame)world.value.propertyGame=freshEstate()
 const state=world.value.propertyGame,at=clockNow()
 const settled=settleEstate(state,at)
 const handler={buy:()=>buyProperty(state,id,at),renovate:()=>renovate(state,id,at),rentStart:()=>toggleRent(state,id,at),rentStop:()=>toggleRent(state,id,at),list:()=>listProperty(state,id,price,at),cancel:()=>cancelSale(state,id,at)}[action]
 if(!handler)return
 const success=handler()
 if(success||settled)persist(world.value)
 propertyMessage.value=success?messages[action]:'거래 조건이 변경되었습니다.'
}
const balance=computed(()=>world.value?.logistics?.balance??0)
const offers=computed(()=>world.value?.logistics?.offers??[])
const active=computed(()=>world.value?.logistics?.active??[])
const sortKey=ref('time'),sortAsc=ref(true)
const sortOptions=computed(()=>[{id:'time',label:'시간'},{id:'field',label:'분야'},{id:'profit',label:'보상'}])
function changeSort(key){if(sortKey.value===key)sortAsc.value=!sortAsc.value;else{sortKey.value=key;sortAsc.value=key!=='profit'}}
const sortedMissions=computed(()=>{
 return [...offers.value].sort((a,b)=>{
  const diff=sortKey.value==='field'?a.field.localeCompare(b.field,'ko'):sortKey.value==='profit'?reward(a)-reward(b):a.minutes-b.minutes
  return diff*(sortAsc.value?1:-1)||a.id-b.id
 })
})
const completedTons=computed(()=>world.value?.logistics?.completedTons??0)
const personalLevel=computed(()=>personalLevelFor(completedTons.value))
const vehicles=computed(()=>vehicleCountFor(world.value?.logistics))
const nextTons=computed(()=>levelThreshold(Math.min(MAX_FLEET,personalLevel.value+1)))
const currentLevelTons=computed(()=>levelThreshold(personalLevel.value))
const levelProgress=computed(()=>personalLevel.value===MAX_FLEET?1:Math.min(1,Math.max(0,(completedTons.value-currentLevelTons.value)/(nextTons.value-currentLevelTons.value))))
const selectedModel=ref('platform10')
const selectedVehicleId=ref(null)
const selectedCouplingId=ref(1)
const fleet=computed(()=>vehiclesFor(world.value?.logistics))
const idleVehicles=computed(()=>availableVehicles(world.value?.logistics))
const selectedVehicle=computed(()=>idleVehicles.value.find(v=>v.id===selectedVehicleId.value)||idleVehicles.value[0]||null)
const vehicleCost=computed(()=>vehicleCostFor(world.value?.logistics,selectedModel.value))
const buyLevel=computed(()=>requiredVehicleLevel(world.value?.logistics,selectedModel.value))
const canExpand=computed(()=>canBuyVehicle(world.value?.logistics,selectedModel.value))
const fleetSummary=computed(()=>VEHICLE_MODELS.map(m=>({tons:m.tons,count:fleet.value.filter(v=>v.modelId===m.id).length})).filter(m=>m.count>0))
const coupledVehicle=computed(()=>fleet.value.find(v=>v.id===selectedCouplingId.value)||fleet.value[0])
const totalCars=computed(()=>fleet.value.reduce((n,v)=>n+v.cars,0))
const connectionCost=computed(()=>couplingCost(world.value?.logistics,coupledVehicle.value?.id))
const connectionLevel=computed(()=>couplingLevel(world.value?.logistics,coupledVehicle.value?.id))
const canConnect=computed(()=>canCouple(world.value?.logistics,coupledVehicle.value?.id))
const couplingIdle=computed(()=>idleVehicles.value.some(v=>v.id===coupledVehicle.value?.id))
function extendFormation(){
 if(props.readOnly)return
 now.value=clockNow();logisticsTick()
 const l=world.value?.logistics,id=coupledVehicle.value?.id
 if(!addCar(l,id))return
 l.autoCursor=gameTime.value
 logisticsTick();persist(world.value)
}
const offeredLoad=(m)=>nextLoadTons(m,gameTime.value,selectedVehicle.value?.tons??MAX_LOAD_TONS)
function expandFleet(){
 if(props.readOnly)return
 now.value=clockNow();logisticsTick()
 const l=world.value?.logistics
 if(!buyVehicle(l,selectedModel.value))return
 l.autoCursor=gameTime.value
 logisticsTick();persist(world.value)
}
const autoUnlocked=computed(()=>world.value?.logistics?.autoUnlocked===true)
const autoEnabled=computed(()=>world.value?.logistics?.autoEnabled===true)
const autoPriority=computed(()=>world.value?.logistics?.autoPriority??'profit')
function unlockAuto(){if(props.readOnly)return;
 const l=world.value?.logistics
 if(!l||l.autoUnlocked||l.balance<AUTO_COST)return
 l.balance-=AUTO_COST
 l.autoUnlocked=true;l.autoEnabled=true;l.autoCursor=gameTime.value;logisticsTick();persist(world.value)
}
function toggleAuto(){if(props.readOnly)return;const l=world.value?.logistics;if(!l?.autoUnlocked)return;l.autoEnabled=!l.autoEnabled;l.autoCursor=gameTime.value;logisticsTick();persist(world.value)}
function setAutoPriority(value){if(props.readOnly)return;const l=world.value?.logistics;if(!l)return;l.autoPriority=value;persist(world.value)}
const rewardRate=computed(()=>world.value?.logistics?.rewardRate??20)
const earned=computed(()=>world.value?.logistics?.earned??0)
function reward(m,t=gameTime.value,capacity=selectedVehicle.value?.tons??MAX_LOAD_TONS){return Math.round(tripGross(m,t,capacity)*rewardRate.value/100)}
const pendingReward=computed(()=>Math.min(Math.max(0,MAX_EARNED-earned.value),active.value.reduce((sum,m)=>sum+reward(m),0)))
const missionLimit=computed(()=>vehicles.value)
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
 const quantityTons=offerTons(mission)
 const offer={...mission,quantityTons,remainingTons:quantityTons,id:++l.seq}
 initializeNpc(offer,t)
 return offer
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
 if(initializeGrowth(l))changed=true
 for(const m of l.offers){
  if('expires' in m){delete m.expires;changed=true}
  if(initializeNpc(m,t))changed=true
 }
 if(!Number.isInteger(l.level)){l.level=1;changed=true}
 if(!Number.isFinite(l.transportMinutes)){l.transportMinutes=0;changed=true}
 if(!Number.isInteger(l.rewardRate)){l.rewardRate=l.level===20?200:20;changed=true}
 if(!Number.isFinite(l.earned)){l.earned=l.level===20?MAX_EARNED:Math.min(MAX_EARNED,Math.max(0,l.balance)+10000000*(2**(l.level-1)-1));changed=true}
 if(!l.autoPriority){l.autoPriority='profit';changed=true}
 if(l.autoEnabled&&l.autoUnlocked){
  let cursor=Number.isFinite(l.autoCursor)?Math.min(t,l.autoCursor):t
    const settle=(at)=>{if(settleCompleted(l,at,reward,MAX_EARNED))changed=true}
  const fill=(at)=>{
   const valid=l.offers.filter(m=>availableTons(m,at)>0)
   if(valid.length!==l.offers.length){l.offers=valid;changed=true}
   if(generateOffers(l,at))changed=true
   while(l.offers.length){
    const vehicle=availableVehicles(l)[0]
    if(!vehicle)break
    const p=l.autoPriority
    const i=p==='random'?Math.floor(Math.random()*l.offers.length):l.offers.reduce((best,m,i,a)=>((p==='short'?m.minutes<a[best].minutes:p==='long'?m.minutes>a[best].minutes:reward(m,at,vehicle.tons)>reward(a[best],at,vehicle.tons))?i:best),0)
    if(!dispatchVehicle(l,i,at,vehicle.id))break
    changed=true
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
 if(settleCompleted(l,t,reward,MAX_EARNED))changed=true
 const valid=l.offers.filter(m=>availableTons(m,t)>0)
 if(valid.length!==l.offers.length){l.offers=valid;changed=true}
 if(generateOffers(l,t))changed=true
 if(changed)persist(w)
}
function confirmAccept(m){if(props.readOnly)return
 const vehicle=selectedVehicle.value
 if(!vehicle)return
 const load=nextLoadTons(m,gameTime.value,vehicle.tons)
 if(!load)return
 if(confirm(m.name+' 운송\n차량 '+vehicle.id+'번 · '+vehicle.cars+'칸 / '+vehicle.tons+'톤급\n적재량: '+load+'톤\n운송시간: '+duration(m.minutes*MINUTE)+'\n보상: '+money(reward(m,gameTime.value,vehicle.tons))+'\n수락하시겠습니까?'))accept(m.id,vehicle.id)
}
function accept(id,vehicleId){if(props.readOnly)return
 now.value=clockNow();logisticsTick()
 const l=world.value?.logistics
 if(!l)return
 const i=l.offers.findIndex(m=>m.id===id)
 if(i<0)return
 if(dispatchVehicle(l,i,gameTime.value,vehicleId))persist(world.value)
}
function duration(ms){const m=Math.max(0,Math.ceil(ms/MINUTE)),d=Math.floor(m/1440),h=Math.floor(m%1440/60);return [d?d+'일':'',h?h+'시간':'',m%60?m%60+'분':''].filter(Boolean).join(' ')||'0분'}
function money(n){return n.toLocaleString('ko-KR')+'원'}
function progress(m){return Math.max(0,Math.min(100,(gameTime.value-m.start)/(m.end-m.start)*100))}

function recentNpcPickup(m,t){
 const interval=m.npcIntervalSeconds*1000
 if(!Number.isFinite(interval)||interval<=0||!Number.isFinite(m.npcStartAt)||t<m.npcStartAt+interval)return 0
 const last=m.npcStartAt+Math.floor((t-m.npcStartAt)/interval)*interval
 if(t-last>=2000)return 0
 return Math.max(0,npcTakenTons(m,last)-npcTakenTons(m,last-1))
}
const gameTime=computed(()=>now.value)
watch(()=>props.initialSave,(save)=>{if(props.accountMode&&save){now.value=clockNow();world.value=normalizeSave(JSON.parse(JSON.stringify(save)),now.value)}},{flush:'sync'})
function fresh(){return {timeModel:TIME_MODEL}}
function persist(w){if(props.readOnly)return;const save=normalizeSave(JSON.parse(JSON.stringify(w)),clockNow());if(props.accountMode)emit('save',save);else localStorage.setItem(KEY,JSON.stringify(save))}
function reset(){
 if(props.readOnly||!world.value)return
 if(!confirm((mode.value==='property'?'부동산':'운송')+' 진행 데이터만 초기화할까요? 서버 시간과 다른 콘텐츠는 유지됩니다.'))return
 if(mode.value==='property'){if(props.accountMode){propertyAction('reset');return}world.value.propertyGame=freshEstate();propertyMessage.value='부동산 초기화 완료'}
 else{delete world.value.logistics;now.value=clockNow();logisticsTick()}
 persist(world.value)
}
function fmt(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(t)}
let timer,frame,missionTimer
function animateClock(){now.value=clockNow();frame=requestAnimationFrame(animateClock)}
onMounted(()=>{try{
 if(props.accountMode){world.value=props.initialSave?normalizeSave(JSON.parse(JSON.stringify(props.initialSave)),clockNow()):fresh()}else{
 const oldKey='playboard-projects-v1'
 const old=JSON.parse(localStorage.getItem(oldKey)||'null')
 world.value=normalizeSave(JSON.parse(localStorage.getItem(KEY)||'null')||old?.world||fresh(),clockNow())
 persist(world.value)
 localStorage.removeItem(oldKey)
 localStorage.removeItem(oldKey+'-sample-20261223')
 }
}catch(e){console.error(e);if(!world.value)world.value=fresh()}
refillMissions();missionTimer=setInterval(refillMissions,15000);logisticsTick();frame=requestAnimationFrame(animateClock);estateTick();timer=setInterval(()=>{now.value=clockNow();logisticsTick();estateTick()},1000)})
onUnmounted(()=>{clearInterval(timer);clearInterval(missionTimer);cancelAnimationFrame(frame)})
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><div class="clock-row standard-row"><span>표준시간 :</span><strong>{{fmt(gameTime).replaceAll("-", ".")}}</strong></div></div></header><slot name="account" /><nav class="content-mode" aria-label="플레이 분야"><button :class="{chosen:mode==='transport'}" @click="changeMode('transport')">운송</button><button :class="{chosen:mode==='property'}" @click="changeMode('property')">부동산</button></nav><main v-if="mode==='transport'" :class="{'read-only':readOnly}">
  <div class="idle-header">
    <div class="funds-row"><span>보유 자금</span><strong>{{money(balance)}}</strong></div>
    <div class="company-level"><strong>개인 운송 Lv.{{personalLevel}}</strong><span>정산 예정 +{{money(pendingReward)}}</span></div>
    <div class="upgrade-line"><span>누적 운송량</span><span>{{completedTons.toLocaleString('ko-KR')}}톤<span v-if="personalLevel<MAX_FLEET"> / {{nextTons.toLocaleString('ko-KR')}}톤</span></span></div>
    <div class="smooth-progress" role="progressbar" aria-label="개인 레벨 진행률" :aria-valuenow="Math.round(levelProgress*100)" aria-valuemax="100" aria-valuemin="0"><i :style="{transform:'scaleX('+levelProgress+')'}"></i></div>
    <div class="upgrade-line"><span>운송 차량 {{vehicles}}대 · {{totalCars}}칸</span><span>운행 중 {{active.length}} · 대기 {{idleVehicles.length}}대</span></div>
    <div class="upgrade-line fleet-summary"><span>보유 플랫폼</span><span>{{fleetSummary.map(m=>m.tons+'톤 × '+m.count+'대').join(' · ')}}</span></div>
    <div v-if="vehicles<MAX_FLEET" class="purchase-row">
      <select v-model="selectedModel" aria-label="구매 차량"><option v-for="m in VEHICLE_MODELS" :key="m.id" :value="m.id">{{m.tons}}톤 플랫폼 · Lv.{{requiredVehicleLevel(world?.logistics,m.id)}}</option></select>
      <button class="upgrade-button" :disabled="readOnly||!canExpand" @click="expandFleet">구입 · {{money(vehicleCost)}}<span v-if="personalLevel<buyLevel"> (Lv.{{buyLevel}})</span></button>
    </div>
    <div v-else class="upgrade-line">차량 최대 {{MAX_FLEET}}대</div>
    <div v-if="coupledVehicle" class="purchase-row"><select :value="coupledVehicle.id" @change="selectedCouplingId=Number($event.target.value)" aria-label="연결할 편성"><option v-for="v in fleet" :key="v.id" :value="v.id">{{v.id}}번 · {{v.baseTons}}톤 × {{v.cars}}칸</option></select><button class="upgrade-button" :disabled="readOnly||!canConnect" @click="extendFormation">칸 +1 · {{money(connectionCost)}}</button></div>
    <div v-if="coupledVehicle" class="upgrade-line"><span>{{coupledVehicle.cars}}칸 · 현재 최대 {{coupledVehicle.tons}}톤</span><span v-if="coupledVehicle.cars>=MAX_FORMATION_CARS">최대 칸</span><span v-else-if="!couplingIdle">운행 중 연결 불가</span><span v-else-if="personalLevel<connectionLevel">Lv.{{connectionLevel}} 필요</span><span v-else>연결 후 {{coupledVehicle.tons+coupledVehicle.baseTons}}톤</span></div>
    <div v-if="active.length>vehicles" class="upgrade-line">기존 운송 완료 후 새 차량 한도가 적용돼요.</div>
  </div>
  <section class="logistics-content" aria-label="임무 목록">
    <div class="mission-toolbar"><strong>자동 임무 수락</strong><button v-if="!autoUnlocked" class="upgrade-button" :disabled="balance<100000000" @click="unlockAuto">해금 · 1억 원</button><button v-else class="upgrade-button" @click="toggleAuto">{{autoEnabled?'ON':'OFF'}}</button></div>
    <div v-if="autoUnlocked" class="sort-buttons"><button v-for="p in ['profit','short','long','random']" :key="p" :class="{chosen:autoPriority===p}" @click="setAutoPriority(p)">{{({profit:'높은 보상',short:'짧은 임무',long:'긴 임무',random:'무작위'})[p]}}</button></div>
    <div class="mission-toolbar"><strong>신규 임무 · {{missionStatus}}</strong><span class="mission-count">대기 차량 {{idleVehicles.length}}대</span></div>
    <div class="purchase-row" v-if="idleVehicles.length"><label for="dispatch-select">운송 차량</label><select id="dispatch-select" :value="selectedVehicle?.id" @change="selectedVehicleId=Number($event.target.value)"><option v-for="v in idleVehicles" :key="v.id" :value="v.id">{{v.id}}번 · {{v.cars}}칸 · {{v.tons}}톤</option></select></div>
    <div class="upgrade-line" v-else><span>대기 차량 없음</span></div>
    <div class="sort-buttons" role="group" aria-label="신규 임무 정렬"><button v-for="s in sortOptions" :key="s.id" type="button" :class="{chosen:sortKey===s.id}" :aria-pressed="sortKey===s.id" @click="changeSort(s.id)">{{s.label}}<span v-if="sortKey===s.id"> {{sortAsc?'↑':'↓'}}</span></button></div>
    <article v-for="m in sortedMissions" :key="m.id" class="mission">
      <div class="mission-summary"><div class="mission-info"><div class="mission-title"><span class="field-tag" :data-field="m.field">{{m.field}}</span><strong>{{m.name}} 운송</strong><span v-if="m.routeType" class="route-type">{{m.missionClass||m.routeType}}</span></div><div v-if="m.origin&&m.destination" class="route-line">{{m.origin}} → {{m.destination}} · {{m.distanceKm}}km</div><div class="quantity-line">남은 {{availableTons(m,gameTime).toLocaleString('ko-KR')}} / {{offerTons(m).toLocaleString('ko-KR')}}톤 <span class="npc-taken" v-if="recentNpcPickup(m,gameTime)>0">NPC 수령 {{recentNpcPickup(m,gameTime)}}톤</span></div><div class="mission-meta"><span>{{offeredLoad(m)}}톤 · {{duration(m.minutes*MINUTE)}}</span><strong class="profit">{{money(reward(m))}}</strong></div></div><button class="accept" :disabled="readOnly||!selectedVehicle||availableTons(m,gameTime)<=0" @click="confirmAccept(m)">수락</button></div>
    </article>
    <p v-if="!offers.length" class="idle-empty">신규 임무 없음</p>
    <div class="mission-toolbar"><strong>진행 중 임무</strong><span class="mission-count">{{active.length}} / {{missionLimit}}</span></div>
    <article v-for="m in [...active].sort((a,b)=>a.end-b.end)" :key="m.id" class="mission mission-active">
      <div class="active-heading"><span class="field-tag" :data-field="m.field">{{m.field}}</span><strong>{{m.name}} 운송</strong><span class="profit active-status">{{money(reward(m))}}</span></div>
      <div v-if="m.origin&&m.destination" class="route-line">{{m.origin}} → {{m.destination}} · {{m.distanceKm}}km</div><div v-if="m.loadTons!=null" class="quantity-line"><span v-if="m.vehicleId">{{m.vehicleId}}번 차량<span v-if="m.vehicleCars>1"> · {{m.vehicleCars}}칸</span> · </span>적재 {{m.loadTons}}톤</div><div class="active-progress"><div class="smooth-progress" role="progressbar" aria-label="운송 진행률" :aria-valuenow="progress(m)" aria-valuemin="0" aria-valuemax="100"><i :style="{transform:'scaleX('+progress(m)/100+')'}"></i></div><span>{{Math.floor(progress(m))}}%</span></div>
      <div class="active-footer"><span>{{duration(m.end-gameTime)}} 남음</span><span>완료 {{fmt(m.end).replaceAll('-', '.')}}</span></div>
    </article>
    <p v-if="!active.length" class="idle-empty">진행 중인 임무 없음</p>
  </section>
</main><main v-else><PropertyBoard :state="propertyState" :now="gameTime" :read-only="readOnly||propertyBusy||propertyFetching||(accountMode&&!serverEstate)" :account-mode="accountMode" :message="propertyMessage" @action="propertyAction"/></main><footer><button :disabled="readOnly" class="reset" @click="reset">{{mode==='property'?'부동산':'운송'}} 초기화</button></footer></div>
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
.board .mission-info{display:grid!important;grid-template-rows:auto auto auto;align-content:center!important;gap:4px;margin:0!important;padding:0!important;min-height:0!important}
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
.npc-taken{color:#83c9a2;margin-left:6px;white-space:nowrap}.quantity-line{font-size:11px;color:#aab8ca;line-height:1.3;font-variant-numeric:tabular-nums}
.purchase-row{display:flex;align-items:center;gap:6px;font-size:11px;color:#aab8ca}.purchase-row select{min-width:0;flex:1;border:1px solid #36465a;border-radius:5px;padding:5px;background:#293345;color:#e8edf5;font-size:12px;min-height:30px}.purchase-row .upgrade-button{flex:1;white-space:nowrap;min-height:30px}.route-line{font-size:11px;color:#c5d5e9;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.route-type{font-size:10px;color:#aab8ca;white-space:nowrap;margin-left:auto}.fleet-summary>span:last-child{overflow-wrap:anywhere;text-align:right}
.content-mode{display:flex;gap:5px;padding:5px 12px;flex-shrink:0}.content-mode button{flex:1;padding:7px;border:1px solid #36465a;border-radius:4px;background:#192332;color:#aab8ca;font-size:12px;cursor:pointer}.content-mode button.chosen{background:#d9bd83;color:#18202b}
</style>
