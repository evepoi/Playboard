import {stationTrainRuleAllows,sectionKey,railExplicitApproach} from './rail-network.mjs'
// One geometry source for the rendered tracks, moving markers and stationary markers.
export const LOOP_HALF_WIDTH=40,LOOP_STRAIGHT_HALF=30,LOOP_OFFSET=-13
export const STATION_HALF_LENGTH=21,STATION_FAN_LENGTH=40,RAIL_TRACK_SPACING=10
export function railStationProfiles(network,{includeLegacyAttached=false}={}){
 const profiles=new Map(),adjacent=new Map()
 for(const edge of network.sections)for(const name of [edge.a,edge.b]){const list=adjacent.get(name)??[];list.push(edge);adjacent.set(name,list)}
 for(const n of network.stations){
  const approaches=adjacent.get(n.name)??[],counts=approaches.map(e=>e.trackCount),virtual=!n.stationLayout?.tracks?.length
  const merge=virtual&&['station','construction','closed','junction','passing'].includes(n.type)&&counts.length>1&&Math.min(...counts)<Math.max(...counts)?Math.min(...counts):null
  const source=virtual?(merge?Array.from({length:merge},(_,i)=>({id:i+1,role:'main',left:'none',right:'none'})):[]):n.stationLayout.tracks
  if(!source.length)continue
  const count=source.length,spacing=Math.min(RAIL_TRACK_SPACING,Math.max(3,150/Math.max(1,count-1)))
  let tracks=source.map((t,i)=>({...t,offset:(i-(count-1)/2)*spacing}))
  if(['station','construction','passing','closed'].includes(n.type)&&approaches.length&&approaches.every(e=>e.trackCount===1)){
   const primary=mappedStationTrack({type:n.type,tracks,defaultApproach:approaches[0].id,approachLinks:n.stationLayout?.approachLinks},approaches[0],0)
   if(primary&&primary.role!=='siding')tracks=tracks.map(t=>({...t,offset:t.offset-primary.offset}))
  }
  const extent=Math.max(0,...tracks.map(t=>Math.abs(t.offset)))
  profiles.set(n.name,{name:n.name,type:n.type,virtual:virtual||n.type==='junction',tracks,extent,approachLinks:n.stationLayout?.approachLinks,platformSequence:n.stationLayout?.platformSequence??'parallel',defaultApproach:approaches[0]?.id??'',turnbacks:includeLegacyAttached?n.stationLayout?.turnbacks??{}:{},transitionPairs:stationTransitionPairs(n,approaches)})
 }
 return profiles
}
function trackOffset(edge,index){return (index-(edge.trackCount-1)/2)*RAIL_TRACK_SPACING}
function accessibleTrack(profile,edge,t){return profile.type!=='turnback'||t.end!=='terminal'||(t.approach||profile.defaultApproach)===edge.id}
function edgeTrackDirection(edge,trackId){const dir=edge?.tracks?.find(t=>t.id===trackId)?.direction;if(!dir||dir==='both')return 'both';const forwardDown=(edge.topologyFrom??edge.a)===edge.a;return (dir==='forward')===forwardDown?'down':'up'}
function stationDirectionMatches(t,dir){return !['up','down'].includes(dir)||!['up','down'].includes(t?.direction)||t.direction===dir}
function explicitMappedTracks(profile,edge,trackId){const links=railExplicitApproach(profile,edge.id);return links===null?null:profile.tracks.filter(t=>links.some(l=>l.trackId===trackId&&l.stationTrackId===t.id))}
function mappedStationTrack(profile,edge,offset,override=null){
 if(!profile)return null
 const index=Math.max(0,Math.min(edge.trackCount-1,Math.round(offset/RAIL_TRACK_SPACING+(edge.trackCount-1)/2))),explicit=explicitMappedTracks(profile,edge,index+1)
 if(explicit!==null){const match=override&&explicit.find(t=>t.id===override);const target=edge.trackCount===1?(profile.tracks.length+1)/2:1+index*(profile.tracks.length-1)/(edge.trackCount-1);return match||[...explicit].sort((a,b)=>Math.abs(a.id-target)-Math.abs(b.id-target)||a.id-b.id)[0]||null}
 if(override){const match=profile.tracks.find(t=>t.id===override);if(match)return match}
 const available=profile.tracks.filter(t=>accessibleTrack(profile,edge,t))
 let through=available.filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal')
 if(!through.length)through=available.filter(t=>t.role!=='siding')
 if(!through.length)through=available
 if(!through.length)return null
 if(edge.trackCount===1){
  return [...through].sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset))[0]
 }
 const dir=edgeTrackDirection(edge,index+1),compatible=through.filter(t=>stationDirectionMatches(t,dir))
 if(dir!=='both'&&compatible.length&&compatible.length!==through.length){
  const same=Array.from({length:edge.trackCount},(_,i)=>i+1).filter(id=>edgeTrackDirection(edge,id)===dir),rank=same.indexOf(index+1)
  if(same.length>1)return compatible[Math.round(rank*(compatible.length-1)/(same.length-1))]
  const defaultTrack=through[Math.round(index*(through.length-1)/(edge.trackCount-1))]
  return [...compatible].sort((a,b)=>Math.abs(a.id-defaultTrack.id)-Math.abs(b.id-defaultTrack.id))[0]
 }
 return through[Math.round(index*(through.length-1)/(edge.trackCount-1))]
}
// Widen only the approach fan where a central turnback is placed, leaving
// the ordinary inter-station spacing unchanged. Both train and track paths use it.
export function centralTurnbackLayout(profile,edge){
 const slots=Array.from({length:Math.max(0,edge.trackCount-1)},()=>[])
 for(const dir of ['up','down']){
  const t=profile?.turnbacks?.[dir]
  if(t?.approach===edge.id&&t.count)for(let i=0;i<t.count;i++){const position=t.positions?.[i]?.position??t.position,gap=Number(position?.split(':')[1])-1;if(position?.startsWith('between:')&&slots[gap])slots[gap].push({dir,index:i,order:t.positions?.[i]?.order??i})}
 }
 if(!slots.some(g=>g.length))return null
 const widths=slots.map(g=>g.length?Math.max(RAIL_TRACK_SPACING,(g.length+1)*RAIL_TRACK_SPACING):RAIL_TRACK_SPACING),total=widths.reduce((a,b)=>a+b,0),offsets=[-total/2]
 for(const w of widths)offsets.push(offsets.at(-1)+w)
 const turnbacks=new Map()
 slots.forEach((g,i)=>g.sort((a,b)=>a.order-b.order).forEach((t,j)=>turnbacks.set(t.dir+':'+t.index,offsets[i]+(j+1)*widths[i]/(g.length+1))))
 return {offsets,turnbacks}
}
function widenedOffset(profile,edge,baseOffset){
 const layout=centralTurnbackLayout(profile,edge)
 if(!layout)return null
 const index=Math.max(0,Math.min(edge.trackCount-1,Math.round(baseOffset/RAIL_TRACK_SPACING+(edge.trackCount-1)/2)))
 return layout.offsets[index]
}
function stationEndpoint(p,mid,baseOffset,stationOffset,expanded=null){
 const distance=Math.abs(mid-p.x),side=Math.sign(mid-p.x)
 const fan=Math.min(STATION_FAN_LENGTH,distance),body=Math.min(STATION_HALF_LENGTH,fan*.65)
 if(!side||!fan)return [{x:p.x,y:p.y+stationOffset},{x:p.x,y:p.y+baseOffset}]
 if(expanded!==null&&distance>=40){
  const enter=Math.min(32,distance*.7),end=Math.min(48,distance*.85),join=Math.min(54,distance)
  return [{x:p.x,y:p.y+stationOffset},{x:p.x+side*STATION_HALF_LENGTH,y:p.y+stationOffset},{x:p.x+side*enter,y:p.y+expanded},{x:p.x+side*end,y:p.y+expanded},{x:p.x+side*join,y:p.y+baseOffset}]
 }
 return [{x:p.x,y:p.y+stationOffset},{x:p.x+side*body,y:p.y+stationOffset},{x:p.x+side*fan,y:p.y+baseOffset}]
}
function disconnectedEndpoint(p,mid,offset){return [{x:p.x+Math.sign(mid-p.x)*Math.min(STATION_FAN_LENGTH,Math.abs(mid-p.x)),y:p.y+offset}]}
function projectedTileRoute(profile,edge,offset,track,origin,mid){
 if(!profile?.tileProjection||!track)return null
 const trackId=Math.round(offset/RAIL_TRACK_SPACING+(edge.trackCount-1)/2)+1,route=profile.tileProjection.routes.find(r=>r.from.id===track.id&&r.to.kind==='external'&&r.to.sectionId===edge.id&&r.to.trackId===trackId)
 if(!route?.points?.length)return null
 const points=route.points.map(p=>({x:origin.x+p.x,y:origin.y+p.y}))
 // Movement of a station-local connection must never bend the middle of
 // the shared main line. Join the fixed lane before leaving the station.
 const side=Math.sign(mid-origin.x),distance=Math.abs(mid-origin.x),boundary=profile.tileProjection.cellSize?Math.max(0,distance-15):Math.min(68,distance),join={x:origin.x+side*boundary,y:origin.y+offset}
 const last=points.at(-1)
 if(last.x!==join.x||last.y!==join.y)points.push(join)
 return points
}
export function railTrackPoints(edge,offset,point,profiles=null,overrides=null){
 const a=point(edge.a),b=point(edge.b),mid=(a.x+b.x)/2+offset
 const ta=mappedStationTrack(profiles?.get(edge.a),edge,offset,overrides?.get(edge.a))
 const tb=mappedStationTrack(profiles?.get(edge.b),edge,offset,overrides?.get(edge.b))
 const pa=profiles?.get(edge.a),pb=profiles?.get(edge.b),manualA=railExplicitApproach(pa,edge.id)!==null,manualB=railExplicitApproach(pb,edge.id)!==null
 // Keep explicit inner/outer lanes apart along each branch instead of merging
 // different approaches into the same default transverse offset.
 const fixedMain=!!(pa?.tileProjection||pb?.tileProjection),aOffset=fixedMain?offset:manualA?mappedStationTrack(pa,edge,offset)?.offset??offset:offset,bOffset=fixedMain?offset:manualB?mappedStationTrack(pb,edge,offset)?.offset??offset:offset
 const start=projectedTileRoute(pa,edge,offset,ta,a,mid)??(ta?stationEndpoint(a,mid,aOffset,ta.offset,widenedOffset(pa,edge,offset)):(manualA||pa?.type==='turnback')?disconnectedEndpoint(a,mid,aOffset):[{x:a.x,y:a.y+aOffset}])
 const end=(projectedTileRoute(pb,edge,offset,tb,b,mid)??(tb?stationEndpoint(b,mid,bOffset,tb.offset,widenedOffset(pb,edge,offset)):(manualB||pb?.type==='turnback')?disconnectedEndpoint(b,mid,bOffset):[{x:b.x,y:b.y+bOffset}])).reverse()
 return [...start,{x:mid,y:a.y+aOffset},{x:mid,y:b.y+bOffset},...end]
}
// Real physical end of a shared network section, not a timetable's
// arbitrary last station. Only connect compatible opposing terminal lanes.
function crossoverPairsForEdge(node,edge){
 if(edge.trackCount<2||!Array.isArray(edge.tracks))return []
 const arriving=edge.b===node.name?'forward':'reverse',leaving=arriving==='forward'?'reverse':'forward'
 const inbound=edge.tracks.filter(t=>t.direction==='both'||t.direction===arriving),outbound=edge.tracks.filter(t=>t.direction==='both'||t.direction===leaving)
 const pairs=new Map()
 const add=(a,list)=>{const b=list.filter(t=>t.id!==a.id&&(a.types??[]).some(k=>(t.types??[]).includes(k))).sort((x,y)=>Math.abs(x.id-a.id)-Math.abs(y.id-a.id))[0];if(b){const ids=[a.id,b.id].sort((x,y)=>x-y);pairs.set(ids.join(':'),{name:node.name,sectionId:edge.id,a:ids[0],b:ids[1]})}}
 for(const a of inbound)add(a,outbound)
 for(const b of outbound)add(b,inbound)
 return [...pairs.values()]

}
export function terminalCrossoverPairs(node,edges,approachId=null){
 if(node?.type!=='station'||node.stationLayout?.turnbacks?.up?.count||node.stationLayout?.turnbacks?.down?.count)return []
 const connected=Array.from(edges).filter(e=>e.a===node.name||e.b===node.name)
 const approach=approachId?connected.find(e=>e.id===approachId):connected.length===1?connected[0]:null
 const links=approach?railExplicitApproach(node.stationLayout,approach.id):null
 return approach?crossoverPairsForEdge(node,approach).filter(p=>links===null||links.some(l=>l.trackId===p.a)&&links.some(l=>l.trackId===p.b)):[]
}
// An asymmetric through station is a junction between different line widths.
// Install crossover pairs on each wider approach, not the single-track side.
export function stationTransitionPairs(node,edges){
 if(node?.type!=='station'||!node.stationLayout?.tracks?.length)return []
 const connected=Array.from(edges).filter(e=>e.a===node.name||e.b===node.name)
 if(connected.length<2)return []
 return connected.flatMap(edge=>railExplicitApproach(node.stationLayout,edge.id)===null&&edge.trackCount>=2&&node.stationLayout.tracks.length>edge.trackCount&&connected.some(other=>other.id!==edge.id&&other.trackCount<edge.trackCount)?crossoverPairsForEdge(node,edge):[])
}
export function transitionThroatKey(node,edges,leg){
 return stationTransitionPairs(node,edges).some(pair=>pair.sectionId===leg?.sectionId&&(pair.a===leg.trackId||pair.b===leg.trackId))?JSON.stringify(['throat',JSON.stringify([node.name,leg.sectionId])]):null
}
function pairedTransition(pairs,edgeId,a,b){return pairs?.some(p=>p.sectionId===edgeId&&(p.a===a&&p.b===b||p.b===a&&p.a===b))}
function transitionLane(profile,edge,trackId,stationTrackId){
 if(!stationTrackId||!profile?.transitionPairs?.length)return null
 const mapped=Array.from({length:edge.trackCount},(_,i)=>({id:i+1,track:mappedStationTrack(profile,edge,trackOffset(edge,i))})).filter(t=>t.track)
 const base=mapped.find(t=>t.id===trackId);if(!base)return null
 const distance=t=>Math.abs(t.track.id-stationTrackId),closest=Math.min(...mapped.map(distance))
 if(distance(base)===closest)return null
 return mapped.find(t=>distance(t)===closest&&pairedTransition(profile.transitionPairs,edge.id,trackId,t.id))?.id??null
}
export function terminalCrossoverTrack(node,edges,previous,next){
 if(!previous||!next||previous.to!==next.from||previous.sectionId!==next.sectionId||previous.trackId===next.trackId)return null
 return terminalCrossoverPairs(node,edges,next.sectionId).some(p=>p.sectionId===next.sectionId&&((p.a===previous.trackId&&p.b===next.trackId)||(p.b===previous.trackId&&p.a===next.trackId)))?previous.trackId:null
}
function terminalSwitchPositions(edge,name,point){
 const p=point(name),other=point(edge.a===name?edge.b:edge.a),side=Math.sign(other.x-p.x),half=Math.abs(other.x-p.x)/2
 if(!side||half<12)return null
 return {inner:p.x+side*Math.min(STATION_HALF_LENGTH,half*.35),outer:p.x+side*Math.min(54,half*.85)}
}
function transitionSwitchPositions(edge,name,point){
 const p=point(name),other=point(edge.a===name?edge.b:edge.a),side=Math.sign(other.x-p.x),half=Math.abs(other.x-p.x)/2
 if(!side||half<20)return null
 // The X follows the narrowed approach after the fan, not the platforms.
 return {inner:p.x+side*Math.min(42,half*.62),outer:p.x+side*Math.min(60,half*.9)}
}
function splitTrackAtX(points,x){
 for(let i=0;i<points.length-1;i++){
  const a=points[i],b=points[i+1],dx=b.x-a.x
  if(!dx||(x-a.x)*(x-b.x)>1e-8)continue
  const ratio=(x-a.x)/dx,point={x,y:a.y+(b.y-a.y)*ratio}
  return {before:[...points.slice(0,i+1),point],after:[point,...points.slice(i+1)]}
 }
 return null
}
function terminalTrackPath(edge,name,trackId,point,profiles){
 const points=railTrackPoints(edge,trackOffset(edge,trackId-1),point,profiles)
 return edge.a===name?points:points.reverse()
}
function terminalCrossingGeometry(edge,name,fromTrack,toTrack,point,profiles,transition=false){
 const x=(transition?transitionSwitchPositions:terminalSwitchPositions)(edge,name,point);if(!x)return null
 const inTrack=splitTrackAtX(terminalTrackPath(edge,name,fromTrack,point,profiles),x.inner),outTrack=splitTrackAtX(terminalTrackPath(edge,name,toTrack,point,profiles),x.outer)
 if(!inTrack||!outTrack)return null
 return [inTrack.before.at(-1),outTrack.after[0]]
}
// Drawing geometry uses the declared station track order; connection fans are
// schematic because detailed switch positions are not part of the route data.
// One physical platform geometry drives both the drawn bands and marker stops.
export function stationPlatformBands(profile,track,side){
 const kind=track?.[side]
 if(!['high','low','mixed'].includes(kind))return []
 const global=profile?.platformSequence,sequence=['high-low','low-high'].includes(global)?global:null
 if(sequence||kind==='mixed'){
  const order=(sequence??track[side+'Order']??'high-low')==='low-high'?['low','high']:['high','low']
  return order.flatMap((k,i)=>kind==='mixed'||k===kind?[{kind:k,start:i===0?-20:2,end:i===0?-2:20}]:[])
 }
 return [{kind,start:-16,end:16}]
}
// Automatically drawn terminal crossovers follow actual operating ends.
// A retiring service retains its former crossover only for the duration of
// its last in-flight trip; manually configured infrastructure is untouched.
export function railOperatingEndApproaches(routes,timetables,network,now,retiringNeeded=null){
 const result=new Map(),add=(name,other)=>{if(!name||!other)return;const edges=result.get(name)??new Set();edges.add(sectionKey(name,other));result.set(name,edges)}
 const service=t=>{if(!t?.path?.length)return;if(t.turnMode==='station')add(t.path[t.turnIndex],t.path[t.turnIndex-1]);add(t.path[0],t.path[1])}
 if(timetables.length){
  for(const t of timetables){
   if(t.enabled)service(t)
   if(t.retiring?.row&&now<t.retiring.until){if(retiringNeeded===null)service(t.retiring.row);else if(retiringNeeded.has(t.id)&&t.retiring.row.turnMode==='station'){const r=t.retiring.row;add(r.path[r.turnIndex],r.path[r.turnIndex-1])}}
   if(t.continuation?.row&&now<t.continuation.until)service(t.continuation.row)
  }
 }else{
  const underConstruction=new Set(network.stations.filter(n=>n.type==='construction').map(n=>n.name))
  for(const r of routes){const names=[...r.stations];while(names.length&&underConstruction.has(names[0]))names.shift();while(names.length&&underConstruction.has(names.at(-1)))names.pop();if(names.length>=2){add(names[0],names[1]);add(names.at(-1),names.at(-2))}}
 }
 return result
}
export function railStationDecorations(network,profiles,point,operatingEnds=null){
 const sectionsByNode=new Map()
 for(const edge of network.sections)for(const name of [edge.a,edge.b]){
  const list=sectionsByNode.get(name)??[];list.push(edge);sectionsByNode.set(name,list)
 }
 const tracks=[],fans=[],platforms=[],turnbacks=[],endStops=[],crossovers=[]
 for(const [name,profile] of profiles){
  const p=point(name),edges=sectionsByNode.get(name)??[]
  if(profile.tileProjection){
   const absolute=points=>points.map(q=>({x:p.x+q.x,y:p.y+q.y}))
   for(const item of profile.tileProjection.pieces)tracks.push({...item,id:name+':tile:'+item.id,name,points:absolute(item.points)})
   for(const item of profile.tileProjection.platforms)platforms.push({...item,id:name+':tile:'+item.id,name,points:absolute(item.points)})
   const groups=new Map()
   for(const route of profile.tileProjection.routes.filter(r=>r.to.kind==='turnback')){const key=route.to.direction+':'+route.to.index;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(route)}
   for(const [key,rows] of groups){const first=rows[0],points=absolute(first.points),tip=points.at(-1),direction=first.to.direction,connections=rows.map(r=>({trackId:r.from.id,stationY:p.y+(profile.tracks.find(t=>t.id===r.from.id)?.offset??0),points:absolute(r.points)}));turnbacks.push({id:name+':'+key,name,direction,count:profile.turnbacks[direction]?.count??rows.length,through:false,points,connections});if(tip)endStops.push({id:name+':tile:'+key+':end',points:[{x:tip.x,y:tip.y-2.5},{x:tip.x,y:tip.y+2.5}]})}
   continue
  }
  for(const t of profile.tracks){
   const y=p.y+t.offset
   tracks.push({id:name+':'+t.id,name,role:profile.type==='turnback'?t.role:t.role==='siding'?'siding':'main',points:[{x:p.x-STATION_HALF_LENGTH,y},{x:p.x+STATION_HALF_LENGTH,y}]})
   if(t.hasPlatform&&!['high','low','mixed'].includes(t.left)&&!['high','low','mixed'].includes(t.right))platforms.push({id:name+':'+t.id+':platform',kind:'present',points:[{x:p.x-16,y:y-2.8},{x:p.x+16,y:y-2.8}]})
   if(t.role==='siding'){
    const selected=edges.find(e=>e.id===t.approach)??edges.find(e=>e.id===profile.defaultApproach)??edges[0],preferred=edges.filter(e=>t.sidingLinks?.some(l=>l.sectionId===e.id)),connected=t.end==='through'?[...preferred,...edges.filter(e=>!preferred.includes(e))]:selected?[selected]:[],sides=new Set()
    for(const edge of connected){const other=edge.a===name?edge.b:edge.a,mid=(p.x+point(other).x)/2,side=Math.sign(mid-p.x);if(!side||sides.has(side))continue;sides.add(side)
     const mapped=Array.from({length:edge.trackCount},(_,i)=>({id:i+1,offset:trackOffset(edge,i),track:mappedStationTrack(profile,edge,trackOffset(edge,i))})).filter(m=>m.track&&m.track.role!=='siding')
     const requested=t.sidingLinks?.find(l=>l.sectionId===edge.id),closest=mapped.find(m=>requested&&Math.round(m.offset/RAIL_TRACK_SPACING+(edge.trackCount-1)/2)+1===requested.trackId)??[...mapped].sort((a,b)=>Math.abs(a.track.offset-t.offset)-Math.abs(b.track.offset-t.offset))[0]
     if(closest){const mergeOffset=railExplicitApproach(profile,edge.id)!==null?closest.track.offset:closest.offset;fans.push({id:name+':siding:'+t.id+':'+side,name,role:'siding',points:stationEndpoint(p,mid,mergeOffset,t.offset,widenedOffset(profile,edge,closest.offset))})}
    }
    if(t.end!=='through'||sides.size<2){const side=[...sides][0]??-1,x=p.x-side*STATION_HALF_LENGTH;endStops.push({id:name+':siding:'+t.id+':end',points:[{x,y:y-3},{x,y:y+3}]})}
   }
   if(profile.type==='turnback'&&t.end==='terminal'){
    const incoming=edges.find(e=>e.id===(t.approach||profile.defaultApproach));const other=incoming&&(incoming.a===name?incoming.b:incoming.a);const side=other?Math.sign(point(other).x-p.x)||-1:-1;const x=p.x-side*STATION_HALF_LENGTH
    endStops.push({id:name+':'+t.id+':end',points:[{x,y:y-3},{x,y:y+3}]})
   }
   for(const [side,offset] of [['left',-2.8],['right',2.8]])for(const [i,band] of stationPlatformBands(profile,t,side).entries()){
    platforms.push({id:name+':'+t.id+':'+side+':'+i,kind:band.kind,points:[{x:p.x+band.start,y:y+offset},{x:p.x+band.end,y:y+offset}]})
   }
  }
  const approaches=[]
  for(const edge of edges){
   const other=edge.a===name?edge.b:edge.a,mid=(p.x+point(other).x)/2,side=Math.sign(mid-p.x)
   if(side&&Math.abs(mid-p.x)>=STATION_FAN_LENGTH)approaches.push({edge,mid,side})
  }
  for(const approach of approaches){
   const {side}=approach;
   const {edge,mid}=approach
   const links=railExplicitApproach(profile,edge.id)
   if(links!==null){for(const link of links){const offset=trackOffset(edge,link.trackId-1),primary=mappedStationTrack(profile,edge,offset),t=profile.tracks.find(t=>t.id===link.stationTrackId);if(!primary||!t||primary.id===t.id||link.trackId>edge.trackCount)continue;fans.push({id:name+':explicit:'+edge.id+':'+t.id,name,role:'main',points:stationEndpoint(p,mid+offset,primary.offset,t.offset,widenedOffset(profile,edge,offset))})}continue}
   const mapped=Array.from({length:edge.trackCount},(_,i)=>({id:i+1,offset:trackOffset(edge,i),track:mappedStationTrack(profile,edge,trackOffset(edge,i))})).filter(m=>m.track)
   for(const t of profile.tracks){
    if(t.role==='siding'||!mapped.length||!accessibleTrack(profile,edge,t)||mapped.some(m=>m.track.id===t.id))continue
    const compatible=mapped.filter(m=>stationDirectionMatches(t,edgeTrackDirection(edge,m.id)))
    const connect=compatible.length?compatible:mapped
    const nearest=Math.min(...connect.map(m=>Math.abs(m.track.offset-t.offset)))
    for(const closest of connect.filter(m=>Math.abs(Math.abs(m.track.offset-t.offset)-nearest)<1e-8))fans.push({id:name+':'+edge.id+':'+side+':'+t.id+':'+closest.offset,name,role:profile.type==='turnback'?t.role:'main',points:stationEndpoint(p,mid+closest.offset,closest.offset,t.offset,widenedOffset(profile,edge,closest.offset))})
   }
  }
  for(const direction of ['up','down']){
   const config=profile.turnbacks[direction]
   if(!config?.count)continue
   const virtual=config.approach==='@terminal:'+direction
   const approach=edges.find(e=>e.id===config.approach)??(virtual?{id:config.approach,a:name,b:name,trackCount:config.mainCount??0}:null)
   if(!approach)continue
   const other=approach.a===name?approach.b:approach.a,side=virtual?(direction==='up'?-1:1):Math.sign(point(other).x-p.x)
   if(!side)continue
   const selectedTracks=profile.tracks.filter(t=>config.trackIds?.includes(t.id));const connected=selectedTracks.length?selectedTracks:[profile.tracks.find(t=>!['siding','turnback'].includes(t.role))??profile.tracks[0]]
   if(config.connection==='crossover'&&connected.length<2){const otherTrack=profile.tracks.find(t=>t.id!==connected[0]?.id&&!['siding','turnback'].includes(t.role))??profile.tracks.find(t=>t.id!==connected[0]?.id);if(otherTrack)connected.push(otherTrack)}
   connected.sort((a,b)=>a.offset-b.offset);const from=connected[0]
   const central=centralTurnbackLayout(profile,approach)
   if(virtual){for(let i=0;i<approach.trackCount;i++){const offset=trackOffset(approach,i),track=mappedStationTrack(profile,approach,offset)??from;const y=p.y+offset,x=p.x+side*63;const mainPoints=[...stationEndpoint(p,p.x+side*66,offset,track.offset,widenedOffset(profile,approach,offset)),{x,y}];fans.push({id:name+':'+direction+':extension:'+i,name,role:'main',points:mainPoints});endStops.push({id:name+':'+direction+':extension:'+i+':end',points:[{x,y:y-2.5},{x,y:y+2.5}]})}}
   const count=config.count,laneCenters=Array.from({length:approach.trackCount},(_,i)=>p.y+(central?.offsets[i]??trackOffset(approach,i)))
   for(let i=0;i<count;i++){
    const placement=config.positions?.[i],position=placement?.position??config.position??(direction==='up'?'left':'right'),order=position==='left'?-1:position==='right'?1:direction==='up'?-1:1
    const center=central?.turnbacks.get(direction+':'+i)
    const others=['up','down'].flatMap(dir=>{const c=profile.turnbacks[dir];return c?.approach===config.approach?(c.positions??[]).filter(t=>t.position===position):[]}).sort((a,b)=>a.order-b.order)
    const ordinal=placement&&others.length?(order<0?others.length-1-others.indexOf(placement):others.indexOf(placement)):i
    const outer=p.y+(virtual&&approach.trackCount===0?(i-(count-1)/2)*RAIL_TRACK_SPACING:center??order*(profile.extent+10+Math.max(0,ordinal)*4))
    const distance=virtual?66:Math.abs(point(other).x-p.x)/2,enter=center===undefined?32:Math.min(32,distance*.7),end=center===undefined?48:Math.min(48,distance*.85)
    laneCenters.push(outer)
    const through=placement?.end==='through',sideBranch=!virtual&&(position==='left'||position==='right')&&approach.trackCount>0
    let points=[{x:p.x+side*STATION_HALF_LENGTH,y:p.y+from.offset},{x:p.x+side*enter,y:outer},{x:p.x+side*end,y:outer}]
    let connections=connected.map(t=>({trackId:t.id,stationY:p.y+t.offset,points:[{x:p.x+side*STATION_HALF_LENGTH,y:p.y+t.offset},{x:p.x+side*enter,y:outer},{x:p.x+side*end,y:outer}]})),sideEnd=null
    if(sideBranch){
     const trackId=position==='left'?1:approach.trackCount,merge=Math.min(STATION_FAN_LENGTH,distance),limit=Math.max(merge+12,Math.min(distance*.97,merge+30)),lead=merge+(limit-merge)*.30,branch=merge+(limit-merge)*.67
     const rail=terminalTrackPath(approach,name,trackId,point,profiles),split=splitTrackAtX(rail,p.x+side*merge)
     if(split){
      const join=split.before.at(-1),leadPoint={x:p.x+side*lead,y:join.y+order*8}
      points=[join,leadPoint,{x:p.x+side*branch,y:outer},{x:p.x+side*limit,y:outer}]
      sideEnd=points.at(-1)
      connections=connected.map(t=>{
       const raw=railTrackPoints(approach,trackOffset(approach,trackId-1),point,profiles,new Map([[name,t.id]])),outward=approach.a===name?raw:raw.reverse(),prefix=splitTrackAtX(outward,join.x)
       return {trackId:t.id,stationY:p.y+t.offset,points:[...(prefix?.before??[{x:p.x,y:p.y+t.offset},join]),...points.slice(1)]}
      })
      // Main fan paths already exist. Draw only one common lead off the
      // converged mainline; do not draw a separate siding lead per platform.
      if(through){const rejoin=splitTrackAtX(rail,p.x+side*(limit+Math.min(8,distance*.1)));if(rejoin)points.push(rejoin.before.at(-1))}
     }
    }
    if(!sideEnd){for(const c of connections.slice(1))fans.push({id:name+':'+direction+':'+i+':connection:'+c.trackId,name,role:'turnback',points:c.points.slice(0,2)})
     if(through){const index=position==='left'?0:position==='right'?approach.trackCount-1:Math.max(0,Math.min(approach.trackCount-1,Number(position.split(':')[1])-1));points.push({x:p.x+side*Math.min(54,distance),y:p.y+trackOffset(approach,index)})}
    }
    turnbacks.push({id:name+':'+direction+':'+i,name,direction,count:config.count,through,points,connections})
    if(!through){const stop=sideEnd??points.at(-1);endStops.push({id:name+':'+direction+':'+i+':end',points:[{x:stop.x,y:stop.y-2.5},{x:stop.x,y:stop.y+2.5}]})}
   }
   if(config.connection==='crossover'&&connected.length>=2&&laneCenters.length>=2&&(virtual||approach.trackCount>1||(config.positions??[]).some(t=>t.position?.startsWith('between:')))){
    const lanes=[...new Set(laneCenters)].sort((a,b)=>a-b),first=connected[0],last=connected.at(-1)
    if(lanes.length>=2){const startX=p.x+side*STATION_HALF_LENGTH,endX=p.x+side*(virtual?48:Math.min(48,Math.abs(point(other).x-p.x)*.42));crossovers.push({id:name+':'+direction+':x1',name,direction,points:[{x:startX,y:p.y+first.offset},{x:endX,y:lanes.at(-1)}]},{id:name+':'+direction+':x2',name,direction,points:[{x:startX,y:p.y+last.offset},{x:endX,y:lanes[0]}]})}
   }
  }
 }
 for(const node of network.stations){
  if(profiles.get(node.name)?.tileProjection?.explicit)continue
  const edges=sectionsByNode.get(node.name)??[]
  for(const pair of stationTransitionPairs(node,edges)){const edge=edges.find(e=>e.id===pair.sectionId);for(const [a,b] of [[pair.a,pair.b],[pair.b,pair.a]]){const points=terminalCrossingGeometry(edge,node.name,a,b,point,profiles,true);if(points)crossovers.push({id:node.name+':transition:'+edge.id+':'+a+':'+b,name:node.name,transition:true,points})}}
  const physical=edges.length===1,approaches=new Set([...(physical&&operatingEnds===null?[edges[0]?.id]:[]),...(operatingEnds?.get(node.name)??[])].filter(Boolean))
  const p=point(node.name),profile=profiles.get(node.name),ends=new Set()
  if(physical&&!approaches.has(edges[0].id)){
   const edge=edges[0],other=point(edge.a===node.name?edge.b:edge.a),side=Math.sign(other.x-p.x)
   for(const pair of terminalCrossoverPairs(node,edges,edge.id))for(const a of [pair.a,pair.b])if(!ends.has(a)){ends.add(a);const t=mappedStationTrack(profile,edge,trackOffset(edge,a-1)),y=p.y+(t?.offset??trackOffset(edge,a-1)),x=p.x-(t?side*STATION_HALF_LENGTH:0);endStops.push({id:node.name+':terminal:'+a+':end',points:[{x,y:y-3},{x,y:y+3}]})}
  }
  for(const id of approaches){
   const edge=edges.find(e=>e.id===id);if(!edge)continue
   const pairs=terminalCrossoverPairs(node,edges,id),other=point(edge.a===node.name?edge.b:edge.a),side=Math.sign(other.x-p.x)
   for(const pair of pairs)for(const [a,b] of [[pair.a,pair.b],[pair.b,pair.a]]){
    const points=terminalCrossingGeometry(edge,node.name,a,b,point,profiles)
    if(points)crossovers.push({id:node.name+':terminal:'+(physical?'':id+':')+a+':'+b,name:node.name,terminal:true,points})
    if(physical&&!ends.has(a)){ends.add(a);const t=mappedStationTrack(profile,edge,trackOffset(edge,a-1)),y=p.y+(t?.offset??trackOffset(edge,a-1)),x=p.x-(t?side*STATION_HALF_LENGTH:0);endStops.push({id:node.name+':terminal:'+a+':end',points:[{x,y:y-3},{x,y:y+3}]})}
   }
  }
 }
 return {tracks,fans,platforms,turnbacks,endStops,crossovers}
}
export function railLoopPoints(p){
 return [{x:p.x-LOOP_HALF_WIDTH,y:p.y},{x:p.x-LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+LOOP_HALF_WIDTH,y:p.y}]
}
export function railPointsPath(points){
 return points.map((p,i)=>(i?'L ':'M ')+p.x+' '+p.y).join(' ')
}
// A horizontal single-track through station can use the displayed passing loop.
export function trainLoopStation(train,direction,point){
 if(direction!=='forward'||!train.meeting)return null
 const name=train.meeting,legs=train.paths.forward,p=point(name)
 const before=legs.find(l=>l.to===name),after=legs.find(l=>l.from===name)
 if(before?.trackCount!==1||after?.trackCount!==1)return null
 const x1=point(before.from).x-p.x,x2=point(after.to).x-p.x
 return Math.abs(x1)>=2*LOOP_HALF_WIDTH&&Math.abs(x2)>=2*LOOP_HALF_WIDTH&&x1*x2<0?name:null
}
function loopEntry(p,neighbor){
 const side=Math.sign(neighbor.x-p.x)
 return [{x:p.x,y:p.y+LOOP_OFFSET},{x:p.x+side*LOOP_STRAIGHT_HALF,y:p.y+LOOP_OFFSET},{x:p.x+side*LOOP_HALF_WIDTH,y:p.y}]
}
export function stationTrackForLeg(node,leg,edge=null){
 if(!node?.stationLayout?.tracks?.length||!leg||!Number.isInteger(leg.trackCount)||!Number.isInteger(leg.trackId))return null
 const profile={type:node.type,approachLinks:node.stationLayout.approachLinks,tracks:node.stationLayout.tracks.map((t,i)=>({...t,offset:i-(node.stationLayout.tracks.length-1)/2}))}
 const base=mappedStationTrack(profile,edge??{id:leg.sectionId,trackCount:leg.trackCount},(leg.trackId-1-(leg.trackCount-1)/2)*RAIL_TRACK_SPACING)
 if(!edge&&base&&leg.travelDirection&&!stationDirectionMatches(base,leg.travelDirection))return [...(explicitMappedTracks(profile,{id:leg.sectionId},leg.trackId)??profile.tracks)].filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal'&&stationDirectionMatches(t,leg.travelDirection)).sort((a,b)=>Math.abs(a.id-base.id)-Math.abs(b.id-base.id))[0]??base
 return base
}
// Only equivalent platform/role and travel-direction lanes are interchangeable.
// Physical access is separate from platform equivalence. A train already
// occupying a usable through lane can leave from that same lane instead of
// jumping to the nearest default lane on a narrower or wider approach.
export function railStationAccessibleTracks(node,leg,edges=null,model=null,operation='pass'){
 const edgeList=edges?Array.from(edges):null,edge=edgeList?.find(e=>e.id===leg.sectionId),base=stationTrackForLeg(node,leg,edge)
 const dir=edge&&leg.from?((edge.topologyFrom??edge.a)===leg.from?'down':'up'):leg.travelDirection??(leg.direction==='forward'?'down':leg.direction==='reverse'?'up':leg.direction)
 const explicit=railExplicitApproach(node?.stationLayout,leg.sectionId)
 if(explicit!==null)return node.stationLayout.tracks.filter(t=>explicit.some(l=>l.stationTrackId===t.id&&l.trackId===leg.trackId)&&!['siding','turnback'].includes(t.role)&&t.end!=='terminal'&&stationTrainRuleAllows(t,model,operation)&&stationDirectionMatches(t,dir)).map(t=>t.id)
 if(!base||!['station','passing'].includes(node?.type)&&!node?.stationLayout?.approachLinks?.length)return base?[base.id]:[]
 const mapped=Array.from({length:leg.trackCount},(_,i)=>({id:i+1,track:stationTrackForLeg(node,{...leg,trackId:i+1},edge)})).filter(v=>v.track),pairs=edgeList?[...stationTransitionPairs(node,edgeList),...(leg.terminalArrivalTrack?terminalCrossoverPairs(node,edgeList,leg.sectionId):[])]:[]
 const reachable=t=>{const candidates=edge?mapped.filter(o=>stationDirectionMatches(t,edgeTrackDirection(edge,o.id))):mapped,connect=candidates.length?candidates:mapped,distance=Math.abs(base.id-t.id),nearest=Math.min(...connect.map(other=>Math.abs(other.track.id-t.id)));return distance===nearest||connect.some(other=>Math.abs(other.track.id-t.id)===nearest&&pairedTransition(pairs,leg.sectionId,leg.trackId,other.id))}
 return node.stationLayout.tracks.filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal'&&stationTrainRuleAllows(t,model,operation)&&(!dir||!['up','down'].includes(t.direction)||t.direction===dir)&&reachable(t)).sort((a,b)=>Math.abs(a.id-base.id)-Math.abs(b.id-base.id)||a.id-b.id).map(t=>t.id)
}
// A visual starting point for an explicit wiring edit. Preserve one legal
// automatic connection per station lane, then allow the owner to redraw it.
export function defaultRailApproachLinks(node,edge,edges){
 const auto={...node,stationLayout:{...node.stationLayout,approachLinks:node.stationLayout?.approachLinks?.filter(a=>a.sectionId!==edge.id)}}
 const mapped=edge.tracks.map(t=>{const from=t.direction==='reverse'?edge.b:edge.a,to=from===edge.a?edge.b:edge.a,leg={sectionId:edge.id,trackId:t.id,trackCount:edge.trackCount,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up'},lanes=railStationAccessibleTracks(auto,leg,edges,null,'either')
  if(t.direction==='both')lanes.push(...railStationAccessibleTracks(auto,{...leg,from:to,to:from,travelDirection:leg.travelDirection==='down'?'up':'down'},edges,null,'either'))
  return {id:t.id,base:stationTrackForLeg(auto,leg,edge)?.id??0,lanes}
 })
 return (auto.stationLayout?.tracks??[]).flatMap(t=>{const m=mapped.filter(m=>m.lanes.includes(t.id)).sort((a,b)=>Math.abs(a.base-t.id)-Math.abs(b.base-t.id)||a.id-b.id)[0];return m?[{stationTrackId:t.id,trackId:m.id}]:[]})
}
export function railStationTrackOptions(node,leg,edges=null,model=null,needsStop=false){
 const base=stationTrackForLeg(node,leg,edges?Array.from(edges).find(e=>e.id===leg.sectionId):null)
 if(!base||node?.type!=='station')return needsStop?[]:railExplicitApproach(node?.stationLayout,leg.sectionId)!==null?railStationAccessibleTracks(node,leg,edges,model):base?[base.id]:[]
 const dir=leg.direction==='forward'?'down':leg.direction==='reverse'?'up':leg.direction
 const signature=t=>{const heights=[t.left,t.right].sort();return JSON.stringify([heights,heights.some(h=>['high','low','mixed'].includes(h))?null:!!t.hasPlatform])}
 const byId=new Map(node.stationLayout.tracks.map(t=>[t.id,t])),accessible=railStationAccessibleTracks(node,leg,edges,model,needsStop?'stop':'pass')
 if(needsStop&&model)return accessible.filter(id=>railStationCanStop(node,model,leg,{override:id}))
 const choices=accessible.filter(id=>signature(byId.get(id))===signature(base))
 return choices.length?choices:accessible
}
export function railStationLaneKey(node,leg,{loop=false,override=null}={}){
 if(!node||!leg)return null
 const track=override?node.stationLayout?.tracks?.find(t=>t.id===override):loop?node.stationLayout?.tracks?.find(t=>t.role==='loop'):stationTrackForLeg(node,leg)
 if(!track&&node.mergeTrackCount){const count=node.mergeTrackCount,index=leg.trackCount>1?Math.round((leg.trackId-1)*(count-1)/(leg.trackCount-1)):0;return JSON.stringify([node.name,'merge:'+index])}
 // Exact physical station lane when configured; otherwise the same transverse
 // offset used by the diagram is the shared abstract platform lane.
 const offset=(leg.trackId-1-(leg.trackCount-1)/2)*RAIL_TRACK_SPACING
 return JSON.stringify([node.name,track?'station:'+track.id:'offset:'+offset])
}
export function railStationCanStop(node,model,leg,{loop=false,override=null,allowUnconfigured=false}={}){
 if(node?.type!=='station'||model?.kind==='freight'||model?.platform==='none')return false
 const height=model?.platform,known=v=>['high','low','mixed'].includes(v),match=v=>known(v)&&(!height||height==='unspecified'||height==='mixed'||v==='mixed'||v===height)
 const track=override?node.stationLayout?.tracks?.find(t=>t.id===override):loop?node.stationLayout?.tracks?.find(t=>t.role==='loop'):stationTrackForLeg(node,leg)
 if(loop&&!track)return false
 if(track){
  if(['siding','turnback'].includes(track.role)||track.role==='passing'&&track.hasPlatform===false||!stationTrainRuleAllows(track,model,'stop'))return false
  const travel=leg?.travelDirection??(leg?.direction==='forward'?'down':leg?.direction==='reverse'?'up':leg?.direction)
  const platformDirection=['up','down'].includes(track.direction)?track.direction:track.platformDirection
  if(travel&&platformDirection&&platformDirection!=='both'&&platformDirection!==travel)return false
  if(match(track.left)||match(track.right))return true
  if(known(track.left)||known(track.right))return false
  if(track.hasPlatform)return !height||height==='unspecified'
  return false
 }
 if(node.stationLayout?.tracks?.length)return false
 const legacy=node.platformTracks?.find(r=>r.sectionId===leg?.sectionId&&r.trackId===leg?.trackId&&r.direction==='toward')
 if(legacy){if(known(legacy.left)||known(legacy.right))return match(legacy.left)||match(legacy.right);if(legacy.left==='none'&&legacy.right==='none')return false}
 // Legacy overall station platform is usable only if no specific side is defined.
 if(known(node.platform))return match(node.platform)
 // In a registered operation, a station added by name alone has a provisional compatible platform.
 if(allowUnconfigured&&!node.platformTracks?.length&&(node.platform===undefined||node.platform==='unspecified'))return true
 return !height&& !track // Unregistered illustrative defaults retain their old demo behavior.
}
function platformStopOffset(profile,edge,trackOffset,platform,override){
 if(profile?.type!=='station'||platform==='none')return 0
 const t=mappedStationTrack(profile,edge,trackOffset,override);if(!t)return 0
 const bands=['left','right'].flatMap(side=>stationPlatformBands(profile,t,side))
 const matches=bands.filter(b=>!platform||platform==='unspecified'||platform==='mixed'||b.kind===platform)
 if(!matches.length)return 0
 // Prefer a full-length compatible platform; otherwise use the first assigned
 // compatible band in the visual order, not the midpoint between platforms.
 const band=matches.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.start-b.start)[0]
 return (band.start+band.end)/2
}
export function railLegPoints(edge,leg,point,loopStation=null,profiles=null,stationOverrides=null,platform=null){
 const offset=(leg.trackId-1-(edge.trackCount-1)/2)*RAIL_TRACK_SPACING
 const loop=profiles?.get(loopStation)?.tracks.find(t=>t.role==='loop')
 const overrides=new Map(stationOverrides??(loop?[[loopStation,loop.id]]:[]));if(leg.originStationTrack)overrides.set(leg.from,leg.originStationTrack);if(leg.arrivalStationTrack)overrides.set(leg.to,leg.arrivalStationTrack)
 let points=railTrackPoints(edge,offset,point,profiles,overrides)
 if(!profiles&&loopStation===edge.a&&edge.trackCount===1)points=[...loopEntry(point(edge.a),point(edge.b)),...points.slice(1)]
 if(!profiles&&loopStation===edge.b&&edge.trackCount===1)points=[...points.slice(0,-1),...loopEntry(point(edge.b),point(edge.a)).reverse()]
 if(points.length&&platform){const a=profiles?.get(edge.a)?.tileProjection?0:platformStopOffset(profiles?.get(edge.a),edge,offset,platform,overrides?.get(edge.a)),b=profiles?.get(edge.b)?.tileProjection?0:platformStopOffset(profiles?.get(edge.b),edge,offset,platform,overrides?.get(edge.b));if(a)points[0]={...points[0],x:points[0].x+a};if(b)points[points.length-1]={...points.at(-1),x:points.at(-1).x+b}}
 if(leg.from!==edge.a)points.reverse()
 if(!leg.skipTransition)for(const name of [leg.from,leg.to]){
  const profile=profiles?.get(name);if(profile?.tileProjection?.explicit)continue;const lane=transitionLane(profile,edge,leg.trackId,overrides.get(name)),switchX=lane?transitionSwitchPositions(edge,name,point):null
  if(!switchX)continue
  const alternate=railLegPoints(edge,{...leg,trackId:lane,skipTransition:true,terminalArrivalTrack:null},point,loopStation,profiles,stationOverrides,platform),outward=name===leg.from
  const a=splitTrackAtX(outward?alternate:[...alternate].reverse(),switchX.inner),b=splitTrackAtX(outward?points:[...points].reverse(),switchX.outer)
  if(a&&b){points=[...a.before,...b.after];if(!outward)points.reverse()}
 }
 if(leg.terminalArrivalTrack&&leg.terminalArrivalTrack!==leg.trackId&&!profiles?.get(leg.from)?.tileProjection?.explicit){
  const switchX=terminalSwitchPositions(edge,leg.from,point)
  if(switchX){const arrival=railLegPoints(edge,{...leg,trackId:leg.terminalArrivalTrack,terminalArrivalTrack:null},point,loopStation,profiles,stationOverrides,platform),a=splitTrackAtX(arrival,switchX.inner),b=splitTrackAtX(points,switchX.outer);if(a&&b)points=[...a.before,...b.after]}
 }
 return points
}
export function railPointOnPath(points,progress){
 if(!points.length)return null
 const lengths=points.slice(1).map((p,j)=>Math.hypot(p.x-points[j].x,p.y-points[j].y))
 let remaining=lengths.reduce((sum,n)=>sum+n,0)*Math.max(0,Math.min(1,progress))
 let lastAngle=0
 for(let j=0;j<lengths.length;j++){
  const length=lengths[j];if(!length)continue
  const from=points[j],to=points[j+1]
  lastAngle=Math.atan2(to.y-from.y,to.x-from.x)*180/Math.PI
  if(remaining<=length){const q=Math.min(1,remaining/length);return {x:from.x+(to.x-from.x)*q,y:from.y+(to.y-from.y)*q,angle:lastAngle}}
  remaining-=length
 }
 return {...points.at(-1),angle:lastAngle}
}
export function railTurnbackPath(yard,arrival,departure,phase){
 if(!yard||!arrival)return arrival?[arrival]:[]
 const next=departure??arrival
 const nearest=p=>{const distance=c=>c.points?.[0]?Math.hypot(c.points[0].x-p.x,c.points[0].y-p.y):Math.abs(c.stationY-p.y);return [...(yard.connections??[])].sort((a,b)=>distance(a)-distance(b))[0]?.points??(yard.through?yard.points.slice(0,-1):yard.points)}
 const outward=[arrival,...nearest(arrival)],back=[...nearest(next)].reverse().concat(next)
 if(phase==='enter')return outward
 if(phase==='wait'||phase==='exit')return back
 return [...outward,...back]
}
export function railTurnbackPosition(yard,arrival,departure,phase,progress){
 if(!yard||!arrival)return arrival
 return railPointOnPath(railTurnbackPath(yard,arrival,departure,phase),phase==='wait'?0:progress)
}
export function railPreviewPath(train,edges,point,profiles=null){
 const leg=train.leg??train.lastLeg??train.paths[train.direction]?.[train.index]
 if(!leg)return []
 const edge=edges.get(leg.sectionId)
 if(!edge)return []
 const direction=train.leg?train.direction:train.lastLeg?train.lastDirection:train.direction
 const explicitLoop=profiles&&direction==='forward'&&train.meeting&&profiles.get(train.meeting)?.tracks.some(t=>t.role==='loop')&&leg.trackCount===1?train.meeting:null
 return railLegPoints(edge,leg,point,explicitLoop??trainLoopStation(train,direction,point),profiles,null,train.model?.platform??'unspecified')
}

