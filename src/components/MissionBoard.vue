<script setup>
import { computed, ref, watch } from 'vue'
import { missions, templateFor, offersAt, statusAt, advance, acceptOffer, blankBoard } from '../lib/missionBoard.js'

const props=defineProps({world:{type:Object,required:true},time:{type:Number,required:true},format:{type:Function,required:true}})
const tab=ref('offers'), board=ref(blankBoard()), error=ref('')
const key=computed(()=> 'playboard-mission-board-v1:'+props.world.realStart+':'+props.world.startedAt)
function load(){
 try{
  const data=JSON.parse(localStorage.getItem(key.value)||'null')
  board.value=data && Array.isArray(data.active)&&Array.isArray(data.recent)&&Array.isArray(data.accepted)&&data.xp ? data:blankBoard()
  error.value=''
 }catch{board.value=blankBoard();error.value='임무 저장을 읽지 못했어요.'}
 tab.value='offers'
}
function save(next){
 if(next===board.value)return true
 try{localStorage.setItem(key.value,JSON.stringify(next));board.value=next;error.value='';return true}
 catch{error.value='임무를 저장하지 못했어요. 저장 공간을 확인해 주세요.';return false}
}
watch(key,load,{immediate:true})
watch([key,()=>Math.floor(props.time/1000)],()=>save(advance(board.value,props.time)),{immediate:true})
const offers=computed(()=>offersAt(props.world.startedAt,props.time))
const active=computed(()=>board.value.active.slice().sort((a,b)=>a.beginsAt-b.beginsAt))
const balance=computed(()=>Object.entries(board.value.xp))
const disabled=offer=>board.value.accepted.includes(offer.id)||active.value.some(run=>run.templateId===offer.template.id)
function take(offer){
 if(!offersAt(props.world.startedAt,props.time).some(o=>o.id===offer.id))return
 if(disabled(offer))return
 if(save(acceptOffer(board.value,offer,props.time)))tab.value='active'
}
function duration(m){return m.min+'~'+m.max+'분'}
</script>

<template>
 <section class="mission-board" aria-label="임무판">
  <div class="board-title"><h2>임무판</h2><span>세계 시간 기준</span></div>
  <nav class="board-tabs" aria-label="임무 메뉴">
   <button type="button" :aria-pressed="tab==='offers'" @click="tab='offers'">새 임무</button>
   <button type="button" :aria-pressed="tab==='active'" @click="tab='active'">맡긴 임무 {{ active.length }}</button>
   <button type="button" :aria-pressed="tab==='catalog'" @click="tab='catalog'">분야 20</button>
  </nav>
  <p v-if="error" role="alert" class="mission-error">{{ error }}</p>
  <template v-if="tab==='offers'">
   <p class="board-note">시작하면 필요한 인원이 자동으로 모이고 일정이 잡혀요.</p>
   <div class="mission-list">
    <article v-for="offer in offers" :key="offer.id" class="mission-card">
     <div class="mission-meta"><span>{{ offer.template.field }}</span><span>{{ offer.template.people }}명 · {{ duration(offer.template) }}</span></div>
     <h3>{{ offer.template.title }}</h3>
     <button type="button" class="take" :disabled="disabled(offer)" @click="take(offer)">{{ disabled(offer)?'이미 맡긴 임무':'임무 시작' }}</button>
    </article>
   </div>
  </template>
  <template v-else-if="tab==='active'">
   <p v-if="!active.length&&!board.recent.length" class="board-note">아직 맡긴 임무가 없어요.</p>
   <div class="mission-list">
    <article v-for="run in active" :key="run.id" class="mission-card">
     <div class="mission-meta"><span>{{ statusAt(run,time).label }}</span><span>{{ statusAt(run,time).filled }}/{{ run.people }}명</span></div>
     <h3>{{ templateFor(run.templateId)?.title }}</h3>
     <p v-if="statusAt(run,time).label==='진행 중'">완료 예정 {{ format(run.endsAt) }}</p>
     <p v-else>시작 예정 {{ format(run.beginsAt) }}</p>
    </article>
   </div>
   <div v-if="board.recent.length" class="mission-recent">
    <h3>최근 완료</h3>
    <p v-for="run in board.recent" :key="run.id"><span>{{ templateFor(run.templateId)?.title }}</span><strong>+{{ run.xp }} XP</strong></p>
   </div>
  </template>
  <template v-else>
   <div class="mission-catalog">
    <div v-for="m in missions" :key="m.id"><strong>{{ m.field }}</strong><small>{{ m.title }} · {{ m.people }}명 · {{ duration(m) }}</small></div>
   </div>
  </template>
  <p v-if="balance.length" class="mission-xp">분야 경험치: <span v-for="[field,xp] in balance" :key="field">{{ field }} {{ xp }} XP</span></p>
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
</style>
