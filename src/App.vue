<script setup>
import {ref, onMounted, onUnmounted} from 'vue'
import {pendingWrites,checkExpiration} from './data-engine.js'
import {watchUpdates} from './updates.js'
import NPCApp from './components/NPCApp.vue'
import ProjectBoard from './components/ProjectBoard.vue'
import DataApp from './components/DataApp.vue'
import {mutateIncome} from './data-engine.js'
import ScheduleApp from './components/ScheduleApp.vue'
const app=ref('income')
const income=ref(null), incomeError=ref(''), busy=ref(false), clock=ref(Date.now())
let incomeTimer
const money=v=>BigInt(v??'0').toLocaleString('ko-KR')+'원'
const date=v=>new Date(v).toLocaleString('ko-KR')
const remaining=v=>{const n=Math.max(0,Math.ceil((v-clock.value)/1000));return Math.floor(n/3600)+'시간 '+Math.floor(n%3600/60)+'분 '+n%60+'초'}
async function incomeAction(action='read'){
 if(busy.value)return
 busy.value=true
 try{income.value=await mutateIncome(action);incomeError.value=''}catch(e){incomeError.value='저장 실패: '+e.message}finally{busy.value=false}
}
function openIncome(){app.value='income';incomeAction()}
onMounted(()=>{incomeAction();incomeTimer=setInterval(()=>{clock.value=Date.now();if(app.value==='income'&&(!income.value||income.value.active?.end<=clock.value))incomeAction()},1000)})
onUnmounted(()=>clearInterval(incomeTimer))

const editing=ref(false)
const update=ref({current:'',latest:'',status:'확인 중',checked:''})
let watcher
onMounted(()=>{
 checkExpiration()
 window.addEventListener('pageshow',checkExpiration)
 document.addEventListener('visibilitychange',checkExpiration)
})
onUnmounted(()=>{
 window.removeEventListener('pageshow',checkExpiration)
 document.removeEventListener('visibilitychange',checkExpiration)
})
onMounted(()=>{watcher=watchUpdates({onStatus:value=>update.value=value,canReload:()=>pendingWrites===0 && !editing.value && !document.querySelector('.schedule-app .sheet, .npc-sheet'),getPage:()=>app.value,restorePage:()=>{app.value='income';incomeAction()}})})
onUnmounted(()=>watcher?.stop())
</script>
<template>
<ProjectBoard v-if="app==='project'" @close="app=''" @editing="editing=$event"/>
<NPCApp v-if="app==='npc'" @close="app=''"/>
<DataApp v-if="app==='data'" @close="app=''"/>
<ScheduleApp v-if="app==='schedule'" @close="app=''"/>
<section v-if="app==='income'" class="income-app">
<header class="income-top"><div class="income-topline"><strong>PLAYBOARD</strong><small>{{date(clock)}}</small></div><div class="income-funds"><small>보유 자금 · 가상 자산</small><strong>{{income ? money(income.balance) : '불러오는 중'}}</strong></div></header>
<div class="income-controls"><button :disabled="busy || !income || !!income.active || !!income.offer" @click="incomeAction('discover')">수익보장 능력 사용</button></div>
<p v-if="incomeError" role="alert">{{incomeError}}</p>
<div v-if="income" class="income-panel">

