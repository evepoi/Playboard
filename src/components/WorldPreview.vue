<script setup>
import {ref,computed,onMounted,onUnmounted,watch} from 'vue'
import {shouldApplyRevision} from '../lib/property-sync.mjs'
import PropertyBoard from './PropertyBoard.vue'
import {freshEstate,settleEstate,buyProperty,renovate,upgradeProperty,toggleRent,listProperty,cancelSale} from '../../worker/src/property-market.mjs'
import {propertyOnlySave} from '../../worker/src/property-only-save.mjs'
import {TIME_MODEL} from '../../worker/src/time-model.mjs'
import {learnSkill,skillRank} from '../../worker/src/property-skills.mjs'
import {acceptJob} from '../../worker/src/property-jobs.mjs'
const KEY='playboard-world-v1'
const props=defineProps({readOnly:Boolean,accountMode:Boolean,initialSave:Object,initialProperty:Object,serverClock:Function,propertyRequest:Function})
const emit=defineEmits(['save'])
const clockNow=()=>props.serverClock()
const now=ref(clockNow()),world=ref(null)
const propertyMessage=ref(''),serverEstate=ref(null),propertyBusy=ref(false)
const propertyFetching=ref(false)
let lastPropertyFetch=0,propertyRevision=-1,channel=null,refreshQueued=false
function applyEstate(data){if(shouldApplyRevision(propertyRevision,data)){serverEstate.value=data.state;propertyRevision=data.revision;return true}return false}
if(props.initialProperty)applyEstate(props.initialProperty)
const propertyState=computed(()=>props.accountMode?serverEstate.value:world.value?.propertyGame)
async function refreshEstate(){
 if(!props.accountMode)return
 if(propertyFetching.value||propertyBusy.value){refreshQueued=true;return}
 propertyFetching.value=true;lastPropertyFetch=clockNow()
 try{const data=await props.propertyRequest('/api/property/state');applyEstate(data);if(propertyMessage.value==='서버 부동산 연결 재시도 중')propertyMessage.value=''}
 catch{if(!serverEstate.value)propertyMessage.value='서버 부동산 연결 재시도 중'}
 finally{propertyFetching.value=false;if(refreshQueued){refreshQueued=false;void refreshEstate()}}
}
function estateTick(){
 if(props.accountMode){if(clockNow()-lastPropertyFetch>=(document.hidden?30000:10000))refreshEstate();return}
 if(props.readOnly||!world.value?.propertyGame)return
 if(settleEstate(world.value.propertyGame,clockNow()))persist(world.value)
}
async function propertyAction(action,id,price){
 if(props.readOnly||propertyBusy.value||!world.value)return
 const messages={buy:'매입 완료',renovate:'수리 외주 시작',repair:'수리 외주 시작',upgrade:'리모델링 외주 시작 · 접속하지 않아도 진행됩니다',rentStart:'임대 시작',rentStop:'임대 종료',list:'매각 매물 등록 완료 · 매수자 대기 중',cancel:'매각 등록 취소 완료',reset:'부동산 초기화 완료',learn:'능력 습득 완료',job:'외주 업무 시작 · 미접속 중에도 진행'}
 if(props.accountMode){
  if(!serverEstate.value)return
  propertyBusy.value=true
  try{
   const data=await props.propertyRequest('/api/property/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,price,expectedRank:action==='learn'?skillRank(serverEstate.value,id):undefined,expectedRevision:action==='reset'?propertyRevision:undefined})})
   applyEstate(data)
   if(data.ok)channel?.postMessage('changed')
   propertyMessage.value=data.ok?messages[action]:'거래 조건이 변경되었거나 매각 중인 매물이 있습니다.'
  }catch{propertyMessage.value='서버 거래 결과 확인 필요 · 잠시 후 새로고침'}
  finally{propertyBusy.value=false;refreshEstate()}
  return
 }
 if(!world.value.propertyGame)world.value.propertyGame=freshEstate()
 const state=world.value.propertyGame,at=clockNow()
 const settled=settleEstate(state,at)
 const handler={buy:()=>buyProperty(state,id,at),renovate:()=>renovate(state,id,at),repair:()=>renovate(state,id,at),upgrade:()=>upgradeProperty(state,id,at),rentStart:()=>toggleRent(state,id,at),rentStop:()=>toggleRent(state,id,at),list:()=>listProperty(state,id,price,at),cancel:()=>cancelSale(state,id,at),learn:()=>learnSkill(state,id),job:()=>acceptJob(state,id,at)}[action]
 if(!handler)return
 const success=handler()
 if(success||settled)persist(world.value)
 propertyMessage.value=success?messages[action]:'거래 조건이 변경되었습니다.'
}

const gameTime=computed(()=>now.value)
function fresh(){return {timeModel:TIME_MODEL}}
function persist(w){if(props.readOnly)return;const save=propertyOnlySave(JSON.parse(JSON.stringify(w)),clockNow());if(props.accountMode)emit('save',save);else localStorage.setItem(KEY,JSON.stringify(save))}
watch(()=>props.initialProperty,data=>{if(data)applyEstate(data)})
watch(()=>props.initialSave,(save)=>{if(props.accountMode&&save){now.value=clockNow();world.value=propertyOnlySave(JSON.parse(JSON.stringify(save)),now.value)}},{flush:'sync'})
function reset(){
 if(props.readOnly||!world.value||!confirm('부동산 진행 데이터만 초기화할까요? 서버 시간은 유지됩니다.'))return
 if(props.accountMode){propertyAction('reset');return}
 world.value.propertyGame=freshEstate();propertyMessage.value='부동산 초기화 완료';persist(world.value)
}
function fmt(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(t)}
let timer
function updateClock(){now.value=clockNow();estateTick()}
function onVisible(){if(!document.hidden){updateClock();refreshEstate()}}
onMounted(()=>{
 try{
  if(props.accountMode){world.value=props.initialSave?propertyOnlySave(JSON.parse(JSON.stringify(props.initialSave)),clockNow()):fresh();if(!serverEstate.value)refreshEstate();else lastPropertyFetch=clockNow()}
  else{
   const oldKey='playboard-projects-v1',old=JSON.parse(localStorage.getItem(oldKey)||'null')
   world.value=propertyOnlySave(JSON.parse(localStorage.getItem(KEY)||'null')||old?.world||fresh(),clockNow())
   if(!world.value.propertyGame)world.value.propertyGame=freshEstate()
   persist(world.value);localStorage.removeItem(oldKey);localStorage.removeItem(oldKey+'-sample-20261223')
  }
 }catch(e){console.error(e);if(!world.value){world.value=fresh();if(!props.accountMode)world.value.propertyGame=freshEstate()}}
 if(props.accountMode&&typeof BroadcastChannel!=='undefined'){try{channel=new BroadcastChannel('playboard-property-sync');channel.onmessage=()=>{void refreshEstate()}}catch{}}
 updateClock();timer=setInterval(updateClock,1000);document.addEventListener('visibilitychange',onVisible)
})
onUnmounted(()=>{clearInterval(timer);channel?.close();document.removeEventListener('visibilitychange',onVisible)})
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><div class="clock-row standard-row"><span>표준시간 :</span><strong>{{fmt(gameTime).replaceAll("-", ".")}}</strong></div></div></header><slot name="account" /><main><PropertyBoard :state="propertyState" :now="gameTime" :read-only="readOnly||propertyBusy||(accountMode&&!serverEstate)" :account-mode="accountMode" :message="propertyMessage" @action="propertyAction"/></main><footer><button :disabled="readOnly||propertyBusy||(accountMode&&!serverEstate)" class="reset" @click="reset">부동산 초기화</button></footer></div>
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

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;padding:12px;gap:12px;overflow:hidden!important}
</style>
