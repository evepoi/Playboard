<script setup>
import {computed,ref,watch,onBeforeUnmount} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {nextRunDirection,sidingRunTiming,DEFAULT_RUN_SPEED_KMH} from '../lib/rail-run-preview.mjs'
const props=defineProps({forward:{type:Array,default:()=>[]},reverse:{type:Array,default:()=>[]},speedKmh:{type:Number,default:DEFAULT_RUN_SPEED_KMH}})
const direction=ref(null),cycle=ref(0),paused=ref(false)
const vehicles=computed(()=>direction.value==='left'?props.forward:direction.value==='right'?props.reverse:[])
const stageEl=ref(null),mainEl=ref(null),forwardEl=ref(null),reverseEl=ref(null),stageWidth=ref(700),mainWidth=ref(0),forwardWidth=ref(0),reverseWidth=ref(0)
const estimatedWidth=rows=>rows.reduce((sum,v)=>sum+v.crop.w*2*v.count,0)
let resizeObserver=null
function measure(){stageWidth.value=stageEl.value?.clientWidth||700;mainWidth.value=mainEl.value?.offsetWidth||estimatedWidth(vehicles.value);forwardWidth.value=forwardEl.value?.offsetWidth||estimatedWidth(props.forward);reverseWidth.value=reverseEl.value?.offsetWidth||estimatedWidth(props.reverse)}
watch([stageEl,mainEl,forwardEl,reverseEl],()=>{resizeObserver?.disconnect();measure();if(typeof ResizeObserver!=='undefined'){resizeObserver=new ResizeObserver(measure);for(const el of [stageEl.value,mainEl.value,forwardEl.value,reverseEl.value])if(el)resizeObserver.observe(el)}},{flush:'post'})
onBeforeUnmount(()=>resizeObserver?.disconnect())
const timings=computed(()=>{const t=sidingRunTiming(props.speedKmh,stageWidth.value,mainWidth.value||estimatedWidth(vehicles.value),forwardWidth.value||estimatedWidth(props.forward),reverseWidth.value||estimatedWidth(props.reverse));return {'--run-duration':t.duration+'s','--entry-delay':t.entryDelay+'s','--forward-duration':t.forwardDuration+'s','--forward-delay':t.forwardDelay+'s','--reverse-duration':t.reverseDuration+'s','--reverse-delay':t.reverseDelay+'s'}})
function restart(){direction.value=nextRunDirection(null,props.forward.length,props.reverse.length);cycle.value++}
function advance(){direction.value=nextRunDirection(direction.value,props.forward.length,props.reverse.length);cycle.value++}
watch(()=>[props.speedKmh,props.forward.map(v=>[v.id,v.count,v.sourceUrl,v.crop]),props.reverse.map(v=>[v.id,v.count,v.sourceUrl,v.crop])],restart,{immediate:true,deep:true})
</script>
<template>
 <section class="run-preview" aria-label="편성 운행 미리보기">
  <header class="run-heading"><strong>운행 미리보기</strong><button v-if="direction" type="button" :aria-pressed="paused" @click="paused=!paused">{{paused?'재생':'일시정지'}}</button></header>
  <div ref="stageEl" class="run-stage" :style="timings">
   <div v-for="lane in [1,2,3]" :key="lane" class="track-scene" :class="'track-scene-'+lane" aria-hidden="true">
    <div class="power-masts"></div><div class="power-wire"></div><div class="rail-line"></div>
    <div v-if="lane===2" class="station-marker"></div>
   </div>
   <p v-if="!direction" class="run-empty">편성된 열차가 이곳에서 왕복 운행합니다.</p>
   <div v-else :key="'main-'+cycle" ref="mainEl" class="running-train main-train" :class="[direction==='left'?'run-left':'run-right',{'run-paused':paused}]" :data-run-direction="direction" :aria-label="direction==='left'?'순방향 대피 열차':'역방향 대피 열차'" @animationend.self="advance">
    <template v-for="(vehicle,index) in vehicles" :key="vehicle.id??index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="2" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" />
    </template>
   </div>
   <div v-if="props.forward.length" :key="'forward-'+cycle" ref="forwardEl" class="running-train passing-train forward-pass pass-left" :class="{'run-paused':paused}" data-pass-direction="left" aria-label="순방향 본선 통과 열차">
    <template v-for="(vehicle,index) in props.forward" :key="vehicle.id??index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="2" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" />
    </template>
   </div>
   <div v-if="props.reverse.length" :key="'reverse-'+cycle" ref="reverseEl" class="running-train passing-train reverse-pass pass-right" :class="{'run-paused':paused}" data-pass-direction="right" aria-label="역방향 본선 통과 열차">
    <template v-for="(vehicle,index) in props.reverse" :key="vehicle.id??index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="2" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" />
    </template>
   </div>
  </div>
 </section>
