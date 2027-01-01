<script setup>
import {computed,shallowRef,ref,watch,onMounted,onBeforeUnmount} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {readTrafficSnapshot,registerTrafficSnapshot} from '../lib/rail-viewer-cache.mjs'
import {trainTypeLabel} from '../lib/rail-livery.mjs'
import {canCouple} from '../lib/rail-coupling.mjs'
import {createRandomTraffic,THROUGH_LANES,PREVIEW_LANES} from '../lib/rail-random-traffic.mjs'
import {CATENARY_SPAN_METERS,PREVIEW_METERS_PER_PIXEL,sidingBlend,stationSidingPaths,fittedPreviewZoom} from '../lib/rail-run-preview.mjs'
const props=defineProps({fleet:{type:Array,required:true},title:{type:String,default:'랜덤 운행 관람'},persistenceKey:String,layout:{type:String,default:'station'}})
const stageEl=ref(null),stageWidth=ref(700),stageHeight=ref(96),paused=ref(false),visibleTrains=shallowRef([])
const elements=new Map()
const rawWidth=rows=>rows.reduce((sum,v)=>sum+v.crop.w*v.count,0)
const longest=computed(()=>Math.max(0,...props.fleet.flatMap(f=>[f,...(f.liveries??[])].flatMap(v=>[v.forward,v.reverse].map(rows=>rawWidth(rows)*(f.couplingEnabled&&canCouple(rows)?2:1))))))
const previewZoom=ref(2)
const metersPerPixel=computed(()=>PREVIEW_METERS_PER_PIXEL*2/previewZoom.value)
const middleY=66,trackGap=computed(()=>9*previewZoom.value/2)
const displayLanes=computed(()=>props.layout==='through'?THROUGH_LANES:PREVIEW_LANES)
const laneY=index=>middleY+(index-(displayLanes.value.length-1)/2)*trackGap.value
const trackStyle=index=>props.layout==='station'?{}:{'--rail-y':laneY(index)+'px',zIndex:index*2+1}
function trainStyle(train){const style={transform:'translate('+train.x+'px,-100%)'};if(props.layout!=='station'){const i=displayLanes.value.findIndex(l=>l.id===train.laneId);if(i>=0){style.top=laneY(i)+1+'px';style.zIndex=i*2+2}}return style}
const backY=computed(()=>middleY-trackGap.value/2),frontY=computed(()=>middleY+trackGap.value/2)
const backStopY=computed(()=>backY.value-trackGap.value),frontStopY=computed(()=>frontY.value+trackGap.value)
const branchPaths=computed(()=>stationSidingPaths(stageWidth.value,backY.value,frontY.value,backStopY.value,frontStopY.value))
const branchWires=computed(()=>{const h=28*previewZoom.value/2;return stationSidingPaths(stageWidth.value,backY.value-h,frontY.value-h,backStopY.value-h,frontStopY.value-h)})
const stageStyle=computed(()=>({'--mast-spacing':CATENARY_SPAN_METERS/metersPerPixel.value+'px','--back-main-y':backY.value+'px','--front-main-y':frontY.value+'px','--wire-height':-28*previewZoom.value/2+'px','--mast-height':-36*previewZoom.value/2+'px'}))
let engine=null,renderedVersion=-1,frameId=0,lastTime=0,observer=null,releaseSnapshot=()=>{},geometry=null,pending=null
function measure(){stageWidth.value=stageEl.value?.clientWidth||700;stageHeight.value=stageEl.value?.clientHeight||96}
function nextGeometry(){const zoom=fittedPreviewZoom(stageWidth.value,longest.value);return {width:stageWidth.value,zoom,metersPerPixel:PREVIEW_METERS_PER_PIXEL*2/zoom}}
function reset(){
 const prior=props.persistenceKey?readTrafficSnapshot(props.persistenceKey):null
 const saved=(prior?.engine?.layout??'station')===props.layout?prior:null
 geometry=saved?.geometry??nextGeometry();previewZoom.value=geometry.zoom
 engine=createRandomTraffic(props.fleet,{...geometry,snapshot:saved?.engine,layout:props.layout})
 if(saved)paused.value=!!saved.paused
 visibleTrains.value=engine.trains;elements.clear();renderedVersion=engine.version;lastTime=0
 reconcile()
}
function reconcile(){
 if(!engine)return
 const next=nextGeometry()
 if(next.width===geometry.width&&Math.abs(next.zoom-geometry.zoom)<1e-6){
  pending=null;engine.setDraining(false);engine.setFleet(props.fleet);return
 }
 // Never resize or restart a moving train to accommodate a longer new consist.
 pending={geometry:next,fleet:props.fleet};engine.setDraining(true);applyPending()
}
function applyPending(){
 if(!pending||engine.trains.length)return
 geometry=pending.geometry;previewZoom.value=geometry.zoom
 engine.setGeometry(geometry);engine.setFleet(pending.fleet);engine.setDraining(false);pending=null
}
function capture(){return engine?{geometry,engine:engine.snapshot(),paused:paused.value}:null}
function bindTrain(id,el){if(el)elements.set(id,el);else elements.delete(id)}
function frame(timestamp){
 const dt=lastTime?Math.min(.1,Math.max(0,(timestamp-lastTime)/1000)):0;lastTime=timestamp
 if(engine&&!paused.value){engine.step(dt,id=>elements.get(id)?.offsetWidth||0);applyPending()}
 if(engine&&engine.version!==renderedVersion){visibleTrains.value=engine.trains;renderedVersion=engine.version}
 if(engine){
  const transforms=[]
  for(const train of engine.trains){
   const el=elements.get(train.id)
   if(!el)continue
   if(props.layout==='station'&&train.kind==='stop'){
    const base=train.direction==='right'?backY.value:frontY.value,target=train.direction==='right'?backStopY.value:frontStopY.value
    for(const car of el.querySelectorAll('.siding-car')){
     const x=train.x+car.offsetLeft+car.offsetWidth/2
     transforms.push([car,'translateY('+((target-base)*sidingBlend(x,stageWidth.value))+'px)'])
    }
   }
   transforms.push([el,'translate('+train.x+'px,-100%)'])
  }
  for(const [el,transform] of transforms)el.style.transform=transform
 }
 frameId=requestAnimationFrame(frame)
}
onMounted(()=>{
 measure();reset();if(props.persistenceKey)releaseSnapshot=registerTrafficSnapshot(props.persistenceKey,capture);if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(measure);observer.observe(stageEl.value)}
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)paused.value=true
 frameId=requestAnimationFrame(frame)
})
watch(()=>[props.fleet,stageWidth.value],()=>props.persistenceKey?reconcile():reset(),{deep:true})
onBeforeUnmount(()=>{releaseSnapshot();observer?.disconnect();cancelAnimationFrame(frameId)})
</script>
<template>
 <section class="run-preview" :aria-label="title">
  <header class="run-heading"><strong>{{title}}</strong><button type="button" :aria-pressed="paused" @click="paused=!paused">{{paused?'재생':'일시정지'}}</button></header>
  <div class="fleet-trip-label"><span v-if="!visibleTrains.length">열차 진입 대기 중</span><span v-for="train in visibleTrains" :key="train.id">{{train.direction==='left'?'←':'→'}} {{train.name}}<template v-if="train.trainType"> · {{trainTypeLabel(train.trainType)}}</template> · {{train.kind==='pass'?'통과':train.phase==='dwelling'?'정차':train.phase==='departing'?'출발':'진입'}}</span></div>
  <div ref="stageEl" class="run-stage" :data-rail-layout="layout" :style="stageStyle">
   <div v-for="(lane,index) in displayLanes" :key="lane.id" class="track-scene" :class="'track-scene-'+(index+1)" :data-main-direction="lane.direction" :data-lane-group="lane.group" :data-lane-id="lane.id" :style="trackStyle(index)" :title="lane.label" aria-hidden="true">
    <div class="power-masts"></div><div class="power-wire"></div><div class="rail-line"></div>
   </div>
   <svg v-if="layout==='station'" class="station-platforms" :viewBox="'0 0 '+stageWidth+' '+stageHeight" preserveAspectRatio="none" aria-hidden="true"><rect :x="stageWidth*.14" :y="backStopY-4" :width="stageWidth*.72" height="4" rx="1"/><rect :x="stageWidth*.14" :y="frontStopY+3" :width="stageWidth*.72" height="4" rx="1"/></svg>
   <svg v-if="layout==='station'" class="siding-rail" :viewBox="'0 0 '+stageWidth+' '+stageHeight" preserveAspectRatio="none" aria-hidden="true"><path v-for="(path,index) in branchWires" :key="'wire-'+index" :d="path" fill="none" stroke="#607288" stroke-width=".8"/><path v-for="(path,index) in branchPaths" :key="index" :d="path" fill="none" stroke="#526177" stroke-width="2.4"/><path v-for="(path,index) in branchPaths" :key="'top-'+index" :d="path" fill="none" stroke="#8c9aab" stroke-width="1"/></svg>
   <div v-for="train in visibleTrains" :key="train.id" :ref="el=>bindTrain(train.id,el)" class="running-train random-train" :class="[train.direction,train.kind]" :data-traffic-direction="train.direction" :data-traffic-kind="train.kind" :data-traffic-phase="train.phase" :data-traffic-lane="train.laneId" :style="trainStyle(train)" :aria-label="train.name">
    <template v-for="(vehicle,index) in train.vehicles" :key="index">
     <div v-for="n in vehicle.count" :key="n" class="siding-car"><DtsSprite :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="previewZoom" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" :lamp-off-end="vehicle.lampOffEnd" :lamp-reference-crop="vehicle.lampReferenceCrop" :livery-colors="vehicle.liveryColors" /></div>
    </template>
   </div>
  </div>
 </section>
