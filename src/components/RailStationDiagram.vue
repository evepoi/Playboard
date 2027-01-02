<script setup>
import {computed,ref,watch} from 'vue'
import {normalizeStationLayout,railExplicitApproach} from '../lib/rail-network.mjs'
import {railStationProfiles,railStationDecorations,railTrackPoints,railPointsPath,verticalRailPoint,defaultRailApproachLinks,RAIL_TRACK_SPACING,STATION_HALF_LENGTH} from '../lib/rail-preview-geometry.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},node:{type:Object,required:true},nodeType:{type:String,default:'station'},selectedTrack:Number,busy:Boolean})
const emit=defineEmits(['update:modelValue','select-track','select-turnback','select-station'])
const armed=ref(null),editedApproach=ref(''),svgRef=ref(null),guide=ref(null)
let dragging=null,skipClick=null
const current=computed(()=>({...props.node,type:props.nodeType,stationLayout:props.modelValue}))
const edges=computed(()=>props.network.sections.filter(e=>e.a===props.node.name||e.b===props.node.name))
const neighbor=e=>e.a===props.node.name?e.b:e.a
const side=e=>(e.topologyFrom??e.a)===props.node.name?1:-1
const diagram=computed(()=>{
 const n=current.value,near=edges.value,points=new Map([[n.name,{x:0,y:0}]])
 for(const sign of [-1,1]){
  const group=near.filter(e=>side(e)===sign)
  group.forEach((e,i)=>points.set(neighbor(e),{x:sign*112,y:(i-(group.length-1)/2)*70}))
 }
 const point=name=>points.get(name)??{x:0,y:0},local={...props.network,stations:[n],sections:near}
 const profiles=railStationProfiles(local,{includeLegacyAttached:true}),geometry=railStationDecorations(local,profiles,point)
 const profile=profiles.get(n.name),tracks=profile?.tracks??[]
 const mainlines=near.flatMap(e=>e.tracks.map(t=>{
  const pts=railTrackPoints(e,(t.id-1-(e.trackCount-1)/2)*RAIL_TRACK_SPACING,point,profiles)
  const end=e.a===n.name?pts.at(-1):pts[0]
  return {id:e.id+':'+t.id,edge:e,trackId:t.id,points:pts,end,side:side(e)}
 }))
 const selectedLines=props.selectedTrack?near.flatMap(e=>{
  const explicit=railExplicitApproach(n.stationLayout,e.id)
  if(explicit===null)return []
  return explicit.filter(l=>l.stationTrackId===props.selectedTrack).map(l=>({id:e.id+':'+l.trackId,points:railTrackPoints(e,(l.trackId-1-(e.trackCount-1)/2)*RAIL_TRACK_SPACING,point,profiles,new Map([[n.name,l.stationTrackId]]))}))
 }):[]
 const names=near.map(e=>({id:e.id,name:neighbor(e),side:side(e),point:point(neighbor(e))}))
 const all=[...Object.values(geometry).flatMap(rows=>rows.flatMap(row=>row.points??[])),...mainlines.flatMap(t=>t.points)]
 const extent=Math.max(65,...all.map(p=>Math.abs(p.y)+14),...names.map(n=>Math.abs(n.point.y)+48))
 return {tracks,geometry,mainlines,selectedLines,names,extent,viewBox:`${-extent} -142 ${extent*2} 284`,width:Math.max(360,extent*4.2)}
})
const path=points=>railPointsPath(points.map(verticalRailPoint))
const railRows=computed(()=>[...diagram.value.mainlines.map(l=>({...l,kind:'mainline'})),...diagram.value.geometry.fans.map(l=>({...l,kind:l.role==='siding'||l.role==='turnback'?'siding':'mainline'})),...diagram.value.geometry.crossovers.map(l=>({...l,kind:'crossover'}))])
function clearGuide(){guide.value?.removeAttribute('d')}
function chooseTrack(id){armed.value=null;clearGuide();emit('select-track',id)}
function startWire(event,id,sign){if(props.busy||event.button!==0)return;dragging={pointerId:event.pointerId};arm(id,sign)}
function moveWire(event){
 if(!armed.value||!svgRef.value||!guide.value)return
 const t=diagram.value.tracks.find(t=>t.id===armed.value.id),matrix=svgRef.value.getScreenCTM()
 if(!t||!matrix)return
 const point=svgRef.value.createSVGPoint();point.x=event.clientX;point.y=event.clientY
 const local=point.matrixTransform(matrix.inverse()),sign=armed.value.side,y0=sign*STATION_HALF_LENGTH,y1=sign*Math.max(STATION_HALF_LENGTH,local.y*sign)
 const run=Math.max(0,Math.abs(y1-y0)),delta=local.x-t.offset,bend=Math.min(run*.65,Math.abs(delta)),startY=y0+sign*Math.max(0,(run-bend)/2)
 guide.value.setAttribute('d',`M ${t.offset} ${y0} L ${t.offset} ${startY} L ${local.x} ${startY+sign*bend} L ${local.x} ${y1}`)
}
function endWire(event,line){if(!dragging||dragging.pointerId!==event.pointerId)return;dragging=null;skipClick=line.id;connect(line);setTimeout(()=>{skipClick=null},0)}
function clickWire(line){if(skipClick===line.id){skipClick=null;return}connect(line)}
function cancelWireGesture(){dragging=null;clearGuide()}

