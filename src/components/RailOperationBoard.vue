<script setup>
import {computed,ref,watch,onMounted,onUnmounted} from 'vue'
import {layoutRailNetwork,TRACK_LABELS,NODE_TYPES,PLATFORM_TYPES,TRACK_PLATFORM_TYPES,isStationType,nodePlatformRows,isSidingType,sidingAccessRows,STATION_TRACK_ROLES,STATION_DIRECTIONS,stationTrackPlatforms,stationApproaches} from '../lib/rail-network.mjs'
import {createRailPreview,advanceRailPreview,railPreviewBlockKey} from '../lib/rail-preview.mjs'
const props=defineProps({routes:{type:Array,required:true},network:{type:Object,required:true}})
const layout=computed(()=>layoutRailNetwork(props.routes,props.network))
const selected=ref(null),selectedSection=ref(null)
watch(()=>props.network.stations,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=null})
const station=computed(()=>props.network.stations.find(n=>n.name===selected.value))
const platformRows=computed(()=>station.value&&isStationType(station.value.type)?nodePlatformRows(props.network,station.value.name,station.value.platformTracks??[]):[])
const sidingRows=computed(()=>station.value&&isSidingType(station.value.type)?sidingAccessRows(props.network,station.value.name,station.value.sidingConnections??[]).filter(r=>r.enabled):[])
const currentLayout=computed(()=>station.value?.stationLayout??null)
const approaches=computed(()=>station.value?stationApproaches(props.network,station.value.name):[])
function approachLabel(id){return approaches.value.find(a=>a.id===id)?.name??'접근 구간 미설정'}
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌측 '+TRACK_PLATFORM_TYPES[s.left]+' · 우측 '+TRACK_PLATFORM_TYPES[s.right]}
const section=computed(()=>props.network.sections.find(s=>s.id===selectedSection.value))
function selectStation(name){selected.value=name;selectedSection.value=null}
function chooseSection(id){selected.value=null;selectedSection.value=id}
function directionLabel(track,s){return track.direction==='both'?'양방향':track.direction==='forward'?s.a+' → '+s.b:s.b+' → '+s.a}
const stepX=142,stepY=100,padX=76,padY=44
const width=computed(()=>Math.max(320,(layout.value.width-1)*stepX+2*padX))
const height=computed(()=>Math.max(130,(layout.value.height-1)*stepY+2*padY+26))
function point(name){const p=layout.value.positions.get(name);return {x:padX+(p?.x??0)*stepX,y:padY+(p?.y??0)*stepY}}
function path(edge,offset){
 const a=point(edge.a),b=point(edge.b),mid=(a.x+b.x)/2+offset
 return 'M '+a.x+' '+(a.y+offset)+' H '+mid+' V '+(b.y+offset)+' H '+b.x
}
const offsets=n=>Array.from({length:n},(_,i)=>(i-(n-1)/2)*4)
let preview=createRailPreview(props.routes,props.network),last=0,timer
const frame=ref(0)
watch([()=>props.routes,()=>props.network],()=>{preview=createRailPreview(props.routes,props.network);frame.value++})
onMounted(()=>{last=performance.now();timer=setInterval(()=>{const now=performance.now();advanceRailPreview(preview,(now-last)/1000);last=now;frame.value++},80)})
onUnmounted(()=>clearInterval(timer))
const blocks=computed(()=>{frame.value;return new Set(preview.blocks.keys())})
const passingStations=computed(()=>props.network.stations.filter(n=>n.type==='station'&&n.stationLayout?.tracks?.some(t=>t.role==='loop')))
const edgeIndex=computed(()=>new Map(props.network.sections.map(e=>[e.id,e])))
const previewTrains=computed(()=>{
 frame.value
 return preview.trains.map(t=>{
  if(!t.leg){const p=point(t.station),side=t.direction==='forward'?-1:1;return {id:t.id,route:t.route,wait:t.wait,x:p.x+side*25,y:t.wait==='대피선 교행 대기'?(side===-1?p.y-13:p.y):p.y+side*13,angle:side===1?180:0}}
  const edge=edgeIndex.value.get(t.leg.sectionId)
  if(!edge)return null
  const a=point(edge.a),b=point(edge.b),offset=offsets(edge.trackCount)[t.leg.trackId-1]??0,mid=(a.x+b.x)/2+offset
  const points=[{x:a.x,y:a.y+offset},{x:mid,y:a.y+offset},{x:mid,y:b.y+offset},{x:b.x,y:b.y+offset}]
  if(t.leg.from!==edge.a)points.reverse()
  const lengths=points.slice(1).map((p,j)=>Math.hypot(p.x-points[j].x,p.y-points[j].y))
  let remaining=lengths.reduce((sum,n)=>sum+n,0)*t.progress
  for(let j=0;j<lengths.length;j++){
   const length=lengths[j];if(!length)continue
   if(remaining<=length||j===lengths.length-1){
    const from=points[j],to=points[j+1],q=Math.min(1,remaining/length)
    return {id:t.id,route:t.route,wait:'운행 중',x:from.x+(to.x-from.x)*q,y:from.y+(to.y-from.y)*q,angle:Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI}
   }
   remaining-=length
  }
  const end=points.at(-1);return {id:t.id,route:t.route,wait:'운행 중',x:end.x,y:end.y,angle:0}
 }).filter(Boolean)
})
const waitingCount=computed(()=>previewTrains.value.filter(t=>t.wait!=='운행 중').length)
function isBlockReserved(edge,index){return blocks.value.has(railPreviewBlockKey(edge.id,index+1))}