<div v-if="income.active"><h3>{{income.active.name}}</h3><p>진행 중 · {{remaining(income.active.end)}}</p><p>완료 {{date(income.active.end)}}</p><p>보장 순수익 +{{money(income.active.profit)}}</p></div>
<div v-else-if="income.offer"><h3>{{income.offer.name}}</h3><p>필요 자금 {{money(income.offer.cost)}}</p><p>소요 시간 {{income.offer.minutes}}분</p><p>보장 순수익 +{{money(income.offer.profit)}}</p><button :disabled="busy" @click="incomeAction('start')">루트 실행</button></div>
<p v-else>능력을 사용해 새로운 수익 루트를 발견하세요.</p>
</div>
<div v-if="income" class="income-panel"><h3>활동 기록 · {{income.history.length}}회</h3><div v-for="(item,i) in income.history" :key="i" class="income-log"><strong>{{item.name}}</strong><span>+{{money(item.profit)}}</span><small>{{date(item.end)}}</small></div><p v-if="!income.history.length">완료된 활동 없음</p></div>
<p class="income-note">기록은 현재 브라우저에 저장됩니다. 게임 데이터 초기화 또는 브라우저 데이터 삭제 시 사라질 수 있습니다.</p>
</section>
<section v-if="!app" class="pb-launch"><h2>PLAYBOARD</h2><div class="pb-apps"><button @click="app='schedule'"><span>▦</span>일정</button><button @click="app='data'"><span>▤</span>데이터</button><button @click="app='npc'"><span>♙</span>NPC</button><button @click="app='project'"><span>▥</span>프로젝트 보드</button><button @click="openIncome"><span>₩</span>수익보장</button></div><div class="pb-update" aria-live="polite"><strong>시스템 업데이트 · {{update.status}}</strong><span>현재 {{update.current.slice(0,7)||"—"}} / 서버 {{update.latest.slice(0,7)||"—"}}</span><span>자동 확인 60초 · {{update.checked||"확인 전"}}</span><button @click="watcher?.check(true)">업데이트 확인</button></div></section>
</template>
<style scoped>
.pb-launch{position:fixed;inset:0;overflow:auto;background:#101722;padding:32px 20px;color:#edf2f8}.pb-apps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.pb-apps button{display:grid;justify-items:center;gap:8px;padding:8px;background:transparent;font-size:13px;word-break:keep-all;padding:4px 0}.pb-apps span{display:grid;place-items:center;width:54px;height:54px;background:#344b62;border-radius:16px;font-size:28px}
.pb-update{position:absolute;left:20px;right:20px;bottom:max(16px,env(safe-area-inset-bottom));display:grid;gap:8px;padding:14px;background:#192635;border-radius:12px;font-size:13px}.pb-update span{color:#a9bacb}.pb-update button{min-height:36px;padding:8px;font-size:13px}
@media(max-height:420px){.pb-update{position:static;margin-top:24px}}
.income-app{position:fixed;inset:0;overflow:auto;background:#101722;color:#edf2f8;padding:24px 18px max(24px,env(safe-area-inset-bottom));box-sizing:border-box}.income-app header{display:flex;align-items:center;gap:16px}.income-panel{background:#192635;border-radius:16px;padding:18px;margin:16px 0;overflow-wrap:anywhere}.income-panel h1{color:#91e5ba;font-size:clamp(22px,6vw,36px)}.income-panel button{width:100%;min-height:48px;background:#344b62;color:white;border-radius:12px}.income-log{display:grid;grid-template-columns:1fr auto;gap:6px;padding:12px 0;border-top:1px solid #344b62}.income-log small{grid-column:1/-1}.income-note{font-size:12px;color:#a9bacb}
.income-app{padding:0 16px max(24px,env(safe-area-inset-bottom))}.income-app .income-top{position:sticky;top:0;z-index:5;display:grid;gap:10px;margin:0 -16px;padding:max(12px,env(safe-area-inset-top)) 16px 14px;background:#192635;border-bottom:1px solid #344b62}.income-topline{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.income-topline strong{font-size:15px;letter-spacing:1px}.income-topline small{font-size:11px;color:#a9bacb}.income-funds{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}.income-funds strong{font-size:clamp(18px,5vw,26px);color:#91e5ba;overflow-wrap:anywhere;min-width:0}.income-funds small{color:#a9bacb}.income-controls{padding-top:14px}.income-controls button{width:100%;min-height:46px;border-radius:10px;background:#344b62;color:#fff;font-weight:700}.income-controls button:disabled{opacity:.45}
</style>
