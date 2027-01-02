<script setup>
import {computed,ref,watch,onMounted,onBeforeUnmount,onUnmounted,nextTick} from 'vue'
import {layoutRailNetwork,TRACK_LABELS,NODE_TYPES,PLATFORM_TYPES,TRACK_PLATFORM_TYPES,isStationType,nodePlatformRows,isSidingType,sidingAccessRows,STATION_TRACK_ROLES,STATION_DIRECTIONS,stationTrackPlatforms,stationApproaches,STATION_PLATFORM_SEQUENCES,railTrackBlockRanges} from '../lib/rail-network.mjs'
import {createRailPreview,reconcileRailPreview,advanceRailPreview,railPreviewBlockKey,previewTrainKind,railPreviewSignature,captureRailPreview,restoreRailPreview} from '../lib/rail-preview.mjs'
import {railTrackPoints,railLegPoints,railPointOnPath,railStationProfiles,RAIL_TRACK_SPACING,railStationDecorations,railOperatingEndApproaches,railPointsPath,railPreviewPath,railTurnbackPath,railConsistMarkers,railConsistLabelPosition,verticalRailPoint,verticalRailMarker} from '../lib/rail-preview-geometry.mjs'
import {railStationTileGeometry} from '../lib/rail-station-tiles.mjs'
import {resolveRailTimetable,activeRailTimetables,railTimetableConflicts,allocateRailFlexibleLanes,formatRailTime,nextRailTimetableCall,railRetiringTerminalNeeded} from '../lib/rail-timetable.mjs'
import {railPreviewLegend} from '../lib/rail-trains.mjs'
import RailPreviewGlyph from './RailPreviewGlyph.vue'
const props=defineProps({routes:{type:Array,required:true},network:{type:Object,required:true},trainModels:{type:Array,default:()=>[]},previewSettings:{type:Object,default:()=>({enabled:true,density:'normal'})},timetables:{type:Array,default:()=>[]},standardClock:{type:Function,default:()=>Date.now()},gridMode:Boolean,canEditStations:Boolean})
const emit=defineEmits(['select-station'])
const layout=computed(()=>layoutRailNetwork(props.routes,props.network))
const worldColors=['#54c99a','#63a8eb','#ed9f57','#c18be8','#e1c75b','#ea8296','#67d1d8','#a6cf73','#a9a3f4','#eaacbd','#93bfd7','#d9a873']
function routeColor(name){const index=props.routes.findIndex(r=>r.name===name);return worldColors[(index<0?0:index)%worldColors.length]}
const VIEW_KEY=props.gridMode?'playboard-rail-world-view-v1':'playboard-rail-preview-view-v1'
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
const WORLD_TILE=5,WORLD_ZOOMS=[.25,.5,.75,1,1.25,1.5,2,2.5,3,4,5,6]
const savedView=loadView(),networkScroll=ref(null),gridZoom=ref(WORLD_ZOOMS.includes(savedView.zoom)?savedView.zoom:1)
const selected=ref(props.network.stations.some(n=>n.name===savedView.selected&&n.type==='station')?savedView.selected:null)
watch(()=>props.network.stations,nodes=>{if(!nodes.some(n=>n.name===selected.value&&n.type==='station'))selected.value=null})
const station=computed(()=>props.network.stations.find(n=>n.name===selected.value))
const platformRows=computed(()=>station.value&&isStationType(station.value.type)?nodePlatformRows(props.network,station.value.name,station.value.platformTracks??[]):[])
const sidingRows=computed(()=>station.value&&isSidingType(station.value.type)?sidingAccessRows(props.network,station.value.name,station.value.sidingConnections??[]).filter(r=>r.enabled):[])
const currentLayout=computed(()=>station.value?.stationLayout??null)
const approaches=computed(()=>station.value?stationApproaches(props.network,station.value.name):[])
function approachLabel(id){return approaches.value.find(a=>a.id===id)?.name??'접근 구간 미설정'}
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌측 '+TRACK_PLATFORM_TYPES[s.left]+' · 우측 '+TRACK_PLATFORM_TYPES[s.right]}
function clickableStation(n){return n.type==='station'||(props.canEditStations&&n.type==='construction')}
function selectStation(name){const n=props.network.stations.find(n=>n.name===name);if(!n||!clickableStation(n))return;if(n.type==='station'){selected.value=name;saveView();emit('select-station',name)}else emit('select-station',name)}
const baseProfiles=computed(()=>railStationProfiles(props.network,{includeLegacyAttached:true}))
const profiles=computed(()=>{
 const result=new Map([...baseProfiles.value].map(([name,profile])=>[name,{...profile}]))
 for(const node of props.network.stations){
  const profile=result.get(node.name),geometry=railStationTileGeometry(node,props.network);if(!profile||!geometry)continue
  const {frame,railPieces,platforms,routes}=geometry,centerRaw=(Math.min(...frame.station.map(t=>t.x))+Math.max(...frame.station.map(t=>t.x)))/2,center=props.gridMode?Math.round(centerRaw):centerRaw
  const raw=[...railPieces.flatMap(t=>t.points),...routes.flatMap(t=>t.points)],longScale=props.gridMode?WORLD_TILE:Math.min(4,55/Math.max(1,...raw.map(p=>Math.abs(p.y-frame.origin.y)))),crossScale=props.gridMode?WORLD_TILE:Math.min(10,120/Math.max(1,...raw.map(p=>Math.abs(p.x-center))))
  const project=p=>({x:(p.y-frame.origin.y)*longScale,y:(p.x-center)*crossScale})
  const mappedRoutes=routes.map(r=>({...r,points:r.points.map(project)})),pieces=railPieces.map(r=>({...r,points:r.points.map(project)})),homes=platforms.map(r=>({...r,points:r.points.map(project)}))
  profile.tracks=profile.tracks.map(t=>{const pos=frame.station.find(s=>s.id===t.id);return pos?{...t,offset:(pos.x-center)*crossScale}:t})
  profile.extent=Math.max(profile.extent,...raw.map(p=>Math.abs(project(p).y)))
  profile.tileProjection={routes:mappedRoutes,pieces,platforms:homes,cellSize:props.gridMode?WORLD_TILE:0,longitudinal:Math.max(0,...raw.map(p=>Math.abs(project(p).x))),explicit:!!node.stationLayout?.tileLayout?.editedSides?.length}
 }
 return result
})
const maxExtent=computed(()=>Math.max(0,...[...baseProfiles.value.values()].map(p=>p.extent+Math.max(0,...Object.values(p.turnbacks).map(t=>t.count?10+(Math.min(t.count,8)-1)*3.5:0)))))
const maxLongitudinal=computed(()=>Math.max(0,...[...profiles.value.values()].map(p=>p.tileProjection?.longitudinal??0)))
const worldExtent=computed(()=>Math.max(maxExtent.value,...[...profiles.value.values()].map(p=>p.extent)))
// Reserve fixed, grid-aligned main-line space; grow only for genuinely
// oversized stations, rather than changing the whole grid on every edit.
const stepX=computed(()=>props.gridMode?Math.ceil(Math.max(240,2*(maxLongitudinal.value+30))/10)*10:142)
const padX=computed(()=>props.gridMode?Math.ceil(Math.max(120,maxLongitudinal.value+25)/WORLD_TILE)*WORLD_TILE:78)
const stepY=computed(()=>props.gridMode?Math.ceil(Math.max(280,2*worldExtent.value+80)/10)*10:Math.max(180,2*maxExtent.value+155))
const padY=computed(()=>props.gridMode?Math.ceil(Math.max(136,worldExtent.value+14)/WORLD_TILE)*WORLD_TILE:Math.max(42,maxExtent.value+14))
const width=computed(()=>Math.max(320,(layout.value.height-1)*stepY.value+padY.value+(props.gridMode?worldExtent.value:maxExtent.value)+166))
const height=computed(()=>Math.max(160,(layout.value.width-1)*stepX.value+2*padX.value))
const mapSize=computed(()=>({width:width.value+'px',height:height.value+'px'}))
function point(name){const p=layout.value.positions.get(name);return {x:padX.value+(p?.x??0)*stepX.value,y:padY.value+(p?.y??0)*stepY.value}}
function boardPoint(name){return verticalRailPoint(point(name))}
function path(edge,offset){return railPointsPath(railTrackPoints(edge,offset,point,profiles.value).map(verticalRailPoint))}
const operatingEndKey=computed(()=>{frame.value;const now=props.standardClock(),needed=new Set(timetablePlans.value.accepted.filter(p=>railRetiringTerminalNeeded(p,now)).map(p=>p.row.id));return JSON.stringify([...railOperatingEndApproaches(props.routes,props.timetables,props.network,now,needed)].map(([name,edges])=>[name,[...edges]]))})
const operatingEnds=computed(()=>new Map(JSON.parse(operatingEndKey.value).map(([name,edges])=>[name,new Set(edges)])))
const stationDecorations=computed(()=>railStationDecorations(props.network,profiles.value,point,operatingEnds.value))
function clippedTrack(points,start,end){
 const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y)),total=lengths.reduce((s,n)=>s+n,0);if(!total)return points
 const a=railPointOnPath(points,start),z=railPointOnPath(points,end),inside=[];let offset=0
 for(let i=0;i<lengths.length;i++){offset+=lengths[i];if(offset>start*total+1e-8&&offset<end*total-1e-8)inside.push(points[i+1])}
 return [a,...inside,z]
}
const trackBlocks=computed(()=>new Map(props.network.sections.map(edge=>[edge.id,edge.tracks.flatMap(track=>{const points=railTrackPoints(edge,(track.id-1-(edge.trackCount-1)/2)*RAIL_TRACK_SPACING,point,profiles.value);return railTrackBlockRanges(edge,track.id).map(block=>({...block,d:railPointsPath(clippedTrack(points,block.start,block.end).map(verticalRailPoint))}))})])))
function localPath(points){return railPointsPath(points.map(verticalRailPoint))}
function labelOffset(name){return Math.max(25,(profiles.value.get(name)?.extent??0)+19)+'px'}
const offsets=n=>Array.from({length:n},(_,i)=>(i-(n-1)/2)*RAIL_TRACK_SPACING)
const effectivePreviewSettings=computed(()=>({...props.previewSettings,enabled:props.previewSettings.enabled&&!props.timetables.length}))
let preview=restoreRailPreview(props.routes,props.network,savedView.preview,props.trainModels,effectivePreviewSettings.value),last=0,timer,lastSaved=0
const frame=ref(0)
function saveView(){
 try{
  const scroll=networkScroll.value
  sessionStorage.setItem(VIEW_KEY,JSON.stringify({selected:selected.value,top:scroll?.scrollTop??0,left:scroll?.scrollLeft??0,zoom:gridZoom.value,preview:captureRailPreview(preview)}))
 }catch{}
}
watch([()=>props.routes,()=>props.network,()=>props.trainModels,()=>effectivePreviewSettings.value],()=>{
 if(preview.signature!==railPreviewSignature(props.routes,props.network,props.trainModels,effectivePreviewSettings.value)){preview=reconcileRailPreview(preview,props.routes,props.network,props.trainModels,effectivePreviewSettings.value);frame.value++;saveView()}
})
onMounted(()=>{
 nextTick(()=>requestAnimationFrame(()=>{const scroll=networkScroll.value;if(scroll){scroll.scrollTop=Number(savedView.top)||0;scroll.scrollLeft=Number(savedView.left)||0}}))
 window.addEventListener('playboard:before-update',saveView);window.addEventListener('pagehide',saveView)
 last=performance.now();lastSaved=last
 timer=setInterval(()=>{const now=performance.now();if(!timetableMode.value)advanceRailPreview(preview,(now-last)/1000);last=now;frame.value++;if(now-lastSaved>=1000){lastSaved=now;saveView()}},80)
})
onBeforeUnmount(saveView)
onUnmounted(()=>{clearInterval(timer);window.removeEventListener('playboard:before-update',saveView);window.removeEventListener('pagehide',saveView)})
const timetableMode=computed(()=>props.timetables.length>0)
const timetablePlans=computed(()=>{
 const accepted=[],warnings=[]
 for(const row of props.timetables.filter(t=>t.enabled)){const plan=resolveRailTimetable(row,props.network,props.trainModels),error=plan.error??railTimetableConflicts(plan,accepted);if(error)warnings.push({route:row.name,reason:error});else accepted.push(plan)}
 return {accepted,warnings,allocation:allocateRailFlexibleLanes(accepted)}
})
const scheduled=computed(()=>{frame.value;return timetableMode.value?activeRailTimetables(timetablePlans.value.accepted,props.standardClock(),timetablePlans.value.allocation):[]})
const blocks=computed(()=>{frame.value;return timetableMode.value?new Set(scheduled.value.flatMap(t=>t.occupiedBlocks??[t.block]).filter(Boolean)):new Set(preview.blocks.keys())})
const edgeIndex=computed(()=>new Map(props.network.sections.map(e=>[e.id,e])))
function legPath(leg,platform){const edge=leg&&edgeIndex.value.get(leg.sectionId);return edge?railLegPoints(edge,leg,point,null,profiles.value,leg.yard?new Map([[leg.yard,leg.yardTrack]]):null,platform):[]}
function previewAdjacentPath(train,leg){return leg?railPreviewPath({...train,leg},edgeIndex.value,point,profiles.value):[]}
function carMarkers(points,progress,cars,before=[],after=[]){return railConsistMarkers(points,progress,cars,before,after).map(p=>({...verticalRailMarker(p),index:p.index,pitch:p.pitch}))}
function labelPosition(markers){return railConsistLabelPosition(markers)}
const previewTrains=computed(()=>{
 frame.value
 if(timetableMode.value)return scheduled.value.map(t=>{
  const edge=edgeIndex.value.get(t.leg.sectionId);if(!edge)return null
  const overrides=t.leg.yard?new Map([[t.leg.yard,t.leg.yardTrack]]):null
  let points=railLegPoints(edge,t.leg,point,null,profiles.value,overrides,t.platform),progress=t.progress,before=legPath(t.previousLeg,t.platform),after=legPath(t.followingLeg,t.platform),position=railPointOnPath(points,progress)
  if(position&&(t.turn==='up'||t.turn==='down')){
   const yard=stationDecorations.value.turnbacks.find(x=>x.id===t.leg.to+':'+t.turn+':'+(t.turnTrack-1))
   if(yard){
    const edge2=t.nextLeg&&edgeIndex.value.get(t.nextLeg.sectionId),next=edge2?railLegPoints(edge2,t.nextLeg,point,null,profiles.value,null,t.platform)[0]:position
    points=railTurnbackPath(yard,position,next,t.turnPhase);progress=t.turnPhase==='wait'?0:t.dwellProgress;before=[];after=[];position=railPointOnPath(points,progress)
   }
  }
  return position?{...t,kindLabel:previewTrainKind(t.kind).label,markers:carMarkers(points,progress,t.cars,before,after),...verticalRailMarker(position)}:null
 }).filter(Boolean)
 return preview.trains.filter(t=>t.wait!=='재출발 대기'&&(t.leg||t.stationSlot)).map(t=>{
  let points=railPreviewPath(t,edgeIndex.value,point,profiles.value),progress=t.leg?t.progress:t.lastLeg?1:0,position=railPointOnPath(points,progress)
  const current=t.leg??t.lastLeg??t.paths[t.direction]?.[t.index],path=t.paths[t.direction]??[],idx=path.findIndex(l=>l.sectionId===current?.sectionId&&l.from===current?.from&&l.to===current?.to)
  const prev=t.leg&&t.lastLeg?.to===current?.from&&t.lastDirection===t.direction?t.lastLeg:idx>0?path[idx-1]:null,next=idx>=0?path[idx+1]:null
  let before=previewAdjacentPath(t,prev?{...prev,arrivalStationTrack:current?.originStationTrack??prev.arrivalStationTrack}:null),after=previewAdjacentPath(t,next?{...next,originStationTrack:current?.arrivalStationTrack??next.originStationTrack}:null)
  if(position&&t.turnback){const yard=stationDecorations.value.turnbacks.find(x=>x.id===t.station+':'+t.turnback.direction+':'+(t.turnback.track-1)),elapsed=t.turnback.duration-t.dwell,phase=elapsed<.5?'enter':t.dwell<=.5?'exit':'wait',progress=phase==='enter'?elapsed/.5:phase==='exit'?1-t.dwell/.5:0;if(yard){points=railTurnbackPath(yard,position,position,phase);before=[];after=[];position=railPointOnPath(points,phase==='wait'?0:progress);return markerRow(t,position,carMarkers(points,phase==='wait'?0:progress,t.model?.cars))}}
  return markerRow(t,position,carMarkers(points,progress,t.model?.cars,before,after))
 }).filter(Boolean)
})
function markerRow(t,position,markers){return position?{id:t.id,route:t.route,destination:(t.paths[t.direction]?.at(-1)?.to??t.station)+'행',kind:t.kind,kindLabel:previewTrainKind(t.kind).label,modelName:t.model?.modelName??previewTrainKind(t.kind).label,cars:t.model?.cars,maxSpeed:t.model?.maxSpeed,wait:t.leg&&t.wait?t.wait:t.leg||t.wait==='진행 대기'?'운행 중':t.wait,markers,...verticalRailMarker(position)}:null}
const directionWarnings=computed(()=>{frame.value;return timetableMode.value?timetablePlans.value.warnings:preview.warnings})
const legendModels=computed(()=>{const rows=timetableMode.value?timetablePlans.value.accepted.map(p=>previewTrainKind(p.model.kind)):railPreviewLegend(props.trainModels,props.previewSettings);return [...new Map(rows.map(t=>[t.id,previewTrainKind(t.id)])).values()]})
const stationClockMinute=computed(()=>{frame.value;return Math.floor(props.standardClock()/60000)})
const stationCalls=computed(()=>{
 const n=station.value;if(!n)return []
 if(timetableMode.value){
  const rows=[]
  for(const p of timetablePlans.value.accepted){
   for(const [i,c] of p.calls.entries()){
    if(c.station!==n.name)continue
    const first=i===0,last=i===p.calls.length-1
    const terminal=p.row.turnMode==='yard'&&(i===p.row.turnIndex-1||i===p.row.turnIndex+1)
    if(!c.stop&&!c.turn&&!first&&!last&&!terminal)continue
    const label=first?'출발':last?'복귀':c.turn?'회차':terminal?'종착·회차 이동':'정차'
    const next=nextRailTimetableCall(p,c,stationClockMinute.value*60000),track=c.platformTrack??(next?timetablePlans.value.allocation.assignments.get(p.row.id)?.get(next.departureIndex+':s:'+i)?.track:null);rows.push({id:p.row.id+':'+i,platformTrack:track,name:p.model.name,kind:p.model.kind,service:(i<p.row.turnIndex?(p.row.turnMode==='yard'?p.row.path[p.row.turnIndex-1]:p.row.path[p.row.turnIndex]):p.row.path[0])+'행',label,time:next?'다음 '+next.time:'운행 없음',headway:p.headway===null?'하루 1회':'배차 '+p.headway+'분',at:next?.at??Infinity})
   }
  }
  return rows.sort((a,b)=>a.at-b.at)
 }
 return [] // Preview traffic passes stations unless a timetable requests a stop.
})
const waitingCount=computed(()=>previewTrains.value.filter(t=>t.wait!=='운행 중').length)
const directionCounts=computed(()=>{frame.value;if(timetableMode.value)return {forward:scheduled.value.filter(t=>t.wait==='운행 중'&&t.direction==='forward').length,reverse:scheduled.value.filter(t=>t.wait==='운행 중'&&t.direction==='reverse').length};return {forward:preview.trains.filter(t=>t.leg&&t.direction==='forward').length,reverse:preview.trains.filter(t=>t.leg&&t.direction==='reverse').length}})
function isBlockReserved(edge,index){return blocks.value.has(railPreviewBlockKey(edge.id,index+1))}

