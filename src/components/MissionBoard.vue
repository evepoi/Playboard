<script setup>
import { computed, ref, watch } from 'vue'
import { templateFor, statusAt, advance, blankBoard } from '../lib/missionBoard.js'
import { projectCatalog } from '../lib/projectCatalog.js'
import { projectOffers, projectStatus, acceptProject, canAccept, advanceProjects, blankProjects } from '../lib/projectBoard.js'

const props=defineProps({world:{type:Object,required:true},time:{type:Number,required:true},format:{type:Function,required:true}})
const projects=ref(blankProjects()),legacy=ref(blankBoard()),error=ref('')
const suffix=computed(()=>':'+props.world.realStart+':'+props.world.startedAt)
const projectKey=computed(()=> 'playboard-project-board-v1'+suffix.value)
const legacyKey=computed(()=> 'playboard-mission-board-v1'+suffix.value)
function load(key,empty){
 try{
  const data=JSON.parse(localStorage.getItem(key)||'null')
  return data&&Array.isArray(data.active)&&Array.isArray(data.recent)&&data.xp&&data.accepted?data:empty()
 }catch{error.value='저장된 임무를 읽지 못했어요.';return empty()}
}
function save(key,state,next){
 if(next===state.value)return true
 try{localStorage.setItem(key,JSON.stringify(next));state.value=next;error.value='';return true}
 catch{error.value='임무를 저장하지 못했어요. 저장 공간을 확인해 주세요.';return false}
}
watch(suffix,()=>{
 projects.value=load(projectKey.value,blankProjects)
 legacy.value=load(legacyKey.value,blankBoard)
},{immediate:true})
watch([suffix,()=>Math.floor(props.time/1000)],()=>{
 save(projectKey.value,projects,advanceProjects(projects.value,props.time))
 save(legacyKey.value,legacy,advance(legacy.value,props.time))
},{immediate:true})
const projectFeed=computed(()=>{
 const offers=projectOffers(props.time)
 return projectCatalog.flatMap(template=>{
  const offer=offers.find(o=>o.template.id===template.id)
  const run=projects.value.active.find(r=>r.templateId===template.id)
  const completed=projects.value.recent.find(r=>r.id===offer?.id)
  if(run)return [{template,run,view:projectStatus(run,props.time)}]
  if(completed)return [{template,completed}]
  if(offer)return [{template,offer}]
  return []
 })
})
const balances=computed(()=>{
 const total={...legacy.value.xp}
 for(const [field,amount] of Object.entries(projects.value.xp))total[field]=(total[field]||0)+amount
 return Object.entries(total)
})
function take(offer){
 const valid=projectOffers(props.time).find(o=>o.id===offer.id)
 if(valid&&canAccept(projects.value,valid))save(projectKey.value,projects,acceptProject(projects.value,valid,props.time))
}
</script>

<template>
 <section class="project-board" aria-label="임무판">
  <div class="board-title"><h2>임무판</h2><span>세계 시간 기준</span></div>
  <p class="board-note">시작을 한 번 누르면, 단계마다 필요한 인원이 모이고 순서대로 진행돼요.</p>
  <p v-if="error" role="alert" class="mission-error">{{ error }}</p>
  <article v-for="card in projectFeed" :key="card.template.id" class="project-card" :aria-label="card.template.title">
   <div class="mission-meta"><span>{{ card.template.place }}</span><span>{{ card.completed?'완료':card.view?.label||'모집 가능' }}</span></div>
   <h3>{{ card.run?.title??card.template.title }}</h3>
   <div class="stage-line" aria-label="단계">
    <span v-for="(stage,i) in card.run?.stages??card.template.stages" :key="i" :class="{current:card.view?.index===i,done:card.completed||card.view?.index>i}">{{ i+1 }}. {{ stage.field }}</span>
   </div>
   <template v-if="card.run&&card.view?.stage">
    <p class="project-person"><strong>{{ card.view.index+1 }}/{{ card.run.stages.length }}단계 · {{ card.view.stage.title }}</strong> · {{ card.view.filled }}/{{ card.view.stage.people }}명</p>
    <p>{{ card.view.label==='진행 중'?'완료 예정':'시작 예정' }} {{ format(card.view.label==='진행 중'?card.view.stage.endsAt:card.view.stage.beginsAt) }}</p>
   </template>
   <p v-else-if="card.completed">전 단계 완료 · {{ format(card.completed.endsAt) }}</p>
   <template v-else-if="card.offer">
    <p>{{ card.template.note }}</p>
    <details>
     <summary>단계별 인원과 작업 시간</summary>
     <ol><li v-for="stage in card.template.stages" :key="stage.title">{{ stage.title }} · {{ stage.people }}명 · {{ stage.min }}~{{ stage.max }}분</li></ol>
    </details>
    <button type="button" class="take" :disabled="!canAccept(projects,card.offer)" @click="take(card.offer)">{{ canAccept(projects,card.offer)?'프로젝트 시작':'오늘 이미 진행한 프로젝트' }}</button>
   </template>
  </article>
  <template v-if="legacy.active.length">
   <h3 class="legacy-title">기존에 맡긴 임무</h3>
   <div class="mission-list">
    <article v-for="run in legacy.active" :key="run.id" class="mission-card">
     <div class="mission-meta"><span>{{ statusAt(run,time).label }}</span><span>{{ statusAt(run,time).filled }}/{{ run.people }}명</span></div>
     <h3>{{ templateFor(run.templateId)?.title }}</h3>
     <p>{{ statusAt(run,time).label==='진행 중'?'완료 예정':'시작 예정' }} {{ format(statusAt(run,time).label==='진행 중'?run.endsAt:run.beginsAt) }}</p>
    </article>
   </div>
  </template>
  <div v-if="legacy.recent.length" class="mission-recent">
   <h3>기존 임무 최근 완료</h3>
   <p v-for="run in legacy.recent" :key="run.id"><span>{{ templateFor(run.templateId)?.title }}</span><strong>+{{ run.xp }} XP</strong></p>
  </div>
  <p v-if="balances.length" class="mission-xp">분야 경험치: <span v-for="[field,xp] in balances" :key="field">{{ field }} {{ xp }} XP</span></p>
 </section>
