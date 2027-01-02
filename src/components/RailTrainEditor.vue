<script setup>
import {ref,computed,watch,onUnmounted} from 'vue'
import {PREVIEW_TRAIN_KINDS,TRAIN_PLATFORM_LABELS,PREVIEW_DENSITY_LABELS,previewTrainKind,normalizeRailTrain} from '../lib/rail-trains.mjs'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import RailPreviewGlyph from './RailPreviewGlyph.vue'
const props=defineProps({models:{type:Array,required:true},settings:{type:Object,required:true},canEdit:Boolean,busy:Boolean,hasTimetables:Boolean,saveTrain:{type:Function,required:true},removeTrain:{type:Function,required:true},saveSettings:{type:Function,required:true}})
const sortedModels=computed(()=>[...props.models].sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true,sensitivity:'base'})))
const defaults=()=>({id:'',name:'',kind:'metro-local',formation:'fixed',cars:6,locomotives:1,coaches:5,maxSpeed:110,platform:'high',weight:3,enabled:true})
const formSaving=ref(false),formNotice=ref(''),formError=ref('')
const draft=ref(defaults()),original=ref(JSON.stringify(draft.value)),settingsDraft=ref({...props.settings}),notice=ref(''),error=ref('')
const dirty=computed(()=>props.canEdit&&(JSON.stringify(draft.value)!==original.value||!props.hasTimetables&&JSON.stringify(settingsDraft.value)!==JSON.stringify(props.settings)))
let release
watch(dirty,v=>{if(v&&!release)release=beginProtectedRequest();else if(!v&&release){release();release=null}})
onUnmounted(()=>release?.())
watch(()=>props.settings,value=>{settingsDraft.value={...value}},{deep:true})
watch(()=>props.hasTimetables,active=>{if(active)settingsDraft.value={...props.settings}})
function reset(){draft.value=defaults();original.value=JSON.stringify(draft.value);error.value='';formError.value='';formNotice.value=''}
function cancelEdits(){reset();settingsDraft.value={...props.settings};notice.value=''}
function edit(model){if(dirty.value&&!confirm('편집 중인 내용을 취소할까요?'))return;draft.value={...model,formation:model.formation??'fixed',cars:model.cars??6,locomotives:model.locomotives??1,coaches:model.coaches??5};original.value=JSON.stringify(draft.value);notice.value='';error.value='';formError.value='';formNotice.value=''}
function changeKind(value){draft.value.kind=value;if(value==='freight')draft.value.platform='none';else if(draft.value.platform==='none')draft.value.platform='unspecified'}
async function submit(){
 if(!props.canEdit||props.busy||formSaving.value)return
 formError.value='';formNotice.value=''
 const name=draft.value.name.trim(),cars=draft.value.formation==='locomotive'?draft.value.locomotives+draft.value.coaches:draft.value.cars
 if(!name){formError.value='열차명을 입력해 주세요.';return}
 if(props.models.some(t=>t.id!==draft.value.id&&t.name.trim().toLowerCase()===name.toLowerCase())){formError.value='같은 이름의 열차가 이미 등록되어 있어요. 기존 열차를 수정하거나 다른 이름을 입력해 주세요.';return}
 if(!Number.isInteger(cars)||cars<1||cars>200){formError.value='편성은 1~200량의 정수로 입력해 주세요.';return}
 if(!Number.isInteger(draft.value.maxSpeed)||draft.value.maxSpeed<10||draft.value.maxSpeed>600){formError.value='최고속도는 10~600km/h의 정수로 입력해 주세요.';return}
 formSaving.value=true
 try{
  const payload=normalizeRailTrain({...draft.value,name,cars,id:draft.value.id||crypto.randomUUID()})
  if(!payload)throw Error('기관차·객차 수 및 열차 설정을 확인해 주세요.')
  await props.saveTrain(payload);reset();formNotice.value=name+' · '+cars+'량 저장 완료 · 자정 발행 대기'
 }catch(e){formError.value=e.message||'저장하지 못했습니다.'}finally{formSaving.value=false}
}
async function remove(model){if(!props.canEdit||props.busy||!confirm(model.name+' 열차를 삭제할까요?'))return;try{await props.removeTrain(model.id);if(draft.value.id===model.id)reset();notice.value='열차 삭제 발행 예약 완료'}catch(e){error.value=e.message||'삭제하지 못했습니다.'}}
async function applySettings(){if(!props.canEdit||props.busy||props.hasTimetables)return;try{await props.saveSettings(settingsDraft.value);notice.value='관람 설정 임시저장 완료 · 자정 발행 대기';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
</script>
<template>
 <div class="train-editor">
  <form v-if="canEdit" class="train-panel" aria-label="열차 등록" novalidate @submit.prevent="submit">
   <div class="heading"><strong>{{draft.id?'열차 수정':'새 열차 등록'}}</strong><button v-if="dirty" type="button" :disabled="busy" @click="cancelEdits">편집 취소</button><button v-else-if="draft.id" type="button" @click="reset">새 열차</button></div>
   <label>열차명<input v-model="draft.name" aria-label="열차명" placeholder="예: KTX-이음" required /></label>
   <label>열차 종류<select :value="draft.kind" aria-label="열차 종류" @change="changeKind($event.target.value)"><option v-for="kind in PREVIEW_TRAIN_KINDS" :key="kind.id" :value="kind.id">{{kind.label}}</option></select></label>
   <label>편성 방식<select v-model="draft.formation"><option value="fixed">고정편성</option><option value="locomotive">기관차 + 객·화차</option></select></label><div class="fields" v-if="draft.formation==='locomotive'"><label>기관차 수<input type="number" v-model.number="draft.locomotives" min="1" max="8" /></label><label>객·화차 수<input type="number" v-model.number="draft.coaches" min="0" max="199" /></label></div><label v-else>편성 량수<input type="number" v-model.number="draft.cars" min="1" max="200" /></label><div class="fields"><label>최고속도 (km/h)<input v-model.number="draft.maxSpeed" type="number" min="10" max="600" required aria-label="열차 최고속도" /></label></div>
   <div class="fields"><label>승강장 호환<select v-model="draft.platform" :disabled="draft.kind==='freight'" aria-label="열차 승강장 호환"><option v-for="(label,key) in TRAIN_PLATFORM_LABELS" :key="key" :value="key">{{label}}</option></select></label></div>
   <div class="preview-line"><svg viewBox="-18 -8 36 16" width="60" height="28" :style="{width:'60px',height:'28px'}" aria-hidden="true"><RailPreviewGlyph :kind="draft.kind" /></svg><span>{{previewTrainKind(draft.kind).label}}</span></div>
   <label v-if="!hasTimetables" class="check"><input v-model="draft.enabled" type="checkbox" />시범 관람 등장 허용</label>
   <div class="heading"><span class="hint">열차운행 메뉴에서 운행구간 지정</span><button type="submit" class="save" :disabled="busy||formSaving">{{formSaving?'저장 중…':draft.id?'수정 저장':'열차 추가'}}</button></div>
   <p v-if="formSaving||busy" class="hint" role="status">{{formSaving?'열차 저장 중입니다.':'공용 자료 처리 중입니다. 완료되면 추가할 수 있어요.'}}</p><p v-if="formNotice" role="status" class="notice">{{formNotice}}</p><p v-if="formError" role="alert" class="error">{{formError}}</p>
  </form>
  <section class="train-panel train-list" aria-label="등록된 열차">
   <div class="heading"><strong>등록 열차</strong><span>{{models.length}}종</span></div>
   <p v-if="!models.length" class="hint">등록된 열차가 없으면 기본 도식 7종으로 시범 운행합니다.</p>
   <div v-if="!models.length" class="default-kinds"><div v-for="kind in PREVIEW_TRAIN_KINDS" :key="kind.id"><svg width="36" height="16" viewBox="-18 -8 36 16" :style="{width:'36px',height:'16px'}" aria-hidden="true"><RailPreviewGlyph :kind="kind.id" /></svg>{{kind.label}}</div></div>
   <div v-for="t in sortedModels" :key="t.id" class="saved-train">
    <svg width="38" height="18" viewBox="-18 -8 36 16" :style="{width:'38px',height:'18px'}" aria-hidden="true"><RailPreviewGlyph :kind="t.kind" /></svg>
    <div class="train-meta"><strong>{{t.name}}</strong><small>{{previewTrainKind(t.kind).label}} · {{t.maxSpeed}}km/h<template v-if="t.cars"> · {{t.cars}}량</template><template v-if="!hasTimetables"> · {{t.enabled?'등장 허용':'등장 제외'}}</template></small></div>
    <button v-if="canEdit" type="button" :disabled="busy" @click="edit(t)">수정</button><button v-if="canEdit" type="button" :disabled="busy" @click="remove(t)">삭제</button>
   </div>
  </section>
  <section class="train-panel watch-settings" aria-label="시범 관람 설정">
   <div class="heading"><strong>시범 관람 설정</strong><span>시간표 적용 전</span></div>
   <label class="check"><input type="checkbox"  :checked="!hasTimetables&&settingsDraft.enabled" :disabled="!canEdit||busy||hasTimetables" @change="settingsDraft.enabled=$event.target.checked" />시간표 없이 랜덤 시범 운행</label>
   <label>열차 등장 밀도<select v-model="settingsDraft.density" :disabled="!canEdit||busy||hasTimetables" aria-label="열차 등장 밀도"><option v-for="(label,key) in PREVIEW_DENSITY_LABELS" :key="key" :value="key">{{label}}</option></select></label>
   <p class="hint">{{hasTimetables?'등록 시간표가 있어 시범 관람이 비활성화되었습니다.':'단선은 교행 가능 여부, 복선은 폐색구간 수에 따라 등장 편성이 제한됩니다.'}}</p>
   <div v-if="canEdit" class="heading"><span class="hint">자정 공용자료 발행</span><button v-if="dirty" type="button" :disabled="busy" @click="cancelEdits">편집 취소</button><button class="save" type="button" :disabled="busy||hasTimetables" @click="applySettings">관람 설정 저장</button></div>
   <p v-if="notice" role="status" class="notice">{{notice}}</p><p v-if="error" role="alert" class="error">{{error}}</p>
  </section>
 </div>
</template>
<style scoped>
.train-editor{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;min-width:0;align-items:start}.train-panel{padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;display:grid;gap:12px;min-width:0;box-sizing:border-box}.watch-settings{grid-column:1/-1}.heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:7px}.heading>strong{color:#f2e3c2;font:650 15px system-ui}.heading>span,.hint{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.train-panel label{display:grid;gap:5px;font:600 12px/1.4 system-ui;color:#b9c7d8;min-width:0}.train-panel input,.train-panel select{width:100%;min-width:0;min-height:38px;box-sizing:border-box;background:#101722;border:1px solid #45546a;border-radius:6px;color:#e8edf5;padding:7px 9px;font:14px system-ui}.train-panel .check{display:flex;align-items:center;gap:7px}.train-panel .check input{appearance:auto;width:16px;height:16px;min-height:0;accent-color:#d8b97e;flex:none;margin:0;padding:0}.train-panel button{width:auto;min-width:0;min-height:34px;flex:none;box-sizing:border-box;padding:6px 10px;border-radius:6px;background:#253347;border:1px solid #45546a;color:#e8edf5;font:600 12px system-ui;white-space:nowrap}.train-panel button.save{background:#d8b97e;color:#15202c;border-color:#d8b97e}.train-panel button:disabled{opacity:.45}.preview-line,.default-kinds>div,.saved-train{display:flex;align-items:center;gap:8px;min-width:0;font:12px system-ui;color:#b9c7d8}.preview-line svg,.default-kinds svg,.saved-train svg{flex:none;max-width:none}.default-kinds{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.saved-train{border-top:1px solid #344154;padding-top:9px;flex-wrap:wrap}.train-meta{display:grid;gap:4px;min-width:100px;flex:1;overflow-wrap:anywhere}.train-meta strong{font-size:13px;color:#e8edf5}.train-meta small{font:11px/1.4 system-ui;color:#aab8ca;margin:0;letter-spacing:normal}.notice,.error{font:12px/1.4 system-ui;color:#a6ddbc;margin:0}.error{color:#eda6a6}
@media(max-width:900px){.train-editor{grid-template-columns:minmax(0,1fr)}}@media(max-width:360px){.fields,.default-kinds{grid-template-columns:minmax(0,1fr)}}
</style>
