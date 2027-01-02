import {buildRailNetwork,sectionKey,normalizeRailWorldPosition,normalizeRailWorldBends,updateNodeConfig,updateTrackConfig,resizeTrackConfig} from './rail-network.mjs'
import {readRailRoutes,upsertRailRoute} from './rail-routes.mjs'
// A drawing saves geometry and any genuinely new route in the same staged
// record. Existing common sections, train definitions and services are untouched.
export function applyRailWorldDrawing(save,drawing){
 const initial=buildRailNetwork(readRailRoutes(save),save?.railSegmentSettings,save?.railNodeSettings),oldNodes=new Map(initial.stations.map(n=>[n.name,n])),oldEdges=new Set(initial.sections.map(e=>e.id)),positions={...(drawing?.positions??{})},paths=[...(drawing?.paths??[])]
 let result=save
 if(drawing?.split){
  const {sectionId,name,position}=drawing.split,edge=initial.sections.find(e=>e.id===sectionId),p=normalizeRailWorldPosition(position)
  if(!edge||!p||typeof name!=='string'||!name.trim()||name.length>120||oldNodes.has(name))throw Error('분기점 이름과 위치를 확인해 주세요.')
  const routes=readRailRoutes(save),route=routes.find(r=>r.stations.some((a,i)=>i+1<r.stations.length&&sectionKey(a,r.stations[i+1])===sectionId)),index=route?.stations.findIndex((a,i)=>i+1<route.stations.length&&sectionKey(a,route.stations[i+1])===sectionId)
  if(!route||index<0)throw Error('분기점을 삽입할 공용구간을 찾을 수 없습니다.')
  const a=route.stations[index],b=route.stations[index+1],start=normalizeRailWorldPosition(positions[a]??oldNodes.get(a)?.worldPosition),end=normalizeRailWorldPosition(positions[b]??oldNodes.get(b)?.worldPosition)
  if(!start||!end)throw Error('기존 선로의 격자 위치를 확인해 주세요.')
  const bends=[a,b].sort()[0]===a?(edge.worldBends??[]):[...(edge.worldBends??[])].reverse(),line=[start,...bends,end],dist=(x,y)=>Math.hypot(x.x-y.x,x.y-y.y)
  const nearest=line.slice(0,-1).map((x,i)=>{const y=line[i+1],dx=y.x-x.x,dy=y.y-x.y,t=Math.max(0,Math.min(1,((p.x-x.x)*dx+(p.y-x.y)*dy)/(dx*dx+dy*dy||1)));return {i,d:dist(p,{x:x.x+dx*t,y:x.y+dy*t})}}).sort((x,y)=>x.d-y.d)[0].i
  const left=line.slice(0,nearest+1).concat(p),right=[p,...line.slice(nearest+1)],len=pts=>pts.slice(1).reduce((sum,v,i)=>sum+dist(pts[i],v),0),km=edge.distanceKm,distances={}
  if(km&&km>=.002){const k=Math.max(.001,Math.min(km-.001,Math.round(km*len(left)/Math.max(.001,len(left)+len(right))*1000)/1000));distances[sectionKey(a,name)]=k;distances[sectionKey(name,b)]=Math.round((km-k)*1000)/1000}
  result=upsertRailRoute(save,{...route,stations:[...route.stations.slice(0,index+1),name,...route.stations.slice(index+1)],distances})
  positions[name]={...p,type:'junction'};paths.push({from:a,to:name,bends:left.slice(1,-1)},{from:name,to:b,bends:right.slice(1,-1)})
 }
 if(drawing?.route){
  const path=drawing.route.stations,name=String(drawing.route.name??'').trim(),existing=readRailRoutes(save).find(r=>r.name.toLowerCase()===name.toLowerCase())
  if(!name||name.length>120||!Array.isArray(path)||path.length<2||path.some((n,i)=>typeof n!=='string'||!n.trim()||n.length>120||i&&n===path[i-1]))throw Error('공용구간 이름과 두 곳 이상의 연결 위치를 확인하세요.')
  let stations=path
  if(existing){
   if(existing.stations.at(-1)===path[0])stations=[...existing.stations,...path.slice(1)]
   else if(existing.stations[0]===path[0])stations=[...path.slice(1).reverse(),...existing.stations]
   else throw Error('기존 구간을 연장하려면 시작 위치가 해당 구간 끝이어야 합니다. 분기라면 새 공용구간 이름을 입력하세요.')
  }
  result=upsertRailRoute(save,{id:existing?.id??drawing.route.id,name,stations})
 }
 const network=buildRailNetwork(readRailRoutes(result),result?.railSegmentSettings,result?.railNodeSettings),nodes=new Set(network.stations.map(n=>n.name)),edges=new Map(network.sections.map(e=>[e.id,e]))
 for(const [name,raw] of Object.entries(positions)){
  if(!nodes.has(name))throw Error(name+' : 저장할 철도망에 연결되지 않은 위치입니다.')
  const position=normalizeRailWorldPosition(raw);if(!position)throw Error(name+' : 격자 위치를 확인해 주세요.')
  const before=oldNodes.get(name),previous=result?.railNodeSettings?.[name]
  if(!before&&!['station','junction','construction','closed','passing','depot','siding'].includes(raw.type))throw Error(name+' : 새 위치의 유형을 확인해 주세요.')
  result=updateNodeConfig(result,name,{...previous,type:before?.type??raw.type,worldPosition:position})
 }
 // Reject coincident nodes when both placements are known, without moving older data.
 const placed=new Map();for(const [name,raw] of Object.entries(result?.railNodeSettings??{})){const p=nodes.has(name)&&normalizeRailWorldPosition(raw?.worldPosition);if(!p)continue;const k=p.x+','+p.y;if(placed.has(k))throw Error(name+' : '+placed.get(k)+' 위치와 겹칩니다.');placed.set(k,name)}
 for(const raw of paths){
  const id=sectionKey(raw.from,raw.to),edge=edges.get(id)
  if(!edge||raw.from===raw.to||!Array.isArray(raw.bends)||raw.bends.length>256||raw.bends.some(p=>!normalizeRailWorldPosition(p)))throw Error('연결된 선로와 굴곡점을 확인하세요.')
  const bends=normalizeRailWorldBends([raw.from,raw.to].sort()[0]===raw.from?raw.bends:[...raw.bends].reverse())
  const count=Number(drawing.route?.trackCount),config=!oldEdges.has(id)&&Number.isInteger(count)&&count>=1&&count<=4?resizeTrackConfig(edge,count):edge
  result=updateTrackConfig(result,id,{...config,worldBends:bends,endpoints:[edge.a,edge.b],physicalEndpoints:[edge.topologyFrom??edge.a,edge.topologyTo??edge.b]})
 }
 for(const raw of drawing?.turnbacks??[]){
  const node=network.stations.find(n=>n.name===raw.name),dir=raw.direction,index=raw.index
  if(!node||!['up','down'].includes(dir)||!Number.isInteger(index)||index<0||index>=(node.stationLayout?.turnbacks?.[dir]?.count??0)||!Array.isArray(raw.bends)||raw.bends.length>256||raw.bends.some(p=>!normalizeRailWorldPosition(p)))throw Error('수정할 회차선과 굴곡점을 확인하세요.')
  const previous=result.railNodeSettings?.[raw.name]??{type:node.type,stationLayout:node.stationLayout},shapes=(previous.worldTurnbackShapes??[]).filter(t=>t.direction!==dir||t.index!==index)
  result=updateNodeConfig(result,raw.name,{...previous,worldTurnbackShapes:[...shapes,{direction:dir,index,bends:normalizeRailWorldBends(raw.bends)}]})
 }
 return result
}
