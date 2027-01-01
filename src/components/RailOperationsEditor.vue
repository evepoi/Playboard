<script setup>
import {computed,ref,onMounted,watch} from 'vue'
import published from '../data/rail-formations.json'
import {mergeFleetRecords} from '../lib/rail-run-preview.mjs'
import {trainTypeLabel} from '../lib/rail-livery.mjs'
import {effectiveRailOperations,emptyRailOperations,groupMemberIds,eligibleRailRecord,operationalRecords} from '../lib/rail-operations.mjs'
const props=defineProps({signedIn:Boolean,viewerKey:String,cloudList:Function,cloudSave:Function,savedVersion:Number})
const copy=value=>JSON.parse(JSON.stringify(value))
const records=ref(mergeFleetRecords(published,[])),byId=computed(()=>new Map(records.value.map(r=>[r.id,r])))
const config=ref(copy(effectiveRailOperations(published,null))),dirty=ref(false),loading=ref(false),busy=ref(false),notice=ref('')
const groupDraft=ref(null),variantId=ref(''),variantKind=ref('livery')
const nameOf=id=>byId.value.get(id)?.formation.name??'삭제되었거나 누락된 편성'
const available=computed(()=>records.value.filter(eligibleRailRecord))
const groupChoices=computed(()=>config.value.groups.filter(g=>groupMemberIds(g).some(id=>eligibleRailRecord(byId.value.get(id)))))
const runCount=computed(()=>operationalRecords(records.value,config.value).length)
const variantChoices=computed(()=>records.value.filter(r=>!groupDraft.value||!groupMemberIds(groupDraft.value).includes(r.id)))
const canGroup=computed(()=>groupDraft.value?.name.trim()&&byId.value.has(groupDraft.value.baseId)&&groupDraft.value.variants.length>0&&!groupDraft.value.variants.some(v=>v.formationId===groupDraft.value.baseId))
let sequence=0
async function load(reset=false){
 const current=++sequence;loading.value=true
 try{
  const data=props.signedIn&&props.cloudList?await props.cloudList(true):{formations:[]}
  if(current!==sequence)return
  records.value=mergeFleetRecords(published,data.formations??[])
  if(reset||!dirty.value)config.value=copy(effectiveRailOperations(published,data.operations))
  if(reset){dirty.value=false;groupDraft.value=null;notice.value=''}
 }catch(error){if(current===sequence)notice.value=error.message||'저장 목록을 불러오지 못했습니다.'}
 finally{if(current===sequence)loading.value=false}
}
onMounted(()=>load(true))
watch(()=>props.viewerKey,()=>{config.value=copy(effectiveRailOperations(published,null));records.value=mergeFleetRecords(published,[]);dirty.value=false;groupDraft.value=null;load(true)})
watch(()=>props.savedVersion,()=>load())
function reload(){if((dirty.value||groupDraft.value)&&!confirm('저장하지 않은 그룹·운행 목록 변경을 취소하고 다시 불러올까요?'))return;load(true)}
function newGroup(){groupDraft.value={id:'group-'+crypto.randomUUID(),name:'',baseId:'',variants:[]};variantId.value='';variantKind.value='livery';notice.value=''}
function editGroup(g){groupDraft.value=copy(g);variantId.value='';notice.value=''}
function baseChanged(){groupDraft.value.variants=groupDraft.value.variants.filter(v=>v.formationId!==groupDraft.value.baseId);variantId.value=''}
function addVariant(){
 if(!variantId.value||!variantChoices.value.some(r=>r.id===variantId.value))return
 groupDraft.value.variants.push({formationId:variantId.value,kind:variantKind.value});variantId.value=''
}
function registerGroup(){
 if(!canGroup.value)return
 const g=copy(groupDraft.value);g.name=g.name.trim()
 const index=config.value.groups.findIndex(x=>x.id===g.id)
 if(index>=0)config.value.groups.splice(index,1,g);else config.value.groups.push(g)
 groupDraft.value=null;dirty.value=true;notice.value='그룹을 등록했습니다. 아래 클라우드 저장을 눌러 반영하세요.'
}
function removeGroup(g){
 if(!confirm('“'+g.name+'” 그룹만 삭제할까요? 개별 편성은 보존됩니다.'))return
 config.value.groups=config.value.groups.filter(x=>x.id!==g.id)
 if(config.value.roster)config.value.roster=config.value.roster.filter(r=>r.kind!=='group'||r.id!==g.id)
 if(groupDraft.value?.id===g.id)groupDraft.value=null
 dirty.value=true
}
function selectMode(explicit){
 if(explicit&&config.value.roster===null)config.value.roster=available.value.map(r=>({kind:'formation',id:r.id}))
 else if(!explicit)config.value.roster=null
 dirty.value=true
}
const includes=(kind,id)=>!!config.value.roster?.some(r=>r.kind===kind&&r.id===id)
function toggleRoster(kind,id,checked){
 if(config.value.roster===null)return
 config.value.roster=config.value.roster.filter(r=>!(r.kind===kind&&r.id===id))
 if(checked)config.value.roster.push({kind,id})
 dirty.value=true
}
const missingRoster=computed(()=>config.value.roster?.filter(r=>r.kind==='formation'?!available.value.some(a=>a.id===r.id):!groupChoices.value.some(g=>g.id===r.id))??[])
async function save(){
 if(!props.signedIn||!props.cloudSave||busy.value||!dirty.value)return
 if(groupDraft.value){notice.value='작성 중인 그룹을 먼저 등록하거나 취소하세요.';return}
 busy.value=true;notice.value=''
 try{
  const payload={...emptyRailOperations(),groups:copy(config.value.groups),roster:copy(config.value.roster),expectedSavedAt:Number(config.value.savedAt)||0}
  const result=await props.cloudSave(payload)
  if(!result?.operations)throw Error('저장 확인 실패')
  config.value=copy(result.operations);dirty.value=false;notice.value='클라우드 저장 완료 · 관람 즉시 반영, 공개 목록은 자정 발행'
 }catch(error){notice.value=error.message||'저장을 확인하지 못했습니다.'}
 finally{busy.value=false}
}
</script>
<template>
 <section class="rail-operations" aria-label="도색·개조 그룹 및 운행 목록">
  <article class="ops-panel">
   <header><div><h2>도색·개조 그룹</h2><p>저장된 개별 편성끼리 조합합니다. 원본 편성은 그대로 유지됩니다.</p></div><button type="button" :disabled="!signedIn||busy||!!groupDraft" @click="newGroup">그룹 추가</button></header>
   <div v-for="g in config.groups" :key="g.id" class="ops-group">
    <div class="ops-row"><strong>{{g.name}}</strong><button v-if="signedIn" type="button" :disabled="busy||!!groupDraft" @click="editGroup(g)">편집</button><button v-if="signedIn" type="button" :disabled="busy" class="danger" @click="removeGroup(g)">삭제</button></div>
    <div class="ops-child">└ 기본형 · {{nameOf(g.baseId)}}</div>
    <div class="ops-child" v-for="v in g.variants" :key="v.formationId">└ {{v.kind==='refit'?'개조형':'도색변경'}} · {{nameOf(v.formationId)}}</div>
   </div>
   <p v-if="!config.groups.length&&!groupDraft">등록된 그룹이 없습니다.</p>
   <div v-if="groupDraft" class="ops-draft">
    <label>열차·차종 이름<input v-model="groupDraft.name" maxlength="100" placeholder="예: KTX-산천" /></label>
    <label>기본형 편성<select v-model="groupDraft.baseId" @change="baseChanged"><option value="">선택</option><option v-for="row in records" :key="row.id" :value="row.id">{{row.formation.name}} ({{trainTypeLabel(row.formation.trainType)||'미분류'}})</option></select></label>
    <div v-for="(v,i) in groupDraft.variants" :key="v.formationId" class="ops-row"><span>{{nameOf(v.formationId)}}</span><select v-model="v.kind" aria-label="도색·개조 구분"><option value="livery">도색변경</option><option value="refit">개조형</option></select><button type="button" @click="groupDraft.variants.splice(i,1)">×</button></div>
    <div class="ops-variant"><label>추가 편성<select v-model="variantId"><option value="">선택</option><option v-for="row in variantChoices" :key="row.id" :value="row.id">{{row.formation.name}}</option></select></label><label>구분<select v-model="variantKind"><option value="livery">도색변경</option><option value="refit">개조형</option></select></label><button type="button" :disabled="!variantId||!groupDraft.baseId" @click="addVariant">추가</button></div>
    <div class="ops-actions"><button type="button" :disabled="!canGroup" @click="registerGroup">그룹 등록</button><button type="button" @click="groupDraft=null">취소</button></div>
   </div>
  </article>
  <article class="ops-panel">
   <header><div><h2>운행 목록</h2><p>관람 대상 {{runCount}}개 개별 편성 · 그룹을 선택하면 소속 편성이 등장합니다.</p></div></header>
   <div class="ops-mode"><button type="button" :disabled="!signedIn||busy" :aria-pressed="config.roster===null" @click="selectMode(false)">전체 자동</button><button type="button" :disabled="!signedIn||busy" :aria-pressed="config.roster!==null" @click="selectMode(true)">직접 선택</button></div>
   <p v-if="config.roster===null">분류된 운행 열차를 모두 무작위 관람합니다. 기존 동작을 유지합니다.</p>
   <div v-else class="ops-roster">
    <strong>도색·개조 그룹</strong><p v-if="!groupChoices.length">운행 가능한 그룹이 없습니다.</p>
    <label v-for="g in groupChoices" :key="g.id" class="ops-check"><input type="checkbox" :disabled="!signedIn||busy" :checked="includes('group',g.id)" @change="toggleRoster('group',g.id,$event.target.checked)"/><span>{{g.name}}</span><small>{{groupMemberIds(g).filter(id=>available.some(r=>r.id===id)).length}}개</small></label>
    <strong>개별 열차</strong><p v-if="!available.length">운행 가능한 개별 편성이 없습니다.</p>
    <label v-for="r in available" :key="r.id" class="ops-check"><input type="checkbox" :disabled="!signedIn||busy" :checked="includes('formation',r.id)" @change="toggleRoster('formation',r.id,$event.target.checked)"/><span>{{r.formation.name}}</span><small>{{trainTypeLabel(r.formation.trainType)}}</small></label>
    <div v-for="r in missingRoster" :key="r.kind+r.id" class="ops-row"><span>운행 불가 · {{r.kind==='formation'?nameOf(r.id):config.groups.find(g=>g.id===r.id)?.name}}</span><button type="button" :disabled="!signedIn||busy" @click="toggleRoster(r.kind,r.id,false)">제외</button></div>
   </div>
   <p>기관차·객차·화차 단품과 미분류 편성은 운행 목록에서 제외됩니다.</p>
  </article>
  <div class="ops-actions"><button type="button" :disabled="!signedIn||busy||loading||!dirty" @click="save">{{busy?'저장 중…':'그룹·운행 목록 클라우드 저장'}}</button><button type="button" :disabled="busy||loading" @click="reload">저장 목록 불러오기</button></div>
  <p v-if="!signedIn">로그인 후 그룹과 운행 목록을 설정할 수 있습니다.</p><p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.rail-operations{display:grid;gap:12px;min-width:0;color:#e8edf5}.ops-panel{display:grid;gap:9px;padding:14px;border:1px solid #344154;border-radius:9px;background:#172131;min-width:0}.ops-panel header,.ops-row,.ops-actions,.ops-mode{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ops-panel header{justify-content:space-between}.ops-row>:first-child{flex:1;min-width:0;overflow-wrap:anywhere}.rail-operations h2{font-size:16px;margin:0}.rail-operations p,.ops-child,.ops-check small{font-size:12px;color:#aab8ca;margin:0}.rail-operations button,.rail-operations select,.rail-operations input:not([type=checkbox]){font:inherit;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;padding:7px 10px;box-sizing:border-box;min-width:0}.rail-operations button{cursor:pointer;white-space:nowrap}.rail-operations button:disabled{opacity:.45;cursor:default}.rail-operations button[aria-pressed=true]{border-color:#c5a56b;color:#f2e3c2}.rail-operations .danger{color:#f0a4a4;border-color:#794047}.ops-group,.ops-draft{border:1px solid #344154;border-radius:6px;padding:9px;display:grid;gap:6px}.ops-child{padding-left:10px}.ops-draft label{display:grid;gap:4px;font-size:12px;color:#aab8ca}.ops-variant{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;align-items:end}.ops-roster{display:grid;gap:7px}.ops-check{display:flex;align-items:center;gap:8px;padding:5px 7px;background:#202c3d;border-radius:4px}.ops-check span{flex:1}.ops-check input{accent-color:#c5a56b}.ops-actions{justify-content:flex-end}
</style>
