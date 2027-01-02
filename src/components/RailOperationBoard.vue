<script setup>
import {computed,ref,watch,onMounted,onBeforeUnmount,onUnmounted,nextTick} from 'vue'
import {layoutRailNetwork,TRACK_LABELS,NODE_TYPES,PLATFORM_TYPES,TRACK_PLATFORM_TYPES,isStationType,nodePlatformRows,isSidingType,sidingAccessRows,STATION_TRACK_ROLES,STATION_DIRECTIONS,stationTrackPlatforms,stationApproaches} from '../lib/rail-network.mjs'
import {createRailPreview,advanceRailPreview,railPreviewBlockKey,previewTrainKind,railPreviewSignature,captureRailPreview,restoreRailPreview} from '../lib/rail-preview.mjs'
import {railTrackPoints,railLegPoints,railPointOnPath,railStationProfiles,railStationDecorations,railPointsPath,railPreviewPosition,verticalRailPoint,verticalRailMarker} from '../lib/rail-preview-geometry.mjs'
import {resolveRailTimetable,activeRailTimetables,railTimetableConflicts,formatRailTime} from '../lib/rail-timetable.mjs'
import {railPreviewLegend} from '../lib/rail-trains.mjs'
import RailPreviewGlyph from './RailPreviewGlyph.vue'
const props=defineProps({routes:{type:Array,required:true},network:{type:Object,required:true},trainModels:{type:Array,default:()=>[]},previewSettings:{type:Object,default:()=>({enabled:true,density:'normal'})},timetables:{type:Array,default:()=>[]},standardClock:{type:Function,default:()=>Date.now()}})
const layout=computed(()=>layoutRailNetwork(props.routes,props.network))
const VIEW_KEY='playboard-rail-preview-view-v1'
function loadView(){
 try{
  const saved=JSON.parse(sessionStorage.getItem(VIEW_KEY)||'null')
  if(saved&&typeof saved==='object')return saved
 }catch{}
 // The first update from a version without checkpoints can still retain the
 // visibly selected station/section and scroll without touching route saves.
 const live=document.querySelector('#app .rail-board')
 const node=live?.querySelector('.station[aria-pressed="true"]')
 const section=Array.from(live?.querySelectorAll('.track-map g')??[]).find(g=>g.querySelector('path.active'))
 const scroll=live?.querySelector('.network-scroll')
 return {selected:node?.dataset.stationName??node?.querySelector('span:not(.station-node)')?.firstChild?.textContent??null,
  selectedSection:props.network.sections.find(s=>s.a+' ↔ '+s.b+' 선로 정보'===section?.getAttribute('aria-label'))?.id??null,
  top:scroll?.scrollTop??0,left:scroll?.scrollLeft??0}
}
const savedView=loadView(),networkScroll=ref(null)
const selected=ref(props.network.stations.some(n=>n.name===savedView.selected)?savedView.selected:null)
const selectedSection=ref(props.network.sections.some(s=>s.id===savedView.selectedSection)?savedView.selectedSection:null)
watch(()=>props.network.stations,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=null})
watch(()=>props.network.sections,sections=>{if(!sections.some(s=>s.id===selectedSection.value))selectedSection.value=null})
const station=computed(()=>props.network.stations.find(n=>n.name===selected.value))
const platformRows=computed(()=>station.value&&isStationType(station.value.type)?nodePlatformRows(props.network,station.value.name,station.value.platformTracks??[]):[])
const sidingRows=computed(()=>station.value&&isSidingType(station.value.type)?sidingAccessRows(props.network,station.value.name,station.value.sidingConnections??[]).filter(r=>r.enabled):[])
const currentLayout=computed(()=>station.value?.stationLayout??null)
const approaches=computed(()=>station.value?stationApproaches(props.network,station.value.name):[])
function turnbackPositionLabel(position){if(position==='left')return '본선 좌측';if(position==='right')return '본선 우측';const i=Number(position.split(':')[1]);return Number.isInteger(i)?i+'·'+(i+1)+'번 사이':'기본 바깥쪽'}
function approachLabel(id){return approaches.value.find(a=>a.id===id)?.name??'접근 구간 미설정'}
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌측 '+TRACK_PLATFORM_TYPES[s.left]+' · 우측 '+TRACK_PLATFORM_TYPES[s.right]}
const section=computed(()=>props.network.sections.find(s=>s.id===selectedSection.value))
function selectStation(name){selected.value=name;selectedSection.value=null;saveView()}
function chooseSection(id){selected.value=null;selectedSection.value=id;saveView()}
function directionLabel(track,s){return track.direction==='both'?'양방향':track.direction==='forward'?s.a+' → '+s.b:s.b+' → '+s.a}
const profiles=computed(()=>railStationProfiles(props.network))
const maxExtent=computed(()=>Math.max(0,...[...profiles.value.values()].map(p=>p.extent+Math.max(0,...Object.values(p.turnbacks).map(t=>t.count?10+(Math.min(t.count,8)-1)*3.5:0)))))
const stepX=112,padX=51
const stepY=computed(()=>Math.max(180,2*maxExtent.value+155))
const padY=computed(()=>Math.max(42,maxExtent.value+14))
const width=computed(()=>Math.max(320,(layout.value.height-1)*stepY.value+padY.value+maxExtent.value+166))
const height=computed(()=>Math.max(160,(layout.value.width-1)*stepX+2*padX))
const mapSize=computed(()=>({width:width.value+'px',height:height.value+'px'}))
function point(name){const p=layout.value.positions.get(name);return {x:padX+(p?.x??0)*stepX,y:padY.value+(p?.y??0)*stepY.value}}
function boardPoint(name){return verticalRailPoint(point(name))}
function path(edge,offset){return railPointsPath(railTrackPoints(edge,offset,point,profiles.value).map(verticalRailPoint))}
const stationDecorations=computed(()=>railStationDecorations(props.network,profiles.value,point))
function localPath(points){return railPointsPath(points.map(verticalRailPoint))}
function labelOffset(name){return Math.max(25,(profiles.value.get(name)?.extent??0)+19)+'px'}
const offsets=n=>Array.from({length:n},(_,i)=>(i-(n-1)/2)*4)
let preview=restoreRailPreview(props.routes,props.network,savedView.preview,props.trainModels,props.previewSettings),last=0,timer,lastSaved=0
const frame=ref(0)
function saveView(){
 try{
  const scroll=networkScroll.value
  sessionStorage.setItem(VIEW_KEY,JSON.stringify({selected:selected.value,selectedSection:selectedSection.value,top:scroll?.scrollTop??0,left:scroll?.scrollLeft??0,preview:captureRailPreview(preview)}))
 }catch{}
}
watch([()=>props.routes,()=>props.network,()=>props.trainModels,()=>props.previewSettings],()=>{
 if(preview.signature!==railPreviewSignature(props.routes,props.network,props.trainModels,props.previewSettings)){preview=createRailPreview(props.routes,props.network,undefined,props.trainModels,props.previewSettings);frame.value++;saveView()}
})
onMounted(()=>{
 nextTick(()=>requestAnimationFrame(()=>{const scroll=networkScroll.value;if(scroll){scroll.scrollTop=Number(savedView.top)||0;scroll.scrollLeft=Number(savedView.left)||0}}))
 window.addEventListener('playboard:before-update',saveView);window.addEventListener('pagehide',saveView)
 last=performance.now();lastSaved=last
 timer=setInterval(()=>{const now=performance.now();advanceRailPreview(preview,(now-last)/1000);last=now;frame.value++;if(now-lastSaved>=1000){lastSaved=now;saveView()}},80)
})
onBeforeUnmount(saveView)
onUnmounted(()=>{clearInterval(timer);window.removeEventListener('playboard:before-update',saveView);window.removeEventListener('pagehide',saveView)})
const timetableMode=computed(()=>props.timetables.some(t=>t.enabled))
const timetablePlans=computed(()=>{
 const accepted=[],warnings=[]
 for(const row of props.timetables.filter(t=>t.enabled)){const plan=resolveRailTimetable(row,props.network,props.trainModels),error=plan.error??railTimetableConflicts(plan,accepted);if(error)warnings.push({route:row.name,reason:error});else accepted.push(plan)}
 return {accepted,warnings}
})
const scheduled=computed(()=>{frame.value;return timetableMode.value?activeRailTimetables(timetablePlans.value.accepted,props.standardClock()):[]})
const blocks=computed(()=>{frame.value;return timetableMode.value?new Set(scheduled.value.map(t=>t.block).filter(Boolean)):new Set(preview.blocks.keys())})
const edgeIndex=computed(()=>new Map(props.network.sections.map(e=>[e.id,e])))
const previewTrains=computed(()=>{
 frame.value
 if(timetableMode.value)return scheduled.value.map(t=>{
  const edge=edgeIndex.value.get(t.leg.sectionId);if(!edge)return null
  const overrides=t.leg.yard?new Map([[t.leg.yard,t.leg.yardTrack]]):null
  let position=railPointOnPath(railLegPoints(edge,t.leg,point,null,profiles.value,overrides),t.progress)
  if(t.turn==='up'||t.turn==='down'){
   const yard=stationDecorations.value.turnbacks.find(x=>x.id===t.leg.to+':'+t.turn+':'+(Math.min(t.turnTrack,8)-1))
   if(yard){const outward=[position,...(yard.through?yard.points.slice(0,-1):yard.points)],path=[...outward,...outward.slice(0,-1).reverse()];position=railPointOnPath(path,t.dwellProgress)}
  }
  return position?{...t,kindLabel:previewTrainKind(t.kind).label,...verticalRailMarker(position)}:null
 }).filter(Boolean)
 return preview.trains.filter(t=>t.wait!=='재출발 대기'&&!(preview.nodes.get(t.station)?.type==='junction'&&!t.leg&&t.wait==='출발 대기')).map(t=>{
  const position=railPreviewPosition(t,edgeIndex.value,point,profiles.value)
  return position?{id:t.id,route:t.route,kind:t.kind,kindLabel:previewTrainKind(t.kind).label,modelName:t.model?.modelName??previewTrainKind(t.kind).label,cars:t.model?.cars,maxSpeed:t.model?.maxSpeed,wait:t.leg||t.wait==='진행 대기'?'운행 중':t.wait,...verticalRailMarker(position)}:null
 }).filter(Boolean)
})
const directionWarnings=computed(()=>{frame.value;return timetableMode.value?timetablePlans.value.warnings:preview.warnings})
const legendModels=computed(()=>timetableMode.value?Array.from(new Map(timetablePlans.value.accepted.map(p=>[p.model.id,{id:p.model.kind,modelId:p.model.id,modelName:p.model.name}])).values()):railPreviewLegend(props.trainModels,props.previewSettings))
const waitingCount=computed(()=>previewTrains.value.filter(t=>t.wait!=='운행 중').length)
const directionCounts=computed(()=>{frame.value;if(timetableMode.value)return {forward:scheduled.value.filter(t=>t.wait==='운행 중'&&t.direction==='forward').length,reverse:scheduled.value.filter(t=>t.wait==='운행 중'&&t.direction==='reverse').length};return {forward:preview.trains.filter(t=>t.leg&&t.direction==='forward').length,reverse:preview.trains.filter(t=>t.leg&&t.direction==='reverse').length}})
function isBlockReserved(edge,index){return blocks.value.has(railPreviewBlockKey(edge.id,index+1))}

