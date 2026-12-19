<script setup>
import {ref,onMounted,onUnmounted} from 'vue'
import {listRecords,saveProject,pruneLinks,loadSchedules} from '../data-engine.js'
import {listNPCs} from '../npc-engine.js'
import NPCApp from './NPCApp.vue'
import ScheduleApp from './ScheduleApp.vue'

const emit=defineEmits(['close','editing'])
const engines={
  'schedule.read':{label:'일정 조회',title:'일정',app:ScheduleApp,load:loadSchedules,detail:r=>r.date+' · '+r.start},
  'npc.read':{label:'NPC 조회',title:'NPC',app:NPCApp,load:listNPCs,detail:r=>r.age+'세 · '+r.gender+' · '+r.id.slice(0,8)}
}
const projects=ref([]), draft=ref(null), source=ref(''), visiting=ref(false)
const rows=ref({}), busy=ref(false), error=ref(''), ready=ref(false)
async function refresh(){
  busy.value=true
  error.value=''
  try{
    projects.value=await listRecords('play','project')
    ready.value=true
    for(const [key,e] of Object.entries(engines)){
      try{
        const items=await e.load()
        rows.value[key]=items.map(r=>({id:r.id,name:r.name,detail:e.detail(r)}))
      }catch{rows.value[key]=null}
    }
  }catch{error.value='프로젝트를 불러오지 못했어요.'}
  finally{busy.value=false}
}
const notice=ref(null), highlight=ref(null)
let fadeTimer, focusTimer, sequence=0
function clearScene(){
 clearTimeout(fadeTimer)
 clearTimeout(focusTimer)
 notice.value=null
 highlight.value=null
}
onUnmounted(clearScene)
function showEnding(ids,deaths,dead){
 if(visiting.value||source.value||document.hidden)return
 const ended=l=>l.action==='schedule.read'&&ids.has(l.id)
 const active=draft.value?[draft.value]:projects.value
 const affected=active.filter(p=>p.links.some(ended))
 if(!affected.length)return
 const hasDeath=p=>p.links.some(l=>ended(l)&&deaths.has(p.id+':'+l.id))
 const project=affected.find(hasDeath)||affected[0]
 const link=project.links.find(l=>ended(l)&&deaths.has(project.id+':'+l.id))||project.links.find(ended)
 const victim=deaths.get(project.id+':'+link.id)
 const name=rows.value['npc.read']?.find(n=>n.id===victim)?.name
 const npc=project.links.find(l=>l.action==='npc.read'&&!dead.has(l.id))
 const speaker=rows.value['npc.read']?.find(r=>r.id===npc?.id)?.name
 const next=project.links.slice(project.links.indexOf(link)+1).find(l=>!ended(l)&&!(l.action==='npc.read'&&dead.has(l.id)))
 const count=new Set(affected.flatMap(p=>p.links.filter(ended).map(l=>l.id))).size
 const title=rows.value['schedule.read']?.find(r=>r.id===link.id)?.name
 clearScene()
 notice.value={
  key:++sequence,
  title:count>1?('일정 '+count+'개 종료'):title||'일정 종료',
  message:victim?(name?name+' 사망':'NPC 사망'):speaker?speaker+' · 일정이 끝났어요.':(project.title||'프로젝트 보드')+' · 일정 종료',
  next:next?resolve(next):''
 }
 fadeTimer=setTimeout(()=>{
  notice.value=null
  if(next&&draft.value===project&&project.links.includes(next)){
   highlight.value=next
   focusTimer=setTimeout(()=>highlight.value=null,1600)
  }
 },5000)
}
function expired({detail:ids,deaths=new Map()}){
 const dead=new Set(deaths.values())
 showEnding(ids,deaths,dead)
 for(const [key,removed] of [['schedule.read',ids],['npc.read',dead]]){
  if(rows.value[key])rows.value[key]=rows.value[key].filter(r=>!removed.has(r.id))
 }
 for(const p of [...projects.value,draft.value]){
  if(p)pruneLinks(p,ids,dead)
 }
}
function setDeath(link,event){
 const id=event.target.value
 if(id)link.deathNpcId=id
 else delete link.deathNpcId
}
onMounted(()=>window.addEventListener('schedule-expired',expired))
onUnmounted(()=>window.removeEventListener('schedule-expired',expired))
onMounted(refresh)
function edit(p){
  clearScene()
  draft.value=p?copyProject(p):{id:crypto.randomUUID(),title:'',description:'',links:[]}
  emit('editing',true)
}
function copyProject(p){
  return {...p,links:p.links.map(link=>({...link}))}
}
function back(){
  clearScene()
  if(source.value){source.value='';return}
  if(!draft.value){emit('close');return}
  const original=projects.value.find(p=>p.id===draft.value.id)
  const changed=original?JSON.stringify(original)!==JSON.stringify(draft.value):
    draft.value.title||draft.value.description||draft.value.links.length
  if(changed&&!confirm('저장하지 않은 변경을 버릴까요?'))return
  draft.value=null
  error.value=''
  emit('editing',false)
}
async function save(){
  clearScene()
  const p=copyProject(draft.value)
  p.title=p.title.trim()
  if(!p.title||busy.value)return
  busy.value=true
  try{
    if(!await saveProject(p)){
      error.value='종료되거나 삭제된 항목의 연결을 확인해 주세요.'
      return
    }
    projects.value=[p,...projects.value.filter(x=>x.id!==p.id)]
    draft.value=null
    error.value=''
    emit('editing',false)
  }catch{error.value='저장하지 못했어요. 다시 시도해 주세요.'}
  finally{busy.value=false}
}
function move(i,delta){
  const links=draft.value.links
  links.splice(i+delta,0,...links.splice(i,1))
}
function resolve(link){
  const list=rows.value[link.action]
  return list?.find(x=>x.id===link.id)?.name??(list?'삭제된 항목':'연결 확인 불가')
}
function toggle(id){
  const links=draft.value.links
  const i=links.findIndex(x=>x.action===source.value&&x.id===id)
  if(i<0)links.push({action:source.value,id})
  else links.splice(i,1)
}
function order(id){
  return draft.value.links.findIndex(x=>x.action===source.value&&x.id===id)+1
}
</script>
<template>
<component v-if="visiting" :is="engines[source].app" from-board @close="visiting=false;refresh()"/>
<section v-else class="project">
 <aside v-if="notice&&!source" :key="notice.key" class="ending" role="status">
  <small>{{notice.message}}</small>
  <strong>{{notice.title}}</strong>
  <small v-if="notice.next">다음 › {{notice.next}}</small>
 </aside>
 <div class="wrap">
  <div class="line top">
   <button :disabled="busy" @click="back">‹ {{source?'보드':draft?'목록':'홈'}}</button>
   <strong class="grow">{{source?'엔진 불러오기':'프로젝트 보드'}}</strong>
   <button v-if="source" class="accent" @click="source=''">완료</button>
   <button v-else-if="draft" class="accent" :disabled="busy||!draft.title.trim()" @click="save">저장</button>
   <button v-else class="accent" :disabled="!ready||busy" @click="edit()">＋ 새로</button>
  </div>
  <p v-if="error" role="alert">{{error}}</p>
  <template v-if="!draft">
   <button v-for="p in projects" :key="p.id" class="card line" @click="edit(p)">
    <span class="grow">{{p.title}}<small>{{p.description}}</small></span>
    <small>연결 {{p.links.length}} ›</small>
   </button>
   <button v-if="ready&&!projects.length" class="add" :disabled="busy" @click="edit()">＋ 첫 프로젝트 만들기</button>
  </template>
  <template v-else-if="source">
   <div class="line">
    <button v-for="(e,key) in engines" :key="key" class="grow" :class="{accent:source===key}" @click="source=key">{{e.label}}</button>
   </div>
   <p>누른 순서대로 연결돼요. 다시 누르면 연결이 풀려요.</p>
   <template v-if="!busy">
    <p v-if="!rows[source]">목록을 불러오지 못했어요. <button @click="refresh">다시 시도</button></p>
    <p v-else-if="!rows[source].length">등록된 항목이 없어요.</p>
    <button class="card line" v-for="r in rows[source]" :key="r.id" :aria-pressed="!!order(r.id)" @click="toggle(r.id)">
     <span class="grow">{{r.name}}<small>{{r.detail}}</small></span><b>{{order(r.id)||'＋'}}</b>
    </button>
    <button class="add" @click="visiting=true">{{engines[source].title}} 엔진 열기 ↗</button>
   </template>
  </template>
  <template v-else>
   <label>제목<input v-model="draft.title" placeholder="프로젝트 이름"></label>
   <label>설명<textarea v-model="draft.description" rows="3" placeholder="간단한 설명"></textarea></label>
   <p>실행 순서 · {{draft.links.length}}</p>
   <div v-for="(link,i) in draft.links" :key="link.action+link.id" class="step">
   <div class="card line" :class="{pulse:highlight===link}">
    <b>{{i+1}}</b><span class="grow"><small>{{engines[link.action]?.label}}</small>{{resolve(link)}}</span>
    <button aria-label="위로" :disabled="!i" @click="move(i,-1)">↑</button>
    <button aria-label="아래로" :disabled="i===draft.links.length-1" @click="move(i,1)">↓</button>
    <button aria-label="연결 해제" @click="draft.links.splice(i,1)">×</button>
   </div>
   <label v-if="link.action==='schedule.read'" class="event">일정 종료 시
    <select :value="link.deathNpcId||''" @change="setDeath(link,$event)">
     <option value="">일반 종료</option>
     <option v-for="n in rows['npc.read']" :key="n.id" :value="n.id">사망 · {{n.name}} ({{n.detail}})</option>
    </select>
    <small v-if="link.deathNpcId" class="warning">저장하면 일정 종료 시 이 NPC와 모든 프로젝트의 연결이 영구 삭제돼요.</small>
   </label>
   </div>
   <button class="add" :disabled="busy" @click="clearScene();source=Object.keys(engines)[0]">＋ 엔진 불러오기</button>
  </template>
 </div>