function arm(id,sign){if(props.busy)return;armed.value={id,side:sign};clearGuide();emit('select-track',id)}
function links(edge){return railExplicitApproach(props.modelValue,edge.id)??defaultRailApproachLinks(current.value,edge,props.network.sections)}
function applyLinks(edge,lanes){
 const approachLinks=[...(props.modelValue.approachLinks??[]).filter(r=>r.sectionId!==edge.id),{sectionId:edge.id,lanes}]
 emit('update:modelValue',normalizeStationLayout({...props.modelValue,approachLinks},props.nodeType));editedApproach.value=edge.id;armed.value=null;clearGuide()
}
function connect(line){
 if(!armed.value||armed.value.side!==line.side||props.busy)return
 const id=armed.value.id,t=props.modelValue.tracks.find(t=>t.id===id)
 if(!t)return
 if(t.role==='siding'){connectSiding(t,line);return}
 if(t.role==='turnback'||t.end==='terminal')return
 const previous=links(line.edge),exists=previous.some(l=>l.stationTrackId===id&&l.trackId===line.trackId)
 const lanes=exists?previous.filter(l=>l.stationTrackId!==id||l.trackId!==line.trackId):[...previous,{stationTrackId:id,trackId:line.trackId}]
 applyLinks(line.edge,lanes)
}
function connectSiding(t,line){
 const prior=t.sidingLinks??[],sideEdges=edges.value.filter(e=>side(e)===line.side).map(e=>e.id)
 const sidingLinks=[...(t.end==='through'?prior.filter(l=>!sideEdges.includes(l.sectionId)):[]),{sectionId:line.edge.id,trackId:line.trackId}]
 const next=normalizeStationLayout({...props.modelValue,tracks:props.modelValue.tracks.map(row=>row.id===t.id?{...row,approach:line.edge.id,sidingLinks}:row)},props.nodeType)
 emit('update:modelValue',next);armed.value=null;clearGuide()
}
function resetApproach(){if(!editedApproach.value||props.busy)return;emit('update:modelValue',normalizeStationLayout({...props.modelValue,approachLinks:(props.modelValue.approachLinks??[]).filter(l=>l.sectionId!==editedApproach.value)},props.nodeType));editedApproach.value='';armed.value=null}
watch(()=>props.modelValue.trackCount,()=>{armed.value=null;clearGuide()})
watch(armed,value=>{if(!value)clearGuide()})
const connectable=t=>t.role==='siding'||t.role!=='turnback'&&t.end!=='terminal'
</script>
<template>
 <section class="station-diagram" aria-label="역 주변 배선도">
  <div class="diagram-caption"><strong>{{node.name}} · {{modelValue.trackCount}}선</strong><span>선로 선택 · 연결 노드에서 직접 선 그리기</span></div>
  <div class="diagram-scroll">
   <svg text-rendering="geometricPrecision" ref="svgRef" @pointermove="moveWire" @pointerleave="clearGuide" @pointercancel="cancelWireGesture" @pointerup="cancelWireGesture" :viewBox="diagram.viewBox" class="diagram" :style="{minWidth:diagram.width+'px'}" role="group" :aria-label="node.name+' 주변 선로 및 연결 노드'">
    <defs><pattern id="station-grid-tile" width="10" height="10" patternUnits="userSpaceOnUse" x="0" y="0"><path d="M 10 0 L 0 0 0 10" class="tile-grid-line"/></pattern></defs>
    <rect :x="-diagram.extent" y="-142" :width="diagram.extent*2" height="284" fill="url(#station-grid-tile)" aria-hidden="true"/>
    <g aria-hidden="true">
     <path v-for="line in diagram.selectedLines" :key="'selected:'+line.id" class="selected-wire" :d="path(line.points)" />
     <path v-for="line in railRows" :key="'outer:'+line.id" :class="['rail-outer',line.kind]" :d="path(line.points)"/>
     <path v-for="line in railRows" :key="'inner:'+line.id" class="rail-inner" :d="path(line.points)"/>
     <path v-for="line in diagram.geometry.endStops" :key="line.id" class="end-stop" :d="path(line.points)"/>
     <path v-for="line in diagram.geometry.platforms" :key="line.id" :class="'platform-'+line.kind" :d="path(line.points)"/>
     <text v-for="name in diagram.names" :key="name.id" :x="name.point.y" :y="name.point.x+name.side*13" text-anchor="middle" class="neighbor-label">{{name.name}} 방면</text>
    </g>
    <g v-for="line in diagram.geometry.turnbacks" :key="line.id" role="button" tabindex="0" :aria-label="(line.direction==='up'?'상행':'하행')+' 회차선 설정'" class="turnback-target" @click="emit('select-turnback',line.direction)" @keydown.enter.prevent="emit('select-turnback',line.direction)" @keydown.space.prevent="emit('select-turnback',line.direction)">
     <path class="rail-outer siding" :d="path(line.points)"/><path class="rail-inner" :d="path(line.points)"/><path class="hit" :d="path(line.points)"/><circle v-if="line.points.length" class="turnback-node" :cx="line.points.at(-1).y" :cy="line.points.at(-1).x" r="3.6"/>
    </g>
    <g v-for="t in diagram.tracks" :key="t.id" class="station-lane" :class="{selected:selectedTrack===t.id}" role="button" tabindex="0" :aria-label="t.id+'번 역내 선로 설정'" :aria-pressed="selectedTrack===t.id" @click="chooseTrack(t.id)" @keydown.enter.prevent="chooseTrack(t.id)" @keydown.space.prevent="chooseTrack(t.id)">
     <line :x1="t.offset" :x2="t.offset" :y1="-STATION_HALF_LENGTH" :y2="STATION_HALF_LENGTH" :class="['rail-outer',t.role==='siding'?'siding':'mainline']"/>
     <line :x1="t.offset" :x2="t.offset" :y1="-STATION_HALF_LENGTH" :y2="STATION_HALF_LENGTH" class="rail-inner"/>
     <rect class="lane-hit" :x="t.offset-4" y="-17" width="8" height="34" rx="2"/><rect class="number-plate" :x="t.offset-3.8" y="-4.5" width="7.6" height="9" rx="1.2"/>
     <text :x="t.offset" y="2" text-anchor="middle" class="track-label">{{t.id}}</text>
    </g>
    <g class="station-tile" :transform="'translate('+(Math.min(...diagram.tracks.map(t=>t.offset),0)-17)+' 0)'" @click="emit('select-station')" @keydown.enter.prevent="emit('select-station')" @keydown.space.prevent="emit('select-station')" role="button" tabindex="0" aria-label="역 기본 배치">
     <rect x="-9" y="-11" width="18" height="22" rx="2" class="station-building"/><path d="M -7 -3 L 0 -8 L 7 -3 M -5 -3 V 5 H 5 V -3 M -1 5 V 0 H 1 V 5" class="station-roof"/><text class="station-tile-name" x="0" y="18" text-anchor="middle">{{node.name}}</text>
    </g>
    <path ref="guide" class="wire-guide" aria-hidden="true"/>
    <template v-for="t in diagram.tracks" :key="'nodes:'+t.id">
     <g v-if="connectable(t)" v-for="sign in [-1,1]" :key="sign" class="connection-node" :class="{armed:armed?.id===t.id&&armed?.side===sign,'siding-node':t.role==='siding'}" role="button" tabindex="0" :aria-label="t.id+'번 선로 '+(sign===-1?'상행':'하행')+' 연결 노드'" @pointerdown.stop="startWire($event,t.id,sign)" @click="arm(t.id,sign)" @keydown.enter.prevent="arm(t.id,sign)" @keydown.space.prevent="arm(t.id,sign)">
      <circle :cx="t.offset" :cy="sign*STATION_HALF_LENGTH" r="3.3"/>
     </g>
    </template>
    <g v-for="line in diagram.mainlines" :key="'end:'+line.id" class="connection-node external" :class="{ready:armed?.side===line.side}" role="button" tabindex="0" :aria-label="neighbor(line.edge)+' 방면 '+line.trackId+'번 본선 연결 노드'" @pointerup.stop="endWire($event,line)" @click="clickWire(line)" @keydown.enter.prevent="connect(line)" @keydown.space.prevent="connect(line)">
     <circle :cx="line.end.y" :cy="line.end.x" r="3.6"/><text :x="line.end.y" :y="line.end.x-line.side*7" text-anchor="middle" class="track-label">{{line.trackId}}</text>
    </g>
   </svg>
  </div>
  <div class="diagram-actions"><small>{{armed?armed.id+'번 연결 노드 선택됨 · 같은 방면 본선 노드까지 선을 이어 주세요. (같은 연결은 다시 누르면 해제)':'금색 고상홈 · 하늘색 저상홈 · 보라색 회차/유치선'}}</small><button v-if="armed" type="button" @click="armed=null">선택 취소</button><button v-if="editedApproach" type="button" :disabled="busy" @click="resetApproach">수정한 방면 자동 연결</button></div>
 </section>
