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
let incomeReading=false
const money=v=>BigInt(v??'0').toLocaleString('ko-KR')+'원'
const date=v=>new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})
const kstDate=v=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',weekday:'short'}).format(v)
const kstTime=v=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(v)
const remaining=v=>{const n=Math.max(0,Math.ceil((v-clock.value)/1000));return Math.floor(n/3600)+'시간 '+Math.floor(n%3600/60)+'분 '+n%60+'초'}
async function incomeAction(action='read',id){
 if(busy.value||incomeReading)return
 const silent=action==='read'
 incomeReading=true
 if(!silent)busy.value=true
 try{income.value=await mutateIncome(action,id);incomeError.value=''}catch(e){incomeError.value='저장 실패: '+e.message}finally{incomeReading=false;if(!silent)busy.value=false}
}
function openIncome(){app.value='income';incomeAction()}
onMounted(()=>{incomeAction();incomeTimer=setInterval(()=>{clock.value=Date.now();if(app.value==='income'&&(!income.value||income.value.board?.some(m=>m.expires<=clock.value)||income.value.missions?.some(m=>m.start&&(m.kind!=='ordinary'||m.auto)&&(m.end<=clock.value||m.payments.some(p=>!p.paid&&p.at<=clock.value)))))incomeAction()},1000)})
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
<header class="income-top"><div class="income-topline"><div class="income-brand"><svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" fill="#d8bb8014" stroke="#d8bb8066"/><path d="M10 29V23M17 29V19M24 29V15M31 29V10" stroke="#d8bb80" stroke-width="3" stroke-linecap="round"/><path d="m9 18 9-7 6 2 7-6m-6 0h6v6" fill="none" stroke="#f2d59a" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><div><strong>PLAYBOARD</strong><small class="income-edition">INCOME SYSTEM</small></div></div><div class="income-clock"><small>{{kstDate(clock)}}</small><strong class="income-time"><span>{{kstTime(clock).slice(0,2)}}</span><span class="income-colon" :class="{dim:Math.floor(clock/1000)%2===0}">:</span><span>{{kstTime(clock).slice(3,5)}}</span></strong></div></div><div class="income-funds"><strong>{{income ? BigInt(income.balance).toLocaleString('ko-KR') : '불러오는 중'}}</strong></div></header>
<div class="income-controls ability-card"><div class="ability-heading"><strong>✦ 수익보장</strong><b>Lv.{{income?.level??1}}</b></div><div class="mission-track"><div :style="{width:Math.min(100,(income?.exp??0)/((income?.level??1)*100)*100)+'%'}"></div></div><div class="ability-exp"><span>발동 {{income?.missions?.filter(m=>m.kind!=='ordinary').length??0}} / {{income?.level??1}}</span>{{income?.exp??0}} / {{(income?.level??1)*100}} EXP</div><button :disabled="busy || !income || income.missions.filter(m=>m.kind!=='ordinary').length>=income.level" @click="incomeAction('discover')">{{income && income.missions.filter(m=>m.kind!=='ordinary').length>=income.level ? "발동 한도 도달" : "능력 발동"}}</button></div>
<p v-if="incomeError" role="alert">{{incomeError}}</p>
<template v-if="income">
<div class="income-panel compact-mission"><div class="mission-times"><strong>일반 임무</strong><span>진행 {{income.missions.filter(x=>x.kind==='ordinary').length}} / {{income.level+2}} · 대기 {{income.board?.length??0}} / 3</span></div>
<div v-for="m in [...(income.board??[])].sort((a,b)=>b.expires-a.expires)" :key="m.id" class="ordinary-row ordinary-card"><div class="ordinary-title"><strong>{{m.name}}</strong><span>{{m.qty}}건 · {{m.minutes}}분 · <b>{{remaining(m.expires)}}</b></span></div><div class="ordinary-compact"><small>투입 {{money(m.cost)}}</small><strong class="paid">+{{money(m.profit)}}</strong><button :disabled="busy || m.expires<=clock || income.missions.filter(x=>x.kind==='ordinary').length>=income.level+2 || BigInt(income.balance)<BigInt(m.cost)+income.missions.filter(x=>!x.start).reduce((n,x)=>n+BigInt(x.cost),0n)" @click="incomeAction('ordinary',m.id)">{{income.missions.filter(x=>x.kind==='ordinary').length>=income.level+2?'진행 한도 도달':BigInt(income.balance)<BigInt(m.cost)+income.missions.filter(x=>!x.start).reduce((n,x)=>n+BigInt(x.cost),0n)?'자금 부족':'시작'}}</button></div></div></div>
<div v-for="m in [...income.missions].sort((a,b)=>(a.end??0)-(b.end??0))" :key="m.id" class="income-panel compact-mission">
<div class="mission-times"><span>Lv.{{m.unlock??1}} · {{m.kind==='ordinary'?'자동 진행':'수익보장'}}</span><span :class="{paid:m.start}">{{m.start?'● 진행 중':'시작 대기'}}</span></div>
<h3>{{m.name}}</h3>
<div class="mission-summary"><strong>{{m.start?remaining(m.end):m.minutes+'분'}}</strong><b>+{{money(BigInt(m.profit)-(m.auto?BigInt(m.fee):0n))}}</b></div>
<div v-if="m.start" class="mission-track"><div :style="{width:Math.max(0,Math.min(100,(clock-m.start)/(m.end-m.start)*100))+'%'}"></div></div>
<div class="mission-times"><span>투입 {{money(m.cost)}}</span><span v-if="m.start">종료 {{date(m.end)}}</span></div>
<div v-if="m.kind==='ordinary'" class="mission-times"><span>완료 {{m.payments.filter(p=>p.paid).reduce((n,p)=>n+p.qty,0)}} / {{m.qty}}</span><span>자동 진행</span></div><button v-if="m.kind==='ordinary'&&!m.auto" :disabled="busy || !m.payments.some(p=>!p.paid&&p.at<=clock)" @click="incomeAction('work',m.id)">업무 수행 / 판매</button><details v-if="m.start && m.payments.length>1" class="mission-payments"><summary>지급 일정 {{m.payments.filter(p=>p.paid).length}} / {{m.payments.length}}</summary><div class="mission-times"><span>누적 수익</span><b class="paid">{{money(m.payments.filter(p=>p.paid).reduce((n,p)=>n+BigInt(p.amount),0n))}}</b></div><div v-for="(p,i) in m.payments" :key="i" class="payment-row" :class="{paid:p.paid}"><span>{{p.paid?'✓':'○'}} {{i===m.payments.length-1?'최종':(i+1)+'차'}}</span><small>{{date(p.at)}}</small><b>+{{money(p.amount)}}</b></div><small v-if="m.kind!=='ordinary'">최종 지급 시 원금 별도 회수</small></details>
<button v-if="!m.start" :disabled="busy || BigInt(income.balance)<BigInt(m.cost)" @click="incomeAction('start',m.id)">임무 시작</button>
</div>
<div v-if="!income.missions.length" class="income-panel income-empty"><span>✧</span><strong>새로운 기회를 발견하세요</strong><small>능력을 발동하면 무작위 임무가 생성됩니다.</small></div>
</template>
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

