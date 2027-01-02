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
export function upsertRailRoute(save,draft){
 const name=clean(draft?.name),id=clean(draft?.id),stations=Array.isArray(draft?.stations)?draft.stations.map(clean).filter(Boolean):parseStationLines(draft?.stations)
 if(!name||!id)throw Error('노선명을 입력해 주세요.')
 if(stations.length<2)throw Error('역을 두 개 이상 입력해 주세요.')
 const routes=readRailRoutes(save),oldNetwork=buildRailNetwork(routes,save?.railSegmentSettings,save?.railNodeSettings),orientation=routeOrientation(stations,oldNetwork),oldEdges=new Map(oldNetwork.sections.map(e=>[e.id,e]))
 if(routes.some(r=>r.id!==id&&r.name.toLowerCase()===name.toLowerCase()))throw Error('같은 이름의 노선이 이미 있습니다.')
 const route={id,name,stations}
 const index=routes.findIndex(r=>r.id===id)
 if(index===-1)routes.push(route);else routes[index]=route
 const result={...save,railRoutes:routes}
 const changes=draft?.distances&&typeof draft.distances==='object'&&!Array.isArray(draft.distances)?draft.distances:{},settings={...(save?.railSegmentSettings??{})},seen=new Set();let changed=false
 for(let i=1;i<stations.length;i++){
  const a=stations[i-1],b=stations[i],key=sectionKey(a,b);if(a===b||seen.has(key))continue;seen.add(key)
  const existing=oldEdges.get(key),old=settings[key]??{},sign=orientation(i-1),hasDistance=Object.hasOwn(changes,key)
  const from=existing?(old.from??existing.topologyFrom??existing.a):(sign>0?a:b),to=existing?(old.to??existing.topologyTo??existing.b):(sign>0?b:a)
  const reference=!existing?directionReference(stations,oldNetwork,i-1):null
  // Existing untouched shared tracks are retained. New reverse-oriented
  // sections get an explicit canonical orientation even without a distance.
  if(!hasDistance&&(existing||sign>0&&!reference))continue
  const input=changes[key],km=hasDistance?normalizeRailDistance(input):normalizeRailDistance(old.distanceKm)
  if(hasDistance&&input!==''&&input!==null&&km===null)throw Error(a+' ↔ '+b+' 거리는 0.001~20,000km로 입력해 주세요.')
  const config=normalizeTrackConfig({...old,distanceKm:km})
  settings[key]={...inheritTrackDirections(config,reference),from,to};changed=true
 }
 if(changed)result.railSegmentSettings=settings
 return result
}
export function removeRailRoute(save,id){
 const routes=readRailRoutes(save).filter(r=>r.id!==id)
 if(routes.length)return {...save,railRoutes:routes}
 const {railRoutes,...rest}=save??{}
 return rest
}