</script>
<template>
 <section class="rail-board" aria-label="철도 운영판">
  <div v-if="!routes.length" class="empty">노선 에디터에서 노선을 등록하면 이곳에 표시됩니다.</div>
  <template v-else>
   <div class="network-head"><strong>{{gridMode?'철도 월드판':'철도망'}}</strong><span>{{routes.length}}개 공용구간 · {{network.stations.filter(n=>n.type==='station').length}}개 운영역<template v-if="network.stations.some(n=>n.type==='construction')"> · {{network.stations.filter(n=>n.type==='construction').length}}개 건설중</template> · {{network.stations.filter(n=>n.type==='depot').length}}개 차고지 · {{network.stations.filter(n=>isSidingType(n.type)).length}}개 유치시설 · {{network.sections.length}}개 선로 구간</span></div>
   <div class="route-index" aria-label="공용구간 목록"><span v-for="r in routes" :key="r.id" :style="gridMode?{borderColor:routeColor(r.name),color:routeColor(r.name)}:null">{{r.name}}</span></div>
   <div class="preview-status" aria-label="시범 운행 현황"><span class="preview-dot"></span><strong>{{timetableMode?'시간표 운행':previewSettings.enabled?'시범 운행':'시범 운행 중지'}}</strong><span>{{timetableMode?'표준시간 기준':'시간표 미설정'}} · {{previewTrains.length}}편성 · 대기/정차 {{waitingCount}}</span><span>↓ 순방향 {{directionCounts.forward}} · ↑ 역방향 {{directionCounts.reverse}}</span></div>
   <div v-if="directionWarnings.length" class="direction-warnings" aria-label="운행 방향 제한"><div v-for="(w,i) in directionWarnings" :key="w.route+w.direction+i"><strong>{{w.route}} · {{w.reason??((w.direction==='forward'?'순방향':'역방향')+' '+(w.partials?'부분 운행':'운행 불가'))}}</strong><span v-if="!w.reason">{{w.blocked.length?w.blocked.join(' · '):'전 구간 공통 허용 열차 종류 없음'}}</span></div><small>노선 설정의 선로별 통행 방향과 허용 열차를 확인하세요.</small></div>
   <div class="train-kind-legend" aria-label="열차 도식 종류"><span v-for="kind in legendModels" :key="kind.modelId??kind.id"><svg width="36" height="16" viewBox="-18 -8 36 16" :style="{width:'36px',height:'16px'}" aria-hidden="true"><RailPreviewGlyph :kind="kind.id" /></svg>{{kind.label}}</span><span v-if="!legendModels.length">{{timetableMode?'유효한 시간표 없음':previewSettings.enabled?'등장 허용 열차 없음':'시범 운행 중지'}}</span></div>
   <div class="network-legend"><span>○ 운영중역</span><span>◌ 건설중역</span><span>⊗ 폐역</span><span>◇ 웨이포인트</span><span>▱ 대피신호장</span><span>□ 차고지</span><span>▤ 유치선</span><span>⇄ 회차유치선</span><span v-if="layout.transferLinks.length">금색 점선: 환승 연결</span><span>금색: 공용구간</span><span>청록: 폐색 점유 · 복선 1km</span><span>보라색: 대피·유치·회차선</span><span>황색/하늘색: 고상/저상홈 · 회색: 승강장</span></div>
   <label v-if="gridMode" class="grid-zoom">월드판 확대율<select v-model.number="gridZoom" aria-label="월드판 확대율" @change="saveView"><option v-for="z in WORLD_ZOOMS" :key="z" :value="z">{{z*100}}%</option></select></label>
   <div ref="networkScroll" class="network-scroll" data-pb-scroll="rail-network" aria-label="공용 철도망">
    <div class="network-plane" :class="{'world-grid':gridMode}" :style="gridMode?{...mapSize,zoom:gridZoom,'--minor-grid':gridZoom>=2?'#9ab8d029':'#9ab8d00c'}:mapSize">
     <svg class="track-map" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="mapSize" aria-label="철도 선로">
      <g class="transfer-connections" aria-hidden="true"><path v-for="link in layout.transferLinks" :key="JSON.stringify([link.group,link.from,link.to])" class="transfer-connection" :d="railPointsPath([boardPoint(link.from),boardPoint(link.to)])"><title>{{link.group}} 환승 · {{link.from}} ↔ {{link.to}} (선로 연결 없음)</title></path></g>
      <g class="station-geometry" aria-hidden="true">
       <path v-for="item in stationDecorations.fans" :key="item.id" :class="'station-role-'+item.role" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.tracks" :key="item.id" :class="'station-role-'+item.role" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.turnbacks" :key="item.id" class="station-turnback-line" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.crossovers" :key="item.id" class="station-crossover" :d="localPath(item.points)" />
       <path v-for="item in stationDecorations.endStops" :key="item.id" class="station-end-stop" :d="localPath(item.points)" />
      </g>
      <g v-for="edge in network.sections" :key="edge.id" aria-hidden="true">
       <title>{{edge.a}} ↔ {{edge.b}} · {{TRACK_LABELS[edge.trackCount]}} · {{edge.routes.join(', ')}}</title>
       <path v-for="(offset,index) in offsets(edge.trackCount)" :key="offset" :d="path(edge,offset)" :class="{'shared':edge.routes.length>1,'world-route':gridMode}" :style="gridMode?{'--route-color':routeColor(edge.routes[0])}:null" /><path v-for="block in trackBlocks.get(edge.id).filter(b=>blocks.has(b.key))" :key="block.key" :d="block.d" class="reserved" />
      </g>
      <g class="station-geometry" aria-hidden="true"><path v-for="item in stationDecorations.platforms" :key="item.id" :class="'station-platform-'+item.kind" :d="localPath(item.points)" /></g>
     </svg>
     <svg class="train-overlay" :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" :style="mapSize" aria-label="시범 열차">
      <g v-for="t in previewTrains" :key="t.id" class="preview-train" :class="{waiting:t.wait!=='운행 중'}" :aria-label="(t.destination??t.route)+' · '+t.modelName+' · '+t.wait">
       <title>{{t.destination??t.route}} · {{t.modelName}} · {{t.kindLabel}}{{t.cars?' · '+t.cars+'량':''}}{{t.maxSpeed?' · '+t.maxSpeed+'km/h':''}} · {{t.wait}}</title>
       <template v-if="t.markers?.length"><g v-for="car in t.markers" :key="car.index" class="consist-car" :transform="'translate('+car.x+' '+car.y+') rotate('+car.angle+') scale('+car.pitch/5+' 1)'" :style="{fill:previewTrainKind(t.kind).color,stroke:t.wait==='운행 중'?'#172131':'#ffd086'}"><path v-if="car.index===0" :d="['high-speed','super-high-speed','express'].includes(t.kind)?'M -2,-2.8 H .5 L 2.2,0 L .5,2.8 H -2 Z':'M -2,-2.8 H 1.4 Q 2.2,-2.8 2.2,0 Q 2.2,2.8 1.4,2.8 H -2 Z'"/><rect v-else x="-2" y="-2.8" width="4" height="5.6" rx=".55"/></g><text class="consist-label" :x="labelPosition(t.markers).x" :y="labelPosition(t.markers).y" :text-anchor="labelPosition(t.markers).anchor" dominant-baseline="central">{{t.modelName}} · {{t.destination}}</text></template>
       <g v-else :transform="'translate('+t.x+' '+t.y+') rotate('+t.angle+') scale(.8)'"><RailPreviewGlyph :kind="t.kind" :waiting="t.wait!=='운행 중'" /></g>
      </g>
     </svg>
     <component :is="clickableStation(n)?'button':'span'" v-for="n in network.stations" :key="n.name" :type="clickableStation(n)?'button':undefined" class="station" :class="{'not-clickable':!clickableStation(n),transfer:n.type==='station'&&(n.transfer??n.routes.length>1),'has-layout':profiles.has(n.name)&&!profiles.get(n.name)?.virtual,chosen:selected===n.name,closed:n.type==='closed',construction:n.type==='construction',junction:n.type==='junction',passing:n.type==='passing',depot:n.type==='depot',siding:n.type==='siding',turnback:n.type==='turnback'}" :style="{left:boardPoint(n.name).x+'px',top:boardPoint(n.name).y+'px','--station-label-offset':labelOffset(n.name)}" :data-station-name="n.name" :aria-pressed="clickableStation(n)?selected===n.name:undefined" @click="selectStation(n.name)"><span class="station-node" aria-hidden="true"></span><span>{{n.name}}<small v-if="n.type==='construction'" class="construction-label">건설 중</small><small v-if="n.type==='station'&&(n.transfer??n.routes.length>1)" class="transfer-label">{{n.transferGroup?'환승: '+n.transferGroup:'환승역'}}</small><small v-if="isSidingType(n.type)" class="siding-count">{{n.sidingCount}}선</small></span></component>
    </div>
   </div>
   <section v-if="station" class="station-info stopping-trains" aria-label="역 정차 열차">
    <div class="network-head"><strong>{{station.name}}{{(station.transfer??station.routes.length>1)?' · 환승역':''}} · 정차 열차</strong><span>{{timetableMode?'등록 시간표':'시간표 미설정 · 통과'}}</span></div>
    <span>이용 공용구간: {{station.routes.join(' · ')}}<template v-if="station.stationLayout?.platformSequence&&station.stationLayout.platformSequence!=='parallel'"> · 승강장 {{STATION_PLATFORM_SEQUENCES[station.stationLayout.platformSequence]}}</template></span>
    <div v-if="!stationCalls.length" class="empty">정차 예정 열차가 없습니다.</div>
    <div v-for="call in stationCalls" :key="call.id" class="station-call"><svg width="36" height="16" viewBox="-18 -8 36 16" aria-hidden="true"><RailPreviewGlyph :kind="call.kind" /></svg><strong>{{call.name}}</strong><span v-if="call.service">{{call.service}}</span><span>{{call.label}}</span><span v-if="call.platformTrack">{{call.platformTrack}}번 선로</span><span v-if="call.time">{{call.time}}</span><span v-if="call.headway">{{call.headway}}</span></div>
   </section>
  </template>
 </section>
