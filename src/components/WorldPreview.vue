<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
const KEY='playboard-world-v1', MINUTE=60000, DAY_MINUTES=1440
const now=ref(Date.now()),world=ref(null)
const tabs=[{id:'new',label:'신규임무',empty:'신규 임무 없음'},{id:'active',label:'진행중임무',empty:'진행 중인 임무 없음'},{id:'fleet',label:'보유차량',empty:'보유 차량 없음'},{id:'shop',label:'차량구입',empty:'판매 차량 없음'}]
const selected=ref('new')
const balance=ref(0)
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
function fresh(){const t=Date.now();return {startedAt:yearsAgo(t,30),realStart:t,clockAnchor:{real:t,game:yearsAgo(t,30)}}}
function persist(w){localStorage.setItem(KEY,JSON.stringify(w))}
function reset(){if(!confirm('새 세계를 시작할까요?'))return;const w=fresh();persist(w);world.value=w}
function fmt(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(t)}
let timer
onMounted(()=>{try{
 const oldKey='playboard-projects-v1'
 const old=JSON.parse(localStorage.getItem(oldKey)||'null')
 world.value=JSON.parse(localStorage.getItem(KEY)||'null')||old?.world||fresh()
 persist(world.value)
 localStorage.removeItem(oldKey)
 localStorage.removeItem(oldKey+'-sample-20261223')
}catch(e){console.error(e);if(!world.value)world.value=fresh()}
timer=setInterval(()=>now.value=Date.now(),1000)})
onUnmounted(()=>clearInterval(timer))
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><div v-if="worldClock.rate > 1" class="clock-row world-row"><span>세계시간 :</span><strong>{{fmt(gameTime).replaceAll("-", ".")}}</strong><span class="clock-rate">×{{worldClock.rate}}</span></div><div class="clock-row standard-row"><span>표준시간 :</span><strong>{{fmt(now).replaceAll("-", ".")}}</strong></div></div></header><main>
  <div class="funds-row"><span>자금</span><strong>{{balance.toLocaleString('ko-KR')}}원</strong></div>
  <div class="logistics-tabs" role="group" aria-label="물류 메뉴">
    <button v-for="tab in tabs" :key="tab.id" type="button" :class="{selected:selected===tab.id}" :aria-pressed="selected===tab.id" @click="selected=tab.id">{{tab.label}}</button>
  </div>
  <section class="logistics-content" :aria-label="tabs.find(tab=>tab.id===selected).label">
    <p>{{tabs.find(tab=>tab.id===selected).empty}}</p>
  </section>
</main><footer><button class="reset" @click="reset">전체 초기화</button></footer></div>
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
</style>
