<script setup>
import {computed,ref,watch} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {nextRunDirection} from '../lib/rail-run-preview.mjs'
const props=defineProps({forward:{type:Array,default:()=>[]},reverse:{type:Array,default:()=>[]}})
const direction=ref(null),cycle=ref(0),paused=ref(false)
const vehicles=computed(()=>direction.value==='left'?props.forward:direction.value==='right'?props.reverse:[])
function restart(){direction.value=nextRunDirection(null,props.forward.length,props.reverse.length);cycle.value++}
function advance(){direction.value=nextRunDirection(direction.value,props.forward.length,props.reverse.length);cycle.value++}
watch(()=>[props.forward.map(v=>[v.id,v.count,v.sourceUrl,v.crop]),props.reverse.map(v=>[v.id,v.count,v.sourceUrl,v.crop])],restart,{immediate:true,deep:true})
</script>
<template>
 <section class="run-preview" aria-label="편성 운행 미리보기">
  <header class="run-heading"><strong>운행 미리보기</strong><button v-if="direction" type="button" :aria-pressed="paused" @click="paused=!paused">{{paused?'재생':'일시정지'}}</button></header>
  <div class="run-stage">
   <div class="rail-line" aria-hidden="true"></div>
   <div v-if="direction" class="station-marker" aria-hidden="true"></div>
   <p v-if="!direction" class="run-empty">편성된 열차가 이곳에서 왕복 운행합니다.</p>
   <div v-else :key="cycle" class="running-train" :class="[direction==='left'?'run-left':'run-right',{'run-paused':paused}]" :data-run-direction="direction" :aria-label="direction==='left'?'순방향 열차':'역방향 열차'" @animationend.self="advance">
    <template v-for="(vehicle,index) in vehicles" :key="vehicle.id??index">
     <DtsSprite v-for="n in vehicle.count" :key="n" :source-url="vehicle.sourceUrl" :crop="vehicle.crop" :source-width="vehicle.sourceWidth" :source-height="vehicle.sourceHeight" :zoom="2" :chroma-key="vehicle.chromaKey" :trim-horizontal="true" />
    </template>
   </div>
  </div>
 </section>
</template>
<style scoped>
.run-preview{display:grid;gap:5px;min-width:0}.run-heading{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#d8b97e}.run-heading button{font:inherit;color:#b9c7d8;background:transparent;border:1px solid #39485c;border-radius:5px;padding:3px 8px;cursor:pointer}.run-stage{height:86px;position:relative;background:#101722;border:1px solid #344154;border-radius:8px;overflow:hidden;isolation:isolate}.run-empty{position:absolute;inset:0;display:grid;place-content:center;text-align:center;margin:0;color:#aab8ca;font-size:12px}.rail-line{position:absolute;left:0;right:0;top:calc(50% + 16px);height:2px;background:#526177}.station-marker{position:absolute;left:50%;transform:translateX(-50%);width:32%;height:4px;border-radius:3px;background:#d8b97e70;top:calc(50% + 22px)}.running-train{position:absolute;display:flex;align-items:center;gap:0;width:max-content;top:50%;will-change:transform,left;animation-duration:12s;animation-fill-mode:both;animation-timing-function:linear}.run-left{animation-name:arrive-left}.run-right{animation-name:arrive-right}.run-paused{animation-play-state:paused}
@keyframes arrive-left{0%{left:100%;transform:translate(0,-50%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}38%{left:50%;transform:translate(-50%,-50%);animation-timing-function:linear}62%{left:50%;transform:translate(-50%,-50%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:0%;transform:translate(-100%,-50%)}}
@keyframes arrive-right{0%{left:0%;transform:translate(-100%,-50%);animation-timing-function:cubic-bezier(.1,.65,.4,1)}38%{left:50%;transform:translate(-50%,-50%);animation-timing-function:linear}62%{left:50%;transform:translate(-50%,-50%);animation-timing-function:cubic-bezier(.6,0,.9,.35)}100%{left:100%;transform:translate(0,-50%)}}
@media(prefers-reduced-motion:reduce){.running-train{animation:none;left:50%;transform:translate(-50%,-50%)}}
</style>