</script>
<template>
 <section class="rail-board" aria-label="철도 운영판">
  <div v-if="!routes.length" class="empty">노선 에디터에서 노선을 등록하면 이곳에 표시됩니다.</div>
  <template v-else>
   <div class="network-head"><strong>철도망</strong><span>{{routes.length}}개 공용구간 · {{network.stations.filter(n=>isStationType(n.type)).length}}개 역 · {{network.stations.filter(n=>n.type==='depot').length}}개 차고지 · {{network.stations.filter(n=>isSidingType(n.type)).length}}개 유치시설 · {{network.sections.length}}개 선로 구간</span></div>
   <div class="route-index" aria-label="공용구간 목록"><span v-for="r in routes" :key="r.id">{{r.name}}</span></div>
   <div class="preview-status" aria-label="시범 운행 현황"><span class="preview-dot"></span><strong>{{timetableMode?'시간표 운행':previewSettings.enabled?'시범 운행':'시범 운행 중지'}}</strong><span>{{timetableMode?'표준시간 기준':'시간표 미설정'}} · {{previewTrains.length}}편성 · 대기/정차 {{waitingCount}}</span><span>↓ 순방향 {{directionCounts.forward}} · ↑ 역방향 {{directionCounts.reverse}}</span></div>
   <div v-if="directionWarnings.length" class="direction-warnings" aria-label="운행 방향 제한"><div v-for="(w,i) in directionWarnings" :key="w.route+w.direction+i"><strong>{{w.route}} · {{w.reason??((w.direction==='forward'?'순방향':'역방향')+' '+(w.partials?'부분 운행':'운행 불가'))}}</strong><span v-if="!w.reason">{{w.blocked.length?w.blocked.join(' · '):'전 구간 공통 허용 열차 종류 없음'}}</span></div><small>노선 설정의 선로별 통행 방향과 허용 열차를 확인하세요.</small></div>
   <div class="train-kind-legend" aria-label="열차 도식 종류"><span v-for="kind in legendModels" :key="kind.modelId??kind.id"><svg width="36" height="16" viewBox="-18 -8 36 16" :style="{width:'36px',height:'16px'}" aria-hidden="true"><RailPreviewGlyph :kind="kind.id" /></svg>{{kind.modelName}}</span><span v-if="!legendModels.length">{{timetableMode?'유효한 시간표 없음':previewSettings.enabled?'등장 허용 열차 없음':'시범 운행 중지'}}</span></div>
   <div class="network-legend"><span>○ 운영역</span><span>⊗ 폐역</span><span>◇ 웨이포인트</span><span>▱ 대피신호장</span><span>□ 차고지</span><span>▤ 유치선</span><span>⇄ 회차유치선</span><span>금색: 공용구간</span><span>청록: 시범 폐색 예약</span><span>보라색: 대피·유치·회차선</span><span>황색/하늘색: 고상/저상홈 · 회색: 승강장</span></div>
   <div ref="networkScroll" class="network-scroll" data-pb-scroll="rail-network" aria-label="공용 철도망">
    <div class="network-plane" :style="mapSize">
     <svg class="track-map" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="mapSize" aria-label="철도 선로">
      <g class="station-geometry" aria-hidden="true">
       <path v-for="item in stationDecorations.fans" :key="item.id" :class="'station-role-'+item.role" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.tracks" :key="item.id" :class="'station-role-'+item.role" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.turnbacks" :key="item.id" class="station-turnback-line" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.endStops" :key="item.id" class="station-end-stop" :d="localPath(item.points)" />
      </g>
      <g v-for="edge in network.sections" :key="edge.id" role="button" tabindex="0" :aria-label="edge.a+' ↔ '+edge.b+' 선로 정보'" @click="chooseSection(edge.id)" @keydown.enter.prevent="chooseSection(edge.id)" @keydown.space.prevent="chooseSection(edge.id)">
       <title>{{edge.a}} ↔ {{edge.b}} · {{TRACK_LABELS[edge.trackCount]}} · {{edge.routes.join(', ')}}</title>
       <path class="hit-track" :d="path(edge,0)" />
       <path v-for="(offset,index) in offsets(edge.trackCount)" :key="offset" :d="path(edge,offset)" :class="{'shared':edge.routes.length>1,active:selectedSection===edge.id,reserved:isBlockReserved(edge,index)}" />
      </g>
      <g class="station-geometry" aria-hidden="true"><path v-for="item in stationDecorations.platforms" :key="item.id" :class="'station-platform-'+item.kind" :d="localPath(item.points)" /></g>
     </svg>
     <svg class="train-overlay" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="mapSize" aria-label="시범 열차">
      <g v-for="t in previewTrains" :key="t.id" class="preview-train" :class="{waiting:t.wait!=='운행 중'}" :transform="'translate('+t.x+' '+t.y+') rotate('+t.angle+')'" :aria-label="t.route+' · '+t.modelName+' · '+t.wait">
       <title>{{t.route}} · {{t.modelName}} · {{t.kindLabel}}{{t.maxSpeed?' · '+t.maxSpeed+'km/h':''}} · {{t.wait}}</title><RailPreviewGlyph :kind="t.kind" :waiting="t.wait!=='운행 중'" />
      </g>
     </svg>
     <button v-for="n in network.stations" :key="n.name" type="button" class="station" :class="{transfer:n.routes.length>1,'has-layout':profiles.has(n.name),chosen:selected===n.name,closed:n.type==='closed',junction:n.type==='junction',passing:n.type==='passing',depot:n.type==='depot',siding:n.type==='siding',turnback:n.type==='turnback'}" :style="{left:boardPoint(n.name).x+'px',top:boardPoint(n.name).y+'px','--station-label-offset':labelOffset(n.name)}" :data-station-name="n.name" :aria-pressed="selected===n.name" @click="selectStation(n.name)"><span class="station-node" aria-hidden="true"></span><span>{{n.name}}<small v-if="isSidingType(n.type)" class="siding-count">{{n.sidingCount}}선</small></span></button>
    </div>
   </div>
   <div v-if="station" class="station-info"><strong>{{station.name}}</strong><span>{{NODE_TYPES[station.type]}}<template v-if="isStationType(station.type)"> · {{PLATFORM_TYPES[station.platform]}}</template><template v-if="isSidingType(station.type)"> · 유치선 {{station.sidingCount}}개</template></span><span>이용 공용구간: {{station.routes.join(' · ')}}</span><div v-if="isSidingType(station.type)" class="platform-summary"><span v-if="!sidingRows.length">입·출고 방향 미설정</span><div v-for="row in sidingRows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="track-detail"><strong>{{row.direction==='toward'?'진입':'출고'}} · {{row.trackId}}번 선로</strong><span>{{row.label}}</span></div></div><div v-if="currentLayout" class="station-layout-summary">
      <strong>{{station.type==='turnback'?'회차유치선':station.type==='passing'?'대피신호장':'역 내부'}} {{currentLayout.trackCount}}선 · 상행 기준 좌측부터</strong>
      <div v-for="t in currentLayout.tracks" :key="t.id" class="station-track-view">
       <template v-if="station.type==='turnback'"><strong class="track-view">{{t.id}}번 · {{STATION_TRACK_ROLES[t.role]}} · {{STATION_DIRECTIONS[t.direction]}}</strong><span class="platform-side">{{t.end==='terminal'?'종단선':'계속 연결'}}</span><span v-if="t.end==='terminal'">{{approachLabel(t.approach)}}</span></template>
       <template v-else-if="t.role==='passing'"><strong class="track-view">{{t.id}}번 · 통과선 · {{STATION_DIRECTIONS[t.direction]}}</strong><span class="platform-side">승강장 {{t.hasPlatform?'있음':'없음'}}<template v-if="t.hasPlatform"> · {{STATION_DIRECTIONS[t.platformDirection]}}</template></span></template>
       <template v-else><span class="platform-side">{{TRACK_PLATFORM_TYPES[t.left]}}</span><strong class="track-view">{{t.id}}번 · {{STATION_TRACK_ROLES[t.role]}} · {{STATION_DIRECTIONS[t.direction]}}</strong><span class="platform-side">{{TRACK_PLATFORM_TYPES[t.right]}}</span></template>
       <small v-if="station.type!=='turnback'&&t.role!=='passing'&&(t.direction==='up'||t.direction==='both')">상행 {{sideText(t,'up')}}</small><small v-if="station.type!=='turnback'&&t.role!=='passing'&&(t.direction==='down'||t.direction==='both')">하행 {{sideText(t,'down')}}</small>
      </div>
      <div class="turnback-view" v-for="direction in (['passing','turnback'].includes(station.type)?[]:['up','down'])" :key="direction">
       <strong>{{STATION_DIRECTIONS[direction]}} 방향 역 앞 회차선</strong><span>{{currentLayout.turnbacks[direction].count?currentLayout.turnbacks[direction].count+'선':'없음'}}</span>
       <span v-if="currentLayout.turnbacks[direction].count">{{approachLabel(currentLayout.turnbacks[direction].approach)}} · 연결 {{currentLayout.turnbacks[direction].trackIds.length?currentLayout.turnbacks[direction].trackIds.join(', ')+'번':'미설정'}}<template v-if="currentLayout.turnbacks[direction].positions?.length"> · {{currentLayout.turnbacks[direction].positions.map((p,i)=>(i+1)+'번 '+turnbackPositionLabel(p.position)+' ('+(p.end==='through'?'본선 연결':'종단')+')').join(' · ')}}</template></span>
      </div>
     </div><div v-if="!currentLayout && platformRows.length" class="platform-summary"><div v-for="row in platformRows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="track-detail"><strong>{{row.trackId}}번 선로</strong><span>{{row.label}}</span><span>좌측 {{TRACK_PLATFORM_TYPES[row.left]}} · 우측 {{TRACK_PLATFORM_TYPES[row.right]}}</span></div></div></div>
   <div v-if="section" class="station-info section-detail"><strong>{{section.a}} ↔ {{section.b}}</strong><span>{{TRACK_LABELS[section.trackCount]}} · {{section.routes.join(' · ')}}</span><div class="track-detail" v-for="track in section.tracks" :key="track.id"><strong>{{track.id}}번 선로</strong><span>{{directionLabel(track,section)}}</span><span>{{track.speed===null?'속도 미설정':track.speed+' km/h'}}</span><span>{{track.types.join(' · ')||'이용 열차 없음'}}</span></div></div>
  </template>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.empty{font-size:12px;color:#aab8ca;padding:14px 0}.network-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.network-head strong{font-size:16px;color:#f2e3c2}.network-head span{font-size:12px;color:#aab8ca}.route-index{display:flex;gap:6px;flex-wrap:wrap}.route-index span{background:#253347;border:1px solid #45546a;border-radius:5px;padding:4px 7px;color:#b9c7d8;font-size:12px}
.network-scroll{overflow:auto;scrollbar-width:none;min-width:0;max-height:70dvh;border:1px solid #344154;background:#172131;border-radius:10px}.network-scroll::-webkit-scrollbar{display:none}.network-plane{position:relative;min-width:100%}
.track-map{position:absolute;inset:0;max-width:none;overflow:visible;pointer-events:none;stroke:none}.track-map path{fill:none;stroke:#7c9db9;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round}.track-map path.shared{stroke:#d8b97e}.track-map path.active{stroke:#f6ead2}.track-map g{pointer-events:all;cursor:pointer}.track-map .hit-track{stroke:transparent;stroke-width:24;pointer-events:stroke}.network-legend{display:flex;gap:7px 12px;flex-wrap:wrap;color:#aab8ca;font-size:13px;line-height:1.45}
.station{position:absolute;transform:translate(-9px,-9px);appearance:none;display:block;padding:0;margin:0;width:18px;height:18px;min-height:0;min-width:0;max-width:18px;background:transparent;border:0;color:#e8edf5;font:600 12px/1.35 system-ui;white-space:normal;overflow-wrap:anywhere;z-index:1;box-shadow:none;pointer-events:auto}.station>span{pointer-events:auto}.station>span:not(.station-node){position:absolute;left:var(--station-label-offset,25px);top:0;display:block;width:max-content;max-width:136px;padding:0 3px;background:#172131;text-align:left;border-radius:3px}.station:active{transform:translate(-9px,-9px)}.station-node{display:block;box-sizing:border-box;width:18px;height:18px;border:3px solid #83a6c3;border-radius:50%;background:#172131}.station.transfer .station-node{border-color:#d8b97e}.station.closed .station-node{border-color:#8590a0;position:relative}.station.closed .station-node::after{content:'×';position:absolute;inset:-3px;text-align:center;color:#8590a0;font-size:15px;line-height:18px}.station.closed{color:#9aa6b4}.station.junction .station-node{border-radius:2px;transform:rotate(45deg);border-color:#d8b97e}.station.chosen .station-node{background:#d8b97e;box-shadow:0 0 0 3px #d8b97e44}.station-info{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid #344154;border-radius:8px;background:#172131}.station-info strong{color:#f2e3c2}.station-info span{font-size:12px;color:#aab8ca}.section-detail{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}.track-detail{display:flex;gap:8px 16px;flex-wrap:wrap;border-top:1px solid #344154;padding:8px 0 2px;align-items:center}.track-detail strong{font-size:12px}
.station.depot .station-node{border-radius:2px;border-color:#8fcbb6}.station.depot{color:#8fcbb6}.platform-summary{flex:1 0 100%;min-width:0;display:grid;gap:3px}
.station.siding .station-node,.station.turnback .station-node{border-radius:2px;border-color:#b8a4e1;position:relative}.station.siding .station-node::after,.station.turnback .station-node::after{position:absolute;inset:-2px;text-align:center;font-size:13px;line-height:16px;color:#b8a4e1;content:'≡'}.station.turnback .station-node::after{content:'↔'}.station.siding,.station.turnback{color:#d3c5f3}.siding-count{display:block;font:500 11px/1.3 system-ui;color:#b8a4e1;margin:1px 0 0}
.station-layout-summary{display:grid;gap:6px;flex:1 0 100%;min-width:0}.station-layout-summary>strong{font-size:13px;margin:3px 0}.station-track-view{display:grid;grid-template-columns:minmax(76px,1fr) minmax(100px,1.5fr) minmax(76px,1fr);align-items:center;gap:5px;padding:5px 0}.station-track-view .platform-side{background:#253347;border-radius:4px;padding:6px 4px;text-align:center;overflow-wrap:anywhere}.station-track-view .track-view{border-top:2px solid #7c9db9;border-bottom:2px solid #7c9db9;padding:5px 2px;text-align:center;font-size:12px}.station-track-view small{grid-column:1/-1;color:#aab8ca;font:11px/1.4 system-ui;margin:0;letter-spacing:normal}.turnback-view{display:flex;align-items:center;flex-wrap:wrap;gap:8px;border-top:1px solid #344154;padding:8px 0}.turnback-view strong{font-size:12px;color:#d3c5f3}
.preview-status{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font:12px system-ui;color:#aab8ca}.preview-status strong{color:#8fe1c8;font-size:12px}.preview-dot{width:8px;height:8px;border-radius:50%;background:#8fe1c8;box-shadow:0 0 5px #8fe1c877}.track-map path.reserved{stroke:#59d3bc;stroke-width:2.2}.train-overlay .preview-train{pointer-events:none;cursor:default;fill:#90ead0;stroke:#17352e;stroke-width:.8}.train-overlay .preview-train.waiting{fill:#f0bb71;stroke:#503a1a}.preview-train polygon{fill:inherit}
.track-map path.passing-loop{stroke:#d8b97e;stroke-width:1.6;pointer-events:none}
.train-overlay{position:absolute;inset:0;max-width:none;overflow:visible;z-index:2;pointer-events:none}
.train-kind-legend{display:flex;flex-wrap:wrap;gap:7px 14px;align-items:center;font:13px/1.4 system-ui;color:#b9c7d8}.train-kind-legend>span{display:flex;align-items:center;gap:3px;white-space:nowrap}.train-kind-legend small{font:12px/1.4 system-ui;color:#aab8ca;letter-spacing:normal}.train-kind-legend svg{flex:none;display:block;max-width:none}
.station.passing .station-node{border-radius:2px;border-color:#d8b97e;position:relative}.station.passing .station-node::after{content:'≡';position:absolute;inset:-2px;text-align:center;color:#d8b97e;font:600 13px/16px system-ui}.station.passing{color:#d8b97e}
.direction-warnings{display:grid;gap:4px;font:11px/1.4 system-ui;color:#d6b97e}.direction-warnings>div{display:flex;gap:8px;flex-wrap:wrap}.direction-warnings strong{font-size:12px}.direction-warnings span,.direction-warnings small{color:#aab8ca;margin:0;overflow-wrap:anywhere;letter-spacing:normal}
.track-map .station-geometry,.track-map .station-geometry path{pointer-events:none;cursor:default}.track-map .station-geometry path{stroke-width:1.7}.track-map path.station-role-loop,.track-map path.station-role-siding,.track-map path.station-turnback-line{stroke:#b8a4e1}.track-map path.station-role-passing{stroke:#8494a9}.track-map path.station-role-secondary{stroke:#9eafc4}.track-map path.station-platform-high{stroke:#d8b97e;stroke-width:2}.track-map path.station-platform-low{stroke:#78b9ec;stroke-width:2}.track-map path.station-platform-mixed{stroke:#a3d4b9;stroke-width:2}.station.has-layout .station-node,.station.has-layout.chosen .station-node{border:0;background:transparent;box-shadow:none}.station.has-layout .station-node::after{content:none}.station.has-layout.chosen>span:not(.station-node){color:#f2d69b;text-decoration:underline;text-underline-offset:3px}.station.has-layout .station-node{width:18px;height:18px}
.track-map path.station-role-turnback,.track-map path.station-end-stop{stroke:#b8a4e1}.track-map path.station-platform-present{stroke:#b6c3d0;stroke-width:3}.track-map path.station-end-stop{stroke-width:2.4}
</style>
