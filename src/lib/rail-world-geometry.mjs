import {RAIL_WORLD_GRID,railExplicitApproach} from './rail-network.mjs'
import {RAIL_TRACK_SPACING,STATION_HALF_LENGTH,stationTrackForLeg,railStationAccessibleTracks,verticalRailPoint,stationPlatformBands} from './rail-preview-geometry.mjs'
const unit=(a,b)=>{const d=Math.hypot(b.x-a.x,b.y-a.y);return d?{x:(b.x-a.x)/d,y:(b.y-a.y)/d}:{x:0,y:1}}
const normal=d=>({x:d.y,y:-d.x}),add=(p,d,n)=>({x:p.x+d.x*n,y:p.y+d.y*n})
const equal=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-8
const clean=points=>points.filter((p,i)=>!i||!equal(p,points[i-1]))
export function railWorldCenterline(edge,point){
 const bends=edge.worldBends??[],ordered=[edge.a,edge.b].sort()[0]===edge.a?bends:[...bends].reverse()
 return clean([point(edge.a),...ordered.map(p=>({x:p.x*RAIL_WORLD_GRID,y:p.y*RAIL_WORLD_GRID})),point(edge.b)])
}
export function railWorldFrames(network,point){
 const adjacent=new Map();for(const edge of network.sections)for(const name of [edge.a,edge.b]){const edges=adjacent.get(name)??[];edges.push(edge);adjacent.set(name,edges)}
 const frames=new Map()
 for(const n of network.stations){
  const edges=adjacent.get(n.name)??[],edge=edges.find(e=>(e.topologyFrom??e.a)===n.name)??edges[0],p=point(n.name)
  let d={x:0,y:1}
  if(edge){const line=railWorldCenterline(edge,point),neighbor=edge.a===n.name?line[1]:line.at(-2);if(neighbor){d=unit(p,neighbor);if((edge.topologyFrom??edge.a)!==n.name)d={x:-d.x,y:-d.y}}}
  frames.set(n.name,{p,d,n:normal(d)})
 }
 return frames
}
function offsetLine(line,offset){
 if(line.length<2)return line
 return line.map((p,i)=>{
  const a=i?normal(unit(line[i-1],p)):null,b=i<line.length-1?normal(unit(p,line[i+1])):null
  if(!a||!b)return add(p,a??b,offset)
  const sum={x:a.x+b.x,y:a.y+b.y},len=Math.hypot(sum.x,sum.y)
  if(len<.01)return add(p,b,offset)
  const m={x:sum.x/len,y:sum.y/len},dot=m.x*b.x+m.y*b.y
  return add(p,m,Math.max(-2*Math.abs(offset),Math.min(2*Math.abs(offset),offset/Math.max(.5,dot))))
 })
}
function laneFor(node,profile,edge,trackId,override){
 const explicit=railExplicitApproach(node?.stationLayout,edge.id)
 if(override&&(!explicit||explicit.some(l=>l.stationTrackId===override&&l.trackId===trackId)))return profile?.tracks.find(t=>t.id===override)
 if(explicit!==null&&!explicit.some(l=>l.trackId===trackId))return null
 const track=stationTrackForLeg(node,{sectionId:edge.id,trackCount:edge.trackCount,trackId},edge)
 if(track)return profile?.tracks.find(t=>t.id===track.id)
 if(profile?.virtual){const i=Math.round((trackId-1)*Math.max(0,profile.tracks.length-1)/Math.max(1,edge.trackCount-1));return profile.tracks[i]}
 return null
}
function endpoint(edge,name,other,basePoint,offsetPoint,neighborOffset,profile,node,frames,offset,trackId,override,endpointTrack){
 const frame=frames.get(name),dir=unit(basePoint,other),length=Math.hypot(other.x-basePoint.x,other.y-basePoint.y),fan=Math.min(42,length*.4),body=Math.min(STATION_HALF_LENGTH,length*.2),mapped=laneFor(node,profile,edge,endpointTrack??trackId,override)
 const explicit=railExplicitApproach(node?.stationLayout,edge.id),fanPoint=add(offsetPoint,unit(offsetPoint,neighborOffset),Math.min(fan,Math.hypot(neighborOffset.x-offsetPoint.x,neighborOffset.y-offsetPoint.y)*.4))
 if(explicit!==null&&!mapped)return [fanPoint]
 if(!frame)return [offsetPoint,fanPoint]
 const lane=add(frame.p,frame.n,mapped?.offset??offset),dot=dir.x*frame.d.x+dir.y*frame.d.y,side=Math.abs(dot)>.01?Math.sign(dot):(edge.topologyFrom??edge.a)===name?1:-1
 return [lane,add(lane,frame.d,side*body),fanPoint]
}
// World lines and moving consists use this same polyline. The normal board
// continues to render its existing detailed schematic geometry.
export function railWorldTrackPoints(edge,offset,point,profiles,network,frames,overrides=null,endpointTracks=null){
 const line=railWorldCenterline(edge,point);if(line.length<2)return line.map(verticalRailPoint)
 const trackId=Math.max(1,Math.min(edge.trackCount,Math.round(offset/RAIL_TRACK_SPACING+(edge.trackCount-1)/2)+1)),direction=(edge.topologyFrom??edge.a)===edge.a?1:-1,parallel=offsetLine(line,offset*direction)
 const nodeA=network.stations.find(n=>n.name===edge.a),nodeB=network.stations.find(n=>n.name===edge.b)
 const start=endpoint(edge,edge.a,line[1],line[0],parallel[0],parallel[1],profiles.get(edge.a),nodeA,frames,offset,trackId,overrides?.get(edge.a),endpointTracks?.get(edge.a))
 const end=endpoint(edge,edge.b,line.at(-2),line.at(-1),parallel.at(-1),parallel.at(-2),profiles.get(edge.b),nodeB,frames,offset,trackId,overrides?.get(edge.b),endpointTracks?.get(edge.b))
 return clean([...start,...parallel.slice(1,-1),...end.reverse()]).map(verticalRailPoint)
}
export function railWorldLegPoints(edge,leg,point,profiles,network,frames,platform=null){
 const overrides=new Map();if(leg.originStationTrack)overrides.set(leg.from,leg.originStationTrack);if(leg.arrivalStationTrack)overrides.set(leg.to,leg.arrivalStationTrack);if(leg.yard)overrides.set(leg.yard,leg.yardTrack)
 const crossing=leg.terminalArrivalTrack?new Map([[leg.from,leg.terminalArrivalTrack]]):null
 const points=railWorldTrackPoints(edge,(leg.trackId-1-(edge.trackCount-1)/2)*RAIL_TRACK_SPACING,point,profiles,network,frames,overrides,crossing)
 if(platform&&platform!=='none')for(const [name,index] of [[edge.a,0],[edge.b,points.length-1]]){
  const profile=profiles.get(name),frame=frames.get(name),node=network.stations.find(n=>n.name===name);if(!frame||profile?.type!=='station'||!points[index])continue
  const lane=laneFor(node,profile,edge,crossing?.get(name)??leg.trackId,overrides.get(name)),bands=['left','right'].flatMap(side=>stationPlatformBands(profile,lane,side)).filter(b=>platform==='unspecified'||platform==='mixed'||b.kind===platform)
  const band=bands.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.start-b.start)[0]
  if(band){const dir=verticalRailPoint(frame.d);points[index]=add(points[index],dir,(band.start+band.end)/2)}
 }
 return edge.a===leg.from?points:points.reverse()
}
export function railWorldDecorations(original,autoPoint,worldPoint,frames,network,profiles){
 const names=[...frames.keys()].sort((a,b)=>b.length-a.length),findName=item=>item.name??names.find(name=>item.id?.startsWith(name+':'))
 const transform=(p,name)=>{const frame=frames.get(name);if(!frame)return p;const old=autoPoint(name),q=add(add(frame.p,frame.d,p.x-old.x),frame.n,p.y-old.y);return verticalRailPoint(q)}
 const move=item=>{const name=findName(item);return !name?item:{...item,points:item.points.map(p=>transform(p,name)),...(item.connections?{connections:item.connections.map(c=>({...c,points:c.points.map(p=>transform(p,name)),stationY:transform({x:autoPoint(name).x,y:c.stationY},name).y}))}:{})}}
 const result=Object.fromEntries(Object.entries(original).map(([key,items])=>[key,items.map(move)]))
 // Keep the actual lead connection and terminal/through end, while reshaping
 // the existing siding. Train turnback animations consume these same paths.
 result.turnbacks=result.turnbacks.map(yard=>{
  const node=network.stations.find(n=>n.name===yard.name),index=Number(yard.id.slice(yard.id.lastIndexOf(':')+1)),shape=node?.worldTurnbackShapes?.find(t=>t.direction===yard.direction&&t.index===index)
  if(!shape||yard.points.length<2)return yard
  const start=yard.points[0],end=yard.points.at(-1),points=clean([start,...shape.bends.map(p=>verticalRailPoint({x:p.x*RAIL_WORLD_GRID,y:p.y*RAIL_WORLD_GRID})),end])
  const connections=(yard.connections??[]).map(c=>{const at=c.points.map((p,i)=>({i,d:Math.hypot(p.x-start.x,p.y-start.y)})).sort((a,b)=>a.d-b.d)[0]?.i??0;return {...c,points:clean([...c.points.slice(0,at+1),...points])}})
  return {...yard,points,connections}
 })
 // Actual branch fans must follow the freshly drawn mainline, not an old
 // station's vertical schematic. Keep user-configured siding/turnback leads.
 result.fans=original.fans.filter(f=>['siding','turnback'].includes(f.role)||f.id.includes(':extension:')).map(move)
 for(const edge of network.sections)for(const name of [edge.a,edge.b]){
  const node=network.stations.find(n=>n.name===name),profile=profiles.get(name);if(!profile||!node?.stationLayout?.tracks?.length)continue
  for(const t of edge.tracks){
   const from=t.direction==='reverse'?edge.b:edge.a,to=from===edge.a?edge.b:edge.a,leg={sectionId:edge.id,trackId:t.id,trackCount:edge.trackCount,from,to,travelDirection:(edge.topologyFrom??edge.a)===from?'down':'up'},ids=new Set(railStationAccessibleTracks(node,leg,[edge],null,'either'))
   if(t.direction==='both')for(const id of railStationAccessibleTracks(node,{...leg,from:to,to:from,travelDirection:leg.travelDirection==='down'?'up':'down'},[edge],null,'either'))ids.add(id)
   const primary=laneFor(node,profile,edge,t.id),offset=(t.id-1-(edge.trackCount-1)/2)*RAIL_TRACK_SPACING
   for(const id of ids){if(id===primary?.id)continue;const points=railWorldTrackPoints(edge,offset,worldPoint,profiles,network,frames,new Map([[name,id]]));result.fans.push({id:name+':world:'+edge.id+':'+t.id+':'+id,name,role:'main',points:edge.a===name?points.slice(0,3):points.slice(-3)})}
  }
 }
 return result
}
