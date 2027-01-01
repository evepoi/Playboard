<script setup>
import {ref,onMounted,watch,onBeforeUnmount} from 'vue'
import catalog from '../data/dts-graphics.json'
import published from '../data/rail-formations.json'
import RailRandomTraffic from './RailRandomTraffic.vue'
import {createDtsResolver} from '../lib/dts-resolver.mjs'
import {DEFAULT_RUN_SPEED_KMH,validRunSpeed,mergeFleetRecords} from '../lib/rail-run-preview.mjs'
const props=defineProps({signedIn:Boolean,cloudList:Function,savedVersion:{type:Number,default:0},active:{type:Boolean,default:true}})
const resolver=createDtsResolver(catalog)
const fleet=ref([]),loading=ref(false),notice=ref('')
let requestId=0
async function resolveCar(vehicle,revision){
 try{return await resolver.resolve(vehicle,revision)}catch{return resolver.resolve(vehicle,revision,{latest:false})}
}
async function load(force=false){
 const request=++requestId;loading.value=true;notice.value=''
 let staged=[]
 if(props.signedIn&&props.cloudList){try{const data=await props.cloudList(force);staged=Array.isArray(data.formations)?data.formations:[]}catch{if(request===requestId)notice.value='클라우드 편성을 불러오지 못해 발행된 자료만 표시합니다.'}}
 const records=mergeFleetRecords(published,staged)
 const resolved=await Promise.all(records.map(async record=>{
  const f=record.formation
  if(f.source.repository!==catalog.repository)return null
  try{
   const [forward,reverse]=await Promise.all(['forward','reverse'].map(side=>Promise.all(f.formations[side].vehicles.map(v=>resolveCar(v,f.source.revision)))))
   if(!forward.length||!reverse.length)return null
   return {id:record.id,name:f.name,couplingEnabled:f.couplingEnabled===true,speedKmh:validRunSpeed(f.speedKmh)?f.speedKmh:DEFAULT_RUN_SPEED_KMH,forward,reverse}
  }catch{return null}
 }))
 if(request!==requestId)return
 fleet.value=resolved.filter(Boolean)
 if(fleet.value.length<records.length)notice.value=(notice.value?notice.value+' ':'')+'원본을 불러올 수 없는 일부 편성은 제외했습니다.'
 loading.value=false
}
onMounted(()=>load())
watch(()=>props.signedIn,()=>load())
watch(()=>props.savedVersion,()=>load(true))
onBeforeUnmount(()=>{requestId++})
</script>
<template>
 <section class="saved-fleet-preview" aria-label="저장 편성 관람">
  <header><div><h2>저장 편성 관람</h2><span>{{fleet.length}}개 편성</span></div><button type="button" :disabled="loading" @click="load(true)">목록 갱신</button></header>
  <p v-if="loading">저장한 열차 편성 불러오는 중…</p>
  <p v-else-if="!fleet.length">{{signedIn?'저장된 편성이 없습니다.':'발행된 편성이 없습니다. 임시 저장 편성은 로그인 후 관람할 수 있습니다.'}}</p>
  <RailRandomTraffic v-else-if="active" :fleet="fleet" />
  <p v-if="notice" role="status">{{notice}}</p>
 </section>
</template>
<style scoped>
.saved-fleet-preview{position:sticky;top:0;z-index:3;display:grid;gap:10px;min-width:0;padding:14px;background:#172131;border:1px solid #344154;border-radius:10px}.saved-fleet-preview header{display:flex;justify-content:space-between;align-items:center;gap:8px}.saved-fleet-preview h2{font-size:16px;color:#e8edf5;margin:0}.saved-fleet-preview span,.saved-fleet-preview p{font-size:12px;color:#aab8ca;margin:0}.saved-fleet-preview header button{display:inline-flex!important;align-items:center;justify-content:center;flex:0 0 auto;width:auto!important;min-width:74px;height:34px!important;box-sizing:border-box;white-space:nowrap;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;font:inherit;padding:6px 12px;cursor:pointer}
</style>
