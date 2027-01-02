// Illustrative traffic until the actual fleet and timetable exist.
// Each configured inter-location track is a preview block, not real signalling.
import {railTrackBlockRanges,railBlockAt,railBoundaryBlockKey,railExplicitApproach} from './rail-network.mjs'
import {PREVIEW_TRAIN_KINDS,previewTrainKind,railPreviewLegend,normalizeRailTrainList,normalizeRailPreviewSettings} from './rail-trains.mjs'
import {railStationCanStop,railStationLaneKey,terminalCrossoverTrack,railStationTrackOptions,railStationAccessibleTracks,stationTransitionPairs} from './rail-preview-geometry.mjs'
export {PREVIEW_TRAIN_KINDS,previewTrainKind}
const key=(a,b)=>JSON.stringify([a,b].sort())
const blockKey=leg=>leg.blocks?.[0]?.key??JSON.stringify([leg.sectionId,leg.trackId])
const blockAt=(leg,progress)=>railBlockAt(leg.blocks,progress)?.key??blockKey(leg)
const splitLeg=leg=>(leg.blocks?.length??1)>1
const blockKeys=leg=>leg.blocks?.map(b=>b.key)??[blockKey(leg)]
function terminalCrossBlocks(leg,edges){const result=[];if(leg?.terminalArrivalTrack)for(let n=Math.min(leg.trackId,leg.terminalArrivalTrack);n<=Math.max(leg.trackId,leg.terminalArrivalTrack);n++)if(n!==leg.trackId){const e=edges?.get(leg.sectionId);result.push(e?railBoundaryBlockKey(e,n,leg.from):JSON.stringify([leg.sectionId,n]))}return result}
const regularNode=node=>node&&(['station','construction','closed','junction','passing'].includes(node.type)||(node.type==='turnback'&&node.stationLayout?.tracks?.some(t=>t.end==='through')))
const passingNode=node=>['station','passing'].includes(node?.type)&&(node.stationLayout?.tracks??[]).filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal').length>=2
function candidates(edge,from,kind){
 const direction=edge.a===from?'forward':'reverse'
 return edge.tracks.filter(t=>(t.direction==='both'||t.direction===direction)&&t.types.includes(kind.trackType))
}
function makeLeg(edge,track,from,to,model){
 return {sectionId:edge.id,trackId:track.id,trackCount:edge.trackCount,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up',
  single:edge.trackCount===1||track.direction==='both',blocks:railTrackBlockRanges(edge,track.id,from),distanceKm:edge.distanceKm??null,
  duration:Math.max(2.4,Math.min(8,4.6*120/Math.min(track.speed||120,model?.maxSpeed??999)))*Math.max(1,edge.distanceKm??1)}
}
function compatibleVisitLanes(node,incoming,outgoing,edges,direction,model=null){
 const a=railStationAccessibleTracks(node,{...incoming,direction},edges,model,'pass'),b=railStationAccessibleTracks(node,{...outgoing,direction},edges,model,'pass')
 return a.filter(id=>b.includes(id))
}
function meetingStations(names,paths,nodes,edges,models={}){
 const list=[...edges.values()]
 return names.slice(1,-1).filter(name=>{
  const node=nodes.get(name);if(!passingNode(node))return false
  const approach=direction=>{const legs=paths[direction],incoming=legs.find(l=>l.to===name),outgoing=legs.find(l=>l.from===name);return incoming&&outgoing?{incoming,outgoing,lanes:compatibleVisitLanes(node,incoming,outgoing,list,direction,models[direction])}:null}
  const a=approach('forward'),b=approach('reverse')
  return a&&b&&[a.incoming,a.outgoing,b.incoming,b.outgoing].some(l=>l.single)&&a.lanes.some(x=>b.lanes.some(y=>x!==y))
 }).sort((a,b)=>Math.abs(names.indexOf(a)-(names.length-1)/2)-Math.abs(names.indexOf(b)-(names.length-1)/2))
}
function manualPreviewPath(names,edges,nodes,kind,preferred,direction){
 const ordered=direction==='forward'?names:[...names].reverse(),edgeList=[...edges.values()]
 let states=[{last:null,legs:[],cost:0}]
 const allowed=(node,leg,operation)=>railStationAccessibleTracks(node,{...leg,direction},edgeList,kind,operation)
 for(let i=1;i<ordered.length;i++){
  const from=ordered[i-1],to=ordered[i],edge=edges.get(key(from,to));if(!edge)return []
  const node=nodes.get(from),next=[]
  for(const track of candidates(edge,from,kind)){const leg=makeLeg(edge,track,from,to,kind);let best=null
   for(const state of states){if(node?.stationLayout?.approachLinks?.length){const leaving=allowed(node,leg,state.last?'pass':'either');if(!leaving.length||state.last&&!allowed(node,state.last,'pass').some(id=>leaving.includes(id)))continue}
    const cost=state.cost+(preferred[i-1]?.trackId===track.id?0:1)+track.id/1000;if(!best||cost<best.cost)best={last:leg,legs:[...state.legs,leg],cost}
   }if(best)next.push(best)
  }states=next;if(!states.length)return []
 }
 const end=nodes.get(ordered.at(-1));return states.filter(v=>!end?.stationLayout?.approachLinks?.length||allowed(end,v.last,'either').length).sort((a,b)=>a.cost-b.cost)[0]?.legs??[]
}
function makePlan(names,edges,nodes,kind){
 const forward=[],reverse=[]
 let allForward=true,allReverse=true
 for(let i=1;i<names.length;i++){
  const from=names[i-1],to=names[i],edge=edges.get(key(from,to))
  if(!edge)return null
  const a=candidates(edge,from,kind),b=candidates(edge,to,kind)
  let x=a[0],y=b.find(t=>t.id!==x?.id)??b[0]
  if(x&&y&&x.id===y.id){const alternative=a.find(t=>t.id!==y.id);if(alternative)x=alternative}
  if(!x)allForward=false;else forward.push(makeLeg(edge,x,from,to,kind))
  if(!y)allReverse=false;else reverse.unshift(makeLeg(edge,y,to,from,kind))
 }
 if(!allForward&&!allReverse)return null
 const manual=names.some(n=>nodes.get(n)?.stationLayout?.approachLinks?.length),paths={forward:allForward?(manual?manualPreviewPath(names,edges,nodes,kind,forward,'forward'):forward):[],reverse:allReverse?(manual?manualPreviewPath(names,edges,nodes,kind,reverse,'reverse'):reverse):[]}
 if(!paths.forward.length&&!paths.reverse.length)return null
 const both=!!paths.forward.length&&!!paths.reverse.length
 const constrained=both&&paths.forward.some((leg,i)=>leg.single||paths.reverse[paths.reverse.length-1-i].single)
 const passingStations=constrained?meetingStations(names,paths,nodes,edges,{forward:kind,reverse:kind}):[],meeting=passingStations[0]??null
 return {paths,both,constrained,meeting,passingStations,kind:kind.id,kinds:{forward:kind.id,reverse:kind.id},models:{forward:kind,reverse:kind}}
}
function pairDirectionalPlans(plans,names,nodes,edges){
 // A line can allow different vehicle categories in each direction. It still
 // needs traffic on both allowed paths, even without one common vehicle kind.
 if(plans.some(p=>p.both))return plans
 const f=plans.filter(p=>p.paths.forward.length),r=plans.filter(p=>p.paths.reverse.length)
 if(!f.length||!r.length)return plans
 return f.flatMap(a=>r.map(b=>{
  const forward=a.paths.forward,reverse=b.paths.reverse
  const constrained=forward.some((leg,i)=>leg.single||reverse[reverse.length-1-i].single)
  const passingStations=constrained?meetingStations(names,{forward,reverse},nodes,edges,{forward:a.models.forward,reverse:b.models.reverse}):[],meeting=passingStations[0]??null
  return {paths:{forward,reverse},both:true,constrained,meeting,passingStations,kind:a.kind,kinds:{forward:a.kind,reverse:b.kind},models:{forward:a.models.forward,reverse:b.models.reverse}}
 }))
}
function splitDirectionalRuns(names,edges,direction,allKinds){
 const ordered=direction==='forward'?[...names]:[...names].reverse()
 const blocked=[],runs=[];let run=[ordered[0]],eligible=allKinds
 for(let i=1;i<ordered.length;i++){
  const from=ordered[i-1],to=ordered[i],edge=edges.get(key(from,to))
  const allowed=edge?allKinds.filter(kind=>candidates(edge,from,kind).length):[]
  const shared=eligible.filter(kind=>allowed.includes(kind))
  if(shared.length){run.push(to);eligible=shared;continue}
  if(run.length>1)runs.push(run)
  if(!allowed.length){blocked.push(from+' → '+to);run=[to];eligible=allKinds}
  else {run=[from,to];eligible=allowed}
 }
 if(run.length>1)runs.push(run)
 return {blocked,runs:runs.map(run=>direction==='forward'?run:[...run].reverse())}
}
export function railPreviewSignature(routes,network,catalog=[],settings={enabled:true,density:'normal'}){
 const base=JSON.stringify([routes.map(r=>[r.id??r.name,r.name,r.stations]),network.sections.map(s=>[s.id,s.a,s.b,s.trackCount,s.distanceKm??null,s.tracks.map(t=>[t.id,t.direction,t.speed,t.types])]),network.stations.map(n=>[n.name,n.type,!!passingNode(n),n.stationLayout??null])])
 const clean=normalizeRailPreviewSettings(settings)??{enabled:true,density:'normal'}
 return !catalog.length&&clean.enabled&&clean.density==='normal'?base:base+JSON.stringify([catalog,clean])
}
export function createRailPreview(routes,network,seed=Math.floor(Math.random()*4294967296),catalog=[],settings={enabled:true,density:'normal'}){
 const nodes=new Map(network.stations.map(n=>[n.name,n])),edges=new Map(network.sections.map(e=>[e.id,e]))
 const trains=[],blocks=new Map(),stationSlots=new Map(),seen=new Set(),warnings=[],throatIndex=new Map()
 const adj=new Map();for(const edge of edges.values())for(const name of [edge.a,edge.b]){const list=adj.get(name)??[];list.push(edge);adj.set(name,list)}
 for(const node of nodes.values())for(const pair of stationTransitionPairs(node,adj.get(node.name)??[]))for(const trackId of [pair.a,pair.b])throatIndex.set(JSON.stringify([node.name,pair.sectionId,trackId]),JSON.stringify(['throat',JSON.stringify([node.name,pair.sectionId])]))
 const safeCatalog=normalizeRailTrainList(catalog)??[],config=normalizeRailPreviewSettings(settings)??{enabled:true,density:'normal'}
 const models=railPreviewLegend(safeCatalog,config)
 function add(plans,route,index,direction,pairId,slot,density,seed){
  const planIndex=(seed+slot)%plans.length,plan=plans[planIndex]
  const legs=plan.paths[direction],id=String(route.id??route.name)+':'+index+':'+direction+':'+slot
  const target=density>1?Math.floor(legs.length*slot/density):0,eligible=legs.map((l,i)=>({l,i})).filter(v=>nodes.get(v.l.from)?.type==='station'),legIndex=eligible.sort((a,b)=>Math.abs(a.i-target)-Math.abs(b.i-target))[0]?.i??0
  trains.push({id,route:route.name,kind:plan.kinds[direction],model:plan.models[direction],plans,planIndex,direction,paths:plan.paths,index:legIndex,station:legs[legIndex].from,leg:null,lastLeg:null,lastDirection:null,progress:0,dwell:.4+(trains.length%5)*.4+slot*.6,wait:legIndex>0?'중간역 출발 대기':'출발 대기',meeting:pairId?plan.meeting:null,passingStations:plan.passingStations??[],pairId,meetRound:0,repeatRuns:0,queueOrder:trains.length,held:[],heldThrough:-1,stationSlot:null,arrivalSlot:null,departureSlots:[],blockedFor:0})
 }
 for(const route of models.length?routes:[]){
  const parts=[];let part=[]
  for(const n of route.stations){
   if(regularNode(nodes.get(n)))part.push(n)
   else{if(part.length>1)parts.push(part);part=[]}
  }
  if(part.length>1)parts.push(part)
  // Construction beyond the opened line is not a preview terminus; an inserted
  // construction station between opened stations remains a non-stopping waypoint.
  for(const [index,rawNames] of parts.entries()){
   const names=[...rawNames];while(nodes.get(names[0])?.type==='construction')names.shift();while(nodes.get(names.at(-1))?.type==='construction')names.pop();if(names.length<2)continue
   const routeKey=JSON.stringify([names, [...names].reverse()].sort()[0])
   if(seen.has(routeKey))continue
   seen.add(routeKey)
   const rawPlans=models.map(kind=>makePlan(names,edges,nodes,kind)).filter(Boolean)
   const plans=pairDirectionalPlans(rawPlans,names,nodes,edges)
   for(const direction of ['forward','reverse']){
    if(rawPlans.some(p=>p.paths[direction].length))continue
    const diagnostic=splitDirectionalRuns(names,edges,direction,models);let partials=0
    for(const [partIndex,part] of diagnostic.runs.entries()){
     // Only use a fully directional multi-track path for independent partial service.
     const partial=models.map(kind=>makePlan(part,edges,nodes,kind)).filter(p=>p?.paths[direction].length&&p.paths[direction].every(l=>l.trackCount>=2&&!l.single)).map(p=>({...p,both:false,constrained:false,meeting:null,paths:{forward:direction==='forward'?p.paths.forward:[],reverse:direction==='reverse'?p.paths.reverse:[]}}))
     if(!partial.length)continue
     const density=Math.max(1,Math.min(4,Math.ceil(partial[0].paths[direction].length/2)))
     for(let slot=0;slot<density;slot++)add(partial,route,index+':partial:'+direction+':'+partIndex,direction,null,slot,density,trains.length)
     partials+=density
    }
    warnings.push({route:route.name,direction,blocked:diagnostic.blocked,partials})
   }
   if(!plans.length)continue
   // Prefer a round trip if any permitted train kind can complete one.
   const preferred=plans.some(p=>p.both)?plans.filter(p=>p.both):plans
   const plan=preferred[trains.length%preferred.length]
   // Keep the same passing constraints when the sample type rotates at a terminus.
   const compatible=plans.filter(p=>p.both===plan.both&&p.constrained===plan.constrained&&p.meeting===plan.meeting&&!!p.paths.forward.length===!!plan.paths.forward.length&&!!p.paths.reverse.length===!!plan.paths.reverse.length)
   const two=plan.both&&(!plan.constrained||plan.meeting)
   if(plan.both&&plan.constrained&&!plan.meeting)warnings.push({route:route.name,direction:'both',blocked:[],partials:0,reason:'단선 교행 대피선 없음 · 한 편성 왕복'})
   const pairId=two&&plan.meeting?String(route.id??route.name)+':'+index:null
   const density=direction=>{
    const legs=plan.paths[direction]
    if(plan.constrained||legs.some(l=>l.single))return 1
    const capacity=legs.reduce((sum,l)=>sum+(l.blocks?.length??1),0),target=config.density==='low'?Math.ceil(capacity/3):config.density==='high'?Math.ceil(capacity*.8)+1:Math.ceil(capacity/2)+1
    return Math.max(1,Math.min(config.density==='high'?12:8,capacity,target))
   }
   let seed=trains.length
   if(plan.paths.forward.length){const n=density('forward');for(let slot=0;slot<n;slot++)add(compatible,route,index,'forward',pairId,slot,n,seed)}
   seed=trains.length
   if(plan.paths.reverse.length&&(!plan.paths.forward.length||two)){const n=density('reverse');for(let slot=0;slot<n;slot++)add(compatible,route,index,'reverse',pairId,slot,n,seed)}
  }
 }
 return {nodes,edges,approaches:adj,throatIndex,trains,blocks,stationSlots,warnings,signature:railPreviewSignature(routes,network,safeCatalog,config),topologySignature:railPreviewSignature(routes,network),rngState:seed>>>0,nextQueue:trains.length}
}
export function previewPassengerStop(node,train,meeting=false){
 return railStationCanStop(node,{kind:train.kind,platform:train.model?.platform,id:train.model?.modelId},{...(train.lastLeg??train.leg),direction:train.lastDirection??train.direction},{loop:meeting&&train.direction==='forward',override:train.lastLeg?.arrivalStationTrack??train.leg?.arrivalStationTrack})
}
function random(preview){
 preview.rngState=(Math.imul(preview.rngState,1664525)+1013904223)>>>0
 return preview.rngState/4294967296
}
function release(preview,train){
 for(const id of train.held)if(preview.blocks.get(id)===train.id)preview.blocks.delete(id)
 train.held=[];train.heldThrough=-1
}
function stationLane(preview,train,leg,name,override=null){return railStationLaneKey(preview.nodes.get(name),leg,{override})}
function previewThroats(preview,leg){return {origin:preview.throatIndex.get(JSON.stringify([leg.from,leg.sectionId,leg.trackId])),arrival:preview.throatIndex.get(JSON.stringify([leg.to,leg.sectionId,leg.trackId]))}}
function occupiedTrack(train,name){
 if(!train.stationSlot)return null
 try{const [station,lane]=JSON.parse(train.stationSlot);return station===name&&lane.startsWith('station:')?Number(lane.slice(8)):null}catch{return null}
}
function freeStationLane(preview,train,leg,name,origin=false,allowBusy=false){
 const node=preview.nodes.get(name),edges=preview.approaches.get(name)??[],move={...leg,direction:train.direction}
 const terminal=origin?train.index===0:!train.paths[train.direction]?.[train.index+1],operation=terminal?'either':'pass'
 let accessible=railStationAccessibleTracks(node,move,edges,train.model,operation),preferred=railStationTrackOptions(node,move,edges,train.model)
 const held=origin?occupiedTrack(train,name):null
 // A through train has already reserved its own platform. It must leave that
 // platform into a connected fan/X instead of relocating to a different lane.
 if(held&&train.index>0){if(!accessible.includes(held))return null;return {track:held,slot:train.stationSlot}}
 if(held&&(accessible.includes(held)||leg.terminalArrivalTrack))return {track:held,slot:train.stationSlot}
 if(!accessible.length){if(node?.stationLayout?.tracks?.length&&(['station','passing'].includes(node.type)||railExplicitApproach(node.stationLayout,leg.sectionId)!==null))return null;return {track:null,slot:stationLane(preview,train,leg,name)}}
 if(!origin){
  const next=train.paths[train.direction]?.[train.index+1]
  if(next&&next.from===name){
   const leaving=railStationAccessibleTracks(node,{...next,direction:train.direction},edges,train.model,'pass'),through=accessible.filter(id=>leaving.includes(id))
   if(!through.length)return null
   accessible=through
  }
 }
 const meeting=train.meeting===name,byId=new Map((node.stationLayout?.tracks??[]).map(t=>[t.id,t])),canStop=id=>railStationCanStop(node,{kind:train.kind,platform:train.model?.platform},move,{override:id})
 accessible.sort((a,b)=>{
  const aLoop=byId.get(a)?.role==='loop',bLoop=byId.get(b)?.role==='loop'
  if(meeting&&aLoop!==bLoop)return train.direction==='forward'?Number(bLoop)-Number(aLoop):Number(aLoop)-Number(bLoop)
  return Number(preferred.includes(b))-Number(preferred.includes(a))||Number(canStop(b))-Number(canStop(a))||((preferred.indexOf(a)<0?100:preferred.indexOf(a))-(preferred.indexOf(b)<0?100:preferred.indexOf(b)))
 })
 const rows=accessible.map(track=>({track,slot:stationLane(preview,train,leg,name,track)}))
 return rows.find(r=>!r.slot||!preview.stationSlots.has(r.slot)||preview.stationSlots.get(r.slot)===train.id)??(!origin?rows.find(r=>terminalArrivalCanClear(preview,train,r.slot,name))??(allowBusy?rows[0]:null):null)
}
function terminalArrivalCanClear(preview,train,slot,name){const other=preview.trains.find(t=>t.id===preview.stationSlots.get(slot));return !!other&&other!==train&&!other.leg&&other.index===0&&!!other.lastLeg&&other.station===name&&other.paths[other.direction]?.[0]?.to===train.station}
function releaseSlots(preview,train,ids){for(const id of ids)if(id&&preview.stationSlots.get(id)===train.id)preview.stationSlots.delete(id)}
function startLeg(preview,train){
 const legs=train.paths[train.direction];let leg=legs[train.index]
 if(!leg)return false
 const crossover=train.index===0&&train.lastDirection!==train.direction?terminalCrossoverTrack(preview.nodes.get(leg.from),preview.edges.values(),train.lastLeg,leg):null
 if(crossover)leg={...leg,terminalArrivalTrack:crossover}
 const originChoice=freeStationLane(preview,train,leg,leg.from,true),arrivalChoice=freeStationLane(preview,train,leg,leg.to,false,splitLeg(leg))
 if(!originChoice||!arrivalChoice){train.wait='역내 선로 대기';return false}
 const origin=originChoice.slot,arrival=arrivalChoice.slot
 leg={...leg,...(originChoice.track?{originStationTrack:originChoice.track}:{}),...(arrivalChoice.track?{arrivalStationTrack:arrivalChoice.track}:{})}
 const split=splitLeg(leg),slots=[origin,...(split?[]:[arrival])].filter(Boolean),throats=previewThroats(preview,leg),throatKeys=[throats.origin,...(split?[]:[throats.arrival])].filter(Boolean)
 if(throatKeys.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==train.id)){train.wait='건넘선 대기';return false}
 const pendingArrival=split?!!arrival:arrival&&preview.stationSlots.has(arrival)&&preview.stationSlots.get(arrival)!==train.id&&terminalArrivalCanClear(preview,train,arrival,leg.to)
 if(slots.some(id=>preview.stationSlots.has(id)&&preview.stationSlots.get(id)!==train.id&&!(pendingArrival&&id===arrival))){train.wait='역내 선로 대기';return false}
 if(!train.held.length){
  // A train waiting for the same physical next block must not pass an older
  // arrival on that track merely because its station dwell expires earlier.
  const target=blockKey(leg)
  const earlier=preview.trains.some(t=>t!==train&&!t.leg&&!t.held.length&&(!!t.stationSlot||!train.stationSlot)&&train.stationSlot!==origin&&t.wait!=='재출발 대기'&&t.station===train.station&&t.queueOrder<train.queueOrder&&t.paths[t.direction]?.[t.index]&&blockKey(t.paths[t.direction][t.index])===target)
  if(earlier){train.wait='선행 열차 대기';return false}
  let end=train.index
  // Reserve the single-track stretch through to the next configured passing station.
  if(leg.single){
   while(end+1<legs.length&&legs[end+1].single&&!train.passingStations.includes(legs[end].to))end++
  }
  const ids=[...new Set([...legs.slice(train.index,end+1).map(blockKey),...terminalCrossBlocks(leg,preview.edges),...throatKeys])]
  if(ids.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==train.id)){train.wait='폐색 예약 대기';return false}
  for(const id of ids)preview.blocks.set(id,train.id)
  train.held=ids;train.heldThrough=end
 }
 for(const id of throatKeys)if(!train.held.includes(id)){preview.blocks.set(id,train.id);train.held.push(id)}
 for(const id of slots)if(!(pendingArrival&&id===arrival))preview.stationSlots.set(id,train.id)
 train.pendingArrival=!!pendingArrival;train.pendingArrivalSlot=pendingArrival?arrival:null;train.departureSlots=[...new Set([train.stationSlot,origin].filter(Boolean))];train.stationSlot=null;train.arrivalSlot=pendingArrival?null:arrival;train.blockedFor=0
 train.leg=leg;train.progress=0;train.wait='';return true
}
function previewTurnbackChoice(preview,train){
 const node=preview.nodes.get(train.station),edge=preview.edges.get(train.lastLeg?.sectionId)
 if(node?.type!=='station'||!edge)return null
 const forward=(edge.topologyTo??edge.b)===node.name?'down':'up',reverse=forward==='down'?'up':'down'
 for(const direction of [forward,reverse]){
  const config=node.stationLayout?.turnbacks?.[direction]
  if(config?.count&&config.approach)return {direction,count:config.count,approach:config.approach}
 }
 return null
}
function reservePreviewTurnback(preview,train){
 const choice=previewTurnbackChoice(preview,train)
 if(!choice)return true
 const edge=preview.edges.get(choice.approach),approachBlocks=edge?edge.tracks.map(t=>railBoundaryBlockKey(edge,t.id,train.station)):[]
 if(approachBlocks.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==train.id))return false
 for(let track=1;track<=choice.count;track++){
  const slot=JSON.stringify([train.station,'turnback:'+choice.direction+':'+track])
  if(preview.stationSlots.has(slot)&&preview.stationSlots.get(slot)!==train.id)continue
  preview.stationSlots.set(slot,train.id)
  for(const id of approachBlocks)preview.blocks.set(id,train.id)
  train.turnback={direction:choice.direction,track,slot,duration:train.dwell+1,approachBlocks}
  train.dwell=train.turnback.duration;train.turnbackPending=false;return true
 }
 return false
}
// Advance through directed one-kilometre blocks, retaining occupied blocks
// until the rear has cleared. At the last block reserve the station and throat.
function advanceSplitLeg(preview,train,proposed){
 const leg=train.leg,ranges=leg.blocks,last=ranges.at(-1),throats=previewThroats(preview,leg),old=train.progress
 let progress=proposed
 for(const b of ranges){
  if(b.end<=old+1e-10||b.start>progress+1e-10)continue
  const stationBusy=b===last&&((train.pendingArrivalSlot&&preview.stationSlots.has(train.pendingArrivalSlot)&&preview.stationSlots.get(train.pendingArrivalSlot)!==train.id)||(throats.arrival&&preview.blocks.has(throats.arrival)&&preview.blocks.get(throats.arrival)!==train.id))
  if(stationBusy||preview.blocks.has(b.key)&&preview.blocks.get(b.key)!==train.id){progress=Math.max(old,b.start-1e-8);train.wait=stationBusy?'역내 선로 대기':'폐색 예약 대기';break}
  if(!train.held.includes(b.key)){preview.blocks.set(b.key,train.id);train.held.push(b.key)}
  if(b===last){
   if(train.pendingArrivalSlot){preview.stationSlots.set(train.pendingArrivalSlot,train.id);train.arrivalSlot=train.pendingArrivalSlot;train.pendingArrival=false;train.pendingArrivalSlot=null}
   if(throats.arrival&&!train.held.includes(throats.arrival)){preview.blocks.set(throats.arrival,train.id);train.held.push(throats.arrival)}
  }
  train.wait=''
 }
 const rear=Math.max(0,progress-Math.min(.75,((train.model?.cars??6)*.02)/(leg.distanceKm||1)))
 for(const b of ranges)if(b.end<=rear+1e-10&&train.held.includes(b.key)){if(preview.blocks.get(b.key)===train.id)preview.blocks.delete(b.key);train.held=train.held.filter(id=>id!==b.key)}
 return progress
}
export function advanceRailPreview(preview,seconds){
 const dt=Math.max(0,Math.min(.5,seconds))
 if(!dt)return preview
 for(const train of preview.trains){
  if(train.leg){
   const proposed=Math.min(1,train.progress+dt/train.leg.duration)
   train.progress=splitLeg(train.leg)?advanceSplitLeg(preview,train,proposed):proposed
   const firstBlockEnd=train.leg.blocks?.[0]?.end??1
   const throats=previewThroats(preview,train.leg)
   if(train.progress>=firstBlockEnd*.5&&throats.origin){if(preview.blocks.get(throats.origin)===train.id)preview.blocks.delete(throats.origin);train.held=train.held.filter(id=>id!==throats.origin)}
   if(train.progress>=firstBlockEnd*.5&&train.leg.terminalArrivalTrack){const crossed=terminalCrossBlocks(train.leg,preview.edges);for(const cross of crossed)if(preview.blocks.get(cross)===train.id)preview.blocks.delete(cross);train.held=train.held.filter(id=>!crossed.includes(id))}
   if(train.progress>=firstBlockEnd*.25&&train.departureSlots.length){releaseSlots(preview,train,train.departureSlots.filter(id=>id!==train.arrivalSlot));train.departureSlots=[]}
   if(!splitLeg(train.leg)&&train.pendingArrival&&train.progress>=.65){const slot=train.pendingArrivalSlot;if(preview.stationSlots.has(slot)&&preview.stationSlots.get(slot)!==train.id){train.progress=.65;continue}preview.stationSlots.set(slot,train.id);train.arrivalSlot=slot;train.pendingArrival=false;train.pendingArrivalSlot=null}
   if(train.progress<1)continue
   if(throats.arrival){if(preview.blocks.get(throats.arrival)===train.id)preview.blocks.delete(throats.arrival);train.held=train.held.filter(id=>id!==throats.arrival)}
   train.stationSlot=train.arrivalSlot;train.arrivalSlot=null
   train.station=train.leg.to;train.queueOrder=preview.nextQueue++;train.lastLeg=train.leg;train.lastDirection=train.direction;train.leg=null;train.progress=0
   if(train.index>=train.heldThrough)release(preview,train)
   const reachedMeeting=train.meeting===train.station
   if(reachedMeeting)train.meetRound++
   const passengerStop=false // No passenger dwell without a registered timetable.
   train.dwell=0
   train.wait='진행 대기'
   train.index++
   if(train.index>=train.paths[train.direction].length){
    const reverse=train.direction==='forward'?'reverse':'forward'
    // Paired single-track trains must return to their planned meet. Other trains
    // can turn back or leave the board and re-enter as a new same-direction service.
    const canReverse=!!train.paths[reverse].length
    const turn=canReverse
    if(train.retireAtTerminal){releaseSlots(preview,train,[train.stationSlot]);release(preview,train);train.stationSlot=null;train.retired=true;continue}
    if(turn){train.direction=reverse;train.repeatRuns=0;train.wait=preview.nodes.get(train.station)?.type==='junction'?'재출발 대기':'회차 대기'}
    else{train.wait='재출발 대기';train.repeatRuns++}
    train.index=0;train.dwell=1.2+random(preview)*1.6
    if(turn&&train.wait==='회차 대기')train.turnbackPending=!reservePreviewTurnback(preview,train)
    if(train.wait==='재출발 대기'){releaseSlots(preview,train,[train.stationSlot]);train.stationSlot=null}
    // Choose another legal type, not a fixed cycle through the legend.
    if(!turn&&train.plans.length>1){
     const options=train.plans.map((p,i)=>({i,weight:p.models[train.direction]?.weight??1})).filter(p=>p.i!==train.planIndex)
     let draw=random(preview)*options.reduce((total,p)=>total+p.weight,0)
     for(const option of options){draw-=option.weight;if(draw<0){train.planIndex=option.i;break}}
    }
    const next=train.plans[train.planIndex]
    train.kind=next.kinds[train.direction];train.model=next.models[train.direction];train.paths=next.paths;train.passingStations=next.passingStations??[]
    if(!turn&&!train.pairId&&random(preview)<.28){
     const legs=train.paths[train.direction]
     const middle=legs.map((leg,index)=>({leg,index})).filter(x=>x.index>0&&preview.nodes.get(x.leg.from)?.type==='station')
     if(middle.length)train.index=middle[Math.floor(random(preview)*middle.length)].index
    }
   }else if(preview.nodes.get(train.station)?.type==='junction'&&!passengerStop){
    startLeg(preview,train)
   }
   continue
  }
  if(train.turnbackPending&&!reservePreviewTurnback(preview,train)){train.wait='회차선 대기';continue}
  if(train.dwell>0){
   if(train.turnback){const yard=train.turnback,keys=yard.approachBlocks??[],elapsed=yard.duration-train.dwell
    if(elapsed>=.5&&train.dwell>.5)for(const id of keys)if(preview.blocks.get(id)===train.id)preview.blocks.delete(id)
    if(train.dwell<=.5){if(keys.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==train.id)){train.dwell=.5;continue}for(const id of keys)preview.blocks.set(id,train.id)}
   }
   train.dwell=Math.max(0,train.dwell-dt);if(train.turnback&&train.dwell<=0){for(const id of train.turnback.approachBlocks??[])if(preview.blocks.get(id)===train.id)preview.blocks.delete(id);releaseSlots(preview,train,[train.turnback.slot]);train.turnback=null}continue
  }
  if(train.meeting===train.station&&train.pairId){
   const other=preview.trains.find(t=>t.pairId===train.pairId&&t!==train)
   if(other&&other.meetRound<train.meetRound){train.wait='대피선 교행 대기';continue}
  }
  if(train.wait==='재출발 대기'){
   train.station=train.paths[train.direction][train.index].from;train.queueOrder=preview.nextQueue++;train.lastLeg=null;train.lastDirection=null
   train.wait=train.index>0?'중간역 출발 대기':'출발 대기';train.dwell=.7;continue
  }
  if(!startLeg(preview,train)){
   if(!['선행 열차 대기','역내 선로 대기','건넘선 대기'].includes(train.wait))train.wait='폐색 예약 대기'
   train.blockedFor+=dt
   // A demonstration turn at a terminus can leave and respawn rather than
   // deadlocking two converging services on one station lane.
   if(train.blockedFor>8&&!train.pairId&&!train.paths[train.direction==='forward'?'reverse':'forward'].length&&train.stationSlot&&train.index===0&&train.lastLeg){releaseSlots(preview,train,[train.stationSlot]);train.stationSlot=null;release(preview,train);train.wait='재출발 대기';train.dwell=1+random(preview);train.blockedFor=0}
  }
 }
 preview.trains=preview.trains.filter(t=>!t.retired)
 return preview
}
export function railPreviewBlockKey(sectionId,trackId,blockIndex=null){return JSON.stringify(blockIndex==null?[sectionId,trackId]:[sectionId,trackId,blockIndex])}
export function railPreviewOccupiedBlock(leg,progress){return blockAt(leg,progress)}

