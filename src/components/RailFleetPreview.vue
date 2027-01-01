<script setup>
import {computed,ref,onMounted,watch,onBeforeUnmount} from 'vue'
import catalog from '../data/dts-graphics.json'
import published from '../data/rail-formations.json'
import RailRandomTraffic from './RailRandomTraffic.vue'
import {trafficGroup} from '../lib/rail-random-traffic.mjs'
import {cachedViewerFleet,rememberViewerFleet,cachedViewerRecords,rememberViewerRecords,clearViewerCache} from '../lib/rail-viewer-cache.mjs'
import {resolveLiverySides,isRollingStockType,trainTypeLabel} from '../lib/rail-livery.mjs'
import {createDtsResolver} from '../lib/dts-resolver.mjs'
import {DEFAULT_RUN_SPEED_KMH,validRunSpeed,mergeFleetRecords} from '../lib/rail-run-preview.mjs'
const props=defineProps({signedIn:Boolean,viewerKey:String,cloudList:Function,cloudDelete:Function,savedVersion:{type:Number,default:0},active:{type:Boolean,default:true}})
const emit=defineEmits(['edit-variant'])
const resolver=createDtsResolver(catalog)
const fleet=ref(cachedViewerFleet(props.viewerKey)),loading=ref(false),notice=ref('')
const viewerStarted=ref(fleet.value.length>0)
const savedRecords=ref(cachedViewerRecords(props.viewerKey)??mergeFleetRecords(published,[]))
const publishedById=new Map(published.map(row=>[row.id,row]))
const isPublished=row=>!!publishedById.get(row.id)&&Number(publishedById.get(row.id).savedAt||0)>=row.savedAt
const runnableCount=computed(()=>fleet.value.filter(f=>trafficGroup(f)).length)
const unclassified=computed(()=>savedRecords.value.filter(row=>!trafficGroup(row.formation)&&!isRollingStockType(row.formation.trainType)).length)
let requestId=0
const deleting=ref(false),deleteNotice=ref('')
async function removeSaved(row){
 if(!props.signedIn||!props.cloudDelete||deleting.value)return
 if(!confirm('“'+row.formation.name+'” 편성을 삭제할까요? 임시 저장 및 관람 목록에서 사라지고 발행 자료는 다음 자정에 반영됩니다.'))return
 deleting.value=true;deleteNotice.value=''
 try{await props.cloudDelete(row.id,row.savedAt);savedRecords.value=savedRecords.value.filter(r=>r.id!==row.id);fleet.value=fleet.value.filter(r=>r.id!==row.id);rememberViewerRecords(props.viewerKey,savedRecords.value);rememberViewerFleet(props.viewerKey,fleet.value);deleteNotice.value='삭제 완료 · 자정 발행 반영 예정'}catch(error){deleteNotice.value=error.message||'삭제를 확인하지 못했습니다.'}finally{deleting.value=false}
}
async function resolveCar(vehicle,revision){
 try{return await resolver.resolve(vehicle,revision)}catch{return resolver.resolve(vehicle,revision,{latest:false})}
}
async function load(force=false){
 const request=++requestId,owner=props.viewerKey;loading.value=true;notice.value=''
 let staged=[]
 if(props.signedIn&&props.cloudList){try{const data=await props.cloudList(force);staged=Array.isArray(data.formations)?data.formations:[]}catch{if(request===requestId){notice.value=fleet.value.length?'목록 갱신 실패 · 기존 운행을 유지합니다.':'클라우드 편성을 불러오지 못해 발행된 자료만 표시합니다.';if(savedRecords.value.length||fleet.value.length){loading.value=false;return}}}}
 const allRecords=mergeFleetRecords(published,staged)
 if(request!==requestId)return
 savedRecords.value=allRecords;rememberViewerRecords(owner,allRecords)
 const records=allRecords.filter(record=>!isRollingStockType(record.formation.trainType)),previous=new Map(fleet.value.map(f=>[f.id,f]));let failed=0
 const resolved=await Promise.all(records.map(async record=>{
  const f=record.formation
  if(f.source.repository!==catalog.repository)return null
  try{
   const [forward,reverse]=await Promise.all(['forward','reverse'].map(side=>Promise.all(f.formations[side].vehicles.map(v=>resolveCar(v,f.source.revision)))))
   if(!forward.length||!reverse.length)return null
   const liveries=(await Promise.all((f.liveries??[]).map(async l=>{try{return await resolveLiverySides(f.formations.forward.vehicles,f.formations.reverse.vehicles,l,resolveCar)}catch{failed++;return null}}))).filter(Boolean)
   return {id:record.id,name:f.name,trainType:f.trainType??'',baseLiveryName:f.baseLiveryName??'',liveries,couplingEnabled:f.couplingEnabled===true,speedKmh:validRunSpeed(f.speedKmh)?f.speedKmh:DEFAULT_RUN_SPEED_KMH,forward,reverse}
  }catch{failed++;return previous.get(record.id)??null}
 }))
 if(request!==requestId)return
 fleet.value=resolved.filter(Boolean);rememberViewerFleet(owner,fleet.value);if(fleet.value.length)viewerStarted.value=true
 if(failed||fleet.value.length<records.length)notice.value=(notice.value?notice.value+' ':'')+'일부 원본을 불러오지 못했습니다. 기존 그래픽이 있으면 유지합니다.'
 loading.value=false
}
onMounted(()=>load())
watch(()=>props.viewerKey,(next,prev)=>{requestId++;clearViewerCache(prev);fleet.value=cachedViewerFleet(next);viewerStarted.value=fleet.value.length>0;savedRecords.value=cachedViewerRecords(next)??mergeFleetRecords(published,[]);load()})
watch(()=>props.savedVersion,()=>load(true))
onBeforeUnmount(()=>{requestId++})
</script>
<template>
 <section class="saved-fleet-preview" aria-label="저장 편성 관람">
  <header><div><h2>저장 편성 관람</h2><span>저장 {{savedRecords.length}}개 · 관람 {{runnableCount}}개</span></div><button type="button" :disabled="loading" @click="load(true)">목록 갱신</button></header>
  <p v-if="loading&&!viewerStarted">저장한 열차 편성 불러오는 중…</p>
  <p v-else-if="!viewerStarted&&!savedRecords.length">{{signedIn?'저장된 편성이 없습니다.':'발행된 편성이 없습니다. 임시 저장 편성은 로그인 후 관람할 수 있습니다.'}}</p>
  <p v-if="savedRecords.length&&!loading&&!runnableCount">관람 가능한 운행 편성이 아직 없습니다. 저장 자료는 아래 목록에서 확인할 수 있습니다.</p>
  <RailRandomTraffic v-if="active&&(viewerStarted||savedRecords.length>0)" :key="viewerKey" :fleet="fleet" :persistence-key="viewerKey" layout="through" />
  <details class="saved-inventory"><summary>전체 저장 목록 ({{savedRecords.length}})</summary><div v-if="savedRecords.length" class="saved-inventory-list"><div v-for="row in savedRecords" :key="row.id" class="saved-inventory-group"><div class="saved-inventory-row"><strong>{{row.formation.name}}</strong><span>{{trainTypeLabel(row.formation.trainType)||'미분류'}} · {{isPublished(row)?'발행 완료':'임시 저장'}}</span><button v-if="signedIn&&row.formation.formationMode!=='free'" type="button" class="variant-action" :disabled="loading||deleting||(row.formation.liveries?.length||0)>=12" @click="emit('edit-variant',row,null)">도색·개조 추가</button><button v-if="signedIn&&cloudDelete" type="button" class="delete-saved" :disabled="deleting||loading" :aria-label="row.formation.name+' 삭제'" @click="removeSaved(row)">삭제</button></div><div class="variant-inventory"><div>└ {{row.formation.baseLiveryName||'기본형'}}</div><div v-for="(variant,index) in row.formation.liveries||[]" :key="variant.id||index" class="variant-inventory-row"><span>└ {{variant.name}} · {{variant.variantType==='refit'?'개조형':'도색변경'}}</span><button v-if="signedIn&&row.formation.formationMode!=='free'&&variant.kind==='manual'" type="button" class="variant-action" :disabled="loading||deleting" @click="emit('edit-variant',row,variant)">편집</button></div></div></div></div><p v-else>{{loading?'저장 목록 확인 중…':'저장 자료가 없습니다.'}}</p></details>
  <p v-if="unclassified">미분류 {{unclassified}}개 편성은 관람에서 제외됩니다. 편성 에디터에서 열차 종류를 지정하세요.</p>
  <p v-if="deleteNotice" role="status">{{deleteNotice}}</p>
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.saved-inventory{min-width:0;color:#d8b97e;font-size:12px}.saved-inventory summary{cursor:pointer;padding:3px 0}.saved-inventory-list{max-height:180px;overflow:auto;scrollbar-width:none;display:grid;gap:4px}.saved-inventory-list::-webkit-scrollbar{display:none}.saved-inventory-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border:1px solid #344154;border-radius:5px;color:#e8edf5}.saved-inventory-row strong{min-width:0;overflow-wrap:anywhere}.saved-inventory-row span{flex:none}.saved-fleet-preview{position:sticky;top:0;z-index:3;display:grid;gap:10px;min-width:0;padding:14px;background:#172131;border:1px solid #344154;border-radius:10px}.saved-fleet-preview header{display:flex;justify-content:space-between;align-items:center;gap:8px}.saved-fleet-preview h2{font-size:16px;color:#e8edf5;margin:0}.saved-fleet-preview span,.saved-fleet-preview p{font-size:12px;color:#aab8ca;margin:0}.saved-fleet-preview header button{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 auto;width:auto!important;min-width:74px;height:34px!important;box-sizing:border-box;white-space:nowrap;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;font:inherit;padding:6px 12px;cursor:pointer}
.saved-inventory-row strong{flex:1}.delete-saved{flex:none;color:#f0a4a4;background:#242b39;border:1px solid #794047;border-radius:5px;padding:4px 8px;cursor:pointer;white-space:nowrap}.delete-saved:disabled{opacity:.5;cursor:default}
.saved-inventory-group{border:1px solid #344154;border-radius:6px;min-width:0}.saved-inventory-group .saved-inventory-row{border:0}.variant-inventory{padding:0 10px 7px 18px;color:#aab8ca;display:grid;gap:4px}.variant-inventory-row{display:flex;align-items:center;justify-content:space-between;gap:6px}.variant-action{flex:none;color:#e8edf5;background:#253347;border:1px solid #526177;border-radius:5px;padding:4px 8px;font:inherit;cursor:pointer;white-space:nowrap}.variant-action:disabled{opacity:.5;cursor:default}
</style>