export function railPreviewPosition(train,edges,point,profiles=null){
 return railPointOnPath(railPreviewPath(train,edges,point,profiles),train.leg?train.progress:train.lastLeg?1:0)
}

// Use arc distance, not straight offsets, so every individual car stays on its track.
// Join adjacent legs only when the station lane really connects; never invent a cross-track jump.
export function railConsistMarkers(points,progress,cars,before=[],after=[]){
 if(!points.length||!Number.isInteger(cars)||cars<1)return []
 const length=p=>p.slice(1).reduce((n,v,i)=>n+Math.hypot(v.x-p[i].x,v.y-p[i].y),0)
 const same=(a,b)=>a&&b&&Math.hypot(a.x-b.x,a.y-b.y)<1e-6
 const previous=same(before.at(-1),points[0])?before:[],next=same(points.at(-1),after[0])?after:[]
 const joined=[...previous.slice(0,-1),...points,...next.slice(1)],total=length(joined)
 if(total<1e-6)return []
 const pitch=Math.min(5,76/Math.max(1,cars-1),total/Math.max(1,cars)),half=(cars-1)*pitch/2
 const center=Math.max(half,Math.min(total-half,length(previous)+length(points)*Math.max(0,Math.min(1,progress))))
 const segments=[];let start=0
 for(let i=1;i<joined.length;i++){const a=joined[i-1],b=joined[i],distance=Math.hypot(b.x-a.x,b.y-a.y);if(distance){segments.push({a,b,start,end:start+distance,distance,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI});start+=distance}}
 let j=segments.length-1
 return Array.from({length:cars},(_,index)=>{const d=center+half-index*pitch;while(j>0&&d<segments[j].start)j--;const s=segments[j],q=Math.max(0,Math.min(1,(d-s.start)/s.distance));return {x:s.a.x+(s.b.x-s.a.x)*q,y:s.a.y+(s.b.y-s.a.y)*q,angle:s.angle,index,pitch}})
}

// The topology is arranged in a logical left-to-right plane. Transpose the
// same geometry for the vertical board, including every marker's heading.
export function verticalRailPoint(point){return {x:point.y,y:point.x}}
export function verticalRailMarker(marker){return {...verticalRailPoint(marker),angle:90-marker.angle}}

 // Labels remain beside the physical middle of the formation in screen space,
 // independent of which end of the train is currently leading.
export function railConsistLabelPosition(markers){
 if(!markers?.length)return null
 const a=markers[Math.floor((markers.length-1)/2)],b=markers[Math.ceil((markers.length-1)/2)]
 const x=(a.x+b.x)/2,y=(a.y+b.y)/2,angle=a.angle*Math.PI/180
 const dx=b.x-a.x,dy=b.y-a.y
 const horizontal=Math.hypot(dx,dy)>1e-6?Math.abs(dx)>Math.abs(dy):Math.abs(Math.cos(angle))>Math.abs(Math.sin(angle))
 return horizontal?{x,y:y-9,anchor:'middle'}:{x:x+7,y,anchor:'start'}
}