</script>
<template>
 <section class="rail-board" aria-label="철도 운영판">
  <div v-if="!routes.length" class="empty">노선 에디터에서 노선을 등록하면 이곳에 표시됩니다.</div>
  <template v-else>
   <div class="network-head"><strong>철도망</strong><span>{{routes.length}}개 공용구간 · {{network.stations.filter(n=>isStationType(n.type)).length}}개 역 · {{network.stations.filter(n=>n.type==='depot').length}}개 차고지 · {{network.stations.filter(n=>isSidingType(n.type)).length}}개 유치시설 · {{network.sections.length}}개 선로 구간</span></div>
   <div class="route-index" aria-label="공용구간 목록"><span v-for="r in routes" :key="r.id">{{r.name}}</span></div>
   <div class="preview-status" aria-label="시범 운행 현황"><span class="preview-dot"></span><strong>시범 운행</strong><span>시간표 미설정 · {{previewTrains.length}}편성 · 대기/정차 {{waitingCount}}</span></div>
   <div class="network-legend"><span>○ 운영역</span><span>⊗ 폐역</span><span>◇ 웨이포인트</span><span>□ 차고지</span><span>▤ 유치선</span><span>⇄ 회차유치선</span><span>금색: 공용구간</span><span>청록: 시범 폐색 예약</span></div>
   <div class="network-scroll" aria-label="공용 철도망">
    <div class="network-plane" :style="{width:width+'px',height:height+'px'}">
     <svg class="track-map" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="{width:width+'px',height:height+'px'}" aria-label="철도 선로">
      <g v-for="edge in network.sections" :key="edge.id" role="button" tabindex="0" :aria-label="edge.a+' ↔ '+edge.b+' 선로 정보'" @click="chooseSection(edge.id)" @keydown.enter.prevent="chooseSection(edge.id)" @keydown.space.prevent="chooseSection(edge.id)">
       <title>{{edge.a}} ↔ {{edge.b}} · {{TRACK_LABELS[edge.trackCount]}} · {{edge.routes.join(', ')}}</title>
       <path class="hit-track" :d="path(edge,0)" />
       <path v-for="(offset,index) in offsets(edge.trackCount)" :key="offset" :d="path(edge,offset)" :class="{'shared':edge.routes.length>1,active:selectedSection===edge.id,reserved:isBlockReserved(edge,index)}" />
      </g>
      <path v-for="n in passingStations" :key="'loop:'+n.name" class="passing-loop" :d="'M '+(point(n.name).x-40)+' '+point(n.name).y+' L '+(point(n.name).x-30)+' '+(point(n.name).y-13)+' H '+(point(n.name).x+30)+' L '+(point(n.name).x+40)+' '+point(n.name).y" />
      <g v-for="t in previewTrains" :key="t.id" class="preview-train" :class="{waiting:t.wait!=='운행 중'}" :transform="'translate('+t.x+' '+t.y+') rotate('+t.angle+')'" :aria-label="t.route+' 시범 열차 · '+t.wait">
       <title>{{t.route}} · {{t.wait}}</title><rect x="-9" y="-4" width="16" height="8" rx="3"/><polygon points="7,-4 12,0 7,4"/>
      </g>
     </svg>
     <button v-for="n in network.stations" :key="n.name" type="button" class="station" :class="{transfer:n.routes.length>1,chosen:selected===n.name,closed:n.type==='closed',junction:n.type==='junction',depot:n.type==='depot',siding:n.type==='siding',turnback:n.type==='turnback'}" :style="{left:point(n.name).x+'px',top:point(n.name).y+'px'}" :aria-pressed="selected===n.name" @click="selectStation(n.name)"><span class="station-node" aria-hidden="true"></span><span>{{n.name}}<small v-if="isSidingType(n.type)" class="siding-count">{{n.sidingCount}}선</small></span></button>
    </div>
   </div>
   <div v-if="station" class="station-info"><strong>{{station.name}}</strong><span>{{NODE_TYPES[station.type]}}<template v-if="isStationType(station.type)"> · {{PLATFORM_TYPES[station.platform]}} · 승강장 {{station.platformCount===null?'수 미설정':station.platformCount+'개'}}</template><template v-if="isSidingType(station.type)"> · 유치선 {{station.sidingCount}}개</template></span><span>이용 공용구간: {{station.routes.join(' · ')}}</span><div v-if="isSidingType(station.type)" class="platform-summary"><span v-if="!sidingRows.length">입·출고 방향 미설정</span><div v-for="row in sidingRows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="track-detail"><strong>{{row.direction==='toward'?'진입':'출고'}} · {{row.trackId}}번 선로</strong><span>{{row.label}}</span></div></div><div v-if="currentLayout" class="station-layout-summary">
      <strong>역 내부 {{currentLayout.trackCount}}선 · 상행 기준 좌측부터</strong>
      <div v-for="t in currentLayout.tracks" :key="t.id" class="station-track-view">
       <span class="platform-side">{{TRACK_PLATFORM_TYPES[t.left]}}</span><strong class="track-view">{{t.id}}번 · {{STATION_TRACK_ROLES[t.role]}} · {{STATION_DIRECTIONS[t.direction]}}</strong><span class="platform-side">{{TRACK_PLATFORM_TYPES[t.right]}}</span>
       <small v-if="t.direction==='up'||t.direction==='both'">상행 {{sideText(t,'up')}}</small><small v-if="t.direction==='down'||t.direction==='both'">하행 {{sideText(t,'down')}}</small>
      </div>
      <div class="turnback-view" v-for="direction in ['up','down']" :key="direction">
       <strong>{{STATION_DIRECTIONS[direction]}} 방향 역 앞 회차선</strong><span>{{currentLayout.turnbacks[direction].count?currentLayout.turnbacks[direction].count+'선':'없음'}}</span>
       <span v-if="currentLayout.turnbacks[direction].count">{{approachLabel(currentLayout.turnbacks[direction].approach)}} · 연결 {{currentLayout.turnbacks[direction].trackIds.length?currentLayout.turnbacks[direction].trackIds.join(', ')+'번':'미설정'}}</span>
      </div>
     </div><div v-if="!currentLayout && platformRows.length" class="platform-summary"><div v-for="row in platformRows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="track-detail"><strong>{{row.trackId}}번 선로</strong><span>{{row.label}}</span><span>좌측 {{TRACK_PLATFORM_TYPES[row.left]}} · 우측 {{TRACK_PLATFORM_TYPES[row.right]}}</span></div></div></div>
   <div v-if="section" class="station-info section-detail"><strong>{{section.a}} ↔ {{section.b}}</strong><span>{{TRACK_LABELS[section.trackCount]}} · {{section.routes.join(' · ')}}</span><div class="track-detail" v-for="track in section.tracks" :key="track.id"><strong>{{track.id}}번 선로</strong><span>{{directionLabel(track,section)}}</span><span>{{track.speed===null?'속도 미설정':track.speed+' km/h'}}</span><span>{{track.types.join(' · ')||'이용 열차 없음'}}</span></div></div>
  </template>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.empty{font-size:12px;color:#aab8ca;padding:14px 0}.network-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.network-head strong{font-size:16px;color:#f2e3c2}.network-head span{font-size:12px;color:#aab8ca}.route-index{display:flex;gap:6px;flex-wrap:wrap}.route-index span{background:#253347;border:1px solid #45546a;border-radius:5px;padding:4px 7px;color:#b9c7d8;font-size:12px}
.network-scroll{overflow:auto;scrollbar-width:none;min-width:0;max-height:70dvh;border:1px solid #344154;background:#172131;border-radius:10px}.network-scroll::-webkit-scrollbar{display:none}.network-plane{position:relative;min-width:100%}
.track-map{position:absolute;inset:0;max-width:none;overflow:visible;pointer-events:none;stroke:none}.track-map path{fill:none;stroke:#7c9db9;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}.track-map path.shared{stroke:#d8b97e}.track-map path.active{stroke:#f6ead2}.track-map g{pointer-events:all;cursor:pointer}.track-map .hit-track{stroke:transparent;stroke-width:24;pointer-events:stroke}.network-legend{display:flex;gap:12px;flex-wrap:wrap;color:#aab8ca;font-size:11px}
.station{position:absolute;transform:translate(-50%,-9px);appearance:none;display:grid;justify-items:center;gap:7px;padding:0 3px;margin:0;min-height:0;min-width:0;width:137px;max-width:137px;background:transparent;border:0;color:#e8edf5;font:600 12px/1.35 system-ui;white-space:normal;overflow-wrap:anywhere;z-index:1;box-shadow:none;pointer-events:none}.station>span{pointer-events:auto}.station:active{transform:translate(-50%,-9px)}.station-node{width:18px;height:18px;border:3px solid #83a6c3;border-radius:50%;background:#172131}.station.transfer .station-node{border-color:#d8b97e}.station.closed .station-node{border-color:#8590a0;position:relative}.station.closed .station-node::after{content:'×';position:absolute;inset:-3px;text-align:center;color:#8590a0;font-size:15px;line-height:18px}.station.closed{color:#9aa6b4}.station.junction .station-node{border-radius:2px;transform:rotate(45deg);border-color:#d8b97e}.station.chosen .station-node{background:#d8b97e;box-shadow:0 0 0 3px #d8b97e44}.station-info{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid #344154;border-radius:8px;background:#172131}.station-info strong{color:#f2e3c2}.station-info span{font-size:12px;color:#aab8ca}.section-detail{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}.track-detail{display:flex;gap:8px 16px;flex-wrap:wrap;border-top:1px solid #344154;padding:8px 0 2px;align-items:center}.track-detail strong{font-size:12px}
.station.depot .station-node{border-radius:2px;border-color:#8fcbb6}.station.depot{color:#8fcbb6}.platform-summary{flex:1 0 100%;min-width:0;display:grid;gap:3px}
.station.siding .station-node,.station.turnback .station-node{border-radius:2px;border-color:#b8a4e1;position:relative}.station.siding .station-node::after,.station.turnback .station-node::after{position:absolute;inset:-2px;text-align:center;font-size:13px;line-height:16px;color:#b8a4e1;content:'≡'}.station.turnback .station-node::after{content:'↔'}.station.siding,.station.turnback{color:#d3c5f3}.siding-count{display:block;font:500 11px/1.3 system-ui;color:#b8a4e1;margin:1px 0 0}
.station-layout-summary{display:grid;gap:6px;flex:1 0 100%;min-width:0}.station-layout-summary>strong{font-size:13px;margin:3px 0}.station-track-view{display:grid;grid-template-columns:minmax(76px,1fr) minmax(100px,1.5fr) minmax(76px,1fr);align-items:center;gap:5px;padding:5px 0}.station-track-view .platform-side{background:#253347;border-radius:4px;padding:6px 4px;text-align:center;overflow-wrap:anywhere}.station-track-view .track-view{border-top:2px solid #7c9db9;border-bottom:2px solid #7c9db9;padding:5px 2px;text-align:center;font-size:12px}.station-track-view small{grid-column:1/-1;color:#aab8ca;font:11px/1.4 system-ui;margin:0;letter-spacing:normal}.turnback-view{display:flex;align-items:center;flex-wrap:wrap;gap:8px;border-top:1px solid #344154;padding:8px 0}.turnback-view strong{font-size:12px;color:#d3c5f3}
.preview-status{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font:12px system-ui;color:#aab8ca}.preview-status strong{color:#8fe1c8;font-size:12px}.preview-dot{width:8px;height:8px;border-radius:50%;background:#8fe1c8;box-shadow:0 0 5px #8fe1c877}.track-map path.reserved{stroke:#59d3bc;stroke-width:2.2}.track-map .preview-train{pointer-events:none;cursor:default;fill:#90ead0;stroke:#17352e;stroke-width:.8}.track-map .preview-train.waiting{fill:#f0bb71;stroke:#503a1a}.preview-train polygon{fill:inherit}
.track-map path.passing-loop{stroke:#d8b97e;stroke-width:1.6;pointer-events:none}
</style>
