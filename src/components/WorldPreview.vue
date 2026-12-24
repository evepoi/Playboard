<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import RealEstate from './RealEstate.vue'
const view=ref('estate')
const worldId=computed(()=>world.value?String(world.value.clockAnchor?.real??world.value.realStart):'')
const KEY='playboard-projects-v1', MINUTE=60000, DAY_MINUTES=1440
const now=ref(Date.now()),world=ref(null),projects=ref([]),raw=ref(''),preview=ref(null),error=ref(''),opened=ref(false)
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
const projectEnd=p=>Math.max(...p.tasks.map(t=>t.end))
const sortedProjects=computed(()=>projects.value.filter(p=>projectEnd(p)>gameTime.value).sort((a,b)=>Number(projectEnd(a)<=gameTime.value)-Number(projectEnd(b)<=gameTime.value)||projectEnd(a)-projectEnd(b)))
const sortedTasks=p=>p.tasks.filter(t=>t.end>gameTime.value).sort((a,b)=>Number(a.end<=gameTime.value)-Number(b.end<=gameTime.value)||a.end-b.end)

function fresh(){const t=Date.now();return {startedAt:yearsAgo(t,30),realStart:t,clockAnchor:{real:t,game:yearsAgo(t,30)}}}
function persist(w,p){localStorage.setItem(KEY,JSON.stringify({world:w,projects:p}))}
function reset(){if(!confirm('새 세계를 시작할까요? 프로젝트와 부동산 진행은 새로 시작됩니다.'))return;try{const w=fresh();const samples=makeSamples(w.startedAt);persist(w,samples);world.value=w;projects.value=samples;raw.value='';preview.value=null;opened.value=false;error.value=''}catch{error.value='저장 실패'}}
function parse(){try{const p=JSON.parse(raw.value);if(!p||typeof p.title!=='string'||!p.title.trim()||!Array.isArray(p.tasks)||!p.tasks.length)throw Error('title과 tasks가 필요합니다.');const tasks=p.tasks.map(t=>{const start=Date.parse(t.start),end=Date.parse(t.end);if(typeof t.title!=='string'||!t.title.trim()||typeof t.start!=='string'||typeof t.end!=='string'||!/[Zz]|[+-]\d\d:\d\d$/.test(t.start)||!/[Zz]|[+-]\d\d:\d\d$/.test(t.end)||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('일정 제목과 시작·종료 시간(시간대 포함)을 확인하세요.');return {title:t.title,start,end}});preview.value={title:p.title,description:typeof p.description==='string'?p.description:'',tasks};error.value=''}catch(e){preview.value=null;error.value=e.message}}
function add(){if(!preview.value)return;try{const next=[...projects.value,{...preview.value,id:crypto.randomUUID()}];persist(world.value,next);projects.value=next;preview.value=null;raw.value='';opened.value=false;error.value=''}catch{error.value='저장 실패'}}
function progress(t){return Math.max(0,Math.min(100,(gameTime.value-t.start)/(t.end-t.start)*100))}
function total(p){return Math.floor(p.tasks.reduce((s,t)=>s+progress(t)*(t.end-t.start),0)/p.tasks.reduce((s,t)=>s+t.end-t.start,0))}
function fmt(t){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',dateStyle:'short',timeStyle:'short'}).format(t)}
function remaining(p){const m=Math.max(0,Math.ceil((Math.max(...p.tasks.map(t=>t.end))-gameTime.value)/MINUTE));return m===0?'완료':Math.floor(m/1440)+'일 '+Math.floor(m%1440/60)+'시간 '+m%60+'분'}
function makeSamples(base){
 const specs=[
 ['본사 사옥 건설',['부지 조사','설계','기초 공사','건축 공사','준공 검사'],[-180,-60,120,360,720,1080]],
 ['차량 생산시설 구축',['시설 설계','설비 발주','설비 설치','시운전'],[-90,30,240,600,900]],
 ['차고지 조성',['부지 정리','포장 공사','주차 구획','운영 준비'],[60,180,360,540,720]]
 ]
 return specs.map(([title,names,times],i)=>({id:'sample-20261223-'+i,title:'[샘플] '+title,description:'화면 및 진행률 테스트용',tasks:names.map((title,j)=>({title,start:base+times[j]*MINUTE,end:base+times[j+1]*MINUTE}))}))
}
function seedSamples(){
 const marker=KEY+'-sample-20261223'
 if(localStorage.getItem(marker))return
 const samples=makeSamples(gameTime.value)
 const next=[...projects.value,...samples.filter(p=>!projects.value.some(x=>x.id===p.id))]
 persist(world.value,next);projects.value=next;localStorage.setItem(marker,'1')
}
let timer
onMounted(()=>{try{const s=JSON.parse(localStorage.getItem(KEY)||'null');world.value=s?.world||fresh();projects.value=s?.projects||[];persist(world.value,projects.value);seedSamples()}catch{error.value='저장 데이터 초기화 실패';if(!world.value)world.value=fresh()}timer=setInterval(()=>now.value=Date.now(),1000)})
onUnmounted(()=>clearInterval(timer))
</script>
<template>
<div class="board"><header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><div class="clock-row world-row"><span>세계시간 :</span><strong>{{fmt(gameTime).replaceAll("-", ".")}}</strong><span class="clock-rate">×{{worldClock.rate}}</span></div><div class="clock-row standard-row"><span>표준시간 :</span><strong>{{fmt(now).replaceAll("-", ".")}}</strong></div></div></header><main>
<div class="mode-tabs"><button :class="{selected:view==='estate'}" @click="view='estate'">부동산</button><button :class="{selected:view==='project'}" @click="view='project'">프로젝트</button></div>
<div v-show="view==='estate'" v-if="worldId"><RealEstate :world-id="worldId" :time="gameTime" /></div>
<template v-if="view==='project'">
<button class="primary import-action" @click="opened=!opened"><span aria-hidden="true">＋</span> 프로젝트 붙여넣기</button>
<template v-if="opened"><textarea v-model="raw" @input="preview=null" placeholder="프로젝트 JSON 붙여넣기" rows="7"></textarea><button @click="parse">미리보기</button><div v-if="preview"><h3>{{preview.title}}</h3><p>{{preview.description}}</p><div v-for="(t,i) in preview.tasks" :key="i">{{t.title}} · {{fmt(t.start)}} ~ {{fmt(t.end)}}</div><button class="primary" @click="add">등록</button></div></template>
<p v-if="error" role="alert">{{error}}</p>
<details v-for="p in sortedProjects" :key="p.id" open><summary class="project-summary"><div class="project-title"><b>{{p.title}}</b><span class="chevron" aria-hidden="true">⌄</span></div><div class="project-meta"><small>{{remaining(p)}}</small><small>{{total(p)}}%</small></div><div class="live-meter" role="progressbar" :aria-valuenow="total(p)" aria-valuemin="0" aria-valuemax="100"><span :style="{width: (total(p)) + '%'}"></span></div><div class="active-task-summary" v-for="(t,i) in sortedTasks(p).filter(t=>t.start<=gameTime).slice(0,1)" :key="i"><div class="active-task-title"><span>{{t.title}}</span><small>{{Math.floor(progress(t))}}%</small></div><div class="live-meter" role="progressbar" :aria-valuenow="progress(t)" aria-valuemin="0" aria-valuemax="100"><span :style="{width: (progress(t)) + '%'}"></span></div></div></summary><p>{{p.description}}</p><div class="task" v-for="(t,i) in sortedTasks(p)" :key="t.title+'-'+t.start+'-'+i"><b>{{t.title}}</b><small class="task-date">{{fmt(t.start)}} ~ {{fmt(t.end)}}</small><div class="task-meter"><div class="live-meter" role="progressbar" :aria-valuenow="progress(t)" aria-valuemin="0" aria-valuemax="100"><span :style="{width: (progress(t)) + '%'}"></span></div><small>{{Math.floor(progress(t))}}%</small></div></div></details>
</template>
</main><footer><button class="reset" @click="reset">전체 초기화</button></footer></div>
</template>
<style scoped>
.board{position:fixed;inset:0;background:#0d131d;color:#edf1f7;display:flex;flex-direction:column;font:14px system-ui}
header{padding:calc(14px + env(safe-area-inset-top)) 18px 12px;border:0}
.top,.clock{display:flex;justify-content:space-between;align-items:center;gap:8px}
.top b{font-size:15px;letter-spacing:1px}.clock{margin-top:10px}.clock strong{font-size:21px;font-variant-numeric:tabular-nums;color:#e8cf9b}
small{color:#aab8ca;font-size:12px}
main{padding:14px 18px;overflow:auto;scrollbar-width:none;flex:1;min-height:0}main::-webkit-scrollbar{display:none}
button,textarea{font:inherit;color:inherit;box-sizing:border-box}
button{cursor:pointer;border:1px solid #46556a;border-radius:8px;background:transparent;padding:10px 14px;min-height:44px}
.primary{display:block;width:100%;background:#e8cf9b;color:#17202c;border:0;font-weight:700}
textarea{display:block;width:100%;resize:vertical;background:transparent;border:1px solid #46556a;border-radius:8px;padding:12px;margin:12px 0}
details{margin:0;padding:16px 0;border-bottom:1px solid #303c4c}summary{cursor:pointer}summary b{font-size:16px}summary small,.task small{display:block;margin:6px 0}
progress{width:100%;height:6px;accent-color:#e8cf9b}.task{padding:8px 0}
footer{padding:8px 18px calc(8px + env(safe-area-inset-bottom));border:0;display:flex;justify-content:flex-end}
.reset{color:#c5a5a5;border:0;font-size:12px}
.board header,.board main,.board footer{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;width:100%;box-sizing:border-box}
.game-head{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;padding:calc(10px + env(safe-area-inset-top)) 16px 10px}
.game-brand{display:flex;align-items:center;gap:8px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:15px;letter-spacing:.045em}.game-clock{text-align:right;font-variant-numeric:tabular-nums;line-height:1.3}.game-clock small{display:block;color:#91a5bb;font-size:10px}.game-clock strong{font-size:19px;color:#e8cf9b}
.clock{display:grid;justify-content:start;gap:3px;margin:0 0 14px}
.board header.game-head{background:#192230!important}

.board details{display:block;position:static;height:auto;min-width:0;max-width:100%;overflow:visible;box-sizing:border-box;padding:16px 0}
.board .project-summary{display:grid;position:static;grid-template-columns:minmax(0,1fr);gap:8px;list-style:none;height:auto;min-height:0;padding:0;margin:0;line-height:1.45}
.project-summary::-webkit-details-marker{display:none}
.project-title,.project-meta,.task-meter{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.project-title b{min-width:0;overflow-wrap:anywhere}.chevron{flex:none;color:#aab8ca;font-size:20px;line-height:1}
details[open] .chevron{transform:rotate(180deg)}
.board .project-meta small,.board .task-meter small{margin:0;line-height:1.4;position:static}
.board progress{display:block;position:static;appearance:auto;max-width:100%;margin:0;height:6px;min-height:6px}
.board .task{display:grid;position:static;grid-template-columns:minmax(0,1fr);gap:6px;padding:12px 0;line-height:1.45;height:auto;min-width:0}
.board .task-date{margin:0;overflow-wrap:anywhere}.task-meter progress{flex:1;min-width:0;width:auto}.task-meter small{flex:none}
.board details>p{margin:12px 0 4px;line-height:1.5;overflow-wrap:anywhere}

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;gap:14px;position:relative!important;inset:auto!important;height:auto!important}
.board main>*{flex-shrink:0;min-width:0;position:relative!important;inset:auto!important}
.board .world-clock-display{display:flex;flex-direction:column;align-items:flex-start;gap:4px;margin:0;padding:0;line-height:1.4;height:auto;min-height:0}
.world-clock-display strong{font-size:21px;color:#e8cf9b;font-variant-numeric:tabular-nums}
.board main>details{margin:0;padding:12px 0}

.board main>details{background:#151e2b;border:1px solid #303c4c;border-radius:12px;padding:16px;box-shadow:none;overflow:hidden}
.board .project-title b{font-size:16px;font-weight:700}
.board .project-meta small:last-child{color:#e8cf9b;font-weight:700;font-variant-numeric:tabular-nums}
.board details>p{color:#aab8ca;font-size:12px}
.board details>.task{border-top:1px solid #303c4c;padding:12px 0}
.board details>.task:last-child{padding-bottom:0}
.board .task b{font-size:13px;font-weight:600}
.board .task-date{font-size:11px}

/* Unified management-game HUD; all content remains in normal document flow. */
.board{background:#101722;color:#e8edf5;font-family:system-ui,sans-serif;line-height:1.45}
.board header.game-head{background:#202c3d!important;border-bottom:1px solid #39485c!important}
.board .game-brand strong{letter-spacing:.1em;color:#f2e3c2}
.board .world-clock-display{gap:5px;padding:4px 0 8px}
.board .world-clock-display>small{display:flex;align-items:center;gap:10px;font-weight:600;letter-spacing:.06em}
.board .world-clock-display strong{font-size:clamp(21px,6vw,28px);font-weight:700;line-height:1.3;overflow-wrap:anywhere}
.speed-tag{color:#e8cf9b;border:1px solid #77664b;border-radius:4px;padding:1px 7px;font-variant-numeric:tabular-nums}
.board .import-action{background:#d9bd83;color:#18202b;border:1px solid #f0d6a3;border-radius:7px;letter-spacing:.025em;min-height:44px}
.board main>details{background:#192332;border:1px solid #36465a;border-left:3px solid #c8a66c;border-radius:8px;padding:14px}
.board .project-title b{color:#f1e5cc;letter-spacing:.015em}
.board .project-meta small:last-child{font-size:14px}
.board progress{appearance:none;border:0;border-radius:3px;background:#303d50;overflow:hidden}
.board progress::-webkit-progress-bar{background:#303d50;border-radius:3px}
.board progress::-webkit-progress-value{background:linear-gradient(90deg,#a98b54,#e8cf9b);border-radius:3px;transition:width .5s linear}
.board progress::-moz-progress-bar{background:#d9bd83;border-radius:3px}
.board .task-meter progress::-webkit-progress-value{background:#79a9ad}
.board .task-meter progress::-moz-progress-bar{background:#79a9ad}
.board .task b{color:#dbe5f0}
.board .reset{color:#b7a5a5}
.active-task-summary{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;color:#aab8ca;margin-top:6px}details[open] .active-task-summary{display:none}
.board details:not([open]) .active-task-summary{display:grid!important;grid-template-columns:minmax(0,1fr);gap:5px;margin:4px 0 0;padding-top:8px;border-top:1px solid #36465a;color:#dbe5f0}.active-task-title{display:flex;justify-content:space-between;gap:8px;align-items:center}.active-task-title span{overflow-wrap:anywhere}.active-task-title small{margin:0;color:#79a9ad}.board .active-task-summary progress::-webkit-progress-value{background:#79a9ad}.board .active-task-summary progress::-moz-progress-bar{background:#79a9ad}
.board .live-meter{display:block;position:relative;width:100%;height:7px;min-height:7px;background:#303d50;border-radius:4px;overflow:hidden;box-sizing:border-box}.board .live-meter>span{display:block;height:100%;background:#e8cf9b;border-radius:4px;transition:width 1s linear}.board .task-meter .live-meter{flex:1;min-width:0;width:auto}.board .task-meter .live-meter>span,.board .active-task-summary .live-meter>span{background:#79a9ad}
.mode-tabs{display:flex;gap:8px}.mode-tabs button{flex:1;font-weight:600}.mode-tabs button.selected{background:#d9bd83;color:#18202b;border-color:#d9bd83}

.board header.game-head{padding:calc(7px + env(safe-area-inset-top)) 12px 7px;gap:8px}
.board .game-clock{display:grid;gap:3px;line-height:1.35;text-align:left;flex:none}
.board .clock-row{display:grid;grid-template-columns:auto auto 30px;align-items:baseline;column-gap:5px;white-space:nowrap;font-size:12px}
.board .clock-row strong{font-size:13px;font-weight:600;color:inherit}
.board .world-row{color:#f2e3c2}
.board .standard-row{color:#aab8ca}
.board .clock-rate{font-size:11px;text-align:right;color:#e8cf9b}
@media(max-width:400px){.board .game-brand{gap:3px}.board .game-brand strong{font-size:12px;letter-spacing:0}.board .game-logo{width:22px;height:22px}.board .game-logo svg{width:21px;height:21px}.board header.game-head{padding-left:8px;padding-right:8px;gap:4px}.board .clock-row{column-gap:3px;font-size:11px;grid-template-columns:auto auto 25px}.board .clock-row strong{font-size:12px}}
@media(max-width:340px){.board .game-brand strong{display:none}}
</style>