</section>
</template>
<style scoped>
.project{position:fixed;inset:0;background:#101722;color:#edf4ff;overflow:auto;padding:env(safe-area-inset-top) 14px max(30px,env(safe-area-inset-bottom));font:16px/1.5 system-ui}
.wrap{max-width:560px;margin:auto}
.line{display:flex;align-items:center;gap:6px}
.grow{flex:1;min-width:0;overflow-wrap:anywhere}
.top{position:sticky;top:0;background:#101722;padding:16px 0;text-align:center;margin-bottom:8px}
button,input,textarea{box-sizing:border-box;background:#24354b;color:inherit;border:none;border-radius:12px;font:inherit;padding:9px;min-height:44px;min-width:40px}
button{cursor:pointer}
button:disabled{opacity:.4}
.accent,b{background:#91d9ff;color:#0a2136;font-weight:700}
b{padding:3px 8px;border-radius:9px}
label,p,small{display:block;color:#aabdd4;font-size:14px}
input,textarea,.card{display:block;width:100%;margin:6px 0 18px;background:#1b283a;color:#f3f7ff;padding:13px;font-size:16px}
.card{display:flex;margin:9px 0;text-align:left;padding:10px;white-space:normal}
.card button{padding:4px}
.card[aria-pressed=true]{outline:1px solid #91d9ff}
.add{width:100%;margin-top:12px;padding:15px;border:1px dashed #5386ad;color:#ace1ff;background:#162639}
.ending{position:fixed;z-index:5;bottom:max(26px,env(safe-area-inset-bottom));left:0;right:0;margin:auto;box-sizing:border-box;width:min(90%,440px);pointer-events:none;overflow:hidden;padding:16px 20px;border:1px solid #7ceacb88;border-radius:16px;background:linear-gradient(115deg,#163e44,#101f36);box-shadow:0 12px 38px #0009;animation:finish 5s ease both}
.ending strong,.ending small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ending strong{font-size:19px;margin:4px 0}
.ending small{color:#a0eedc}
.ending:after{content:'';position:absolute;inset:auto 0 0;height:3px;background:#8ffadd;transform-origin:left;animation:drain 5s linear forwards}
.pulse{animation:glow 1.6s ease-out}
@keyframes finish{0%,100%{opacity:0;transform:translateY(12px)}7%,85%{opacity:1;transform:none}}
@keyframes drain{to{transform:scaleX(0)}}
@keyframes glow{from{box-shadow:0 0 20px #74ebcb77,inset 0 0 0 2px #8ffadd}}
@media(prefers-reduced-motion:reduce){.ending,.pulse,.ending:after{animation:none}}
.step{background:#1b283a;border-radius:12px}
.event{padding:0 12px 12px}
.event select{display:block;margin-top:5px;width:100%;min-height:44px;border:1px solid #45617c;border-radius:9px;background:#112031;color:#edf4ff;padding:6px;font:inherit}
.warning{color:#ffbaa1;margin-top:6px}
</style>