</template>
<style scoped>
.station-diagram{display:grid;gap:7px;min-width:0}.diagram-caption,.diagram-actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.diagram-caption strong{color:#e8edf5}.diagram-caption span,.diagram-actions small{font:12px system-ui;color:#aab8ca}.diagram-scroll{overflow:auto;max-height:none;background:#101722;border:1px solid #344154;border-radius:8px}.diagram{display:block;width:100%;height:clamp(540px,72dvh,820px);max-width:none;overflow:visible}.diagram path,.diagram line{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.4}.diagram .mainline{stroke:#b5cadb}.diagram .rail-outer{stroke-width:3.4}.diagram .rail-inner{stroke:#101722;stroke-width:1.35}.diagram .tile-grid-line{stroke:#2c3c4c;stroke-width:.35;stroke-linecap:butt}.diagram .turnback-node{fill:#172131;stroke:#c2a5ef;stroke-width:1.1}.diagram .connection-node.siding-node circle{stroke:#c2a5ef}.diagram .station-building{fill:#25374b;stroke:#d8b97e;stroke-width:.8}.diagram .station-roof{stroke:#f3dfb6;stroke-width:1;stroke-linecap:square}.station-tile{cursor:pointer}.station-tile-name{font:700 6.8px system-ui;fill:#f8e8c7;stroke:none}.diagram .selected-wire{stroke:#e3c17c;stroke-width:5.4;pointer-events:none}.diagram .wire-guide{stroke:#ffe09f;stroke-width:1.5;stroke-dasharray:3 2;pointer-events:none}.diagram .connection-node{touch-action:none;user-select:none}.diagram .siding{stroke:#c2a5ef}.diagram .crossover{stroke:#aab8ca}.diagram .end-stop{stroke:#dfb5bc}.diagram .platform-high{stroke:#e7bf6a;stroke-width:3}.diagram .platform-low{stroke:#74bbec;stroke-width:3}.diagram .platform-present{stroke:#8796a8;stroke-width:3}.neighbor-label{font-family:system-ui,sans-serif;font-size:8px;font-weight:700;fill:#f5f8fc;stroke:none}.track-label{font-family:system-ui,sans-serif;font-size:6px;font-weight:700;fill:#fff1d8;stroke:none;pointer-events:none}.lane-hit{fill:transparent;stroke:transparent;cursor:pointer}.number-plate{fill:#172131;stroke:#526a80;stroke-width:.45;pointer-events:none}.station-lane.selected .lane-hit{fill:#e3c17c;fill-opacity:.12;stroke:#ffe09f;stroke-width:.5}.station-lane.selected .number-plate{fill:#80652c;stroke:#ffe09f}.station-lane,.connection-node,.turnback-target{cursor:pointer;outline:none}.connection-node circle{fill:#172131;stroke:#92c9e2;stroke-width:1}.connection-node.armed circle,.connection-node.ready circle{fill:#e3c17c;stroke:#fce6ad}.connection-node:focus-visible circle{stroke:#fff;stroke-width:2}.station-lane:focus-visible .lane-hit{stroke:#fff;stroke-width:1.2}.turnback-target .hit{stroke:transparent;stroke-width:9;pointer-events:stroke}.turnback-target:focus-visible .siding{stroke:#fff}.diagram-actions button{width:auto;min-width:0;min-height:30px;background:#253347;color:#e8edf5;border:1px solid #45546a;border-radius:5px;font:12px system-ui;padding:5px 8px}
</style>
