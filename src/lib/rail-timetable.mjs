import {previewTrainKind} from './rail-trains.mjs'
import {sectionKey,railTrackBlockRanges,railBlockAt,railBoundaryBlockKey,railExplicitApproach} from './rail-network.mjs'
import {railStationCanStop,railStationLaneKey,terminalCrossoverTrack,railStationTrackOptions,railStationAccessibleTracks,stationTrackForLeg,transitionThroatKey} from './rail-preview-geometry.mjs'
const DAY=1440
const clean=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
export function parseRailTime(value){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value??''))return null;const [h,m]=value.split(':').map(Number);return h*60+m}
export function formatRailTime(value){const n=Math.floor(value),day=Math.floor(n/DAY),m=((n%DAY)+DAY)%DAY;return (day!==0?(day>0?'+':'')+day+'일 ':'')+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
export function normalizeRailTimetable(raw){
 const id=clean(raw?.id),name=clean(raw?.name),modelId=clean(raw?.modelId),group=raw?.group===undefined||raw.group===''?null:clean(raw.group,60)
 if(raw?.group!==undefined&&raw.group!==''&&!group)return null
 const formationCars=raw?.formationCars
 if(formationCars!==undefined&&(!Array.isArray(formationCars)||!formationCars.length||formationCars.length>120||formationCars.some(n=>!integer(n,1,200))))return null
 if(!id||!name||!modelId||(raw.departure!==''&&parseRailTime(raw.departure)===null)||typeof raw.enabled!=='boolean'||!Array.isArray(raw.path)||raw.path.length<2||raw.path.length>500||!Array.isArray(raw.legs)||raw.legs.length!==raw.path.length-1||!Array.isArray(raw.dwell)||raw.dwell.length!==raw.path.length)return null
 const path=raw.path.map(n=>clean(n));if(path.some((n,i)=>!n||i>0&&n===path[i-1]))return null
 const legs=raw.legs.map(l=>({trackId:l?.trackId,minutes:l?.minutes,...(l?.autoMinutes===true?{autoMinutes:true}:{})}));if(legs.some(l=>!integer(l.trackId,1,4)||!integer(l.minutes,1,720))||raw.dwell.some((n,i)=>!integer(n,0,120)||(i===path.length-1&&n!==0)))return null
 const stationTracks=raw.stationTracks===undefined?Array(path.length).fill(0):raw.stationTracks
 if(!Array.isArray(stationTracks)||stationTracks.length!==path.length||stationTracks.some(v=>!integer(v,0,64)))return null
 // Automatic services keep only explicitly selected stopping lanes; legacy
 // stationTracks remain manual-route assignments and are not reused automatically.
 const stopTracks=raw.stopTracks===undefined?Array(path.length).fill(0):raw.stopTracks
 if(!Array.isArray(stopTracks)||stopTracks.length!==path.length||stopTracks.some(v=>!integer(v,0,64)))return null
 const turnIndex=raw.turnIndex,turnMinutes=raw.turnMinutes,turnMode=raw.turnMode,turnTrack=turnMode==='station'?1:raw.turnTrack??1
 if(!integer(turnIndex,1,path.length-2)||path.length!==2*turnIndex+1||path.some((n,i)=>n!==path[path.length-1-i])||!integer(turnMinutes,1,120)||!['station','up','down','yard'].includes(turnMode)||!integer(turnTrack,1,64))return null
 const turnWaitOnly=raw.turnWaitOnly===true,turnTransit=turnWaitOnly&&['up','down'].includes(turnMode)?1:0,totalCycle=legs.reduce((s,l)=>s+l.minutes,0)+raw.dwell.reduce((s,n)=>s+n,0)+turnMinutes+turnTransit
 if(totalCycle>=DAY)return null
 const headway=raw.headway===undefined||raw.headway===null||raw.headway===''?null:raw.headway
 if(headway!==null&&!integer(headway,1,DAY))return null
 const fleetSize=raw.fleetSize===undefined||raw.fleetSize===null||raw.fleetSize===''?null:raw.fleetSize
 if(fleetSize!==null&&(!integer(fleetSize,1,120)||headway!==null))return null
 const autoDispatch=raw.autoDispatch===true&&fleetSize===null&&headway===null
 const autoHeadway=autoDispatch&&integer(raw.autoHeadway,totalCycle,DAY)?raw.autoHeadway:null
 const lastDeparture=raw.lastDeparture??'';if(lastDeparture!==''&&((headway===null&&fleetSize===null&&!autoDispatch)||raw.departure===''||parseRailTime(lastDeparture)===null))return null
 const anchorAt=raw.departure===''&&Number.isSafeInteger(raw.anchorAt)&&raw.anchorAt>0?raw.anchorAt:null
 const retiring=raw.retiring&&Number.isSafeInteger(raw.retiring.cutoffAt)&&Number.isSafeInteger(raw.retiring.until)&&raw.retiring.until>raw.retiring.cutoffAt&&raw.retiring.until-raw.retiring.cutoffAt<2*DAY*60000?normalizeRailTimetable({...raw.retiring.row,retiring:null,continuation:null}):null
 const continuation=raw.continuation&&Number.isSafeInteger(raw.continuation.departureAt)&&Number.isSafeInteger(raw.continuation.until)&&raw.continuation.until>raw.continuation.departureAt&&raw.continuation.until-raw.continuation.departureAt<2*DAY*60000&&clean(raw.continuation.trainId,300)?normalizeRailTimetable({...raw.continuation.row,retiring:null,continuation:null}):null
 return {id,name,modelId,...(group?{group}:{}),...(formationCars?{formationCars:[...formationCars]}:{}),departure:raw.departure,enabled:raw.enabled,path,legs,dwell:[...raw.dwell],...(stationTracks.some(Boolean)?{stationTracks:[...stationTracks]}:{}),...(stopTracks.some(Boolean)?{stopTracks:[...stopTracks]}:{}),turnIndex,turnMinutes,turnMode,turnTrack,...(headway===null?{}:{headway}),...(fleetSize===null?{}:{fleetSize}),...(autoDispatch?{autoDispatch:true}:{}),...(autoHeadway===null?{}:{autoHeadway}),...(integer(raw.stationDwell,1,120)?{stationDwell:raw.stationDwell}:{}),...(turnWaitOnly?{turnWaitOnly:true}:{}),...(raw.autoRoute===true?{autoRoute:true}:{}),...(raw.autoFleet===true?{autoFleet:true}:{}),...(retiring?{retiring:{row:retiring,cutoffAt:raw.retiring.cutoffAt,until:raw.retiring.until,...(Number.isSafeInteger(raw.retiring.excludeDepartureAt)?{excludeDepartureAt:raw.retiring.excludeDepartureAt}:{})}}:{}),...(continuation?{continuation:{row:continuation,departureAt:raw.continuation.departureAt,until:raw.continuation.until,trainId:raw.continuation.trainId}}:{}),...(lastDeparture?{lastDeparture}:{}),...(anchorAt?{anchorAt}:{})}
}
export function normalizeRailTimetableList(rows=[]){
 if(!Array.isArray(rows)||rows.length>2000)return null
 const result=[],ids=new Set();for(const row of rows){const t=normalizeRailTimetable(row);if(!t||ids.has(t.id))return null;ids.add(t.id);result.push(t)}return result
}
export function readRailTimetables(source){return normalizeRailTimetableList(source?.railTimetables)??[]}
export function railOperationGroup(row,models=[]){const model=models.find(m=>m.id===row?.modelId);return clean(row?.group,60)??(model?previewTrainKind(model.kind).label:'미분류')}
export function groupedRailOperations(rows,models=[]){const groups=new Map();for(const row of rows??[]){const name=railOperationGroup(row,models),items=groups.get(name)??[];items.push(row);groups.set(name,items)}return [...groups].sort(([a],[b])=>a.localeCompare(b,'ko',{numeric:true})).map(([name,items])=>({name,items}))}
// Grouping is metadata only: never re-register trains or recalculate dispatch.
export function updateRailOperationGroup(source,id,value){const group=typeof value==='string'?value.trim():'';if(group&&!clean(group,60))throw Error('운행 그룹 이름은 60자 이내로 입력해 주세요.');const rows=readRailTimetables(source);if(!rows.some(r=>r.id===id))throw Error('운행을 찾을 수 없습니다.');return {...source,railTimetables:rows.map(r=>{if(r.id!==id)return r;const {group:old,...rest}=r;return group?{...rest,group}:rest})}}
// The user chooses two operating stations, not a saved route. Shared sections
// form the graph; waypoints and ordinary stations can join separate line names.
export function findRailTimetablePath(network,from,to,model=null){
 if(!from||!to||from===to)return []
 const nodes=new Map(network.stations.map(n=>[n.name,n]))
 if(nodes.get(from)?.type!=='station'||nodes.get(to)?.type!=='station')return []
 const eligible=n=>['station','construction','closed','junction','passing'].includes(n?.type)||(n?.type==='turnback'&&n.stationLayout?.tracks?.some(t=>t.end==='through'))
 const adj=new Map()
 for(const e of network.sections){if(!eligible(nodes.get(e.a))||!eligible(nodes.get(e.b))||model&&(!allowedTimetableTracks(network,e.a,e.b,model).length||!allowedTimetableTracks(network,e.b,e.a,model).length))continue;for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){const list=adj.get(a)??[];list.push(b);adj.set(a,list)}}
 const prev=new Map([[from,null]]),queue=[from]
 if(model){
  const edges=new Map(network.sections.map(e=>[e.id,e])),pair=(a,b)=>JSON.stringify([a,b]),moves=(a,b)=>{const edge=edges.get(sectionKey(a,b));return allowedTimetableTracks(network,a,b,model).map(track=>({sectionId:edge.id,trackId:track.id,trackCount:edge.trackCount,from:a,to:b,travelDirection:(edge.topologyFrom??edge.a)===a?'down':'up'}))}
  function legalVisit(before,current,after){
   const node=nodes.get(current);if(!node?.stationLayout?.tracks?.length||!['station','passing'].includes(node.type)&&!node.stationLayout.approachLinks?.length)return true
   const one=(a,b)=>moves(a,current).some(incoming=>moves(current,b).some(outgoing=>{
    for(const stop of [false,true]){
     const options=leg=>stop?railStationTrackOptions(node,leg,network.sections,model,true):railStationAccessibleTracks(node,leg,network.sections,model,'pass')
     if(options(incoming).some(lane=>options(outgoing).includes(lane)))return true
    }
    return false
   }))
   return one(before,after)&&one(after,before)
  }
  // Incoming section matters at a branch; a shorter route can be physically
  // unusable at its intermediate station even if its track types are allowed.
  const best=new Map([[pair(null,from),0]]),pending=[{previous:null,name:from,cost:0,path:[from]}]
  while(pending.length){
   pending.sort((a,b)=>a.cost-b.cost);const item=pending.shift(),a=item.name
   if(item.cost!==best.get(pair(item.previous,a)))continue
   if(a===to)return item.path
   for(const b of adj.get(a)??[]){if(item.path.includes(b)||item.previous&&!legalVisit(item.previous,a,b))continue;const edge=edges.get(sectionKey(a,b)),both=[allowedTimetableTracks(network,a,b,model),allowedTimetableTracks(network,b,a,model)],cost=both.reduce((sum,tracks)=>sum+Math.min(...tracks.map(t=>defaultRailTravelMinutes(edge,t.id,model))),0),next=item.cost+cost,k=pair(a,b)
    if(next<(best.get(k)??Infinity)){best.set(k,next);pending.push({previous:a,name:b,cost:next,path:[...item.path,b]})}
   }
  }
  // Keep a physically connected but rule-invalid route visible for diagnosis
  // when no legal alternative exists; the editor will identify the blocked station.
  const fallback=[{name:from,cost:0}],distance=new Map([[from,0]])
  while(fallback.length){fallback.sort((a,b)=>a.cost-b.cost);const current=fallback.shift();if(current.cost!==distance.get(current.name))continue;if(current.name===to)break
   for(const b of adj.get(current.name)??[]){const edge=edges.get(sectionKey(current.name,b)),cost=[allowedTimetableTracks(network,current.name,b,model),allowedTimetableTracks(network,b,current.name,model)].reduce((sum,tracks)=>sum+Math.min(...tracks.map(track=>defaultRailTravelMinutes(edge,track.id,model))),0),next=current.cost+cost;if(next<(distance.get(b)??Infinity)){distance.set(b,next);prev.set(b,current.name);fallback.push({name:b,cost:next})}}
  }
 }else for(let i=0;i<queue.length;i++){const a=queue[i];if(a===to)break;for(const b of adj.get(a)??[])if(!prev.has(b)){prev.set(b,a);queue.push(b)}}
 if(!prev.has(to))return []
 const path=[];for(let a=to;a!==null;a=prev.get(a))path.unshift(a)
 return path
}
export function railTimetableCommonSections(network,path){
 const names=new Set();for(let i=1;i<path.length;i++){const e=network.sections.find(s=>s.id===sectionKey(path[i-1],path[i]));for(const r of e?.routes??[])names.add(r)}return [...names]
}
export function allowedTimetableTracks(network,from,to,model){
 const edge=network.sections.find(e=>e.id===sectionKey(from,to));if(!edge||!model)return []
 const direction=edge.a===from?'forward':'reverse',kind=previewTrainKind(model.kind)
 const nodes=[from,to].map(name=>network.stations.find(n=>n.name===name))
 return edge.tracks.filter(t=>(t.direction==='both'||t.direction===direction)&&t.types.includes(kind.trackType)&&nodes.every(n=>railExplicitApproach(n?.stationLayout,edge.id)===null||railStationAccessibleTracks(n,{sectionId:edge.id,trackCount:edge.trackCount,trackId:t.id,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up'},[edge],null,'either').length))
}
export function railTimetableTrackError(network,from,to,model,trackId){
 const edge=network.sections.find(e=>e.id===sectionKey(from,to)),label=from+' → '+to+' : '
 if(!edge)return label+'연결된 역간 구간이 없습니다.'
 const direction=edge.a===from?'forward':'reverse',directional=edge.tracks.filter(t=>t.direction==='both'||t.direction===direction),kind=previewTrainKind(model.kind)
 if(!directional.length)return label+(edge.trackCount===1?'단선의 통행 방향이 맞지 않습니다. 양방향 설정을 확인해 주세요.':'이 방향으로 통행 가능한 선로가 없습니다.')
 const eligible=directional.filter(t=>t.types.includes(kind.trackType))
 if(!eligible.length)return label+'선로에 '+kind.trackType+' 통행 허용이 필요합니다.'
 return label+trackId+'번 선로를 사용할 수 없습니다. 사용 가능한 선로: '+eligible.map(t=>t.id+'번').join(', ')
}
// Until acceleration and finer block geometry are configured, use the
// most restrictive known speed as an estimate; unknown distance defaults to one minute.
export function defaultRailTravelMinutes(edge,trackId,model){
 const km=Number(edge?.distanceKm),track=edge?.tracks?.find(t=>t.id===trackId),speeds=[model?.maxSpeed,track?.speed].filter(v=>Number.isFinite(v)&&v>0)
 return Number.isFinite(km)&&km>0&&speeds.length?Math.max(1,Math.ceil(km*60/Math.min(...speeds)-1e-8)):1
}
// Passenger dwell is opt-in in the timetable, even for local trains.
export function defaultRailDwell(){return 0}
function timetableLegAt(row,network,model,i){
 if(i<0||i>=row.legs.length)return null
 const from=row.path[i],to=row.path[i+1],edge=network.sections.find(e=>e.id===sectionKey(from,to)),options=allowedTimetableTracks(network,from,to,model)
 if(!edge)return null
 const trackId=options.find(t=>t.id===row.legs[i]?.trackId)?.id??(options.length===1?options[0].id:null)
 if(!trackId)return null
 return {sectionId:edge.id,trackId,trackCount:edge.trackCount,from,to,direction:i<row.turnIndex?'forward':'reverse',travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up'}
}
function turnbackStationTracks(node,mode){
 const cfg=node?.stationLayout?.turnbacks?.[mode],tracks=(node?.stationLayout?.tracks??[]).filter(t=>!['siding','turnback'].includes(t.role))
 if(!cfg?.count||!tracks.length)return []
 const connected=tracks.filter(t=>cfg.trackIds?.includes(t.id));if(!connected.length)connected.push(tracks[0])
 if(cfg.connection==='crossover'&&connected.length<2){const other=tracks.find(t=>!connected.includes(t));if(other)connected.push(other)}
 return connected.map(t=>t.id)
}
export function railTimetableStationChoices(row,network,model,i,requirePlatform=false){
 const node=network.stations.find(n=>n.name===row.path[i]),tracks=node?.stationLayout?.tracks
 if(!model||!['station','passing'].includes(node?.type)||!tracks?.length||requirePlatform&&(node.type!=='station'||model.kind==='freight'||model.platform==='none'))return []
 const incoming=timetableLegAt(row,network,model,i-1),outgoing=timetableLegAt(row,network,model,i)
 const options=leg=>requirePlatform?railStationTrackOptions(node,leg,network.sections,model,true):railStationAccessibleTracks(node,leg,network.sections,model,(i===0||i===row.turnIndex||i===row.path.length-1)?'either':'pass')
 const a=incoming?options(incoming):null,b=outgoing?options(outgoing):null
 let ids
 if(i===row.turnIndex&&['up','down'].includes(row.turnMode))ids=(a??[]).filter(id=>turnbackStationTracks(node,row.turnMode).includes(id))
 else if(i===row.turnIndex&&row.turnMode==='station'&&terminalCrossoverTrack(node,network.sections,incoming,outgoing))ids=a??[]
 else ids=a&&b?a.filter(id=>b.includes(id)):a??b??[]
 return ids.map(id=>tracks.find(t=>t.id===id)).filter(Boolean)
}
export function railTimetablePlatformChoices(row,network,model,i){return railTimetableStationChoices(row,network,model,i,true)}
export function automaticRailTurnback(network,path,model){
 const name=path.at(-1),node=network.stations.find(n=>n.name===name),edge=network.sections.find(e=>e.id===sectionKey(path.at(-2),name)),direction=(edge?.topologyTo??edge?.b)===name?'down':'up',other=direction==='down'?'up':'down'
 const mode=node?.stationLayout?.turnbacks?.[direction]?.count?direction:node?.stationLayout?.turnbacks?.[other]?.count?other:'station'
 return {turnMode:mode,turnTrack:1,turnMinutes:node?.turnMinutes??2,turnWaitOnly:true}
}
function automaticLegChoices(row,network,model,i){
 if(i<0||i>=row.path.length-1)return []
 const from=row.path[i],to=row.path[i+1],edge=network.sections.find(e=>e.id===sectionKey(from,to))
 return allowedTimetableTracks(network,from,to,model).map(t=>({sectionId:edge.id,trackId:t.id,trackCount:edge.trackCount,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up',direction:i<row.turnIndex?'forward':'reverse',minutes:defaultRailTravelMinutes(edge,t.id,model),autoMinutes:true}))
}
function automaticVisitTracks(row,network,model,i,node,incoming,outgoing,stop){
 const terminal=i===row.turnIndex,either=i===0||i===row.path.length-1||terminal
 const options=leg=>stop?railStationTrackOptions(node,leg,network.sections,model,true):railStationAccessibleTracks(node,leg,network.sections,model,either?'either':'pass')
 const a=incoming?options(incoming):null,b=outgoing?options(outgoing):null
 if(terminal&&['up','down'].includes(row.turnMode)){
  const connected=turnbackStationTracks(node,row.turnMode),departure=outgoing?railStationAccessibleTracks(node,outgoing,network.sections,model,'either'):[]
  return departure.some(id=>connected.includes(id))?(a??[]).filter(id=>connected.includes(id)):[]
 }
 if(terminal&&row.turnMode==='station'&&terminalCrossoverTrack(node,network.sections,incoming,outgoing))return railStationAccessibleTracks(node,outgoing,network.sections,model,'either').length?a??[]:[]
 return a&&b?a.filter(id=>b.includes(id)):a??b??[]
}
function automaticVisitAllowed(row,network,model,i,incoming,outgoing,stop,ignoreStopTrack=false){
 const node=network.stations.find(n=>n.name===row.path[i])
 if(!node)return false
 const terminal=i===row.turnIndex||i===row.path.length-1,explicit=(stop||terminal)&&!ignoreStopTrack?row.stopTracks?.[i]??0:0,requiresPlatform=stop||!!explicit
 if(!node.stationLayout?.tracks?.length)return !explicit&&(!stop||railStationCanStop(node,model,incoming??outgoing,{allowUnconfigured:true}))
 if(!['station','passing'].includes(node.type)&&!node.stationLayout.approachLinks?.length)return !requiresPlatform
 const ids=automaticVisitTracks(row,network,model,i,node,incoming,outgoing,requiresPlatform)
 return explicit?ids.includes(explicit):ids.length>0
}
export function railOperationStopChoice(options,explicit,kind){
 if(!options?.stop)return false
 if(!options?.pass)return true
 return explicit??(kind==='metro-local')
}
export function automaticRailStationOptions(row,network,model,i){
 if(!model||!row.path?.length)return {pass:false,stop:false}
 const a=i===0?[null]:automaticLegChoices(row,network,model,i-1),b=i===row.path.length-1?[null]:automaticLegChoices(row,network,model,i)
 const supports=stop=>a.some(x=>b.some(y=>automaticVisitAllowed(row,network,model,i,x,y,stop,true)))
 return {pass:supports(false),stop:supports(true)}
}
// Choices for a stopping visit must be reachable from both neighboring legs,
// obey the train/platform rules and allow its terminal turnback where applicable.
export function automaticRailStopTrackChoices(row,network,model,i){
 const node=network.stations.find(n=>n.name===row.path?.[i]);if(!model||node?.type!=='station'||!node.stationLayout?.tracks?.length)return []
 const a=i===0?[null]:automaticLegChoices(row,network,model,i-1),b=i===row.path.length-1?[null]:automaticLegChoices(row,network,model,i),ids=new Set()
 for(const x of a)for(const y of b)for(const id of automaticVisitTracks(row,network,model,i,node,x,y,true))ids.add(id)
 return node.stationLayout.tracks.filter(t=>ids.has(t.id))
}
// Pick through tracks over the whole path, not independently at each section.
// Every pair must have a physically continuous, permitted station lane.
export function buildAutomaticRailLegs(row,network,model){
 if(!model||row.path?.length<2)return {error:'출발역·종착역·운행 열차를 확인해 주세요.'}
 let states=[{last:null,legs:[],cost:0}]
 for(let i=0;i<row.path.length-1;i++){
  const candidates=automaticLegChoices(row,network,model,i),next=[]
  if(!candidates.length)return {error:row.path[i]+' → '+row.path[i+1]+' : 운행할 수 있는 구간 선로가 없습니다.'}
  for(const leg of candidates){let best=null
   for(const state of states){if(!automaticVisitAllowed(row,network,model,i,state.last,leg,row.dwell[i]>0))continue
    const cost=state.cost+(leg.trackId===row.legs?.[i]?.trackId?0:1)+leg.trackId/1000
    if(!best||cost<best.cost)best={last:leg,legs:[...state.legs,{trackId:leg.trackId,minutes:leg.minutes,autoMinutes:true}],cost}
   }
   if(best)next.push(best)
  }
  if(!next.length)return {error:row.path[i]+' · '+((row.dwell[i]>0||i===row.turnIndex)&&row.stopTracks?.[i]?row.stopTracks[i]+'번 정차선':row.dwell[i]>0?'정차':'통과')+' ('+(row.path[i-1]??'출발')+' → '+row.path[i+1]+') : 정차·통과 규칙에 맞는 연결 선로가 없습니다.'}
  states=next
 }
 const best=states.filter(x=>automaticVisitAllowed(row,network,model,row.path.length-1,x.last,null,false)).sort((a,b)=>a.cost-b.cost)[0]
 return best?{legs:best.legs}:{error:row.path.at(-1)+(row.stopTracks?.at(-1)?' · '+row.stopTracks.at(-1)+'번 지정 정차선에 진입할 수 없습니다.':' : 진입 가능한 선로가 없습니다.')}
}
export function railOperationFormationList(row,model){return row?.formationCars?.length?[...row.formationCars]:[model?.cars??6]}
export function resolveRailTimetable(raw,network,models){
 const row=normalizeRailTimetable(raw);if(!row)return {error:'시간표 형식을 확인해 주세요.'}
 const registered=models.find(t=>t.id===row.modelId);if(!registered)return {error:'등록 열차가 삭제되었거나 없습니다.'}
 const model=row.formationCars?{...registered,cars:Math.max(...row.formationCars)}:registered
 const nodes=new Map(network.stations.map(n=>[n.name,n])),edges=new Map(network.sections.map(e=>[e.id,e]))
 if(row.autoRoute){row.dwell=row.dwell.map((n,i)=>{if(nodes.get(row.path[i])?.type==='construction')return 0;if(i===0||i===row.path.length-1)return n>0?nodes.get(row.path[i])?.stopMinutes??1:0;const opt=automaticRailStationOptions(row,network,model,i);return n>0||(!opt.pass&&opt.stop)?nodes.get(row.path[i])?.stopMinutes??1:0});row.turnMinutes=nodes.get(row.path[row.turnIndex])?.turnMinutes??2;const automatic=buildAutomaticRailLegs(row,network,model);if(automatic.error)return automatic;row.legs=automatic.legs;delete row.stationTracks}
 const trackChanges=[]
 row.legs=row.legs.map((leg,i)=>{const from=row.path[i],to=row.path[i+1],options=allowedTimetableTracks(network,from,to,model),trackId=options.length===1&&!options.some(t=>t.id===leg.trackId)?options[0].id:leg.trackId;if(trackId!==leg.trackId)trackChanges.push({from,to,oldTrackId:leg.trackId,trackId});return {...leg,trackId,...(leg.autoMinutes?{minutes:defaultRailTravelMinutes(edges.get(sectionKey(from,to)),trackId,model)}:{})}})
 const cycleMinutes=row.legs.reduce((sum,l)=>sum+l.minutes,0)+row.dwell.reduce((sum,n)=>sum+n,0)+row.turnMinutes+(row.turnWaitOnly&&['up','down'].includes(row.turnMode)?1:0)
 if(row.legs.some(l=>l.minutes>720)||cycleMinutes>=DAY)return {error:'거리·속도 기준 이동시간 또는 왕복시간이 등록 가능한 범위를 초과합니다.'}
 if(row.autoHeadway&&row.autoHeadway<cycleMinutes)delete row.autoHeadway
 if(nodes.get(row.path[0])?.type!=='station')return {error:'운영역을 출발역으로 지정해 주세요.'}
 const turnNode=nodes.get(row.path[row.turnIndex])
 if(row.turnMode==='yard'&&(turnNode?.type!=='turnback'||!turnNode.stationLayout?.tracks?.some(t=>t.id===row.turnTrack&&t.role==='turnback'&&(!t.approach||t.approach===sectionKey(row.path[row.turnIndex-1],turnNode.name)))))return {error:'회차유치선을 확인해 주세요.'}
 if(row.turnMode==='station'&&turnNode?.type!=='station')return {error:'회차할 운영역을 선택해 주세요.'}
 if(['up','down'].includes(row.turnMode)&&(!(turnNode?.stationLayout?.turnbacks?.[row.turnMode]?.count>=row.turnTrack)))return {error:'역 접근 회차선 설정을 확인해 주세요.'}
 const selectedStationTracks=new Map()
 for(let i=0;i<row.path.length;i++){
  const isTerminal=i===row.turnIndex,terminal=isTerminal||i===row.path.length-1,explicit=row.autoRoute?(row.dwell[i]>0||terminal?row.stopTracks?.[i]??0:0):row.stationTracks?.[i]??0,node=nodes.get(row.path[i]),needsPlatform=i===0?row.dwell[i]>0&&model.kind!=='freight'&&model.platform!=='none':row.dwell[i]>0||row.autoRoute&&terminal&&!!explicit
  if(!explicit&&!(isTerminal&&row.dwell[i]>0&&node?.stationLayout?.tracks?.length))continue
  const choices=railTimetableStationChoices(row,network,model,i,needsPlatform)
  if(explicit){if(!choices.some(t=>t.id===explicit))return {error:row.path[i]+' : 지정한 '+explicit+'번 '+(needsPlatform?'승강장에 정차':'선로를 통과하거나 진출입')+'할 수 없습니다.'};selectedStationTracks.set(i,explicit)}
  else if(choices.length){const incoming=timetableLegAt(row,network,model,i-1),base=stationTrackForLeg(node,incoming,network.sections.find(e=>e.id===incoming?.sectionId));if(!choices.some(t=>t.id===base?.id))selectedStationTracks.set(i,choices[0].id)}
 }
 let at=parseRailTime(row.departure)??0;const origin=at;const intervals=[],resources=[],flexVisits=[],calls=[{station:row.path[0],arrival:at-row.dwell[0],departure:at,stop:row.dwell[0]>0}]
 for(let i=0;i<row.legs.length;i++){
  const from=row.path[i],to=row.path[i+1],edge=edges.get(sectionKey(from,to)),leg=row.legs[i],node=nodes.get(to),fromNode=nodes.get(from)
  if(!edge||!node||!fromNode||!allowedTimetableTracks(network,from,to,model).some(t=>t.id===leg.trackId))return {error:railTimetableTrackError(network,from,to,model,leg.trackId)}
  if(i>0&&i!==row.turnIndex&&fromNode.type==='turnback'&&!fromNode.stationLayout?.tracks?.some(t=>t.end==='through'))return {error:from+' : 종단 회차유치선은 통과할 수 없습니다.'}
  const move={sectionId:edge.id,trackId:leg.trackId,trackCount:edge.trackCount,blocks:railTrackBlockRanges(edge,leg.trackId,from),distanceKm:edge.distanceKm??null,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up',start:at,end:at+leg.minutes,direction:i<row.turnIndex?'forward':'reverse',originVisit:i,arrivalVisit:i+1,...(selectedStationTracks.has(i)&&!(i===row.turnIndex&&['up','down'].includes(row.turnMode))?{originStationTrack:selectedStationTracks.get(i)}:{}),...(selectedStationTracks.has(i+1)?{arrivalStationTrack:selectedStationTracks.get(i+1)}:{})}
  if(i===row.turnIndex&&row.turnMode==='station'){
   const previous=intervals.findLast(l=>!l.dwell),track=terminalCrossoverTrack(fromNode,network.sections,previous,move)
   if(track){move.terminalArrivalTrack=track;for(let crossed=Math.min(track,leg.trackId);crossed<=Math.max(track,leg.trackId);crossed++)if(crossed!==leg.trackId)resources.push({key:railBoundaryBlockKey(edge,crossed,from),start:move.start,end:move.start+leg.minutes*(move.blocks[0].end*.5)});const slot=railStationLaneKey(fromNode,previous,{override:previous?.arrivalStationTrack});if(slot)resources.push({key:JSON.stringify(['station',slot]),start:move.start,end:move.start+leg.minutes*move.blocks[0].end*.5})}
  }
  if(row.turnMode==='yard'&&(i+1===row.turnIndex||i===row.turnIndex)){move.yard=row.path[row.turnIndex];move.yardTrack=row.turnTrack}
  const fromThroat=transitionThroatKey(fromNode,network.sections,move),toThroat=transitionThroatKey(node,network.sections,move)
  if(fromThroat)resources.push({key:fromThroat,start:move.start,end:move.start+leg.minutes*.5})
  if(toThroat)resources.push({key:toThroat,start:move.end-leg.minutes*(1-move.blocks.at(-1).start)*.5,end:move.end})
  intervals.push(move);at=move.end
  const originSlot=railStationLaneKey(fromNode,move,{override:move.yard===from?move.yardTrack:move.originStationTrack??null}),arrivalSlot=railStationLaneKey(node,move,{override:move.yard===to?move.yardTrack:move.arrivalStationTrack??null})
  if(originSlot)resources.push({key:JSON.stringify(['station',originSlot]),start:move.start-(i===0?row.dwell[0]:0),end:move.start+leg.minutes*move.blocks[0].end*.25,visit:i})
  if(i===0&&row.dwell[0])intervals.splice(0,0,{...move,start:at-leg.minutes-row.dwell[0],end:at-leg.minutes,station:from,dwell:true,originHold:true,stationVisit:i,key:JSON.stringify(['station',originSlot])})
  if(arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:move.end-leg.minutes*(1-move.blocks.at(-1).start)*.25,end:move.end,visit:i+1})
  const turn=i+1===row.turnIndex,stopDuration=row.dwell[i+1],turnDuration=turn?row.turnMinutes:0,attached=turn&&['up','down'].includes(row.turnMode),duration=stopDuration+turnDuration+(attached&&row.turnWaitOnly?1:0)
  if(stopDuration>0&&!(move.arrivalStationTrack?railStationCanStop(node,model,move,{override:move.arrivalStationTrack}):node.stationLayout?.tracks?.length&&!turn?railStationTrackOptions(node,move,network.sections,model,true).length:railStationCanStop(node,model,move,{allowUnconfigured:true})))return {error:to+' : 여객 정차를 설정할 수 없는 위치입니다.'}
  calls.push({station:to,arrival:at,departure:at+duration,stop:stopDuration>0,turn})
  if(stopDuration)intervals.push({...move,start:at,end:at+stopDuration,station:to,dwell:true,turn:null,turnTrack:row.turnTrack,stationVisit:i+1,...(arrivalSlot?{key:JSON.stringify(['station',arrivalSlot])}:{})})
  if(attached){
   const travel=row.turnWaitOnly ? .5 : Math.min(.5,turnDuration*.2),enterAt=at+stopDuration,waitAt=enterAt+travel,exitAt=at+duration-travel,end=at+duration,key=JSON.stringify(['station',JSON.stringify([to,'turnback:'+row.turnMode+':'+row.turnTrack])]),count=turnNode.stationLayout.turnbacks[row.turnMode].count,flex=count>1,common={...move,station:to,dwell:true,turn:row.turnMode,turnTrack:row.turnTrack,turnFlex:flex}
   if(flex){const ids=[row.turnTrack,...Array.from({length:count},(_,i)=>i+1).filter(i=>i!==row.turnTrack)];flexVisits.push({id:'turn',name:to,start:enterAt,end,candidates:ids.map(track=>({track,key:JSON.stringify(['station',JSON.stringify([to,'turnback:'+row.turnMode+':'+track])])}))})}
   intervals.push({...common,start:enterAt,end:waitAt,turnPhase:'enter'}, {...common,start:waitAt,end:exitAt,turnPhase:'wait',key,flex}, {...common,start:exitAt,end,turnPhase:'exit'})
   const approach=edges.get(turnNode.stationLayout.turnbacks[row.turnMode].approach);if(approach)for(const track of approach.tracks){const key=railBoundaryBlockKey(approach,track.id,to);resources.push({key,start:enterAt,end:waitAt},{key,start:exitAt,end})}
   if(!flex)resources.push({key,start:enterAt,end})
   if(arrivalSlot){resources.push({key:JSON.stringify(['station',arrivalSlot]),start:at,end:waitAt});resources.push({key:JSON.stringify(['station',arrivalSlot]),start:exitAt,end})}
   const next=row.legs[i+1],nextEdge=edges.get(sectionKey(to,row.path[i+2]));const nextSlot=next&&nextEdge?railStationLaneKey(node,{sectionId:nextEdge.id,trackId:next.trackId,trackCount:nextEdge.trackCount}):null
   if(nextSlot)resources.push({key:JSON.stringify(['station',nextSlot]),start:exitAt,end})
  }else{if(turnDuration)intervals.push({...move,start:at+stopDuration,end:at+duration,station:to,dwell:true,turn:row.turnMode,turnTrack:row.turnTrack,stationVisit:i+1,...(arrivalSlot?{key:JSON.stringify(['station',arrivalSlot])}:{})});if(duration&&arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:at,end:at+duration,visit:i+1})}
  at+=duration
 }
 if(row.autoRoute){
  const last=intervals.findLast(l=>!l.dwell),home=nodes.get(row.path[0]),visit=row.path.length-1,base=home?.turnMinutes??2,rawCycle=at-origin+row.dwell[0]+base,spacing=row.fleetSize?Math.ceil(rawCycle/row.fleetSize):null,hold=base+(spacing?spacing*row.fleetSize-rawCycle:0),slot=railStationLaneKey(home,last,{override:last.arrivalStationTrack});
  if(rawCycle>=DAY||rawCycle+hold-base>=DAY)return {error:'왕복 및 회차시간이 하루를 초과합니다.'}
  calls[visit].departure=at+hold;intervals.push({...last,start:at,end:at+hold,station:home.name,dwell:true,turn:'station',stationVisit:visit,key:JSON.stringify(['station',slot])});if(slot)resources.push({key:JSON.stringify(['station',slot]),start:at,end:at+hold,visit});at+=hold
 }
 const moves=intervals.filter(l=>!l.dwell),flexStation=new Set(),fixedStation=new Map()
 for(let i=0;i<row.path.length;i++){
  const node=nodes.get(row.path[i]),incoming=moves[i-1],outgoing=moves[i]
  if(!['station','passing'].includes(node?.type)&&!node?.stationLayout?.approachLinks?.length||i===row.turnIndex&&(row.turnMode!=='station'||outgoing?.terminalArrivalTrack))continue
  if(selectedStationTracks.has(i)){fixedStation.set(i,selectedStationTracks.get(i));continue}
  const stop=i>0&&row.dwell[i]>0,options=leg=>stop?railStationTrackOptions(node,leg,network.sections,model,true):railStationAccessibleTracks(node,leg,network.sections,model,(i===0||i===row.turnIndex||i===row.path.length-1)?'either':'pass'),a=incoming?options(incoming):null,b=outgoing?options(outgoing):null,ids=a&&b?a.filter(id=>b.includes(id)):a??b??[]
  if(node.stationLayout?.tracks?.length&&!ids.length)return {error:node.name+' : '+(stop?'정차 후 연결할 수 있는 승강장':'통과·진출입이 허용된 선로')+'를 찾을 수 없습니다.'}
  if(ids.length===1){fixedStation.set(i,ids[0]);continue}
  if(ids.length<2)continue
  const ranges=resources.filter(r=>r.visit===i);if(!ranges.length)continue
  flexStation.add(i);flexVisits.push({id:'s:'+i,name:node.name,start:Math.min(...ranges.map(r=>r.start)),end:Math.max(...ranges.map(r=>r.end)),candidates:ids.map(track=>({track,key:JSON.stringify(['station',JSON.stringify([node.name,'station:'+track])])}))})
 }
 const fixedKey=i=>JSON.stringify(['station',JSON.stringify([row.path[i],'station:'+fixedStation.get(i)])])
 const plan={row,model,calls:calls.map((c,i)=>({...c,...(selectedStationTracks.has(i)||fixedStation.has(i)?{platformTrack:selectedStationTracks.get(i)??fixedStation.get(i)}:{})})),trackChanges,intervals:intervals.map(l=>({...l,...(fixedStation.has(l.originVisit)?{originStationTrack:fixedStation.get(l.originVisit)}:{}),...(fixedStation.has(l.arrivalVisit)?{arrivalStationTrack:fixedStation.get(l.arrivalVisit)}:{}),...(l.dwell&&fixedStation.has(l.stationVisit)?{key:fixedKey(l.stationVisit)}:{}),...(l.dwell&&flexStation.has(l.stationVisit)?{flex:true}:{})})),resources:resources.filter(r=>!flexStation.has(r.visit)).map(r=>fixedStation.has(r.visit)?{...r,key:fixedKey(r.visit)}:r),flexVisits,end:at,origin,cycle:at-origin+row.dwell[0]};const departures=railTimetableDepartures(plan)
 const retiringPlan=row.retiring?resolveRailTimetable(row.retiring.row,network,models):null,continuationPlan=row.continuation?resolveRailTimetable(row.continuation.row,network,models):null
 return {...plan,...departures,...(retiringPlan&&!retiringPlan.error?{retiringPlan}:{}),...(continuationPlan&&!continuationPlan.error?{continuationPlan}:{})}
}
const localMinute=ms=>ms/60000+540
export function railTimetableDepartures(plan){
 const row=plan.row,repeat=row.departure===''
 const headway=row.headway??(row.fleetSize?Math.ceil(plan.cycle/row.fleetSize):row.autoHeadway??(repeat||row.autoDispatch?plan.cycle:null))
 const first=repeat&&row.anchorAt?((localMinute(row.anchorAt)%DAY)+DAY)%DAY+row.dwell[0]:plan.origin
 if(headway===null)return {headway:null,departures:[first]}
 // An untimed service begins when saved. Its daily dispatch cycle never puts
 // the next day's first departure closer than the selected headway.
 let last=repeat?first+DAY-headway:DAY-1
 if(row.lastDeparture){last=parseRailTime(row.lastDeparture);if(last<first)last+=DAY}
 last=Math.min(last,first+DAY-headway)
 const departures=[]
 for(let at=first;at<=last+1e-8&&departures.length<DAY;at+=headway)departures.push(at)
 if(!departures.length)departures.push(first)
 return {headway,departures}
}
// Temporal occupancy of each directed block, with a rear-clearance allowance.
function railIntervalOccupancy(interval,model){
 if(interval.flex)return []
 if(interval.key)return [interval]
 const ranges=interval.blocks
 if(!ranges?.length)return [{...interval,key:JSON.stringify([interval.sectionId,interval.trackId])}]
 if(interval.dwell)return [{...interval,key:railBlockAt(ranges,interval.originHold?0:1).key}]
 const duration=interval.end-interval.start,rear=Math.min(.75,((model?.cars??6)*.02)/(interval.distanceKm||1))
 return ranges.map(b=>({...interval,key:b.key,start:interval.start+duration*b.start,end:interval.start+duration*Math.min(1,b.end+(ranges.length>1?rear:0))}))
}
function planOccupancies(plan){return [...plan.intervals.flatMap(i=>railIntervalOccupancy(i,plan.model)),...(plan.resources??[])]}
function blockWindows(plan){
 const map=new Map()
 const starts=plan.departures??railTimetableDepartures(plan).departures
 for(const i of planOccupancies(plan)){
  if(i.flex)continue
  const key=i.key??JSON.stringify([i.sectionId,i.trackId]),rows=map.get(key)??[]
  for(const [index,first] of starts.entries())for(let day=-2;day<=1;day++){
   const shift=first-plan.origin+day*DAY,start=i.start+shift,end=i.end+shift
   if(start<DAY&&end>0)rows.push({start:Math.max(0,start),end:Math.min(DAY,end),instance:day+':'+index})
  }
  map.set(key,rows)
 }
 for(const rows of map.values())rows.sort((a,b)=>a.start-b.start||b.end-a.end)
 return map
}
function resourceLabel(key){const [id,track,block]=JSON.parse(key);return id==='station'?JSON.parse(track)[0]+' 역내 선로':id==='throat'?JSON.parse(track)[0]+' 역 진입부 건넘선':JSON.parse(id).join(' ↔ ')+' '+track+'번 선로'+(block?' '+block+'번 폐색':'')}
function sameServiceConflict(windows){
 for(const [key,rows] of windows){
  let best=null,second=null
  for(const row of rows){
   const previous=best?.instance===row.instance?second:best
   if(previous&&previous.end>row.start+1e-8)return resourceLabel(key)+' 배차간격이 너무 짧아 같은 선로에 열차가 겹칩니다.'
   if(best?.instance===row.instance){if(row.end>best.end)best=row}
   else if(second?.instance===row.instance){if(row.end>second.end)second=row;if(second.end>best.end)[best,second]=[second,best]}
   else if(!best||row.end>best.end){second=best;best=row}else if(!second||row.end>second.end)second=row
  }
 }
 return null
}
// Assign every repeating visit to a physical lane once for the daily cycle.
// Midnight-wrapping visits are reserved first so a train never changes lanes
// midway through a stop merely because another train departed.
export function allocateRailFlexibleLanes(plans){
 const valid=plans.filter(p=>!p.error&&p.row.enabled),assignments=new Map(),visits=[],keys=new Set(),busy=new Map()
 for(const p of valid)for(const v of p.flexVisits??[]){
  for(const c of v.candidates)keys.add(c.key)
  for(const [index,first] of p.departures.entries()){
   const start=((v.start+first-p.origin)%DAY+DAY)%DAY,end=start+v.end-v.start
   const pieces=end>DAY?[{start,end:DAY},{start:0,end:end-DAY}]:[{start,end}]
   visits.push({p,v,index,start,pieces,wrap:end>DAY})
  }
 }
 if(!visits.length)return {assignments}
 for(const p of valid)for(const [key,rows] of blockWindows(p))if(keys.has(key)){const list=busy.get(key)??[];list.push(...rows);busy.set(key,list)}
 for(const [key,rows] of busy){rows.sort((a,b)=>a.start-b.start||b.end-a.end);busy.set(key,mergedWindows(rows))}
 visits.sort((a,b)=>Number(b.wrap)-Number(a.wrap)||a.start-b.start||a.v.candidates.length-b.v.candidates.length||a.p.row.id.localeCompare(b.p.row.id)||a.index-b.index||a.v.id.localeCompare(b.v.id))
 for(const entry of visits){
  const {p,v,index,pieces}=entry,choice=v.candidates.find(c=>pieces.every(w=>!overlapsWindow(busy.get(c.key)??[],w.start,w.end)))
  if(!choice)return {assignments,error:v.name+' · 사용 가능한 역내 선로 또는 회차선이 부족합니다.'}
  const used=busy.get(choice.key)??[];used.push(...pieces);used.sort((a,b)=>a.start-b.start||b.end-a.end);busy.set(choice.key,mergedWindows(used))
  const map=assignments.get(p.row.id)??new Map();map.set(index+':'+v.id,choice);assignments.set(p.row.id,map)
 }
 return {assignments}
}
export function railTimetableConflicts(plan,others){
 if(plan.error||!plan.row.enabled)return null
 // Quickly reject a dispatch interval shorter than a single occupied block.
 if(plan.headway!==null&&plan.departures.length>1){
  for(const [i,leg] of plan.intervals.entries()){
   if(leg.dwell||leg.blocks?.length>1)continue
   const after=plan.intervals[i+1],end=after?.dwell&&!after.key&&after.sectionId===leg.sectionId&&after.trackId===leg.trackId?after.end:leg.end
   if(end-leg.start>plan.headway+1e-8)return leg.from+' ↔ '+leg.to+' 폐색 점유보다 배차간격이 짧습니다.'
  }
 }
 const windows=blockWindows(plan),own=sameServiceConflict(windows);if(own)return own
 for(const other of others){if(other.error||!other.row.enabled||other.row.id===plan.row.id)continue
  const compare=blockWindows(other)
  for(const [key,a] of windows){const b=compare.get(key);if(!b)continue
   let i=0,j=0;while(i<a.length&&j<b.length){if(a[i].start<b[j].end-1e-8&&b[j].start<a[i].end-1e-8)return other.row.name+' · '+resourceLabel(key)+' 운행 시간 중복';if(a[i].end<=b[j].start)i++;else j++}
  }
 }
 return allocateRailFlexibleLanes([...others.filter(p=>!p.error&&p.row.enabled&&p.row.id!==plan.row.id),plan]).error??null
}
// Automatic departures are inserted into the existing daily block and station
// reservations rather than shifting other services. Each offset repeats daily.
function mergedWindows(windows){
 const result=[]
 for(const w of windows){
  const last=result.at(-1)
  if(last&&w.start<=last.end+1e-8)last.end=Math.max(last.end,w.end)
  else result.push({start:w.start,end:w.end})
 }
 return result
}
function overlapsWindow(windows,start,end){
 let lo=0,hi=windows.length
 while(lo<hi){const mid=(lo+hi)>>1;if(windows[mid].end<=start+1e-8)lo=mid+1;else hi=mid}
 return lo<windows.length&&windows[lo].start<end-1e-8
}
function shiftedFits(shared,shift){
 for(const [mine,busy] of shared)for(const w of mine){
  const start=(w.start+shift)%DAY,end=start+w.end-w.start
  if(overlapsWindow(busy,start,Math.min(DAY,end))||end>DAY&&overlapsWindow(busy,0,end-DAY))return false
 }
 return true
}
export function placeUntimedRailTimetable(draft,network,models,others,now){
 const original=resolveRailTimetable(draft,network,models)
 if(original.error)throw Error(original.error)
 if(draft.departure!==''&&!original.row.autoDispatch)return original.row
 const at=Math.trunc(now)
 if(!Number.isSafeInteger(at)||at<=0)throw Error('표준시간을 확인해 주세요.')
 if(draft.anchorAt&&!railTimetableConflicts(original,others))return original.row
 const automatic=original.row.headway==null&&original.row.fleetSize==null
 const row={...original.row,...(automatic?{autoDispatch:true}:{}),...(draft.departure===''?{anchorAt:at}:{})}
 if(!row.enabled)return row
 const occupied=new Map()
 for(const other of others){
  if(other.error||!other.row.enabled||other.row.id===row.id)continue
  for(const [key,rows] of blockWindows(other)){const list=occupied.get(key)??[];list.push(...rows);occupied.set(key,list)}
 }
 for(const [key,rows] of occupied){rows.sort((a,b)=>a.start-b.start||b.end-a.end);occupied.set(key,mergedWindows(rows))}
 // An explicit frequency is never altered. Otherwise use the normal cycle and
 // progressively leave more room for trains already running on the network.
 const fixed=row.headway??(row.fleetSize?original.headway:null)
 const periods=fixed!==null?[fixed]:Array.from({length:Math.floor(DAY/original.cycle)},(_,i)=>(i+1)*original.cycle)
 if(fixed===null&&periods.at(-1)!==DAY)periods.push(DAY)
 let reason=''
 // If even one daily roundtrip cannot be fitted, no denser repetition can fit.
 const feasible=[]
 if(automatic&&draft.departure===''){
  const single=resolveRailTimetable({...row,autoHeadway:DAY},network,models),shared=[]
  for(const [key,rows] of blockWindows(single))if(occupied.has(key))shared.push([mergedWindows(rows),occupied.get(key)])
  for(let step=0;step<DAY*4;step++)if(shiftedFits(shared,step/4))feasible.push(step)
  if(!feasible.length)throw Error('기존 운행과 겹치지 않는 자동 출발 슬롯이 없습니다. 배차간격이나 운행 선로를 조정해 주세요.')
 }
 for(const headway of periods){
  const candidate={...row,...(automatic?{autoHeadway:headway}:{} )}
  const plan=resolveRailTimetable(candidate,network,models)
  if(plan.error)throw Error(plan.error)
  const own=railTimetableConflicts(plan,[])
  if(own){reason=own;continue}
  const shared=[]
  for(const [key,rows] of blockWindows(plan))if(occupied.has(key))shared.push([mergedWindows(rows),occupied.get(key)])
  // A quarter minute matches the finest clearance reservation in the model.
  // Search up to the next full day, retaining the original clock seconds.
  const phaseSteps=draft.departure===''?(DAY%headway===0?headway*4:DAY*4):1
  const steps=automatic&&draft.departure===''?feasible.filter(step=>step<phaseSteps):Array.from({length:phaseSteps},(_,i)=>i)
  for(const step of steps){
   const shift=step/4
   if(!shiftedFits(shared,shift))continue
   const placed=resolveRailTimetable({...candidate,...(draft.departure===''?{anchorAt:at+step*15000}:{})},network,models)
   if(!placed.error&&!railTimetableConflicts(placed,others))return placed.row
  }
 }
 throw Error(reason&&fixed!==null?reason:'기존 운행과 겹치지 않는 자동 출발 슬롯이 없습니다. 배차간격이나 운행 선로를 조정해 주세요.')
}
// Recommend the largest fleet that can keep its evenly spaced circulation
// without violating the currently configured physical reservations.
export function recommendRailFleet(draft,network,models,others,now){
 const cleanDraft={...draft,name:draft.name||'추천 운행',id:draft.id||'draft',headway:null,fleetSize:null,autoDispatch:true,autoHeadway:null,anchorAt:null,enabled:true,lastDeparture:draft.departure?draft.lastDeparture:''}
 const plan=resolveRailTimetable(cleanDraft,network,models);if(plan.error)return null
 const longest=Math.max(1,...planOccupancies(plan).map(i=>i.end-i.start)),minInterval=Math.ceil(longest)
 const tried=new Set()
 for(let fleet=Math.min(120,Math.ceil(plan.cycle/minInterval));fleet>=1;fleet--){
  const candidate={...cleanDraft,fleetSize:fleet,autoDispatch:false},p=resolveRailTimetable(candidate,network,models)
  if(p.error||tried.has(p.headway))continue
  tried.add(p.headway)
  if(railTimetableConflicts(p,[]))continue
  try{
   const placed=candidate.departure?(railTimetableConflicts(p,others)?null:p.row):placeUntimedRailTimetable(candidate,network,models,others,now)
   if(!placed)continue
   const chosen=resolveRailTimetable(placed,network,models)
   return {fleet:Math.min(chosen.departures.length,Math.ceil(chosen.cycle/chosen.headway)),headway:chosen.headway}
  }catch{}
 }
 return null
}
export function upsertRailTimetable(source,draft,network,models){
 const plan=resolveRailTimetable(draft,network,models);if(plan.error)throw Error(plan.error)
 const rows=readRailTimetables(source),conflict=railTimetableConflicts(plan,rows.map(t=>resolveRailTimetable(t,network,models)));if(conflict)throw Error(conflict)
 const i=rows.findIndex(t=>t.id===plan.row.id);if(i<0)rows.push(plan.row);else rows[i]=plan.row
 return {...source,railTimetables:rows}
}
// Register automatically allocated fleets without interrupting vehicles that
// already began a round trip. On a congested network, re-space the automatic
// services at a shared cutover; excess vehicles retire after their old run.
// Keep in-flight round trips until their safe completion, then allocate a
// shared departure spacing from actual block capacity instead of the sum of
// every route's full roundtrip time.
function railRetirement(row,network,models,now,continuation=null){
 if(!row||!row.enabled)return null
 const prior=row.retiring&&now<row.retiring.until?row.retiring.row:row,cutoffAt=row.retiring&&now<row.retiring.until?row.retiring.cutoffAt:now,plan=resolveRailTimetable(prior,network,models)
 if(plan.error)return null
 const excluded=continuation?.departureAt??row.retiring?.excludeDepartureAt
 const active=activeRailTimetables([plan],now).filter(t=>t.departureAt-prior.dwell[0]*60000<=cutoffAt&&(excluded===undefined||Math.abs(t.departureAt-excluded)>2))
 const until=Math.max(now,...active.map(t=>Math.ceil(t.departureAt+(plan.end-plan.origin)*60000)))
 return until>now?{row:{...prior,retiring:undefined,continuation:undefined},cutoffAt:Math.trunc(cutoffAt),until,...(excluded!==undefined?{excludeDepartureAt:excluded}:{})}:null
}
function cleanAutomaticOperation(row){return {...row,autoRoute:true,autoFleet:true,autoDispatch:false,headway:null,fleetSize:null,autoHeadway:null,anchorAt:undefined,retiring:undefined,continuation:undefined}}
// When the edited service extends the same outward line, a train already
// running towards the former terminus can continue on its original departure.
// Other active trains finish their previous trips; the new periodic service
// begins only after all retained work has cleared the line.
function railExtensionContinuation(previous,draft,network,models,now,otherRows){
 if(!previous||!draft?.enabled)return null
 if(previous.continuation&&now<previous.continuation.until)return previous.continuation
 if(previous.retiring&&now<previous.retiring.until)return null
 const before=previous.path.slice(0,previous.turnIndex+1),after=draft.path.slice(0,draft.turnIndex+1)
 if(previous.modelId!==draft.modelId||after.length<=before.length||!before.every((n,i)=>n===after[i]))return null
 const old=resolveRailTimetable(previous,network,models)
 if(old.error)return null
 const active=activeRailTimetables([old],now),others=otherRows.map(r=>resolveRailTimetable(r,network,models)).filter(p=>!p.error)
 for(const train of active.filter(t=>t.direction==='forward'&&!t.turn&&t.leg?.arrivalVisit<=previous.turnIndex&&!(t.leg.dwell&&t.leg.arrivalVisit===previous.turnIndex)).sort((a,b)=>a.departureAt-b.departureAt)){
  const r={...cleanAutomaticOperation(draft),id:'extension:'+draft.id,autoFleet:false,formationCars:[train.cars],departure:''}
  const p=resolveRailTimetable(r,network,models);if(p.error)continue
  const oldMoves=old.intervals.filter(i=>!i.dwell&&i.direction==='forward'),newMoves=p.intervals.filter(i=>!i.dwell&&i.direction==='forward')
  // Never teleport an already running train if the previous segment's
  // distance, stop order, or selected mainline was simultaneously changed.
  if(!oldMoves.every((m,i)=>newMoves[i]&&m.from===newMoves[i].from&&m.to===newMoves[i].to&&m.trackId===newMoves[i].trackId&&Math.abs(m.start-old.origin-(newMoves[i].start-p.origin))<1e-8&&Math.abs(m.end-old.origin-(newMoves[i].end-p.origin))<1e-8))continue
  const phase=((localMinute(train.departureAt)%DAY)+DAY)%DAY,one={...p,headway:null,departures:[phase]}
  const existing=active.filter(t=>t.departureAt!==train.departureAt)
  const oldActive=existing.length?[{...old,row:{...old.row,id:'old:'+old.row.id},headway:null,departures:existing.map(t=>((localMinute(t.departureAt)%DAY)+DAY)%DAY)}]:[]
  if(railTimetableConflicts(one,[...others,...oldActive]))continue
  const allocation=allocateRailFlexibleLanes([one,...others,...oldActive]),assigned=allocation.assignments.get(one.row.id)
  if(allocation.error)continue
  const stationTracks=p.calls.map((c,i)=>assigned?.get('0:s:'+i)?.track??c.platformTrack??0),turnTrack=assigned?.get('0:turn')?.track??p.row.turnTrack
  const fixed={...p.row,autoRoute:false,stationTracks,turnTrack},checked=resolveRailTimetable(fixed,network,models)
  if(checked.error)continue
  const fixedOne={...checked,headway:null,departures:[phase]}
  if(railTimetableConflicts(fixedOne,[...others,...oldActive]))continue
  return {row:checked.row,departureAt:Math.round(train.departureAt),until:Math.ceil(train.departureAt+(checked.end-checked.origin)*60000),trainId:train.id}
 }
 return null
}
export function rebalanceRailOperations(source,network,models,now,draft=null){
 const rows=readRailTimetables(source),all=draft?[...rows.filter(r=>r.id!==draft.id),{...draft,autoRoute:true,autoFleet:true}]:rows
 const automatic=all.filter(r=>r.autoRoute&&r.autoFleet&&r.enabled),manual=all.filter(r=>!automatic.includes(r))
 if(!automatic.length)return {source:{...source,railTimetables:all},schedule:draft?all.find(r=>r.id===draft.id):null}
 const continuations=new Map(rows.filter(r=>r.continuation&&now<r.continuation.until).map(r=>[r.id,r.continuation]))
 if(draft){const prior=rows.find(r=>r.id===draft.id),extension=railExtensionContinuation(prior,draft,network,models,now,rows.filter(r=>r.id!==draft.id));if(extension)continuations.set(draft.id,extension)}
 const old=new Map(rows.filter(r=>automatic.some(a=>a.id===r.id)).map(r=>[r.id,railRetirement(r,network,models,now,continuations.get(r.id))]))
 const clean=[],skipped=[]
 for(const row of automatic){const r=cleanAutomaticOperation(row),plan=resolveRailTimetable({...r,headway:DAY},network,models);if(plan.error){if(row.id===draft?.id)throw Error(plan.error);skipped.push({id:row.id,name:row.name,error:plan.error});continue}clean.push({r,plan})}
 if(!clean.length)return {source:{...source,railTimetables:all},schedule:draft?all.find(r=>r.id===draft.id):null,skipped}
 // Routes on disjoint tracks should never inherit each other's slowest headway.
 // Flexible station lanes are included so shared platforms still get coordinated.
 const keys=entry=>new Set([...planOccupancies(entry.plan).map(w=>w.key),...(entry.plan.flexVisits??[]).flatMap(v=>v.candidates.map(c=>c.key))].filter(Boolean))
 const groups=[]
 for(const entry of clean){
  const resources=keys(entry),touch=groups.filter(g=>[...resources].some(k=>g.resources.has(k)))
  if(!touch.length)groups.push({entries:[entry],resources})
  else{const first=touch[0];first.entries.push(entry);for(const k of resources)first.resources.add(k);for(const other of touch.slice(1)){first.entries.push(...other.entries);for(const k of other.resources)first.resources.add(k);groups.splice(groups.indexOf(other),1)}}
 }
 const fixed=manual.map(r=>resolveRailTimetable(r,network,models)),result=new Map()
 for(const group of groups){
  const entries=group.entries,cutover=Math.max(now,...entries.map(e=>Math.max(old.get(e.r.id)?.until??now,continuations.get(e.r.id)?.until??now)))
  const total=new Map()
  for(const {plan} of entries){
   const own=new Map()
   for(const w of planOccupancies(plan)){if(w.flex)continue;const list=own.get(w.key)??[];list.push({start:w.start,end:w.end});own.set(w.key,list)}
   for(const [key,list] of own){list.sort((a,b)=>a.start-b.start);const time=mergedWindows(list).reduce((n,w)=>n+w.end-w.start,0);total.set(key,(total.get(key)??0)+time)}
  }
  const first=Math.max(1,Math.min(DAY,Math.ceil(Math.max(1,...total.values())))),periods=new Set()
  for(let i=0;i<8&&first+i<DAY;i++)periods.add(first+i)
  for(let p=Math.ceil(first*1.2);p<DAY;p=Math.max(p+1,Math.ceil(p*1.25)))periods.add(p)
  // Keep previously valid periods as candidates and include day divisors; the
  // latter avoid wasteful gaps from midnight wrap and periodic phase alignment.
  for(const {r} of entries){const previous=rows.find(x=>x.id===r.id),prior=previous&&resolveRailTimetable(previous,network,models);if(prior?.headway>=first)periods.add(prior.headway)}
  for(let h=first;h<DAY;h++)if(DAY%h===0)periods.add(h)
  periods.add(DAY)
  const order=[...entries].sort((a,b)=>b.plan.cycle-a.plan.cycle||a.r.id.localeCompare(b.r.id))
  let reason='자동 배차 가능한 시간대를 찾지 못했습니다.',solution=null
  for(const headway of [...periods].sort((a,b)=>a-b)){
   const accepted=[...fixed],candidate=new Map();let failed=false
   for(const {r} of order){
    try{const placed=placeUntimedRailTimetable({...r,headway},network,models,accepted,cutover);candidate.set(r.id,placed);accepted.push(resolveRailTimetable(placed,network,models))}
    catch(e){reason=e.message;failed=true;break}
   }
   if(!failed){solution=candidate;break}
  }
  if(!solution)throw Error(reason)
  // Starting with a fair feasible shared cadence, fill remaining capacity by
  // subdividing the same periodic slots. Only keep faster schedules that pass
  // the complete occupancy and flexible-lane conflict check.
  for(const {r,plan:base} of order){
   const placed=solution.get(r.id),period=placed.headway,minimum=Math.max(1,Math.ceil(Math.max(1,...planOccupancies(base).map(w=>w.end-w.start))))
   const divisors=[]
   for(let h=minimum;h<period;h++)if(period%h===0)divisors.push(h)
   const others=[...fixed,...[...solution.values()].filter(s=>s.id!==r.id).map(s=>resolveRailTimetable(s,network,models))]
   const dedicated=base.intervals.filter(i=>!i.dwell).every(i=>{const e=network.sections.find(e=>e.id===i.sectionId);return e?.trackCount>1&&e.tracks.find(t=>t.id===i.trackId)?.direction!=='both'})
   let searched=0
   for(const h of divisors){
    const faster={...placed,headway:h},p=resolveRailTimetable(faster,network,models)
    if(!p.error&&!railTimetableConflicts(p,others)){solution.set(r.id,p.row);break}
    // A dedicated double-track service can usually use a different departure
    // phase from a slow single-track through service; try those spare slots.
    if(dedicated&&searched++<5){try{const shifted=placeUntimedRailTimetable({...r,headway:h},network,models,others,cutover);solution.set(r.id,shifted);break}catch{}}
   }
  }
  for(const [id,placed] of solution){const retiring=old.get(id),continuation=continuations.get(id);result.set(id,{...placed,...(retiring?{retiring}:{}),...(continuation?{continuation}:{})})}
 }
 const newRows=all.map(r=>result.get(r.id)??r);return {source:{...source,railTimetables:newRows},schedule:draft?result.get(draft.id)??newRows.find(r=>r.id===draft.id):null,skipped}
}
export function registerAutomaticRailOperation(source,draft,network,models,now){
 const rows=readRailTimetables(source),previous=rows.find(r=>r.id===draft.id),base={...cleanAutomaticOperation(draft),autoDispatch:true}
 // Allocate all enabled automatic routes together, so a single long route
 // cannot monopolize the block capacity or leave other services dormant.
 if(rows.some(r=>r.id!==draft.id&&r.autoRoute&&r.autoFleet&&r.enabled))return rebalanceRailOperations(source,network,models,now,base)
 const otherRows=rows.filter(r=>r.id!==draft.id),continuation=railExtensionContinuation(previous,base,network,models,now,otherRows),prior=railRetirement(previous,network,models,now,continuation),start=Math.max(now,prior?.until??now,continuation?.until??now),others=otherRows.map(r=>resolveRailTimetable(r,network,models))
 const recommended=recommendRailFleet(base,network,models,others,start)
 let placed
 if(recommended)try{placed=placeUntimedRailTimetable({...base,fleetSize:recommended.fleet,autoDispatch:false},network,models,others,start)}catch{}
 placed??=placeUntimedRailTimetable(base,network,models,others,start)
 const schedule={...placed,...(prior?{retiring:prior}:{}),...(continuation?{continuation}:{})}
 return {source:upsertRailTimetable(source,schedule,network,models),schedule}
}
export function removeRailTimetable(source,id){return {...source,railTimetables:readRailTimetables(source).filter(t=>t.id!==id)}}
export function railRetiringTerminalNeeded(plan,now){
 const old=plan?.retiringPlan,retiring=plan?.row?.retiring;if(!old||!retiring||now>=retiring.until||old.row.turnMode!=='station')return false
 const reverse=old.intervals.find(i=>!i.dwell&&i.originVisit===old.row.turnIndex),clear=reverse?reverse.start+(reverse.end-reverse.start)*(reverse.blocks?.[0]?.end??1)*.5:old.end,local=localMinute(now),today=Math.floor(local/DAY),starts=old.departures??[]
 for(let day=today-2;day<=today+1;day++)for(let index=lowerBound(starts,local-day*DAY-old.cycle-1e-8);index<starts.length&&day*DAY+starts[index]<=local+old.row.dwell[0]+1e-8;index++){
  const began=day*DAY+starts[index],departureAt=Math.round((began-540)*60000)
  if(began-old.row.dwell[0]>=localMinute(retiring.cutoffAt)||retiring.excludeDepartureAt!==undefined&&Math.abs(departureAt-retiring.excludeDepartureAt)<2)continue
  if(old.row.anchorAt&&began-old.row.dwell[0]+1e-8<localMinute(old.row.anchorAt))continue
  const at=local-began+old.origin
  if(at>=old.origin-old.row.dwell[0]&&at<clear)return true
 }
 return false
}
function lowerBound(starts,value){let lo=0,hi=starts.length;while(lo<hi){const mid=(lo+hi)>>1;if(starts[mid]<value)lo=mid+1;else hi=mid}return lo}
export function nextRailTimetableCall(plan,call,now){
 const local=localMinute(now),day=Math.floor(local/DAY),starts=plan.departures??railTimetableDepartures(plan).departures,offset=(call===plan.calls[0]?call.departure:call.arrival)-plan.origin;let next=Infinity,departureIndex=null
 for(let d=day-2;d<=day+1;d++){const base=d*DAY,limit=Math.max(local-offset,plan.row.anchorAt?localMinute(plan.row.anchorAt)+plan.row.dwell[0]:-Infinity),i=lowerBound(starts,limit-base-1e-8);if(i<starts.length){const start=base+starts[i];if(start+offset<next){next=start+offset;departureIndex=i}}}
 if(!Number.isFinite(next))return null
 return {time:formatRailTime(next-day*DAY),at:next,departureIndex}
}
export function activeRailTimetables(plans,now,allocated=null){
 const allocation=allocated??allocateRailFlexibleLanes(plans),local=localMinute(now),today=Math.floor(local/DAY),result=[],blocks=new Set(),retiring=plans.filter(p=>p.retiringPlan&&now<p.row.retiring.until),retiredIds=new Set(retiring.map(p=>p.row.id)),oldPlans=retiring.map(p=>({...p.retiringPlan,retireCutoff:p.row.retiring.cutoffAt,excludeDepartureAt:p.row.retiring.excludeDepartureAt})),legacyAllocation=retiring.length?allocateRailFlexibleLanes([...plans.filter(p=>!retiredIds.has(p.row.id)),...oldPlans]):null
 const continuations=plans.filter(p=>p.continuationPlan&&now>=p.row.continuation.departureAt&&now<p.row.continuation.until).map(p=>{const c=p.row.continuation,q=p.continuationPlan;return {...q,headway:null,departures:[((localMinute(c.departureAt)%DAY)+DAY)%DAY],continuationAt:c.departureAt,continuationTrainId:c.trainId,continuationServiceId:p.row.id}})
 const continuationAllocation=continuations.length?allocateRailFlexibleLanes(continuations):null
 for(const plan of [...oldPlans,...continuations,...plans]){
  if(plan.error||!plan.row.enabled)continue
  const starts=plan.departures??railTimetableDepartures(plan).departures
  for(let day=today-2;day<=today+1;day++)for(let index=lowerBound(starts,local-day*DAY-plan.cycle-1e-8);index<starts.length&&day*DAY+starts[index]<=local+plan.row.dwell[0]+1e-8;index++){
   const began=day*DAY+starts[index],departureAt=Math.round((began-540)*60000)
   if(plan.continuationAt!==undefined&&Math.abs(departureAt-plan.continuationAt)>2)continue
   if(plan.excludeDepartureAt!==undefined&&Math.abs(departureAt-plan.excludeDepartureAt)<2)continue
   if(plan.retireCutoff&&began-plan.row.dwell[0]>=localMinute(plan.retireCutoff))continue
   if(plan.row.anchorAt&&began-plan.row.dwell[0]+1e-8<localMinute(plan.row.anchorAt))continue
   const t=Math.max(plan.origin-plan.row.dwell[0],local-began+plan.origin)
   if(local+1e-8<began-plan.row.dwell[0]||t>=plan.end)continue
   const interval=plan.intervals.find(l=>t>=l.start&&t<l.end);if(!interval)continue
   const map=(plan.continuationAt!==undefined?continuationAllocation:plan.retireCutoff?legacyAllocation:allocation).assignments.get(plan.row.id),choice=id=>map?.get(index+':'+id),legFor=l=>l?{...l,...(choice('s:'+l.originVisit)?{originStationTrack:choice('s:'+l.originVisit).track}:{}),...(choice('s:'+l.arrivalVisit)?{arrivalStationTrack:choice('s:'+l.arrivalVisit).track}:{}),...(l.turnFlex&&choice('turn')?{turnTrack:choice('turn').track}:{} )}:null
   const i=legFor(interval),flexChoice=i.flex?(i.turnFlex?choice('turn'):choice('s:'+i.stationVisit)):null
   const progress=i.originHold?0:i.dwell?1:(t-i.start)/(i.end-i.start),block=flexChoice?.key??i.key??railBlockAt(i.blocks,progress)?.key??JSON.stringify([i.sectionId,i.trackId])
   if(blocks.has(block))continue
   blocks.add(block)
   const nextLeg=i.turn?legFor(plan.intervals.find(l=>!l.dwell&&l.start>=i.end&&l.from===i.station)):null
   const previousLeg=legFor(plan.intervals.find(l=>!l.dwell&&l.arrivalVisit===i.originVisit&&l.direction===i.direction)),followingLeg=legFor(plan.intervals.find(l=>!l.dwell&&l.originVisit===i.arrivalVisit&&l.direction===i.direction))
   const fleet=plan.row.autoFleet?Math.max(1,Math.min(starts.length,Math.ceil(plan.cycle/(plan.headway??plan.cycle)))):0,slot=fleet?((day*starts.length+index)%fleet+fleet)%fleet:0
   const choices=railOperationFormationList(plan.row,plan.model),formationSlot=fleet?slot:((day*starts.length+index)%choices.length+choices.length)%choices.length,cars=choices[formationSlot%choices.length]
   const occupiedBlocks=i.dwell?[block]:railIntervalOccupancy(i,{...plan.model,cars}).filter(w=>t>=w.start&&t<w.end).map(w=>w.key)
   result.push({nextLeg,previousLeg,followingLeg,occupiedBlocks,id:plan.continuationTrainId??(fleet?plan.row.id+':fleet:'+slot:plan.row.id+':'+day+':'+index),serviceId:plan.continuationServiceId??plan.row.id,route:plan.row.name,destination:(i.direction==='forward'?(plan.row.turnMode==='yard'?plan.row.path[plan.row.turnIndex-1]:plan.row.path[plan.row.turnIndex]):plan.row.path[0])+'행',kind:plan.model.kind,modelName:plan.model.name,platform:plan.model.platform,cars,maxSpeed:plan.model.maxSpeed,departureAt:(began-540)*60000,wait:i.turnPhase==='enter'?'회차선 진입':i.turnPhase==='exit'?'회차선 출발':i.turn?'회차 대기':i.originHold?'출발 대기':i.dwell?'정차':'운행 중',leg:i,progress,direction:i.direction,turn:i.turn,turnPhase:i.turnPhase,turnTrack:i.turnTrack,dwellProgress:i.dwell?(t-i.start)/(i.end-i.start):null,block})
  }
 }
 return result
}