</template>
<style scoped>
.mission-board{max-width:760px;margin:0 auto 12px}
.board-title{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.board-title h2{font-size:20px;margin:4px 0 9px}
.board-title span,.board-note,.mission-meta,.mission-card p,.mission-catalog small{color:#aab8ca;font-size:12px}
.board-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-bottom:1px solid #344254;gap:6px}
.board-tabs button{color:#aab8ca;min-height:44px;font:inherit;border:0;border-bottom:2px solid transparent;background:transparent;padding:5px 3px;cursor:pointer}
.board-tabs button[aria-pressed=true]{color:#e8cf9b;border-bottom-color:#e8cf9b;font-weight:700}
.board-note{margin:10px 0}
.mission-list{display:grid;gap:8px;margin-top:8px}
.mission-card{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 10px;padding:10px 12px;background:#151e2b;border:1px solid #303e50;border-radius:9px}
.mission-meta{grid-column:1/-1;display:flex;justify-content:space-between;gap:8px}
.mission-meta span:first-child,.mission-xp{color:#e8cf9b}
.mission-card h3,.mission-recent h3{margin:0;font-size:14px}
.mission-card p{grid-column:1/-1;margin:1px 0}
.take{grid-column:2;background:#e8cf9b;color:#17202c;border:0;border-radius:6px;min-height:44px;padding:0 11px;font-weight:700;cursor:pointer}
.take:disabled{opacity:.55}
.mission-catalog{display:grid;margin-top:6px}
.mission-catalog div,.mission-recent p{display:grid;gap:4px;padding:8px 0;border-bottom:1px solid #303e50}
.mission-recent{margin-top:16px}
.mission-recent p{grid-template-columns:1fr auto;font-size:13px;margin:0}
.mission-recent strong{color:#e8cf9b}
.mission-xp{display:flex;gap:6px;flex-wrap:wrap;font-size:12px;margin:12px 0}
.mission-error{color:#f8aaaa}
button:focus-visible{outline:2px solid #e8cf9b;outline-offset:2px}
.project-board{max-width:760px;margin:0 auto 18px}
.project-card{margin:0 0 9px;padding:11px 12px;border:1px solid #344252;border-radius:9px;background:#151e2b}
.project-card h3{margin:5px 0;font-size:16px}
.project-card p{margin:4px 0;color:#aab8ca;font-size:13px}
.project-person{font-variant-numeric:tabular-nums}
.stage-line{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;color:#aab8ca;font-size:12px}
.stage-line span{padding:3px 7px;border:1px solid #38485a;border-radius:5px}
.stage-line .current{color:#f1d8a5;border-color:#c7a66e}
.stage-line .done{color:#b3cfbb}
.project-card .take{margin-top:5px;width:100%}
.project-card details{font-size:13px;color:#aab8ca;margin:7px 0}
.project-card summary{min-height:34px;padding:7px 0;box-sizing:border-box;cursor:pointer}
.project-card ol{padding-inline-start:20px;margin:0 0 4px;line-height:1.65}
.legacy-title{font-size:14px;margin:16px 0 5px;color:#aab8ca}
</style>
