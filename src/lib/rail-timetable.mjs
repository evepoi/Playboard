import {previewTrainKind} from './rail-trains.mjs'
import {sectionKey} from './rail-network.mjs'
import {railStationCanStop,railStationLaneKey} from './rail-preview-geometry.mjs'
const DAY=1440
const clean=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
export function parseRailTime(value){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value??''))return null;const [h,m]=value.split(':').map(Number);return h*60+m}
export function formatRailTime(value){const n=Math.floor(value),day=Math.floor(n/DAY),m=((n%DAY)+DAY)%DAY;return (day>0?'+'+day+'일 ':'')+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
export function normalizeRailTimetable(raw){
 const id=clean(raw?.id),name=clean(raw?.name),modelId=clean(raw?.modelId)
 if(!id||!name||!modelId||(raw.departure!==''&&parseRailTime(raw.departure)===null)||typeof raw.enabled!=='boolean'||!Array.isArray(raw.path)||raw.path.length<2||raw.path.length>500||!Array.isArray(raw.legs)||raw.legs.length!==raw.path.length-1||!Array.isArray(raw.dwell)||raw.dwell.length!==raw.path.length)return null
 const path=raw.path.map(n=>clean(n));if(path.some((n,i)=>!n||i>0&&n===path[i-1]))return null
 const legs=raw.legs.map(l=>({trackId:l?.trackId,minutes:l?.minutes}));if(legs.some(l=>!integer(l.trackId,1,4)||!integer(l.minutes,1,720))||raw.dwell.some((n,i)=>!integer(n,0,120)||((i===0||i===path.length-1)&&n!==0)))return null
 const turnIndex=raw.turnIndex,turnMinutes=raw.turnMinutes,turnMode=raw.turnMode,turnTrack=turnMode==='station'?1:raw.turnTrack??1
 if(!integer(turnIndex,1,path.length-2)||path.length!==2*turnIndex+1||path.some((n,i)=>n!==path[path.length-1-i])||!integer(turnMinutes,1,120)||!['station','up','down','yard'].includes(turnMode)||!integer(turnTrack,1,64)||raw.dwell[turnIndex]!==0)return null
 if(legs.reduce((s,l)=>s+l.minutes,0)+raw.dwell.reduce((s,n)=>s+n,0)+turnMinutes>=DAY)return null
 return {id,name,modelId,departure:raw.departure,enabled:raw.enabled,path,legs,dwell:[...raw.dwell],turnIndex,turnMinutes,turnMode,turnTrack}
}
export function normalizeRailTimetableList(rows=[]){
 if(!Array.isArray(rows)||rows.length>2000)return null
 const result=[],ids=new Set();for(const row of rows){const t=normalizeRailTimetable(row);if(!t||ids.has(t.id))return null;ids.add(t.id);result.push(t)}return result
}
export function readRailTimetables(source){return normalizeRailTimetableList(source?.railTimetables)??[]}
// The user chooses two operating stations, not a saved route. Shared sections
// form the graph; waypoints and ordinary stations can join separate line names.
export function findRailTimetablePath(network,from,to){
 if(!from||!to||from===to)return []
 const nodes=new Map(network.stations.map(n=>[n.name,n]))
 if(nodes.get(from)?.type!=='station'||nodes.get(to)?.type!=='station')return []
 const eligible=n=>['station','closed','junction','passing'].includes(n?.type)||(n?.type==='turnback'&&n.stationLayout?.tracks?.some(t=>t.end==='through'))
 const adj=new Map()
 for(const e of network.sections){if(!eligible(nodes.get(e.a))||!eligible(nodes.get(e.b)))continue;for(const [a,b] of [[e.a,e.b],[e.b,e.a]]){const list=adj.get(a)??[];list.push(b);adj.set(a,list)}}
 const prev=new Map([[from,null]]),queue=[from]
 for(let i=0;i<queue.length;i++){const a=queue[i];if(a===to)break;for(const b of adj.get(a)??[])if(!prev.has(b)){prev.set(b,a);queue.push(b)}}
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
 return edge.tracks.filter(t=>(t.direction==='both'||t.direction===direction)&&t.types.includes(kind.trackType))
}
export function defaultRailDwell(node,model,leg){return model?.kind==='metro-local'&&railStationCanStop(node,model,leg)?1:0}
export function resolveRailTimetable(raw,network,models){
 const row=normalizeRailTimetable(raw);if(!row)return {error:'시간표 형식을 확인해 주세요.'}
 const model=models.find(t=>t.id===row.modelId);if(!model)return {error:'등록 열차가 삭제되었거나 없습니다.'}
 const nodes=new Map(network.stations.map(n=>[n.name,n])),edges=new Map(network.sections.map(e=>[e.id,e]))
 const turnNode=nodes.get(row.path[row.turnIndex])
 if(row.turnMode==='yard'&&(turnNode?.type!=='turnback'||!turnNode.stationLayout?.tracks?.some(t=>t.id===row.turnTrack&&t.role==='turnback'&&(!t.approach||t.approach===sectionKey(row.path[row.turnIndex-1],turnNode.name)))))return {error:'회차유치선을 확인해 주세요.'}
 if(row.turnMode==='station'&&turnNode?.type!=='station')return {error:'회차할 운영역을 선택해 주세요.'}
 if(['up','down'].includes(row.turnMode)&&(!(turnNode?.stationLayout?.turnbacks?.[row.turnMode]?.count>=row.turnTrack)))return {error:'역 접근 회차선 설정을 확인해 주세요.'}
 let at=parseRailTime(row.departure)??0;const origin=at;const intervals=[],resources=[],calls=[{station:row.path[0],arrival:at,departure:at,stop:false}]
 for(let i=0;i<row.legs.length;i++){
  const from=row.path[i],to=row.path[i+1],edge=edges.get(sectionKey(from,to)),leg=row.legs[i],node=nodes.get(to),fromNode=nodes.get(from)
  if(!edge||!node||!fromNode||!allowedTimetableTracks(network,from,to,model).some(t=>t.id===leg.trackId))return {error:from+' → '+to+' : 통행 가능한 선로를 확인해 주세요.'}
  if(i>0&&i!==row.turnIndex&&fromNode.type==='turnback'&&!fromNode.stationLayout?.tracks?.some(t=>t.end==='through'))return {error:from+' : 종단 회차유치선은 통과할 수 없습니다.'}
  const move={sectionId:edge.id,trackId:leg.trackId,trackCount:edge.trackCount,from,to,start:at,end:at+leg.minutes,direction:i<row.turnIndex?'forward':'reverse'}
  if(row.turnMode==='yard'&&(i+1===row.turnIndex||i===row.turnIndex)){move.yard=row.path[row.turnIndex];move.yardTrack=row.turnTrack}
  intervals.push(move);at=move.end
  const originSlot=railStationLaneKey(fromNode,move,{override:move.yard===from?move.yardTrack:null}),arrivalSlot=railStationLaneKey(node,move,{override:move.yard===to?move.yardTrack:null})
  if(originSlot)resources.push({key:JSON.stringify(['station',originSlot]),start:move.start,end:move.start+leg.minutes*.25})
  if(arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:move.end-leg.minutes*.25,end:move.end})
  const turn=i+1===row.turnIndex,duration=turn?row.turnMinutes:row.dwell[i+1]
  if(!turn&&duration>0&&!railStationCanStop(node,model,move))return {error:to+' : 여객 정차를 설정할 수 없는 위치입니다.'}
  calls.push({station:to,arrival:at,departure:at+duration,stop:!turn&&duration>0,turn})
  if(duration){intervals.push({...move,start:at,end:at+duration,station:to,dwell:true,turn:turn?row.turnMode:null,turnTrack:row.turnTrack});if(arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:at,end:at+duration})}
  at+=duration
 }
 return {row,model,calls,intervals,resources,end:at,origin,cycle:at-origin}
}
function blockWindows(plan){
 const map=new Map(),repeat=plan.row.departure===''
 for(const i of [...plan.intervals,...(plan.resources??[])]){const key=i.key??JSON.stringify([i.sectionId,i.trackId]),rows=map.get(key)??[]
  for(let shift=repeat?0:-DAY;shift<(repeat?Math.floor(DAY/plan.cycle)*plan.cycle:DAY);shift+=repeat?plan.cycle:DAY){const start=i.start+shift,end=i.end+shift;if(start>=DAY)break;if(end>0)rows.push([Math.max(0,start),Math.min(DAY,end)])}
  map.set(key,rows)
 }
 for(const rows of map.values())rows.sort((a,b)=>a[0]-b[0])
 return map
}
export function railTimetableConflicts(plan,others){
 if(plan.error||!plan.row.enabled)return null
 const windows=blockWindows(plan)
 for(const other of others){if(other.error||!other.row.enabled||other.row.id===plan.row.id)continue
  const compare=blockWindows(other)
  for(const [key,a] of windows){const b=compare.get(key);if(!b)continue
   let i=0,j=0;while(i<a.length&&j<b.length){if(a[i][0]<b[j][1]&&b[j][0]<a[i][1]){const [id,track]=JSON.parse(key);return other.row.name+' · '+(id==='station'?JSON.parse(track)[0]+' 역내 선로 시간 중복':JSON.parse(id).join(' ↔ ')+' '+track+'번 선로 운행 시간 중복')}if(a[i][1]<=b[j][0])i++;else j++}
  }
 }
 return null
}
export function upsertRailTimetable(source,draft,network,models){
 const plan=resolveRailTimetable(draft,network,models);if(plan.error)throw Error(plan.error)
 const rows=readRailTimetables(source),conflict=railTimetableConflicts(plan,rows.map(t=>resolveRailTimetable(t,network,models)));if(conflict)throw Error(conflict)
 const i=rows.findIndex(t=>t.id===plan.row.id);if(i<0)rows.push(plan.row);else rows[i]=plan.row
 return {...source,railTimetables:rows}
}
export function removeRailTimetable(source,id){return {...source,railTimetables:readRailTimetables(source).filter(t=>t.id!==id)}}
export function activeRailTimetables(plans,now){
 const minute=((now/60000+540)%DAY+DAY)%DAY,result=[],blocks=new Set()
 for(const plan of plans){
  if(plan.error||!plan.row.enabled)continue
  if(plan.row.departure===''&&minute>=Math.floor(DAY/plan.cycle)*plan.cycle)continue
  const t=plan.row.departure===''?minute%plan.cycle:minute<plan.origin?minute+DAY:minute
  const i=plan.intervals.find(l=>t>=l.start&&t<l.end);if(!i)continue
  const block=JSON.stringify([i.sectionId,i.trackId])
  if(blocks.has(block))continue
  blocks.add(block)
  const nextLeg=i.turn?plan.intervals.find(l=>!l.dwell&&l.start>=i.end&&l.from===i.station)??null:null
  result.push({nextLeg,id:plan.row.id,route:plan.row.name,kind:plan.model.kind,modelName:plan.model.name,platform:plan.model.platform,cars:plan.model.cars,maxSpeed:plan.model.maxSpeed,wait:i.turn?'회차 대기':i.dwell?'정차':'운행 중',leg:i,progress:i.dwell?1:(t-i.start)/(i.end-i.start),direction:i.direction,turn:i.turn,turnTrack:i.turnTrack,dwellProgress:i.dwell?(t-i.start)/(i.end-i.start):null,block})
 }
 return result
}
