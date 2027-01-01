<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import PropertyBoard from './PropertyBoard.vue'
import {freshEstate,settleEstate,buyProperty,renovate,upgradeProperty,toggleRent,listProperty,cancelSale} from '../../worker/src/property-market.mjs'
import {propertyOnlySave} from '../../worker/src/property-only-save.mjs'
import {TIME_MODEL} from '../../worker/src/time-model.mjs'
import {learnSkill} from '../../worker/src/property-skills.mjs'
import {acceptJob} from '../../worker/src/property-jobs.mjs'
const KEY='playboard-world-v1'
const props=defineProps({standardClock:{type:Function,required:true},clockMode:{type:String,default:'loading'},syncBusy:Boolean})
const clockNow=()=>props.standardClock()
const now=ref(clockNow()),world=ref(null)
const propertyMessage=ref('')
const propertyState=computed(()=>world.value?.propertyGame)
function estateTick(){
 if(props.syncBusy||!world.value?.propertyGame)return
 if(settleEstate(world.value.propertyGame,clockNow()))persist(world.value)
}
async function propertyAction(action,id,price){
 if(props.syncBusy||!world.value)return
 const messages={buy:'매입 완료',renovate:'수리 외주 시작',repair:'수리 외주 시작',upgrade:'리모델링 외주 시작 · 접속하지 않아도 진행됩니다',rentStart:'임대 시작',rentStop:'임대 종료',list:'매각 매물 등록 완료 · 매수자 대기 중',cancel:'매각 등록 취소 완료',reset:'부동산 초기화 완료',learn:'능력 습득 완료',job:'외주 업무 시작 · 미접속 중에도 진행'}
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
function persist(w){const save=propertyOnlySave(JSON.parse(JSON.stringify(w)),clockNow());localStorage.setItem(KEY,JSON.stringify(save))}
function reset(){
 if(props.syncBusy||!world.value||!confirm('이 기기의 부동산 진행 데이터만 초기화할까요?'))return
 world.value.propertyGame=freshEstate();propertyMessage.value='부동산 초기화 완료';persist(world.value)
}
function exportSave(){return world.value?propertyOnlySave(JSON.parse(JSON.stringify(world.value)),clockNow()):null}
function importSave(save){if(!save||typeof save!=='object')return;world.value=propertyOnlySave(JSON.parse(JSON.stringify(save)),clockNow());world.value.propertyGame??=freshEstate();persist(world.value)}
function isPristine(){return !world.value||JSON.stringify(world.value.propertyGame)===JSON.stringify(freshEstate())}
defineExpose({exportSave,importSave,isPristine})
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const clockDate=computed(()=>dateFormat.format(gameTime.value).replaceAll('-','.'))
const clockTime=computed(()=>timeFormat.format(gameTime.value))
let timer
function updateClock(){now.value=clockNow();estateTick()}
function onVisible(){if(!document.hidden)updateClock()}
onMounted(()=>{
 try{
  const oldKey='playboard-projects-v1',old=JSON.parse(localStorage.getItem(oldKey)||'null')
  world.value=propertyOnlySave(JSON.parse(localStorage.getItem(KEY)||'null')||old?.world||fresh(),clockNow())
  if(!world.value.propertyGame)world.value.propertyGame=freshEstate()
  persist(world.value)
 }catch(e){console.error(e);if(!world.value){world.value=fresh();world.value.propertyGame=freshEstate()}}
 updateClock();timer=setInterval(updateClock,1000);document.addEventListener('visibilitychange',onVisible)
})
onUnmounted(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)})
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock" :class="{'clock-offline':clockMode!=='server'}"><div class="clock-meta"><span class="clock-label">{{clockMode==='server'?'표준시간':clockMode==='loading'?'시간 확인 중':'기기시간'}}</span><span class="clock-date">{{clockDate}}</span></div><strong class="clock-time">{{clockTime}}</strong></div></header><slot name="account"/><main><PropertyBoard :state="propertyState" :now="gameTime" :read-only="syncBusy" :message="propertyMessage" @action="propertyAction"/></main><footer><button :disabled="syncBusy" class="reset" @click="reset">부동산 초기화</button></footer></div>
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
.board .game-clock{display:flex;align-items:center;justify-content:flex-end;gap:10px;line-height:1.15;text-align:right;flex:none;padding:3px 0}
.clock-meta{display:grid;gap:4px;justify-items:end;white-space:nowrap}
.clock-label{font-size:10px;font-weight:650;letter-spacing:.045em;color:#d8b97e}
.clock-date{font-size:12px;font-weight:600;color:#b9c7d8}
.clock-time{font-size:24px;line-height:1;font-weight:750;letter-spacing:.015em;color:#f4f7fc;white-space:nowrap}
.clock-offline .clock-label{color:#aab8ca}
@media(max-width:400px){.board .game-brand{gap:4px}.board .game-brand strong{font-size:12px;letter-spacing:0}.board .game-logo{width:22px;height:22px}.board .game-logo svg{width:21px;height:21px}.board header.game-head{padding-left:8px;padding-right:8px;gap:6px}.board .game-clock{gap:7px}.clock-date{font-size:11px}.clock-time{font-size:21px}}
@media(max-width:340px){.board .game-brand strong{font-size:11px}.board .game-clock{gap:5px}.clock-time{font-size:19px}}

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;padding:12px;gap:12px;overflow:hidden!important}
</style>