const SNAPSHOT_VERSION=3
export function reconcileRailPreview(previous,routes,network,catalog,settings){
 const target=createRailPreview(routes,network,previous?.rngState,catalog,settings)
 if(!previous||!settings.enabled||!previous.trains.length)return target
 // Appending construction-only sections leaves the old open preview path and
 // reservation map intact rather than restarting every train on screen.
 if(previous.topologySignature!==target.topologySignature){
  const core=e=>JSON.stringify([e.a,e.b,e.topologyFrom??e.a,e.trackCount,e.distanceKm??null,e.tracks]),nodeCore=n=>JSON.stringify([n.type,n.platform,n.stationLayout??null,n.mergeTrackCount??null,n.platformTracks??null])
  const additive=[...previous.edges].every(([id,e])=>target.edges.has(id)&&core(e)===core(target.edges.get(id)))&&[...previous.nodes].every(([name,n])=>target.nodes.has(name)&&nodeCore(n)===nodeCore(target.nodes.get(name)))&&[...target.nodes].filter(([name])=>!previous.nodes.has(name)).every(([,n])=>n.type==='construction')
  if(!additive)return target
 }
 const wanted=new Map(target.trains.map(t=>[t.id,t])),kept=[]
 // Saved display-only changes must apply to the current fleet without resetting motion.
 const models=new Map(railPreviewLegend(catalog,settings).filter(m=>m.modelId).map(m=>[m.modelId,m]))
 const refresh=model=>{const m=models.get(model?.modelId);return m?{...model,modelName:m.modelName,cars:m.cars}:model}
 for(const t of previous.trains){
  if(wanted.has(t.id)){t.retireAtTerminal=false;wanted.delete(t.id);t.model=refresh(t.model);t.plans=t.plans.map(plan=>({...plan,models:Object.fromEntries(Object.entries(plan.models).map(([d,m])=>[d,refresh(m)]))}));kept.push(t)}
  else if(t.leg||t.lastLeg||t.stationSlot){t.retireAtTerminal=true;kept.push(t)}
 }
 for(const t of wanted.values()){t.queueOrder=previous.nextQueue++;kept.push(t)}
 return {...previous,nodes:target.nodes,edges:target.edges,approaches:target.approaches,throatIndex:target.throatIndex,signature:target.signature,topologySignature:target.topologySignature,warnings:target.warnings,trains:kept}
}
export function captureRailPreview(preview){
 return {version:SNAPSHOT_VERSION,signature:preview.signature,rngState:preview.rngState,nextQueue:preview.nextQueue,trains:preview.trains.map(t=>({
  id:t.id,planIndex:t.planIndex,direction:t.direction,index:t.index,station:t.station,
  moving:!!t.leg,terminalArrivalTrack:t.leg?.terminalArrivalTrack??null,originStationTrack:t.leg?.originStationTrack??null,arrivalStationTrack:t.leg?.arrivalStationTrack??null,lastLeg:t.lastLeg,lastDirection:t.lastDirection,progress:t.progress,dwell:t.dwell,wait:t.wait,
  meetRound:t.meetRound,repeatRuns:t.repeatRuns,queueOrder:t.queueOrder,held:[...t.held],heldThrough:t.heldThrough,stationSlot:t.stationSlot,arrivalSlot:t.arrivalSlot,pendingArrival:!!t.pendingArrival,pendingArrivalSlot:t.pendingArrivalSlot??null,departureSlots:[...t.departureSlots],blockedFor:t.blockedFor,turnback:t.turnback??null,turnbackPending:!!t.turnbackPending
 }))}
}
export function restoreRailPreview(routes,network,snapshot,catalog=[],settings={enabled:true,density:'normal'}){
 const fresh=()=>createRailPreview(routes,network,undefined,catalog,settings),preview=fresh()
 if(snapshot?.version!==SNAPSHOT_VERSION||snapshot.signature!==preview.signature||!Array.isArray(snapshot.trains)||snapshot.trains.length!==preview.trains.length)return preview
 if(!Number.isInteger(snapshot.rngState)||snapshot.rngState<0||snapshot.rngState>4294967295)return preview
 preview.rngState=snapshot.rngState
 preview.nextQueue=Number.isSafeInteger(snapshot.nextQueue)&&snapshot.nextQueue>=preview.trains.length?snapshot.nextQueue:preview.trains.length
 const savedById=new Map(snapshot.trains.map(t=>[t?.id,t]))
 const edgeMap=new Map(network.sections.map(s=>[s.id,s]))
 for(const t of preview.trains){
  const old=savedById.get(t.id)
  if(!old||!['forward','reverse'].includes(old.direction)||!Number.isInteger(old.planIndex)||!t.plans[old.planIndex])return fresh()
  const plan=t.plans[old.planIndex],legs=plan.paths[old.direction]
  if(!Number.isInteger(old.index)||!legs[old.index]||!preview.nodes.has(old.station)||!Number.isFinite(old.progress)||old.progress<0||old.progress>1||!Number.isFinite(old.dwell)||old.dwell<0||old.dwell>10||!Number.isInteger(old.meetRound)||old.meetRound<0||!Array.isArray(old.held)||!Number.isInteger(old.heldThrough))return fresh()
  const possibleBlocks=new Set(legs.flatMap(l=>[...blockKeys(l),...Object.values(previewThroats(preview,l)).filter(Boolean)])),cross=old.moving&&old.terminalArrivalTrack?terminalCrossoverTrack(preview.nodes.get(legs[old.index].from),preview.edges.values(),old.lastLeg,legs[old.index]):null
  if(old.terminalArrivalTrack&&cross!==old.terminalArrivalTrack)return fresh()
  const leg=legs[old.index],firstEnd=leg.blocks?.[0]?.end??1
  if(cross&&old.progress<firstEnd*.5)for(const block of terminalCrossBlocks({...leg,terminalArrivalTrack:cross},preview.edges))possibleBlocks.add(block)
  const held=[...old.held],throats=old.moving?previewThroats(preview,legs[old.index]):{}
  for(const key of [old.progress<firstEnd*.5?throats.origin:null,!splitLeg(leg)||old.progress>=(leg.blocks.at(-1).start)?throats.arrival:null].filter(Boolean))if(!held.includes(key))held.push(key)
  if(held.some(id=>!possibleBlocks.has(id)||preview.blocks.has(id))||old.moving&&!held.includes(blockAt(legs[old.index],old.progress)))return fresh()
  if(old.held.length&&(old.heldThrough<old.index||old.heldThrough>=legs.length))return fresh()
  let lastLeg=null
  if(old.lastLeg){
   const l=old.lastLeg,edge=edgeMap.get(l.sectionId)
   if(!edge||!edge.tracks.some(track=>track.id===l.trackId)||!['forward','reverse'].includes(old.lastDirection)||!((l.from===edge.a&&l.to===edge.b)||(l.from===edge.b&&l.to===edge.a)))return fresh()
   lastLeg={sectionId:l.sectionId,trackId:l.trackId,trackCount:edge.trackCount,blocks:railTrackBlockRanges(edge,l.trackId,l.from),distanceKm:edge.distanceKm??null,from:l.from,to:l.to,travelDirection:(edge.topologyFrom??edge.a)===l.from?'down':'up',single:!!l.single,duration:l.duration,...(l.terminalArrivalTrack&&edge.tracks.some(t=>t.id===l.terminalArrivalTrack)?{terminalArrivalTrack:l.terminalArrivalTrack}:{}),...(l.originStationTrack?{originStationTrack:l.originStationTrack}:{}),...(l.arrivalStationTrack?{arrivalStationTrack:l.arrivalStationTrack}:{})}
  }
  if(!Array.isArray(old.departureSlots)||![old.stationSlot,old.arrivalSlot,...old.departureSlots].every(id=>id===null||typeof id==='string'))return fresh()
  const turnback=old.turnback??null
  if(turnback&&(!['up','down'].includes(turnback.direction)||!Number.isInteger(turnback.track)||turnback.track<1||turnback.track>(preview.nodes.get(old.station)?.stationLayout?.turnbacks?.[turnback.direction]?.count??0)||turnback.slot!==JSON.stringify([old.station,'turnback:'+turnback.direction+':'+turnback.track])||!Number.isFinite(turnback.duration)||turnback.duration<1||turnback.duration>10||old.dwell>turnback.duration||old.moving))return fresh()
  const slots=[...new Set([old.stationSlot,old.pendingArrival?null:old.arrivalSlot,...old.departureSlots,turnback?.slot].filter(Boolean))];if(slots.some(id=>preview.stationSlots.has(id)))return fresh()
  for(const id of slots)preview.stationSlots.set(id,t.id)
  Object.assign(t,{turnback,turnbackPending:!!old.turnbackPending,stationSlot:old.stationSlot,arrivalSlot:old.arrivalSlot,pendingArrival:!!old.pendingArrival,pendingArrivalSlot:old.pendingArrivalSlot??null,departureSlots:[...old.departureSlots],blockedFor:Number.isFinite(old.blockedFor)?old.blockedFor:0,planIndex:old.planIndex,kind:plan.kinds[old.direction],model:plan.models[old.direction],paths:plan.paths,passingStations:plan.passingStations??[],direction:old.direction,index:old.index,station:old.station,leg:old.moving?{...legs[old.index],...(cross?{terminalArrivalTrack:cross}:{}),...(old.originStationTrack?{originStationTrack:old.originStationTrack}:{}),...(old.arrivalStationTrack?{arrivalStationTrack:old.arrivalStationTrack}:{})}:null,lastLeg,lastDirection:old.lastDirection,progress:old.progress,dwell:old.dwell,wait:typeof old.wait==='string'?old.wait:'출발 대기',meetRound:old.meetRound,repeatRuns:Number.isInteger(old.repeatRuns)&&old.repeatRuns>=0?old.repeatRuns:0,queueOrder:Number.isSafeInteger(old.queueOrder)&&old.queueOrder>=0?old.queueOrder:t.queueOrder,held,heldThrough:old.heldThrough})
  if(!t.leg&&t.index>0&&occupiedTrack(t,t.station)){const next=t.paths[t.direction][t.index],lanes=railStationAccessibleTracks(preview.nodes.get(t.station),{...next,direction:t.direction},preview.approaches.get(t.station)??[],t.model,'pass');if(!lanes.includes(occupiedTrack(t,t.station)))return fresh()}
  for(const id of t.held)preview.blocks.set(id,t.id)
  if(turnback){const keys=turnback.approachBlocks??[];if(!Array.isArray(keys)||keys.some(id=>typeof id!=='string'))return fresh();const elapsed=turnback.duration-t.dwell;if(elapsed<.5||t.dwell<.5){if(keys.some(id=>preview.blocks.has(id)&&preview.blocks.get(id)!==t.id))return fresh();for(const id of keys)preview.blocks.set(id,t.id)}}
 }
 return preview
}
