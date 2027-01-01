<script setup>
import {ref,onMounted} from 'vue'
import DtsSprite from './DtsSprite.vue'
import RailRandomTraffic from './RailRandomTraffic.vue'
import {DEFAULT_RUN_SPEED_KMH,validRunSpeed,mergeFleetRecords} from '../lib/rail-run-preview.mjs'
import catalog from '../data/dts-graphics.json'
import published from '../data/rail-formations.json'
import {effectiveRailOperations,operationalRecords} from '../lib/rail-operations.mjs'
const roster=operationalRecords(mergeFleetRecords(published,[]),effectiveRailOperations(published,null))
import {trainTypeLabel,resolveLiverySides} from '../lib/rail-livery.mjs'
import {createDtsResolver} from '../lib/dts-resolver.mjs'
const resolver=createDtsResolver(catalog)
const rows=ref([]),loading=ref(roster.length>0),activePreview=ref('')
const togglePreview=id=>{activePreview.value=activePreview.value===id?'':id}
const canRun=formation=>Object.values(formation.formations).every(side=>side.length&&side.every(v=>!v.unavailable))
const sides=[{id:'forward',label:'← 순방향'},{id:'reverse',label:'역방향 →'}]
const count=vehicles=>vehicles.reduce((sum,row)=>sum+row.count,0)
async function resolveVehicle(vehicle,version){
 try{return await resolver.resolve(vehicle,version)}
 catch{try{return {...await resolver.resolve(vehicle,version,{latest:false}),usingSaved:true}}catch{return {...vehicle,unavailable:true}}}
}
onMounted(async()=>{
 try{rows.value=await Promise.all(roster.map(async record=>{
  const formation=record.formation
  const resolved=await Promise.all(sides.map(async side=>[side.id,await Promise.all(formation.formations[side.id].vehicles.map(vehicle=>resolveVehicle(vehicle,formation.source.revision)))]))
  const liveries=(await Promise.all((formation.liveries??[]).map(async l=>{try{const v=await resolveLiverySides(formation.formations.forward.vehicles,formation.formations.reverse.vehicles,l,resolveVehicle);return [...v.forward,...v.reverse].some(r=>r.unavailable)?null:v}catch{return null}}))).filter(Boolean)
  return {id:record.id,name:record.displayName??formation.name,formationMode:formation.formationMode??'fixed',trainType:formation.trainType??'',baseLiveryName:formation.baseLiveryName??'',liveries,couplingEnabled:formation.couplingEnabled===true,speedKmh:validRunSpeed(formation.speedKmh)?formation.speedKmh:DEFAULT_RUN_SPEED_KMH,formations:Object.fromEntries(resolved)}
 }))}finally{loading.value=false}
})
</script>
<template>
 <section class="rail-board" aria-label="발행된 고정편성">
  <header><h2>저장편성</h2><span>{{roster.length}}편성</span></header>
  <p v-if="loading" class="empty">원본 차량 그래픽 불러오는 중…</p>
  <p v-else-if="!rows.length" class="empty">아직 발행된 편성이 없습니다. 자정 발행 후 표시됩니다.</p>
  <article v-for="formation in rows" :key="formation.id" class="rail-card">
   <div class="rail-card-heading"><div><h3>{{formation.name}}</h3><span>{{formation.speedKmh}} km/h<span v-if="formation.formationMode==='free'"> · 자유편성</span><span v-if="formation.trainType"> · {{trainTypeLabel(formation.trainType)}}</span><span v-if="formation.liveries.length"> · {{formation.liveries.length}}개 도색·개조</span><span v-if="formation.couplingEnabled"> · 중련 가능</span></span></div><button v-if="canRun(formation)" type="button" :aria-expanded="activePreview===formation.id" @click="togglePreview(formation.id)">{{activePreview===formation.id?'관람 접기':'운행 관람'}}</button></div>
   <div class="variant-summary" v-if="formation.liveries.length"><span>└ {{formation.baseLiveryName||'기본형'}}</span><span v-for="(variant,index) in formation.liveries" :key="index">└ {{variant.name}} · {{variant.variantType==='refit'?'개조형':'도색변경'}}</span></div>
   <div v-for="side in sides" :key="side.id" class="rail-side">
    <div class="side-heading"><strong>{{side.label}}</strong><span>{{count(formation.formations[side.id])}}량</span></div>
    <div class="rail-track" :aria-label="formation.name+' '+side.label">
     <template v-for="(vehicle,index) in formation.formations[side.id]" :key="index">
      <template v-for="n in vehicle.count" :key="n">
       <DtsSprite v-if="!vehicle.unavailable" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :chroma-key="vehicle.chromaKey" :zoom="2" :trim-horizontal="true" />
       <span v-else class="missing">차량 {{index+1}}</span>
      </template>
     </template>
    </div>
    <p v-if="formation.formations[side.id].some(v=>v.usingSaved||v.unavailable)" class="warning">일부 원본 변경 · 저장 당시 그래픽을 우선 표시합니다.</p>
   </div>
   <RailRandomTraffic v-if="activePreview===formation.id&&canRun(formation)" layout="preview" title="편성 운행 관람" :fleet="[{id:formation.id,name:formation.name,trainType:formation.trainType,baseLiveryName:formation.baseLiveryName,liveries:formation.liveries,couplingEnabled:formation.couplingEnabled,speedKmh:formation.speedKmh,forward:formation.formations.forward,reverse:formation.formations.reverse}]" />
  </article>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.rail-board header,.side-heading{display:flex;justify-content:space-between;align-items:center;gap:8px}.rail-board h2{font-size:16px;margin:0}.rail-board header span,.side-heading span,.empty,.warning{font-size:12px;color:#aab8ca;margin:0}.rail-card{padding:12px;background:#172131;border:1px solid #344154;border-radius:9px;display:grid;gap:12px;min-width:0}.rail-card h3{margin:0;font-size:15px;color:#f2e3c2}.rail-card-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.rail-card-heading span{font-size:12px;color:#aab8ca}.rail-card-heading button{background:#253347;border:1px solid #526177;border-radius:6px;padding:6px 9px;color:#f2e3c2;font:inherit;cursor:pointer}.rail-side{display:grid;gap:5px;min-width:0}.side-heading strong{font-size:12px;color:#d8b97e}.rail-track{display:flex;align-items:center;gap:0;min-height:50px;background:#101722;border-radius:6px;padding:8px;overflow:auto;scrollbar-width:none;min-width:0}.rail-track::-webkit-scrollbar{display:none}.missing{flex:none;font-size:11px;padding:4px;border:1px dashed #526177}.warning{color:#d8b97e}
.variant-summary{display:grid;gap:4px;color:#aab8ca;font-size:12px;padding:0 8px}
</style>