</template>
<style scoped>
.rail-board{display:grid;gap:12px;min-width:0}.empty{font-size:12px;color:#aab8ca;padding:14px 0}.network-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.network-head strong{font-size:16px;color:#f2e3c2}.network-head span{font-size:12px;color:#aab8ca}.route-index{display:flex;gap:6px;flex-wrap:wrap}.route-index span{background:#253347;border:1px solid #45546a;border-radius:5px;padding:4px 7px;color:#b9c7d8;font-size:12px}
.network-scroll{overflow:auto;scrollbar-width:none;min-width:0;max-height:70dvh;border:1px solid #344154;background:#172131;border-radius:10px}.network-scroll::-webkit-scrollbar{display:none}.network-plane{position:relative;min-width:100%}
.grid-zoom{display:flex;align-items:center;gap:8px;font:12px system-ui;color:#b9c7d8}.grid-zoom select{background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;padding:5px 8px;width:auto}.network-plane.world-grid{background-color:#111b29;background-image:linear-gradient(to right,var(--minor-grid,#9ab8d00c) .45px,transparent .45px),linear-gradient(to bottom,var(--minor-grid,#9ab8d00c) .45px,transparent .45px),linear-gradient(to right,#9ab8d029 .6px,transparent .6px),linear-gradient(to bottom,#9ab8d029 .6px,transparent .6px);background-size:5px 5px,5px 5px,25px 25px,25px 25px;background-position:2.5px 2.5px}.track-map{position:absolute;inset:0;max-width:none;overflow:visible;pointer-events:none;stroke:none}.track-map path{fill:none;stroke:#7c9db9;stroke-width:1.8;stroke-linejoin:round;stroke-linecap:round} .track-map path.shared{stroke:#d8b97e}.track-map path.world-route{stroke:var(--route-color);stroke-width:2.3}.track-map path.world-route.shared{stroke:#d8b97e}.track-map path.transfer-connection{stroke:#d8b97e;stroke-width:2;stroke-dasharray:4 5;opacity:.8}.track-map path.active{stroke:#f6ead2}.track-map g,.track-map .hit-track{pointer-events:none;cursor:default}.network-legend{display:flex;gap:7px 12px;flex-wrap:wrap;color:#aab8ca;font-size:13px;line-height:1.45}
.station{position:absolute;transform:translate(-9px,-9px);appearance:none;display:block;padding:0;margin:0;width:18px;height:18px;min-height:0;min-width:0;max-width:18px;background:transparent;border:0;color:#e8edf5;font:600 12px/1.35 system-ui;white-space:normal;overflow-wrap:anywhere;z-index:1;box-shadow:none;pointer-events:auto}.station>span{pointer-events:auto}.station>span:not(.station-node){position:absolute;left:var(--station-label-offset,25px);top:0;display:block;width:max-content;max-width:136px;padding:0 3px;background:#172131;text-align:left;border-radius:3px}.station:active{transform:translate(-9px,-9px)}.station-node{display:block;box-sizing:border-box;width:18px;height:18px;border:3px solid #83a6c3;border-radius:50%;background:#172131}.station.transfer .station-node{border-color:#d8b97e}.transfer-label{display:inline-block;color:#d8b97e;font-size:10px;margin-left:5px;white-space:nowrap}.station.closed .station-node{border-color:#8590a0;position:relative}.station.closed .station-node::after{content:'×';position:absolute;inset:-3px;text-align:center;color:#8590a0;font-size:15px;line-height:18px}.station.closed{color:#9aa6b4}.station.junction .station-node{border-radius:2px;transform:rotate(45deg);border-color:#d8b97e}.station.chosen .station-node{background:#d8b97e;box-shadow:0 0 0 3px #d8b97e44}.station-info{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px;border:1px solid #344154;border-radius:8px;background:#172131}.station-info strong{color:#f2e3c2}.station-info span{font-size:12px;color:#aab8ca}.section-detail{display:grid;grid-template-columns:minmax(0,1fr);gap:7px}.track-detail{display:flex;gap:8px 16px;flex-wrap:wrap;border-top:1px solid #344154;padding:8px 0 2px;align-items:center}.track-detail strong{font-size:12px}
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
.station.not-clickable,.station.not-clickable>span{pointer-events:none;cursor:default}.stopping-trains{display:grid;gap:7px}.station-call{display:flex;align-items:center;gap:7px 12px;flex-wrap:wrap;padding:6px 0;border-top:1px solid #344154;font-size:12px}.station-call svg{flex:none;width:36px;height:16px}.station-call>strong{color:#e8edf5}.station-call>span{color:#b9c7d8}
.track-map path.station-crossover{stroke:#cbb6fa;stroke-width:1.8}
.consist-car{stroke-width:.65;stroke-linejoin:round}.consist-label{font:500 9px system-ui;fill:#e8edf5;stroke:#172131;stroke-width:2.2;paint-order:stroke;stroke-linejoin:round;pointer-events:none}
.station.construction{color:#dfb56d}.station.construction .station-node{border:2px dashed #dfb56d;background:#172131}.station.construction.has-layout .station-node{border:2px dashed #dfb56d;background:#172131}.construction-label{display:inline-block;color:#dfb56d;font-size:10px;margin-left:5px;white-space:nowrap}
</style>
