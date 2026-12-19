<script setup>
import {ref,onMounted} from 'vue'
import {listRecords,write,loadSchedules} from '../data-engine.js'
import {listNPCs} from '../npc-engine.js'
import NPCApp from './NPCApp.vue'
import ScheduleApp from './ScheduleApp.vue'

const emit=defineEmits(['close','editing'])
const engines={
  'schedule.read':{label:'일정 조회',title:'일정',app:ScheduleApp,load:loadSchedules,detail:r=>r.date+' · '+r.start},
  'npc.read':{label:'NPC 조회',title:'NPC',app:NPCApp,load:listNPCs,detail:r=>r.age+'세 · '+r.gender}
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
onMounted(refresh)
function edit(p){
  draft.value=p?copyProject(p):{id:crypto.randomUUID(),title:'',description:'',links:[]}
  emit('editing',true)
}
function copyProject(p){
  return {...p,links:p.links.map(link=>({...link}))}
}
function back(){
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
  const p=copyProject(draft.value)
  p.title=p.title.trim()
  if(!p.title||busy.value)return
  busy.value=true
  try{
    await write('play','project',p.id,p)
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
   <div class="card line" v-for="(link,i) in draft.links" :key="i">
    <b>{{i+1}}</b><span class="grow"><small>{{engines[link.action]?.label}}</small>{{resolve(link)}}</span>
    <button aria-label="위로" :disabled="!i" @click="move(i,-1)">↑</button>
    <button aria-label="아래로" :disabled="i===draft.links.length-1" @click="move(i,1)">↓</button>
    <button aria-label="연결 해제" @click="draft.links.splice(i,1)">×</button>
   </div>
   <button class="add" :disabled="busy" @click="source=Object.keys(engines)[0]">＋ 엔진 불러오기</button>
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
</style>
