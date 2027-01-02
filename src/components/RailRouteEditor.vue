<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {parseStationLines} from '../lib/rail-routes.mjs'
import {sectionKey,normalizeRailDistance} from '../lib/rail-network.mjs'
import RailSectionEditor from './RailSectionEditor.vue'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
const props=defineProps({routes:{type:Array,required:true},routeOnly:Boolean,busy:Boolean,saveRoute:{type:Function,required:true},removeRoute:{type:Function,required:true},network:{type:Object,required:true},saveSection:{type:Function,required:true}})
const construction=ref(false)
const editId=ref(null),name=ref(''),stationsText=ref(''),distanceDraft=ref({}),notice=ref(''),error=ref('')
const stations=computed(()=>parseStationLines(stationsText.value))
const pairs=computed(()=>{const seen=new Set();return stations.value.slice(1).flatMap((b,i)=>{const a=stations.value[i],id=sectionKey(a,b);if(a===b||seen.has(id))return [];seen.add(id);const existing=props.network.sections.find(s=>s.id===id);return [{id,a,b,existing}]})})
const distanceValue=p=>Object.hasOwn(distanceDraft.value,p.id)?distanceDraft.value[p.id]:(p.existing?.distanceKm??'')
const distanceSummary=computed(()=>{const values=pairs.value.map(p=>normalizeRailDistance(distanceValue(p)));return {total:values.reduce((sum,n)=>sum+(n??0),0),missing:values.filter(n=>n===null).length}})
const original=computed(()=>props.routes.find(r=>r.id===editId.value))
const dirty=computed(()=>construction.value||name.value!==(original.value?.name??'')||stationsText.value!==(original.value?.stations.join('\n')??'')||pairs.value.some(p=>Object.hasOwn(distanceDraft.value,p.id)&&String(distanceDraft.value[p.id])!==String(p.existing?.distanceKm??'')))
let release
watch(dirty,value=>{if(value&&!release)release=beginProtectedRequest();else if(!value&&release){release();release=null}})
onUnmounted(()=>release?.())
function reset(){construction.value=false;editId.value=null;name.value='';stationsText.value='';distanceDraft.value={};error.value=''}
function edit(route){if(dirty.value&&!confirm('편집 중인 내용을 취소할까요?'))return;construction.value=false;editId.value=route.id;name.value=route.name;stationsText.value=route.stations.join('\n');distanceDraft.value={};notice.value='';error.value=''}
function startNew(){if(dirty.value&&!confirm('편집 중인 내용을 취소할까요?'))return;reset();notice.value=''}
async function submit(){
 if(props.busy)return
 try{
  await props.saveRoute({id:editId.value??crypto.randomUUID(),name:name.value,stations:stations.value,newStationsUnderConstruction:construction.value,distances:Object.fromEntries(pairs.value.filter(p=>Object.hasOwn(distanceDraft.value,p.id)).map(p=>[p.id,distanceDraft.value[p.id]]))})
  notice.value='노선을 임시저장했습니다. 자정 발행 대기.';reset()
 }catch(e){error.value=e?.message||'저장에 실패했습니다.';notice.value=''}
}
async function remove(route){if(props.busy||!confirm(route.name+' 노선을 삭제할까요?'))return;try{await props.removeRoute(route.id);if(editId.value===route.id)reset();notice.value='노선 삭제 발행 예약 완료.'}catch(e){error.value=e?.message||'삭제에 실패했습니다.'}}
defineExpose({hasUnsavedChanges:()=>dirty.value})
</script>
<template>
 <div class="route-editor">
  <form class="route-form" @submit.prevent="submit">
   <div class="section-head"><strong>{{editId?'공용구간 수정':'새 공용구간'}}</strong><button v-if="editId||dirty" type="button" :disabled="busy" @click="startNew">{{dirty?'편집 취소':'새 구간'}}</button></div>
   <label>공용구간명<input v-model="name" aria-label="노선명" placeholder="예: 경부선 서울~수원" required /></label>
   <label>역·차고지·유치선·웨이포인트 순서<textarea v-model="stationsText" aria-label="역명 순서" placeholder="서울역&#10;용산역&#10;영등포역" rows="9" required /></label>
   <section v-if="pairs.length" class="distance-editor"><div class="section-head"><strong>역간 거리 (km)</strong><span>{{distanceSummary.total.toFixed(3).replace(/\.?0+$/,'')}}km<template v-if="distanceSummary.missing"> · 미설정 {{distanceSummary.missing}}구간</template></span></div><p>공용구간은 같은 거리를 공유합니다. 모르는 거리는 비워둘 수 있습니다.</p><label v-for="pair in pairs" :key="pair.id" class="distance-row"><span>{{pair.a}} ↔ {{pair.b}}<small v-if="pair.existing"> · 기존 구간</small></span><input :value="distanceValue(pair)" type="number" min="0.001" max="20000" step="0.001" placeholder="미설정" :aria-label="pair.a+'~'+pair.b+' 거리(km)'" @input="distanceDraft[pair.id]=$event.target.value" /></label></section>
   <label class="construction-option"><input v-model="construction" type="checkbox" />새로 추가한 역은 건설중역으로 등록</label><div class="form-foot"><span>한 줄에 한 위치 · {{stations.length}}개</span><button class="route-save" type="submit" :disabled="busy||!name.trim()||stations.length<2">{{editId?'수정 저장':'구간 저장'}}</button></div>
   <p v-if="error" class="error" role="alert">{{error}}</p><p v-if="notice" class="notice" role="status">{{notice}}</p>
  </form>
  <section class="route-list" aria-label="저장된 공용구간">
   <div class="section-head"><strong>등록 공용구간</strong><span>{{routes.length}}개</span></div>
   <p v-if="!routes.length" class="empty">등록한 공용구간이 없습니다.</p>
   <div v-for="r in routes" :key="r.id" class="saved-route" :class="{selected:editId===r.id}">
    <div class="route-meta"><strong>{{r.name}}</strong><small>{{r.stations[0]}} ↔ {{r.stations.at(-1)}} · {{r.stations.length}}개 위치</small></div>
    <button type="button" @click="edit(r)">수정</button><button type="button" class="delete" :aria-label="r.name+' 삭제'" :disabled="busy" @click="remove(r)">삭제</button>
   </div>
  </section>
  <RailSectionEditor v-if="!routeOnly" class="section-settings" :network="network" :busy="busy" :save-section="saveSection" />
 </div>
