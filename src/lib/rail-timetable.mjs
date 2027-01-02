import {previewTrainKind} from './rail-trains.mjs'
import {sectionKey} from './rail-network.mjs'
import {railStationCanStop,railStationLaneKey,terminalCrossoverTrack} from './rail-preview-geometry.mjs'
const DAY=1440
const clean=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
export function parseRailTime(value){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value??''))return null;const [h,m]=value.split(':').map(Number);return h*60+m}
export function formatRailTime(value){const n=Math.floor(value),day=Math.floor(n/DAY),m=((n%DAY)+DAY)%DAY;return (day!==0?(day>0?'+':'')+day+'일 ':'')+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
export function normalizeRailTimetable(raw){
 const id=clean(raw?.id),name=clean(raw?.name),modelId=clean(raw?.modelId)
 if(!id||!name||!modelId||(raw.departure!==''&&parseRailTime(raw.departure)===null)||typeof raw.enabled!=='boolean'||!Array.isArray(raw.path)||raw.path.length<2||raw.path.length>500||!Array.isArray(raw.legs)||raw.legs.length!==raw.path.length-1||!Array.isArray(raw.dwell)||raw.dwell.length!==raw.path.length)return null
 const path=raw.path.map(n=>clean(n));if(path.some((n,i)=>!n||i>0&&n===path[i-1]))return null
 const legs=raw.legs.map(l=>({trackId:l?.trackId,minutes:l?.minutes}));if(legs.some(l=>!integer(l.trackId,1,4)||!integer(l.minutes,1,720))||raw.dwell.some((n,i)=>!integer(n,0,120)||(i===path.length-1&&n!==0)))return null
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
 return {id,name,modelId,departure:raw.departure,enabled:raw.enabled,path,legs,dwell:[...raw.dwell],turnIndex,turnMinutes,turnMode,turnTrack,...(headway===null?{}:{headway}),...(fleetSize===null?{}:{fleetSize}),...(autoDispatch?{autoDispatch:true}:{}),...(autoHeadway===null?{}:{autoHeadway}),...(integer(raw.stationDwell,1,120)?{stationDwell:raw.stationDwell}:{}),...(turnWaitOnly?{turnWaitOnly:true}:{}),...(lastDeparture?{lastDeparture}:{}),...(anchorAt?{anchorAt}:{})}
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
 if(nodes.get(row.path[0])?.type!=='station')return {error:'운영역을 출발역으로 지정해 주세요.'}
 const turnNode=nodes.get(row.path[row.turnIndex])
 if(row.turnMode==='yard'&&(turnNode?.type!=='turnback'||!turnNode.stationLayout?.tracks?.some(t=>t.id===row.turnTrack&&t.role==='turnback'&&(!t.approach||t.approach===sectionKey(row.path[row.turnIndex-1],turnNode.name)))))return {error:'회차유치선을 확인해 주세요.'}
 if(row.turnMode==='station'&&turnNode?.type!=='station')return {error:'회차할 운영역을 선택해 주세요.'}
 if(['up','down'].includes(row.turnMode)&&(!(turnNode?.stationLayout?.turnbacks?.[row.turnMode]?.count>=row.turnTrack)))return {error:'역 접근 회차선 설정을 확인해 주세요.'}
 let at=parseRailTime(row.departure)??0;const origin=at;const intervals=[],resources=[],calls=[{station:row.path[0],arrival:at-row.dwell[0],departure:at,stop:row.dwell[0]>0}]
 for(let i=0;i<row.legs.length;i++){
  const from=row.path[i],to=row.path[i+1],edge=edges.get(sectionKey(from,to)),leg=row.legs[i],node=nodes.get(to),fromNode=nodes.get(from)
  if(!edge||!node||!fromNode||!allowedTimetableTracks(network,from,to,model).some(t=>t.id===leg.trackId))return {error:from+' → '+to+' : 통행 가능한 선로를 확인해 주세요.'}
  if(i>0&&i!==row.turnIndex&&fromNode.type==='turnback'&&!fromNode.stationLayout?.tracks?.some(t=>t.end==='through'))return {error:from+' : 종단 회차유치선은 통과할 수 없습니다.'}
  const move={sectionId:edge.id,trackId:leg.trackId,trackCount:edge.trackCount,from,to,start:at,end:at+leg.minutes,direction:i<row.turnIndex?'forward':'reverse'}
  if(i===row.turnIndex&&row.turnMode==='station'){
   const previous=intervals.findLast(l=>!l.dwell),track=terminalCrossoverTrack(fromNode,network.sections,previous,move)
   if(track){move.terminalArrivalTrack=track;resources.push({key:JSON.stringify([edge.id,track]),start:move.start,end:move.start+leg.minutes*.5});const slot=railStationLaneKey(fromNode,previous);if(slot)resources.push({key:JSON.stringify(['station',slot]),start:move.start,end:move.start+leg.minutes*.5})}
  }
  if(row.turnMode==='yard'&&(i+1===row.turnIndex||i===row.turnIndex)){move.yard=row.path[row.turnIndex];move.yardTrack=row.turnTrack}
  intervals.push(move);at=move.end
  const originSlot=railStationLaneKey(fromNode,move,{override:move.yard===from?move.yardTrack:null}),arrivalSlot=railStationLaneKey(node,move,{override:move.yard===to?move.yardTrack:null})
  if(originSlot)resources.push({key:JSON.stringify(['station',originSlot]),start:move.start-(i===0?row.dwell[0]:0),end:move.start+leg.minutes*.25})
  if(i===0&&row.dwell[0])intervals.splice(0,0,{...move,start:at-leg.minutes-row.dwell[0],end:at-leg.minutes,station:from,dwell:true,originHold:true,key:JSON.stringify(['station',originSlot])})
  if(arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:move.end-leg.minutes*.25,end:move.end})
  const turn=i+1===row.turnIndex,stopDuration=row.dwell[i+1],turnDuration=turn?row.turnMinutes:0,attached=turn&&['up','down'].includes(row.turnMode),duration=stopDuration+turnDuration+(attached&&row.turnWaitOnly?1:0)
  if(stopDuration>0&&!railStationCanStop(node,model,move))return {error:to+' : 여객 정차를 설정할 수 없는 위치입니다.'}
  calls.push({station:to,arrival:at,departure:at+duration,stop:stopDuration>0,turn})
  if(stopDuration)intervals.push({...move,start:at,end:at+stopDuration,station:to,dwell:true,turn:null,turnTrack:row.turnTrack})
  if(attached){
   const travel=row.turnWaitOnly ? .5 : Math.min(.5,turnDuration*.2),enterAt=at+stopDuration,waitAt=enterAt+travel,exitAt=at+duration-travel,end=at+duration,key=JSON.stringify(['station',JSON.stringify([to,'turnback:'+row.turnMode+':'+row.turnTrack])]),common={...move,station:to,dwell:true,turn:row.turnMode,turnTrack:row.turnTrack}
   intervals.push({...common,start:enterAt,end:waitAt,turnPhase:'enter'}, {...common,start:waitAt,end:exitAt,turnPhase:'wait',key}, {...common,start:exitAt,end,turnPhase:'exit'})
   resources.push({key,start:enterAt,end})
   if(arrivalSlot){resources.push({key:JSON.stringify(['station',arrivalSlot]),start:at,end:waitAt});resources.push({key:JSON.stringify(['station',arrivalSlot]),start:exitAt,end})}
   const next=row.legs[i+1],nextEdge=edges.get(sectionKey(to,row.path[i+2]));const nextSlot=next&&nextEdge?railStationLaneKey(node,{sectionId:nextEdge.id,trackId:next.trackId,trackCount:nextEdge.trackCount}):null
   if(nextSlot)resources.push({key:JSON.stringify(['station',nextSlot]),start:exitAt,end})
  }else{if(turnDuration)intervals.push({...move,start:at+stopDuration,end:at+duration,station:to,dwell:true,turn:row.turnMode,turnTrack:row.turnTrack});if(duration&&arrivalSlot)resources.push({key:JSON.stringify(['station',arrivalSlot]),start:at,end:at+duration})}
  at+=duration
 }
 const plan={row,model,calls,intervals,resources,end:at,origin,cycle:at-origin+row.dwell[0]};const departures=railTimetableDepartures(plan)
 return {...plan,...departures}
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
function blockWindows(plan){
 const map=new Map()
 const starts=plan.departures??railTimetableDepartures(plan).departures
 for(const i of [...plan.intervals,...(plan.resources??[])]){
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
function resourceLabel(key){const [id,track]=JSON.parse(key);return id==='station'?JSON.parse(track)[0]+' 역내 선로':JSON.parse(id).join(' ↔ ')+' '+track+'번 선로'}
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
export function railTimetableConflicts(plan,others){
 if(plan.error||!plan.row.enabled)return null
 // Quickly reject a dispatch interval shorter than a single occupied block.
 if(plan.headway!==null&&plan.departures.length>1){
  for(const [i,leg] of plan.intervals.entries()){
   if(leg.dwell)continue
   const after=plan.intervals[i+1],end=after?.dwell&&after.sectionId===leg.sectionId&&after.trackId===leg.trackId?after.end:leg.end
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
 return null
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
  const steps=automatic&&draft.departure===''?feasible:Array.from({length:draft.departure===''?DAY*4:1},(_,i)=>i)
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
 const longest=Math.max(1,...[...plan.intervals,...plan.resources].map(i=>i.end-i.start)),minInterval=Math.ceil(longest)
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
export function removeRailTimetable(source,id){return {...source,railTimetables:readRailTimetables(source).filter(t=>t.id!==id)}}
function lowerBound(starts,value){let lo=0,hi=starts.length;while(lo<hi){const mid=(lo+hi)>>1;if(starts[mid]<value)lo=mid+1;else hi=mid}return lo}
export function nextRailTimetableCall(plan,call,now){
 const local=localMinute(now),day=Math.floor(local/DAY),starts=plan.departures??railTimetableDepartures(plan).departures,offset=(call===plan.calls[0]?call.departure:call.arrival)-plan.origin;let next=Infinity
 for(let d=day-2;d<=day+1;d++){const base=d*DAY,limit=Math.max(local-offset,plan.row.anchorAt?localMinute(plan.row.anchorAt)+plan.row.dwell[0]:-Infinity),i=lowerBound(starts,limit-base-1e-8);if(i<starts.length){const start=base+starts[i];next=Math.min(next,start+offset)}}
 if(!Number.isFinite(next))return null
 return {time:formatRailTime(next-day*DAY),at:next}
}
export function activeRailTimetables(plans,now){
 const local=localMinute(now),today=Math.floor(local/DAY),result=[],blocks=new Set()
 for(const plan of plans){
  if(plan.error||!plan.row.enabled)continue
  const starts=plan.departures??railTimetableDepartures(plan).departures
  for(let day=today-2;day<=today+1;day++)for(let index=lowerBound(starts,local-day*DAY-plan.cycle-1e-8);index<starts.length&&day*DAY+starts[index]<=local+plan.row.dwell[0]+1e-8;index++){
   const began=day*DAY+starts[index]
   if(plan.row.anchorAt&&began-plan.row.dwell[0]+1e-8<localMinute(plan.row.anchorAt))continue
   const t=Math.max(plan.origin-plan.row.dwell[0],local-began+plan.origin)
   if(local+1e-8<began-plan.row.dwell[0]||t>=plan.end)continue
   const i=plan.intervals.find(l=>t>=l.start&&t<l.end);if(!i)continue
   const block=i.key??JSON.stringify([i.sectionId,i.trackId])
   if(blocks.has(block))continue
   blocks.add(block)
   const nextLeg=i.turn?plan.intervals.find(l=>!l.dwell&&l.start>=i.end&&l.from===i.station)??null:null
   result.push({nextLeg,id:plan.row.id+':'+day+':'+index,serviceId:plan.row.id,route:plan.row.name,kind:plan.model.kind,modelName:plan.model.name,platform:plan.model.platform,cars:plan.model.cars,maxSpeed:plan.model.maxSpeed,departureAt:(began-540)*60000,wait:i.turnPhase==='enter'?'회차선 진입':i.turnPhase==='exit'?'회차선 출발':i.turn?'회차 대기':i.originHold?'출발 대기':i.dwell?'정차':'운행 중',leg:i,progress:i.originHold?0:i.dwell?1:(t-i.start)/(i.end-i.start),direction:i.direction,turn:i.turn,turnPhase:i.turnPhase,turnTrack:i.turnTrack,dwellProgress:i.dwell?(t-i.start)/(i.end-i.start):null,block})
  }
 }
 return result
}