</template>
<style scoped>
.run-preview{display:grid;gap:5px;min-width:0}.run-heading{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#d8b97e}.run-heading button{white-space:nowrap;flex:none;width:auto;font:inherit;color:#b9c7d8;background:transparent;border:1px solid #39485c;border-radius:5px;padding:3px 8px;cursor:pointer}
.fleet-trip-label{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11px;color:#aab8ca}.fleet-trip-label span{overflow-wrap:anywhere}.run-stage{--back-main-y:57px;--front-main-y:75px;--wire-height:-28px;--mast-height:-36px;height:96px;position:relative;background:#101722;border:1px solid #344154;border-radius:8px;overflow:hidden;isolation:isolate}.run-empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;margin:0;color:#aab8ca;font-size:12px;background:#101722a0;z-index:10}
.track-scene{position:absolute;left:0;right:0;top:var(--rail-y);height:0;pointer-events:none}.track-scene-1{--rail-y:var(--back-main-y);z-index:3}.track-scene-2{--rail-y:var(--front-main-y);z-index:5}.station-platforms{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;fill:#8c80675c}.siding-rail{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}.siding-car{display:flex;align-items:flex-end;flex:none;will-change:transform}
.rail-line{position:absolute;left:0;right:0;top:0;height:3px;border-top:1px solid #8c9aab;border-bottom:1px solid #44566b;background:#263448;box-sizing:border-box}
.power-wire{position:absolute;left:0;right:0;top:var(--wire-height);height:1px;background:#607288}.power-wire::before{content:"";position:absolute;left:0;right:0;top:-4px;height:1px;background:#394b60}
.power-masts{position:absolute;inset:var(--mast-height) 0 0;background:repeating-linear-gradient(90deg,transparent 0 30px,#546679 30px 32px,transparent 32px var(--mast-spacing))}.power-masts::after{content:"";position:absolute;left:0;right:0;top:4px;height:6px;background:repeating-linear-gradient(90deg,transparent 0 30px,#546679 30px 42px,transparent 42px var(--mast-spacing))}
.running-train{position:absolute;display:flex;align-items:flex-end;gap:0;width:max-content;will-change:transform,left;animation-fill-mode:both;animation-timing-function:linear;z-index:1}
.random-train{left:0;animation:none;will-change:transform}.random-train.stop.right{top:calc(var(--back-main-y) + 1px);z-index:2}.random-train.stop.left{top:calc(var(--front-main-y) + 1px);z-index:8}.random-train.pass.right{top:calc(var(--back-main-y) + 1px);z-index:4}.random-train.pass.left{top:calc(var(--front-main-y) + 1px);z-index:6}
@media(prefers-reduced-motion:reduce){.run-stage{scroll-behavior:auto}}
</style>