</template>
<style scoped>
.route-editor{display:grid;grid-template-columns:minmax(280px,1fr) minmax(280px,1fr);gap:18px;align-items:start;min-width:0}
.route-form,.route-list{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;box-sizing:border-box;width:100%;padding:18px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}
.section-settings{grid-column:1/-1}.distance-editor{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:7px}.distance-editor p{font-size:12px;color:#aab8ca;margin:0}.distance-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(85px,120px);align-items:center;gap:8px}.distance-row span{overflow-wrap:anywhere}.distance-row small{font-size:10px;color:#aab8ca}.distance-row input{padding:6px 8px;min-height:34px}
.section-head,.form-foot,.saved-route{display:flex;align-items:center;gap:8px;justify-content:space-between;min-width:0}.form-foot{flex-wrap:wrap}.form-foot>span{flex:1 1 auto;min-width:0}.form-foot .route-save{margin-left:auto}.section-head>strong{font-size:15px;color:#e8edf5}.section-head>span,.form-foot>span,.empty{color:#aab8ca;font-size:12px;margin:0}
label{display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:6px;color:#b9c7d8;font-weight:600;font-size:12px}input,textarea{width:100%;min-width:0;max-width:100%;box-sizing:border-box;padding:10px;border:1px solid #45546a;border-radius:6px;background:#101722;color:#e8edf5;font:14px/1.6 system-ui,sans-serif}textarea{resize:vertical;min-height:120px}button{appearance:none;white-space:nowrap;flex:none;box-sizing:border-box;width:auto;min-width:0;min-height:34px;max-width:100%;margin:0;box-shadow:none;border:1px solid #45546a;background:#253347;color:#e8edf5;border-radius:6px;padding:7px 11px;font:600 12px system-ui;cursor:pointer}button:disabled{opacity:.45;cursor:not-allowed}.route-save{min-height:38px;padding:8px 15px;background:#d8b97e;border-color:#d8b97e;color:#15202c}.saved-route{padding:10px 0;flex-wrap:wrap;border-bottom:1px solid #344154}.saved-route:last-child{border-bottom:0}.route-meta{display:grid;gap:4px;min-width:0;flex:1 1 100px;overflow-wrap:anywhere}.route-meta small{color:#aab8ca;font:500 12px/1.45 system-ui,sans-serif;letter-spacing:normal;margin:0;display:block}.selected .route-meta strong{color:#d8b97e}.delete{color:#eda6a6}.error,.notice{font-size:12px;margin:0}.error{color:#eda6a6}.notice{color:#a6ddbc}
@media(max-width:1000px){.route-editor{grid-template-columns:minmax(0,1fr)}}
.construction-option{display:flex;gap:8px;align-items:center}.construction-option input{width:16px;height:16px;flex:none;padding:0;accent-color:#d8b97e}
</style>