.income-app{background:radial-gradient(ellipse at 50% 0%,#202b43 0%,#101722 55%);padding-inline:max(16px,calc((100% - 560px)/2));font-variant-numeric:tabular-nums}
.income-app .income-top{margin-inline:0;padding:16px 0 12px;background:#151e2d;box-shadow:0 8px 24px #0002;border-bottom:1px solid #ffffff12}
.income-topline{padding-inline:12px}.income-topline strong{font-size:16px;letter-spacing:2px}.income-edition{color:#d8bb80!important;font-size:9px!important;letter-spacing:1px}
.income-funds{margin:4px 10px 0;padding:17px 16px;display:grid;gap:8px;background:linear-gradient(125deg,#29364b,#202a3a);border:1px solid #d8bb8033;border-radius:15px}
.income-funds strong{font-size:clamp(24px,6vw,34px);line-height:1.2;color:#f2d59a;letter-spacing:-1px}
.income-funds small{font-size:11px;letter-spacing:.4px}
.income-controls{padding-top:18px}.income-controls button{min-height:54px;background:linear-gradient(110deg,#e7cb91,#bfa06b);color:#201b13;border:0;border-radius:13px;box-shadow:0 5px 18px #c9a76b20;font-size:15px}.income-bolt{font-size:20px;margin-right:5px}
.income-panel{background:#192333;border:1px solid #ffffff0e;border-radius:16px;padding:16px;margin:12px 0}.income-panel h3{font-size:15px;margin:0 0 12px}.income-panel p{font-size:13px;color:#c3cddd}.income-panel button{background:#d8bb80;color:#201b13;font-weight:700}.income-empty{display:grid;justify-items:center;gap:9px;padding:20px 4px;text-align:center}.income-empty>span{font-size:32px;color:#d8bb80}.income-empty strong{font-size:14px}.income-empty small{font-size:11px;color:#91a0b5}.income-log span{color:#e7cb91;font-weight:700}.income-log small{color:#91a0b5}.income-note{line-height:1.6;text-align:center}
.income-topline{flex-wrap:nowrap;gap:10px;padding-inline:10px}.income-brand{display:flex;align-items:center;gap:8px;min-width:0}.income-brand svg{flex-shrink:0}.income-brand>div,.income-clock{display:grid;gap:3px}.income-brand strong{font-size:13px;letter-spacing:1px}.income-clock{text-align:right;flex-shrink:0}.income-clock strong{font-size:19px;letter-spacing:.5px;color:#edf2f8;font-variant-numeric:tabular-nums}.income-clock small{font-size:10px;white-space:nowrap}
.income-app{width:100%;max-width:none;padding-inline:0}.income-app .income-top{width:100%;box-sizing:border-box;margin-inline:0;padding-inline:16px}.income-topline{padding-inline:0}.income-funds{margin-inline:0}.income-controls,.income-app>.income-panel,.income-app>.income-note,.income-app>[role="alert"]{margin-inline:16px}.income-controls{box-sizing:border-box}
.income-app .income-top{justify-content:stretch;align-items:stretch;grid-template-columns:minmax(0,1fr)}.income-topline,.income-funds{width:100%;min-width:0}.income-app small{margin-top:0;letter-spacing:normal}.income-brand svg{width:38px;height:38px}
.income-clock .income-time{display:flex;justify-content:flex-end;align-items:center;font-size:30px;line-height:1.05;font-weight:750;letter-spacing:0;font-variant-numeric:tabular-nums}.income-colon{opacity:1}.income-colon.dim{opacity:.35}.income-clock small{font-size:11px;line-height:1.2}
.income-funds strong{text-align:right;justify-self:stretch;width:100%;font-variant-numeric:tabular-nums}
.income-funds{padding:10px 14px;gap:0;margin-top:0;border-radius:10px}.income-funds strong{line-height:1.15;font-size:clamp(24px,5vw,34px)}.mission-active{display:grid;gap:14px}.mission-active h3{font-size:20px;margin:0}.mission-status{display:flex;align-items:center;gap:7px;font-size:12px;color:#a8d8bc}.mission-status i{width:7px;height:7px;border-radius:50%;background:#a8d8bc}.mission-count{display:grid;gap:5px;text-align:center;padding:12px 0}.mission-count small{font-size:11px;color:#91a0b5}.mission-count strong{font-size:clamp(22px,5vw,32px);font-variant-numeric:tabular-nums}.mission-track{height:8px;border-radius:99px;background:#ffffff12;overflow:hidden}.mission-track>div{height:100%;background:linear-gradient(90deg,#a58a56,#f2d59a);border-radius:99px;transition:width .3s}.mission-times,.mission-profit{display:flex;justify-content:space-between;align-items:center;gap:8px}.mission-times{font-size:11px;color:#a9bacb}.mission-profit{border-top:1px solid #ffffff12;padding-top:14px;font-size:13px;color:#a9bacb}.mission-profit strong{color:#f2d59a;font-size:20px;text-align:right;overflow-wrap:anywhere}
.income-controls.ability-card{margin-top:14px;padding:14px;background:#192333;border:1px solid #d8bb8055;border-radius:14px;display:grid;gap:10px}.ability-heading{display:flex;justify-content:space-between;align-items:center;font-size:17px}.ability-heading b{color:#d8bb80;font-size:18px}.ability-exp{text-align:right;color:#a9bacb;font-size:11px}
.income-app .income-top .income-funds{display:flex;flex-direction:row;justify-content:flex-end;align-items:center;box-sizing:border-box;text-align:right}.income-app .income-top .income-funds>strong{display:block;flex:1 1 auto;width:auto;min-width:0;text-align:right!important;margin:0}
.ability-exp{display:flex;justify-content:space-between}.compact-mission{display:grid;gap:8px;padding:12px 14px}.compact-mission h3{margin:0;font-size:16px}.mission-summary{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-variant-numeric:tabular-nums}.mission-summary strong{font-size:18px}.mission-summary b,.payment-row b{color:#f2d59a}.mission-payments{background:#101722;border-radius:8px;padding:9px;display:grid;gap:8px}.payment-row{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:6px;font-size:12px}.payment-row small{font-size:10px;color:#a9bacb}.paid,.payment-row.paid b{color:#91e5ba}.mission-payments>small{font-size:10px;color:#a9bacb;text-align:right}
.ordinary-row{border-top:1px solid #ffffff15;padding:10px 0}.ordinary-row summary{cursor:pointer;font-size:14px}.ordinary-row summary b{float:right;color:#f2d59a}.ordinary-row button{margin-top:6px;min-height:36px}.ordinary-row .mission-times{margin-top:8px}
.income-app,.income-app *{scrollbar-width:none;-ms-overflow-style:none}.income-app::-webkit-scrollbar,.income-app *::-webkit-scrollbar{display:none;width:0;height:0}
.ordinary-title{display:flex;justify-content:space-between;gap:8px;font-size:14px;font-weight:600}.ordinary-title b{color:#f2d59a}.ordinary-row{padding:12px 0}
.ordinary-card{display:grid;gap:9px;background:#101722;border:1px solid #344b62;border-radius:12px;padding:12px;margin:4px 0}.ordinary-card .ordinary-title{align-items:center}.ordinary-card .ordinary-title span{font-size:11px;color:#a9bacb;font-weight:400}.ordinary-values{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ordinary-values>div{display:grid;gap:3px}.ordinary-values>div:last-child{text-align:right}.ordinary-values small{font-size:11px;color:#a9bacb}.ordinary-values strong{font-size:16px;font-variant-numeric:tabular-nums}.ordinary-card button{margin:0;min-height:36px}.ordinary-card button:disabled{opacity:.45}
.income-app .income-panel{margin:8px 0;padding:10px;border-radius:10px}.income-app .compact-mission{gap:5px}.income-app .ordinary-card{padding:8px;gap:5px;margin:2px 0;border-radius:8px}.ordinary-compact{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ordinary-compact small{color:#a9bacb;font-size:11px}.ordinary-compact strong{font-size:13px;margin-left:auto}.income-app .ordinary-compact button{width:auto;min-height:28px;padding:4px 10px;font-size:12px;margin:0}.income-app .ordinary-title strong{font-size:13px}.income-app .mission-summary strong{font-size:15px}.income-app .compact-mission h3{font-size:14px}.income-app .mission-payments{padding:6px;gap:4px}.income-app .ability-card{padding:10px;gap:6px}.income-app .ability-card button{min-height:34px;padding:6px}.income-app .mission-times{font-size:11px}.income-app .income-controls{margin:8px 0}
</style>
<style>
main#app:has(> .income-app){width:100%;max-width:none;margin:0;display:block}
</style>
