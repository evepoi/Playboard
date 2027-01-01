<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {dualStationTiming,DEFAULT_RUN_SPEED_KMH,CATENARY_SPAN_METERS,PREVIEW_METERS_PER_PIXEL,sidingBlend,stationSidingPaths,fittedPreviewZoom,chooseStationTrip} from '../lib/rail-run-preview.mjs'
const props=defineProps({forward:{type:Array,default:()=>[]},reverse:{type:Array,default:()=>[]},speedKmh:{type:Number,default:DEFAULT_RUN_SPEED_KMH},fleet:{type:Array,default:()=>[]}})
const cycle=ref(0),paused=ref(false),trip=ref(null),fleetMode=computed(()=>props.fleet.length>0)
const leftStops=computed(()=>fleetMode.value?trip.value?.leftStop?.forward??[]:props.forward)
const rightStops=computed(()=>fleetMode.value?trip.value?.rightStop?.reverse??[]:props.reverse)
const forwardVehicles=computed(()=>fleetMode.value?trip.value?.forward?.forward??[]:props.forward)
const reverseVehicles=computed(()=>fleetMode.value?trip.value?.reverse?.reverse??[]:props.reverse)
const hasStop=computed(()=>leftStops.value.length>0||rightStops.value.length>0)
const speedFor=role=>fleetMode.value?trip.value?.[role]?.speedKmh??DEFAULT_RUN_SPEED_KMH:props.speedKmh
const stageEl=ref(null),leftEl=ref(null),rightEl=ref(null),forwardEl=ref(null),reverseEl=ref(null),stageWidth=ref(700),stageHeight=ref(96)
const leftWidth=ref(0),rightWidth=ref(0),forwardWidth=ref(0),reverseWidth=ref(0)
const rawWidth=rows=>rows.reduce((sum,v)=>sum+v.crop.w*v.count,0)
const previewZoom=computed(()=>fittedPreviewZoom(stageWidth.value,Math.max(...[leftStops.value,rightStops.value,forwardVehicles.value,reverseVehicles.value].map(rawWidth))))
const estimatedWidth=rows=>rawWidth(rows)*previewZoom.value
const metersPerPixel=computed(()=>PREVIEW_METERS_PER_PIXEL*2/previewZoom.value)
const middleY=66,trackGap=computed(()=>9*previewZoom.value/2)
const backY=computed(()=>middleY-trackGap.value/2),frontY=computed(()=>middleY+trackGap.value/2)
const backStopY=computed(()=>backY.value-trackGap.value),frontStopY=computed(()=>frontY.value+trackGap.value)
const branchPaths=computed(()=>stationSidingPaths(stageWidth.value,backY.value,frontY.value,backStopY.value,frontStopY.value))
const branchWires=computed(()=>{const h=28*previewZoom.value/2;return stationSidingPaths(stageWidth.value,backY.value-h,frontY.value-h,backStopY.value-h,frontStopY.value-h)})
let resizeObserver=null,frameId=0,completed=new Set()
function measure(){
 stageWidth.value=stageEl.value?.clientWidth||700;stageHeight.value=stageEl.value?.clientHeight||96
 leftWidth.value=leftEl.value?.offsetWidth||estimatedWidth(leftStops.value)
 rightWidth.value=rightEl.value?.offsetWidth||estimatedWidth(rightStops.value)
 forwardWidth.value=forwardEl.value?.offsetWidth||estimatedWidth(forwardVehicles.value)
 reverseWidth.value=reverseEl.value?.offsetWidth||estimatedWidth(reverseVehicles.value)
}
watch([stageEl,leftEl,rightEl,forwardEl,reverseEl],()=>{
 resizeObserver?.disconnect();measure()
 if(typeof ResizeObserver!=='undefined'){
  resizeObserver=new ResizeObserver(measure)
  for(const el of [stageEl.value,leftEl.value,rightEl.value,forwardEl.value,reverseEl.value])if(el)resizeObserver.observe(el)
 }
},{flush:'post'})
function paintSiding(){
 const stage=stageEl.value
 if(!stage||(!leftEl.value&&!rightEl.value))return
 const stageLeft=stage.getBoundingClientRect().left+stage.clientLeft,width=stage.clientWidth
 const changes=[]
 for(const [train,baseY,targetY] of [[leftEl.value,frontY.value,frontStopY.value],[rightEl.value,backY.value,backStopY.value]]){
  if(!train)continue
  for(const car of train.querySelectorAll('.siding-car')){
   const rect=car.getBoundingClientRect(),x=rect.left+rect.width/2-stageLeft
   changes.push([car,(targetY-baseY)*sidingBlend(x,width)])
  }
 }
 for(const [car,dy] of changes)car.style.transform='translateY('+dy+'px)'
 frameId=requestAnimationFrame(paintSiding)
}
watch([leftEl,rightEl,stageEl],()=>{cancelAnimationFrame(frameId);if(stageEl.value&&(leftEl.value||rightEl.value))frameId=requestAnimationFrame(paintSiding)},{flush:'post'})
onBeforeUnmount(()=>{resizeObserver?.disconnect();cancelAnimationFrame(frameId)})
const timings=computed(()=>{
 const t=dualStationTiming({width:stageWidth.value,metersPerPixel:metersPerPixel.value,leftStopWidth:leftWidth.value||estimatedWidth(leftStops.value),rightStopWidth:rightWidth.value||estimatedWidth(rightStops.value),forwardPassWidth:forwardWidth.value||estimatedWidth(forwardVehicles.value),reversePassWidth:reverseWidth.value||estimatedWidth(reverseVehicles.value),leftStopSpeed:speedFor('leftStop'),rightStopSpeed:speedFor('rightStop'),forwardPassSpeed:speedFor('forward'),reversePassSpeed:speedFor('reverse')})
 return {'--mast-spacing':CATENARY_SPAN_METERS/metersPerPixel.value+'px','--back-main-y':backY.value+'px','--front-main-y':frontY.value+'px','--wire-height':-28*previewZoom.value/2+'px','--mast-height':-36*previewZoom.value/2+'px','--run-duration':t.duration+'s','--left-stop-delay':t.leftDelay+'s','--right-stop-delay':t.rightDelay+'s','--forward-duration':t.forwardDuration+'s','--forward-delay':t.forwardDelay+'s','--reverse-duration':t.reverseDuration+'s','--reverse-delay':t.reverseDelay+'s'}
})
function restart(){completed=new Set();trip.value=fleetMode.value?chooseStationTrip(props.fleet):null;cycle.value++}
function finishStop(side){
 completed.add(side)
 if((!leftStops.value.length||completed.has('left'))&&(!rightStops.value.length||completed.has('right')))restart()
}
watch(()=>[props.speedKmh,props.forward.map(v=>[v.id,v.count,v.sourceUrl,v.crop,v.lampOffEnd]),props.reverse.map(v=>[v.id,v.count,v.sourceUrl,v.crop,v.lampOffEnd]),props.fleet],restart,{immediate:true,deep:true})
</script>
<template>
 <section class="run-preview" aria-label="편성 운행 미리보기">
  <header class="run-heading"><strong>{{fleetMode?'랜덤 운행 관람':'운행 미리보기'}}</strong><button v-if="hasStop" type="button" :aria-pressed="paused" @click="paused=!paused">{{paused?'재생':'일시정지'}}</button></header>
  <div v-if="fleetMode&&trip" class="fleet-trip-label"><span>정차 ← {{trip.leftStop?.name}} · → {{trip.rightStop?.name}}</span><span>통과 ← {{trip.forward?.name}} · → {{trip.reverse?.name}}</span></div>
  <div ref="stageEl" class="run-stage" :style="timings">
   <div v-for="lane in [1,2]" :key="lane" class="track-scene" :class="'track-scene-'+lane" :data-main-direction="lane===1?'right':'left'" aria-hidden="true">
    <div class="power-masts"></div><div class="power-wire"></div><div class="rail-line"></div>
   </div>
   <svg class="station-platforms" :viewBox="'0 0 '+stageWidth+' '+stageHeight" preserveAspectRatio="none" aria-hidden="true"><rect :x="stageWidth*.14" :y="backStopY-4" :width="stageWidth*.72" height="4" rx="1"/><rect :x="stageWidth*.14" :y="frontStopY+3" :width="stageWidth*.72" height="4" rx="1"/></svg>
   <svg class="siding-rail" :viewBox="'0 0 '+stageWidth+' '+stageHeight" preserveAspectRatio="none" aria-hidden="true"><path v-for="(path,index) in branchWires" :key="'wire-'+index" :d="path" fill="none" stroke="#607288" stroke-width=".8"/><path v-for="(path,index) in branchPaths" :key="index" :d="path" fill="none" stroke="#526177" stroke-width="2.4"/><path v-for="(path,index) in branchPaths" :key="'top-'+index" :d="path" fill="none" stroke="#8c9aab" stroke-width="1"/></svg>
   <p v-if="!hasStop" class="run-empty">편성된 열차가 이곳에서 양방향 운행합니다.</p>
   <div v-if="leftStops.length" :key="'left-stop-'+cycle" ref="leftEl" class="running-train main-train run-left" :class="{'run-paused':paused}" data-run-direction="left" aria-label="순방향 대피 정차 열차" @animationend.self="finishStop('left')">
    <template v-for="(vehicle,index) in leftStops" :key="index">
     <div v-for="n in vehicle.count" :key="n" class="siding-car"><DtsSprite :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="previewZoom" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" :lamp-off-end="vehicle.lampOffEnd" :lamp-reference-crop="vehicle.lampReferenceCrop" :livery-colors="vehicle.liveryColors" /></div>
    </template>
   </div>
   <div v-if="rightStops.length" :key="'right-stop-'+cycle" ref="rightEl" class="running-train main-train run-right" :class="{'run-paused':paused}" data-run-direction="right" aria-label="역방향 대피 정차 열차" @animationend.self="finishStop('right')">
    <template v-for="(vehicle,index) in rightStops" :key="index">
     <div v-for="n in vehicle.count" :key="n" class="siding-car"><DtsSprite :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="previewZoom" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" :lamp-off-end="vehicle.lampOffEnd" :lamp-reference-crop="vehicle.lampReferenceCrop" :livery-colors="vehicle.liveryColors" /></div>
    </template>
   </div>
   <div v-if="forwardVehicles.length" :key="'forward-'+cycle" ref="forwardEl" class="running-train passing-train forward-pass pass-left" :class="{'run-paused':paused}" data-pass-direction="left" aria-label="순방향 본선 통과 열차">
    <template v-for="(vehicle,index) in forwardVehicles" :key="index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="previewZoom" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" :lamp-off-end="vehicle.lampOffEnd" :lamp-reference-crop="vehicle.lampReferenceCrop" :livery-colors="vehicle.liveryColors" />
    </template>
   </div>
   <div v-if="reverseVehicles.length" :key="'reverse-'+cycle" ref="reverseEl" class="running-train passing-train reverse-pass pass-right" :class="{'run-paused':paused}" data-pass-direction="right" aria-label="역방향 본선 통과 열차">
    <template v-for="(vehicle,index) in reverseVehicles" :key="index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="previewZoom" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" :lamp-off-end="vehicle.lampOffEnd" :lamp-reference-crop="vehicle.lampReferenceCrop" :livery-colors="vehicle.liveryColors" />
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
.main-train{animation-duration:var(--run-duration)}.main-train.run-right{animation-delay:var(--right-stop-delay);top:calc(var(--back-main-y) + 1px);z-index:2}.main-train.run-left{animation-delay:var(--left-stop-delay);top:calc(var(--front-main-y) + 1px);z-index:8}.reverse-pass{top:calc(var(--back-main-y) + 1px);z-index:4;animation-duration:var(--reverse-duration);animation-delay:var(--reverse-delay)}.forward-pass{top:calc(var(--front-main-y) + 1px);z-index:6;animation-duration:var(--forward-duration);animation-delay:var(--forward-delay)}
.run-left{animation-name:arrive-left}.run-right{animation-name:arrive-right}.pass-left{animation-name:pass-left}.pass-right{animation-name:pass-right}.run-paused{animation-play-state:paused}
@keyframes arrive-left{0%{left:100%;transform:translate(0,-100%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}30%{left:50%;transform:translate(-50%,-100%);animation-timing-function:linear}70%{left:50%;transform:translate(-50%,-100%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:0%;transform:translate(-100%,-100%)}}
@keyframes arrive-right{0%{left:0%;transform:translate(-100%,-100%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}30%{left:50%;transform:translate(-50%,-100%);animation-timing-function:linear}70%{left:50%;transform:translate(-50%,-100%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:100%;transform:translate(0,-100%)}}
@keyframes pass-left{0%{left:100%;transform:translate(0,-100%)}100%{left:0%;transform:translate(-100%,-100%)}}
@keyframes pass-right{0%{left:0%;transform:translate(-100%,-100%)}100%{left:100%;transform:translate(0,-100%)}}
@media(prefers-reduced-motion:reduce){.running-train{animation:none;left:50%;transform:translate(-50%,-100%)}}
</style>
