import {sectionKey,normalizeRailDistance,normalizeTrackConfig,buildRailNetwork} from './rail-network.mjs'
const clean=value=>typeof value==='string'?value.trim():''
export function parseStationLines(value){
 return typeof value==='string'?value.split(/\r?\n/).map(clean).filter(Boolean):[]
}
export function readRailRoutes(save){
 const routes=Array.isArray(save?.railRoutes)?save.railRoutes:[]
 return routes.filter(r=>r&&typeof r.id==='string'&&clean(r.name)&&Array.isArray(r.stations)&&r.stations.length>=2&&r.stations.every(s=>typeof s==='string'&&clean(s))).map(r=>({id:r.id,name:clean(r.name),stations:r.stations.map(clean)}))
}
// Anchor newly registered sections to the nearest existing shared direction.
// Reverse-entered branches keep the existing up/down orientation instead of
// introducing unrelated physical directions at a common station.
function routeOrientation(stations,network){
 const edges=new Map(network.sections.map(e=>[e.id,e])),references=[]
 for(let i=0;i<stations.length-1;i++){const a=stations[i],b=stations[i+1],edge=edges.get(sectionKey(a,b));if(edge)references.push({i,sign:(edge.topologyFrom??edge.a)===a?1:-1})}
 if(references.length)return i=>[...references].sort((a,b)=>Math.abs(a.i-i)-Math.abs(b.i-i)||a.i-b.i)[0].sign
 return i=>{
  const candidates=[]
  for(let j=0;j<stations.length;j++){
   const name=stations[j],adj=network.sections.filter(e=>e.a===name||e.b===name)
   if(!adj.length)continue
   const incoming=adj.every(e=>(e.topologyTo??e.b)===name),outgoing=adj.every(e=>(e.topologyFrom??e.a)===name)
   if(incoming||outgoing)candidates.push({distance:Math.abs(j-i-.5),sign:i>=j?(incoming?1:-1):(outgoing?1:-1)})
  }
  return candidates.sort((a,b)=>a.distance-b.distance)[0]?.sign??1
 }
}
// Existing sections expose travel direction relative to route order. Convert
// it back to the physical topology before copying only direction defaults.
function physicalTrackDirection(edge,track){
 if(track.direction==='both')return 'both'
 return (edge.topologyFrom??edge.a)===edge.a?track.direction:track.direction==='forward'?'reverse':'forward'
}
function directionReference(stations,network,index){
 const edges=new Map(network.sections.map(e=>[e.id,e])),refs=[]
 for(let i=0;i<stations.length-1;i++){const edge=edges.get(sectionKey(stations[i],stations[i+1]));if(edge&&edge.trackCount>1)refs.push({edge,distance:Math.abs(i-index),i})}
 if(refs.length)return refs.sort((a,b)=>a.distance-b.distance||a.i-b.i)[0].edge
 const endpoints=[stations[index],stations[index+1]]
 return network.sections.find(e=>e.trackCount>1&&endpoints.some(n=>e.a===n||e.b===n))??null
}
function inheritTrackDirections(config,reference){
 if(!reference||config.trackCount===1)return config
 const source=reference.tracks.map(t=>physicalTrackDirection(reference,t))
 if(!source.some(d=>d!=='both'))return config
 return {...config,tracks:config.tracks.map((t,i)=>({...t,direction:source[Math.round(i*(source.length-1)/(config.trackCount-1))]??t.direction}))}
}
// Identify only insertions into an existing route (including reversed edits).
// A genuinely new branch or a removed station is never silently rerouted.
function insertedSections(before,after){
 if(!before||before.length<2)return new Map()
 const positions=sequence=>{const indices=[];let cursor=-1;for(const n of sequence){cursor=after.indexOf(n,cursor+1);if(cursor<0)return null;indices.push(cursor)}return indices}
 let ordered=before,indices=positions(ordered)
 if(!indices){ordered=[...before].reverse();indices=positions(ordered)}
 if(!indices)return new Map()
 const replacements=new Map()
 for(let i=1;i<ordered.length;i++){
  const a=ordered[i-1],b=ordered[i],path=after.slice(indices[i-1],indices[i]+1)
  if(path.length>2)replacements.set(sectionKey(a,b),{a,b,path})
 }
 return replacements
}
function replacementPath(replacements,a,b){const r=replacements.get(sectionKey(a,b));return !r?null:r.a===a?r.path:[...r.path].reverse()}
function insertRouteStations(stations,replacements){
 return stations.slice(1).reduce((path,b,i)=>[...path,...(replacementPath(replacements,stations[i],b)??[stations[i],b]).slice(1)],[stations[0]])
}
function migrateRailOperation(row,replacements){
 if(!row?.path?.length)return row
 let changed=false,turnIndex=row.turnIndex
 const path=[row.path[0]],legs=[],dwell=[row.dwell[0]],stationTracks=row.stationTracks?[row.stationTracks[0]]:null,stopTracks=row.stopTracks?[row.stopTracks[0]]:null
 for(let i=0;i<row.path.length-1;i++){
  const from=row.path[i],to=row.path[i+1],next=replacementPath(replacements,from,to)??[from,to],leg=row.legs[i],count=next.length-1
  if(count>1)changed=true
  for(let j=1;j<next.length;j++){
   path.push(next[j]);legs.push(count===1?leg:{...leg,minutes:Math.max(1,Math.floor(leg.minutes/count)+(j<=leg.minutes%count?1:0)),...(row.autoRoute?{autoMinutes:true}:{})})
   dwell.push(j===count?row.dwell[i+1]:0);if(stationTracks)stationTracks.push(j===count?row.stationTracks[i+1]:0);if(stopTracks)stopTracks.push(j===count?row.stopTracks[i+1]:0)
  }
  if(i+1===row.turnIndex)turnIndex=path.length-1
 }
 const retiring=row.retiring?.row?{...row.retiring,row:migrateRailOperation(row.retiring.row,replacements)}:row.retiring,continuation=row.continuation?.row?{...row.continuation,row:migrateRailOperation(row.continuation.row,replacements)}:row.continuation
 if(!changed&&retiring===row.retiring&&continuation===row.continuation)return row
 return {...row,path,legs,dwell,turnIndex,...(stationTracks?{stationTracks}:{}),...(stopTracks?{stopTracks}:{}),...(retiring?{retiring}:{}),...(continuation?{continuation}:{})}
}
function remapApproach(name,id,replacements){
 const r=replacements.get(id);if(!r)return id
 return name===r.a?sectionKey(r.path[0],r.path[1]):name===r.b?sectionKey(r.path.at(-2),r.path.at(-1)):id
}
function migrateNodeApproaches(settings,replacements){
 return Object.fromEntries(Object.entries(settings??{}).map(([name,node])=>{
  if(!node)return [name,node]
  const mapRow=row=>({...row,sectionId:remapApproach(name,row.sectionId,replacements)})
  const layout=node.stationLayout
  return [name,{...node,...(node.platformTracks?{platformTracks:node.platformTracks.map(mapRow)}:{}),...(node.sidingConnections?{sidingConnections:node.sidingConnections.map(mapRow)}:{}),...(layout?{stationLayout:{...layout,...(layout.approachLinks?{approachLinks:layout.approachLinks.map(mapRow)}:{}),tracks:(layout.tracks??[]).map(t=>t.approach?{...t,approach:remapApproach(name,t.approach,replacements)}:t),turnbacks:Object.fromEntries(Object.entries(layout.turnbacks??{}).map(([dir,t])=>[dir,{...t,approach:remapApproach(name,t.approach,replacements)}]))}}:{})}]
 }))
}
export function upsertRailRoute(save,draft){
 const name=clean(draft?.name),id=clean(draft?.id),stations=Array.isArray(draft?.stations)?draft.stations.map(clean).filter(Boolean):parseStationLines(draft?.stations)
 if(!name||!id)throw Error('노선명을 입력해 주세요.')
 if(stations.length<2)throw Error('역을 두 개 이상 입력해 주세요.')
 const routes=readRailRoutes(save),oldNetwork=buildRailNetwork(routes,save?.railSegmentSettings,save?.railNodeSettings),orientation=routeOrientation(stations,oldNetwork),oldEdges=new Map(oldNetwork.sections.map(e=>[e.id,e]))
 if(routes.some(r=>r.id!==id&&r.name.toLowerCase()===name.toLowerCase()))throw Error('같은 이름의 노선이 이미 있습니다.')
 const route={id,name,stations}
 const index=routes.findIndex(r=>r.id===id),replacements=index<0?new Map():insertedSections(routes[index].stations,stations)
 if(index===-1)routes.push(route);else routes[index]=route
 // A shared physical segment gains the inserted station on every route using it.
 if(replacements.size)for(let i=0;i<routes.length;i++)if(i!==index)routes[i]={...routes[i],stations:insertRouteStations(routes[i].stations,replacements)}
 const result={...save,railRoutes:routes}
 if(replacements.size){if(Array.isArray(save?.railTimetables))result.railTimetables=save.railTimetables.map(row=>migrateRailOperation(row,replacements));if(save?.railNodeSettings)result.railNodeSettings=migrateNodeApproaches(save.railNodeSettings,replacements)}
 const changes=draft?.distances&&typeof draft.distances==='object'&&!Array.isArray(draft.distances)?draft.distances:{},settings={...(save?.railSegmentSettings??{})},seen=new Set(),splitChildren=new Map();let changed=false
 for(const [oldKey,replacement] of replacements){const edge=oldEdges.get(oldKey);if(!edge)continue;const chain=replacement.path,physicalFrom=edge.topologyFrom??edge.a,along=physicalFrom===chain[0];for(let i=1;i<chain.length;i++){const a=chain[i-1],b=chain[i],from=along?a:b,to=along?b:a;splitChildren.set(sectionKey(a,b),{edge,from,to})}delete settings[oldKey];changed=true}
 for(let i=1;i<stations.length;i++){
  const a=stations[i-1],b=stations[i],key=sectionKey(a,b);if(a===b||seen.has(key))continue;seen.add(key)
  const existing=oldEdges.get(key),split=splitChildren.get(key),old=settings[key]??{},sign=orientation(i-1),hasDistance=Object.hasOwn(changes,key)
  const from=existing?(old.from??existing.topologyFrom??existing.a):split?.from??(sign>0?a:b),to=existing?(old.to??existing.topologyTo??existing.b):split?.to??(sign>0?b:a)
  const reference=!existing?directionReference(stations,oldNetwork,i-1):null
  // Existing untouched shared tracks are retained. New reverse-oriented
  // sections get an explicit canonical orientation even without a distance.
  if(!hasDistance&&(existing||sign>0&&!reference&&!split))continue
  const input=changes[key],km=hasDistance?normalizeRailDistance(input):normalizeRailDistance(old.distanceKm)
  if(hasDistance&&input!==''&&input!==null&&km===null)throw Error(a+' ↔ '+b+' 거리는 0.001~20,000km로 입력해 주세요.')
  const config=split&&!existing?normalizeTrackConfig({...split.edge,tracks:split.edge.tracks.map(t=>({...t,direction:physicalTrackDirection(split.edge,t)})),turnbackLayouts:split.edge.turnbackLayouts?.filter(l=>l.name===a||l.name===b),worldBends:undefined,distanceKm:km}):normalizeTrackConfig({...old,distanceKm:km})
  settings[key]={...(split&&!existing?config:inheritTrackDirections(config,reference)),from,to};changed=true
 }
 if(changed)result.railSegmentSettings=settings
 if(draft?.newStationsUnderConstruction===true){const existing=new Set(oldNetwork.stations.map(n=>n.name)),added=stations.filter(name=>!existing.has(name));if(added.length)result.railNodeSettings={...(result.railNodeSettings??{}),...Object.fromEntries(added.map(name=>[name,{...(result.railNodeSettings?.[name]??{}),type:'construction'}]))}}
 return result
}
export function removeRailRoute(save,id){
 const routes=readRailRoutes(save).filter(r=>r.id!==id)
 if(routes.length)return {...save,railRoutes:routes}
 const {railRoutes,...rest}=save??{}
 return rest
}
