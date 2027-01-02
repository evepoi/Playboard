<script setup>
import {computed,ref,watch} from 'vue'
import {layoutRailNetwork,TRACK_LABELS} from '../lib/rail-network.mjs'
const props=defineProps({routes:{type:Array,required:true},network:{type:Object,required:true}})
const layout=computed(()=>layoutRailNetwork(props.routes,props.network))
const selected=ref(null)
watch(()=>props.network.stations,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=null})
const station=computed(()=>props.network.stations.find(n=>n.name===selected.value))
const stepX=142,stepY=100,padX=76,padY=44
const width=computed(()=>Math.max(320,(layout.value.width-1)*stepX+2*padX))
const height=computed(()=>Math.max(130,(layout.value.height-1)*stepY+2*padY+26))
function point(name){const p=layout.value.positions.get(name);return {x:padX+(p?.x??0)*stepX,y:padY+(p?.y??0)*stepY}}
function path(edge,offset){
 const a=point(edge.a),b=point(edge.b),mid=(a.x+b.x)/2+offset
 return 'M '+a.x+' '+(a.y+offset)+' H '+mid+' V '+(b.y+offset)+' H '+b.x
}
const offsets=n=>Array.from({length:n},(_,i)=>(i-(n-1)/2)*4)
</script>
<template>
 <section class="rail-board" aria-label="철도 운영판">
  <div v-if="!routes.length" class="empty">노선 에디터에서 노선을 등록하면 이곳에 표시됩니다.</div>
  <template v-else>
   <div class="network-head"><strong>철도망</strong><span>{{routes.length}}개 노선 · {{network.stations.length}}개 역 · {{network.sections.length}}개 구간</span></div>
   <div class="route-index"><span v-for="r in routes" :key="r.id">{{r.name}}</span></div>
   <div class="network-scroll" aria-label="공용 철도망">
    <div class="network-plane" :style="{width:width+'px',height:height+'px'}">
     <svg class="track-map" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="{width:width+'px',height:height+'px'}" aria-hidden="true">
      <g v-for="edge in network.sections" :key="edge.id">
       <title>{{edge.a}} ↔ {{edge.b}} · {{TRACK_LABELS[edge.trackCount]}} · {{edge.routes.join(', ')}}</title>
       <path v-for="offset in offsets(edge.trackCount)" :key="offset" :d="path(edge,offset)" :class="{'shared':edge.routes.length>1}" />
      </g>
     </svg>
     <button v-for="n in network.stations" :key="n.name" type="button" class="station" :class="{transfer:n.routes.length>1,chosen:selected===n.name}" :style="{left:point(n.name).x+'px',top:point(n.name).y+'px'}" :aria-pressed="selected===n.name" @click="selected=n.name"><span class="station-node" aria-hidden="true"></span><span>{{n.name}}</span></button>
    </div>
   </div>
   <div v-if="station" class="station-info"><strong>{{station.name}}</strong><span>이용 노선: {{station.routes.join(' · ')}}</span></div>
  </template>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.empty{font-size:12px;color:#aab8ca;padding:14px 0}.network-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.network-head strong{font-size:16px;color:#f2e3c2}.network-head span{font-size:12px;color:#aab8ca}.route-index{display:flex;gap:6px;flex-wrap:wrap}.route-index span{background:#253347;border:1px solid #45546a;border-radius:5px;padding:4px 7px;color:#b9c7d8;font-size:12px}
.network-scroll{overflow:auto;scrollbar-width:none;min-width:0;max-height:70dvh;border:1px solid #344154;background:#172131;border-radius:10px}.network-scroll::-webkit-scrollbar{display:none}.network-plane{position:relative;min-width:100%}
.track-map{position:absolute;inset:0;max-width:none;overflow:visible;pointer-events:none;stroke:none}.track-map path{fill:none;stroke:#7c9db9;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}.track-map path.shared{stroke:#d8b97e}
.station{position:absolute;transform:translate(-50%,-9px);appearance:none;display:grid;justify-items:center;gap:7px;padding:0 3px;margin:0;min-height:0;min-width:0;width:137px;max-width:137px;background:transparent;border:0;color:#e8edf5;font:600 12px/1.35 system-ui;white-space:normal;overflow-wrap:anywhere;z-index:1;box-shadow:none}.station:active{transform:translate(-50%,-9px)}.station-node{width:18px;height:18px;border:3px solid #83a6c3;border-radius:50%;background:#172131}.station.transfer .station-node{border-color:#d8b97e}.station.chosen .station-node{background:#d8b97e;box-shadow:0 0 0 3px #d8b97e44}.station-info{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid #344154;border-radius:8px;background:#172131}.station-info strong{color:#f2e3c2}.station-info span{font-size:12px;color:#aab8ca}
</style>