</template>
<style scoped>
.run-preview{display:grid;gap:5px;min-width:0}.run-heading{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#d8b97e}.run-heading button{white-space:nowrap;flex:none;width:auto;font:inherit;color:#b9c7d8;background:transparent;border:1px solid #39485c;border-radius:5px;padding:3px 8px;cursor:pointer}
.run-stage{--back-y:57px;--middle-y:66px;--front-y:75px;height:92px;position:relative;background:#101722;border:1px solid #344154;border-radius:8px;overflow:hidden;isolation:isolate}.run-empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;margin:0;color:#aab8ca;font-size:12px;background:#101722a0;z-index:8}
.track-scene{position:absolute;left:0;right:0;top:var(--rail-y);height:0;pointer-events:none}.track-scene-1{--rail-y:var(--back-y);z-index:1}.track-scene-2{--rail-y:var(--middle-y);z-index:3}.track-scene-3{--rail-y:var(--front-y);z-index:5}
.rail-line{position:absolute;left:0;right:0;top:0;height:3px;border-top:1px solid #8c9aab;border-bottom:1px solid #44566b;background:#263448;box-sizing:border-box}
.power-wire{position:absolute;left:0;right:0;top:-30px;height:1px;background:#607288}.power-wire::before{content:"";position:absolute;left:0;right:0;top:-4px;height:1px;background:#394b60}
.power-masts{position:absolute;inset:-38px 0 0;background:repeating-linear-gradient(90deg,transparent 0 5%,#546679 5% calc(5% + 2px),transparent calc(5% + 2px) 15%)}.power-masts::after{content:"";position:absolute;left:0;right:0;top:4px;height:6px;background:repeating-linear-gradient(90deg,transparent 0 5%,#546679 5% calc(5% + 12px),transparent calc(5% + 12px) 15%)}
.station-marker{position:absolute;left:50%;transform:translateX(-50%);width:32%;height:4px;border-radius:2px;background:#d8b97e80;top:4px}
.running-train{position:absolute;display:flex;align-items:flex-end;gap:0;width:max-content;will-change:transform,left;animation-fill-mode:both;animation-timing-function:linear;z-index:1}
.main-train{top:calc(var(--middle-y) + 1px);z-index:4;animation-duration:var(--run-duration);animation-delay:var(--entry-delay)}.reverse-pass{top:calc(var(--back-y) + 1px);z-index:2;animation-duration:var(--reverse-duration);animation-delay:var(--reverse-delay)}.forward-pass{top:calc(var(--front-y) + 1px);z-index:6;animation-duration:var(--forward-duration);animation-delay:var(--forward-delay)}
.run-left{animation-name:arrive-left}.run-right{animation-name:arrive-right}.pass-left{animation-name:pass-left}.pass-right{animation-name:pass-right}.run-paused{animation-play-state:paused}
@keyframes arrive-left{0%{left:100%;transform:translate(0,-100%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}30%{left:50%;transform:translate(-50%,-100%);animation-timing-function:linear}70%{left:50%;transform:translate(-50%,-100%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:0%;transform:translate(-100%,-100%)}}
@keyframes arrive-right{0%{left:0%;transform:translate(-100%,-100%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}30%{left:50%;transform:translate(-50%,-100%);animation-timing-function:linear}70%{left:50%;transform:translate(-50%,-100%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:100%;transform:translate(0,-100%)}}
@keyframes pass-left{0%{left:100%;transform:translate(0,-100%)}100%{left:0%;transform:translate(-100%,-100%)}}
@keyframes pass-right{0%{left:0%;transform:translate(-100%,-100%)}100%{left:100%;transform:translate(0,-100%)}}
@media(prefers-reduced-motion:reduce){.running-train{animation:none;left:50%;transform:translate(-50%,-100%)}}
</style>
