import {normalizeRailTileDraft} from './rail-tile-data.mjs'
export const TRAIN_TYPES=['전철','일반열차','고속열차','초고속열차','화물열차']
export const TRACK_LABELS={1:'단선',2:'복선',3:'3선',4:'복복선'}
export const TRACK_DIRECTIONS=['forward','reverse','both']
export const NODE_TYPES={station:'운영중역',construction:'건설중역',closed:'폐역',junction:'웨이포인트',passing:'대피신호장',depot:'차고지',siding:'유치선',turnback:'회차유치선'}
export const PLATFORM_TYPES={unspecified:'미설정',high:'고상홈',low:'저상홈',mixed:'고상·저상홈'}
export const TRACK_PLATFORM_TYPES={unspecified:'미설정',high:'고상홈',low:'저상홈',mixed:'고상·저상홈',none:'승강장 없음'}
export const isStationType=type=>type==='station'||type==='closed'||type==='construction'
export const isTrackLayoutType=type=>isStationType(type)||type==='passing'||type==='turnback'
export const isSidingType=type=>type==='siding'||type==='turnback'
export const STATION_TRACK_ROLES={unspecified:'미설정',main:'본선',secondary:'부본선',passing:'통과선',loop:'대피선',siding:'유치선',turnback:'회차선'}
export const STATION_DIRECTIONS={unspecified:'미설정',up:'상행',down:'하행',both:'양방향'}
export const STATION_TRACK_MAX=64
export const STATION_PLATFORM_SEQUENCES={parallel:'나란히 / 선로별 배치','high-low':'고상홈 → 저상홈','low-high':'저상홈 → 고상홈'}
export const terminalTurnbackApproach=direction=>'@terminal:'+direction
export function normalizeApproachTracks(raw){
 if(!Array.isArray(raw))return []
 const out=[],counts={main:0,turnback:0}
 for(const t of raw){if(!['main','turnback'].includes(t?.role)||out.length>=20)continue;out.push({role:t.role,id:++counts[t.role],...(t.role==='turnback'?{end:t.end==='through'?'through':'terminal'}:{})})}
 return out
}
export function defaultApproachTracks(mainCount,turnCount=1){
 const mains=Array.from({length:Math.max(0,Math.min(4,mainCount))},()=>({role:'main'})),turns=Array.from({length:Math.max(1,Math.min(8,turnCount))},()=>({role:'turnback',end:'terminal'}))
 mains.splice(Math.ceil(mains.length/2),0,...turns);return normalizeApproachTracks(mains)
}
export function directionalStationApproaches(network,name,direction){
 return network.sections.filter(s=>direction==='up'?(s.topologyTo??s.b)===name:(s.topologyFrom??s.a)===name).map(s=>({id:s.id,name:s.a===name?s.b:s.a,trackCount:s.trackCount}))
}
export function initialRailStationLayout(network,name,type='station'){
 const adjacent=network.sections.filter(e=>e.a===name||e.b===name).sort((a,b)=>b.trackCount-a.trackCount),reference=adjacent[0],trackCount=reference?.trackCount??1
 const tracks=reference?.tracks.map(t=>({id:t.id,direction:t.direction==='both'?'both':((t.direction==='forward')===((reference.topologyFrom??reference.a)===reference.a))?'down':'up'}))??[]
 return normalizeStationLayout({trackCount,tracks},type)
}
export function railStationDirectionLabel(network,name,direction){
 if(direction==='both')return '양방향'
 if(direction!=='up'&&direction!=='down')return '미설정'
 const names=[...new Set(directionalStationApproaches(network,name,direction).map(x=>x.name))]
 return (direction==='up'?'↑ ':'↓ ')+(names.length?names.join(' / ')+' 방면':direction==='up'?'상행':'하행')
}
export function resolveTurnbackApproach(network,name,direction,saved=''){
 const choices=directionalStationApproaches(network,name,direction)
 return choices.find(a=>a.id===saved)?.id??choices[0]?.id??terminalTurnbackApproach(direction)
}
export function turnbackPositionRows(tracks,mainCount){
 let mains=0;const rows=[]
 for(const [index,t] of tracks.entries()){if(t.role==='main'){mains++;continue}rows.push({position:mains===0?'left':mains===mainCount?'right':'between:'+mains,order:index,end:t.end==='through'&&mainCount>0?'through':'terminal'})}
 return rows
}
export function normalizeStationTrainRule(raw){
 if(!raw||!['none','selected'].includes(raw.mode))return null
 const trainIds=raw.mode==='selected'&&Array.isArray(raw.trainIds)?[...new Set(raw.trainIds.filter(id=>typeof id==='string'&&id.trim()&&id.length<=120).map(id=>id.trim()))].slice(0,500):[]
 return {mode:raw.mode,trainIds}
}
export function stationTrainRuleAllows(track,model,operation='pass'){
 if(!model)return true
 if(operation==='either')return stationTrainRuleAllows(track,model,'stop')||stationTrainRuleAllows(track,model,'pass')
 const rule=track?.[operation==='stop'?'stopRule':'passRule']
 if(!rule||rule.mode==='all')return true
 return rule.mode==='selected'&&rule.trainIds?.includes(model.modelId??model.id)
}
// Explicit per-approach links are opt-in. An absent row keeps legacy automatic
// fan mapping; an empty explicit row means physically disconnected.
export function normalizeRailApproachLinks(input,tracks){
 if(!Array.isArray(input))return []
 const valid=new Set(tracks.filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal').map(t=>t.id)),groups=new Map()
 for(const row of input){const id=row?.sectionId;if(typeof id!=='string'||!id||id.length>600||!Array.isArray(row.lanes))continue
  const lanes=new Map();for(const l of row.lanes){if(valid.has(l?.stationTrackId)&&Number.isInteger(l.trackId)&&l.trackId>=1&&l.trackId<=4)lanes.set(l.stationTrackId+':'+l.trackId,{stationTrackId:l.stationTrackId,trackId:l.trackId})}
  groups.set(id,{sectionId:id,lanes:[...lanes.values()].sort((a,b)=>a.stationTrackId-b.stationTrackId||a.trackId-b.trackId)})
 }
 return [...groups.values()].sort((a,b)=>a.sectionId.localeCompare(b.sectionId))
}
export function railExplicitApproach(layout,id){return layout?.approachLinks?.find(a=>a.sectionId===id)?.lanes??null}
export function normalizeStationLayout(input,type='station'){
 if(!input||typeof input!=='object'||Array.isArray(input))return null
 const count=Number(input.trackCount)
 const trackCount=Number.isSafeInteger(count)&&count>=1?Math.min(STATION_TRACK_MAX,count):2
 const tracks=Array.from({length:trackCount},(_,i)=>{
  const t=Array.isArray(input.tracks)?input.tracks.find(x=>x?.id===i+1):null
  const role=type==='turnback'?(['main','secondary','turnback'].includes(t?.role)?t.role:'turnback'):(Object.hasOwn(STATION_TRACK_ROLES,t?.role)&&t.role!=='turnback'?t.role:'unspecified')
  const left=Object.hasOwn(TRACK_PLATFORM_TYPES,t?.left)?t.left:'unspecified',right=Object.hasOwn(TRACK_PLATFORM_TYPES,t?.right)?t.right:'unspecified'
  const track={id:i+1,role,direction:Object.hasOwn(STATION_DIRECTIONS,t?.direction)?t.direction:'unspecified',left,right,...(left==='mixed'?{leftOrder:t?.leftOrder==='low-high'?'low-high':'high-low'}:{}),...(right==='mixed'?{rightOrder:t?.rightOrder==='low-high'?'low-high':'high-low'}:{})}
  if(type==='turnback')return {...track,left:'none',right:'none',end:role==='turnback'&&t?.end!=='through'?'terminal':'through',approach:role==='turnback'&&t?.end!=='through'&&typeof t?.approach==='string'?t.approach:''}
  // A passing track only needs a yes/no platform choice. Preserve previous
  // platform heights for old data, but never let an explicit "none" stop trains.
  if(role==='siding'){
   track.end=t?.end==='through'?'through':'terminal'
   const links=new Map()
   if(Array.isArray(t?.sidingLinks))for(const link of t.sidingLinks){if(typeof link?.sectionId==='string'&&link.sectionId&&link.sectionId.length<=600&&Number.isInteger(link.trackId)&&link.trackId>=1&&link.trackId<=4)links.set(link.sectionId,{sectionId:link.sectionId,trackId:link.trackId})}
   if(track.end==='terminal'&&typeof t?.approach==='string'&&t.approach)track.approach=t.approach
   if(track.end==='terminal'&&!track.approach&&links.size)track.approach=links.keys().next().value
   const sidingLinks=[...links.values()].filter(l=>track.end==='through'||l.sectionId===track.approach)
   if(sidingLinks.length)track.sidingLinks=sidingLinks
  }
  if(role==='passing'){track.hasPlatform=typeof t?.hasPlatform==='boolean'?t.hasPlatform:[left,right].some(x=>['high','low','mixed'].includes(x));track.platformDirection=['up','down','both'].includes(t?.platformDirection)?t.platformDirection:'both'}
  else if(role!=='siding'){if(t?.hasPlatform===true&&[left,right].includes('unspecified')&&!['high','low','mixed'].some(k=>k===left||k===right))track.hasPlatform=true;if(['up','down','both'].includes(t?.platformDirection))track.platformDirection=t.platformDirection}
  if(role!=='siding'){const stopRule=normalizeStationTrainRule(t?.stopRule),passRule=normalizeStationTrainRule(t?.passRule);if(stopRule)track.stopRule=stopRule;if(passRule)track.passRule=passRule}
  if(role==='passing'&&!track.hasPlatform||type==='passing'||type==='junction'||role==='siding'){track.left='none';track.right='none';delete track.leftOrder;delete track.rightOrder;if(role==='passing')track.hasPlatform=false}
  return track
 })
 const turnbacks={}
 for(const direction of ['up','down']){
  const raw=input.turnbacks?.[direction],n=Number(raw?.count)
  const enabled=Number.isSafeInteger(n)&&n>0,approachTracks=enabled?normalizeApproachTracks(raw?.approachTracks):[]
  const count=enabled?Math.max(1,approachTracks.filter(t=>t.role==='turnback').length||Math.min(STATION_TRACK_MAX,n)):0
  turnbacks[direction]={count,approach:count&&typeof raw?.approach==='string'?raw.approach:'',trackIds:count&&Array.isArray(raw?.trackIds)?[...new Set(raw.trackIds.filter(id=>Number.isInteger(id)&&id>=1&&id<=trackCount))].sort((a,b)=>a-b):[],...(count&&/^(left|right|between:[1-3])$/.test(raw?.position??'')?{position:raw.position}:{}),...(approachTracks.some(t=>t.role==='turnback')?{approachTracks}:{}),...(count&&['branch','crossover'].includes(raw?.connection)?{connection:raw.connection}:{})}
 }
 const approachLinks=type==='turnback'?[]:normalizeRailApproachLinks(input.approachLinks,tracks),tileLayout=normalizeRailTileDraft(input.tileLayout)
 return {trackCount,tracks,turnbacks,...(tileLayout?{tileLayout}:{}),...(approachLinks.length?{approachLinks}:{}),...(isStationType(type)&&Object.hasOwn(STATION_PLATFORM_SEQUENCES,input.platformSequence)?{platformSequence:input.platformSequence}:{})}
}
// Side orientation is fixed from the up-direction view; reverse the sides for down trains.
export function stationTrackPlatforms(track,direction){
 return direction==='down'?{left:track.right,right:track.left}:{left:track.left,right:track.right}
}
export function stationApproaches(network,name){
 return network.sections.filter(s=>s.a===name||s.b===name).map(s=>({id:s.id,name:s.a===name?s.b:s.a}))
}
export function sectionKey(a,b){return JSON.stringify([a,b].sort())}
export function trackGroup(count,index){return count===4?(index===0||index===3?'outer':'inner'):'main'}
export function defaultTrackConfig(count=2){
 const trackCount=Number.isInteger(Number(count))&&Number(count)>=1?Math.min(4,Number(count)):2
 const tracks=Array.from({length:trackCount},(_,i)=>{
  const group=trackGroup(trackCount,i)
  return {id:i+1,direction:trackCount===1||trackCount%2===1&&i===trackCount-1?'both':i%2===0?'forward':'reverse',speed:null,types:group==='outer'?['전철']:group==='inner'?TRAIN_TYPES.filter(t=>t!=='전철'):[...TRAIN_TYPES]}
 })
 return {trackCount,tracks,groups:trackGroups(trackCount,tracks)}
}
function trackGroups(count,tracks){
 return (count===4?['outer','inner']:['main']).map(id=>({id,types:TRAIN_TYPES.filter(t=>tracks.some((track,index)=>trackGroup(count,index)===id&&track.types.includes(t)))}))
}
// A turnback approach has extra physical tracks locally. The main running
// track IDs keep their original order and speed/direction configuration.
export function normalizeTurnbackLayouts(input,mainCount){
 if(!Array.isArray(input))return []
 const seen=new Set(),out=[]
 for(const row of input){
  if(typeof row?.name!=='string'||!row.name.trim()||seen.has(row.name)||!Array.isArray(row.tracks))continue
  const tracks=[],counts={up:0,down:0};let main=0
  for(const t of row.tracks){
   if(t?.role==='main'){if(main<mainCount)tracks.push({role:'main',id:++main})}
   else if(t?.role==='turnback'&&['up','down'].includes(t.direction)&&counts[t.direction]<STATION_TRACK_MAX)tracks.push({role:'turnback',direction:t.direction,id:++counts[t.direction],end:t.end==='through'?'through':'terminal'})
  }
  while(main<mainCount)tracks.push({role:'main',id:++main})
  seen.add(row.name);out.push({name:row.name,tracks})
 }
 return out
}
export function turnbackLayoutForSection(section,node){
 const active=['up','down'].filter(d=>node.stationLayout?.turnbacks?.[d]?.count&&node.stationLayout.turnbacks[d].approach===section.id)
 if(!active.length)return null
 // The inline directional approach layout takes precedence over legacy
 // section editor data. Mainline IDs still come from the real section.
 if(active.length===1){const direction=active[0],inline=node.stationLayout.turnbacks[direction].approachTracks
  if(inline?.length)return normalizeTurnbackLayouts([{name:node.name,tracks:inline.map(t=>t.role==='turnback'?{...t,direction}:t)}],section.trackCount)[0]
 }
 const existing=normalizeTurnbackLayouts(section.turnbackLayouts,section.trackCount).find(r=>r.name===node.name)
 let tracks=existing?existing.tracks.filter(t=>t.role==='main'||active.includes(t.direction)):[]
 if(!existing)tracks=Array.from({length:section.trackCount},(_,i)=>({role:'main',id:i+1}))
 for(const direction of active){
  if(tracks.some(t=>t.role==='turnback'&&t.direction===direction))continue
  const config=node.stationLayout.turnbacks[direction],count=config.count,position=config.position??(direction==='up'?'left':'right')
  const additions=Array.from({length:count},(_,i)=>({role:'turnback',direction,id:i+1,end:'terminal'}))
  if(position==='left')tracks.unshift(...additions)
  else if(position.startsWith('between:')){const i=tracks.findIndex(t=>t.role==='main'&&t.id===Number(position.split(':')[1]));tracks.splice(i<0?tracks.length:i+1,0,...additions)}
  else tracks.push(...additions)
 }
 return normalizeTurnbackLayouts([{name:node.name,tracks}],section.trackCount)[0]
}
export function normalizeRailDistance(value){
 if(!['number','string'].includes(typeof value)||typeof value==='string'&&!value.trim())return null
 const km=Number(value)
 return Number.isFinite(km)&&km>=.001&&km<=20000?Math.round(km*1000)/1000:null
}
export const RAIL_WORLD_GRID=16
export function normalizeRailWorldPosition(value){return Number.isInteger(value?.x)&&Number.isInteger(value?.y)&&value.x>=0&&value.y>=0&&value.x<=4096&&value.y<=4096?{x:value.x,y:value.y}:null}
export function normalizeRailWorldBends(input){if(!Array.isArray(input))return [];const out=[];for(const raw of input.slice(0,256)){const p=normalizeRailWorldPosition(raw);if(p&&(!out.length||p.x!==out.at(-1).x||p.y!==out.at(-1).y))out.push(p)}return out}
export function normalizeTrackConfig(input){
 const base=defaultTrackConfig(input?.trackCount)
 const tracks=base.tracks.map((t,i)=>{
  const old=Array.isArray(input?.tracks)?input.tracks.find(x=>x?.id===t.id):null
  const group=Array.isArray(input?.groups)?input.groups.find(x=>x?.id===trackGroup(base.trackCount,i)):null
  const source=old??group
  const speed=old?.speed===null||old?.speed===undefined||old?.speed===''?null:Number(old.speed)
  return {...t,direction:TRACK_DIRECTIONS.includes(old?.direction)?old.direction:t.direction,speed:Number.isFinite(speed)&&speed>0&&speed<=999?Math.round(speed):null,types:Array.isArray(source?.types)?TRAIN_TYPES.filter(type=>source.types.includes(type)):t.types}
 })
 const turnbackLayouts=normalizeTurnbackLayouts(input?.turnbackLayouts,base.trackCount)
 const distanceKm=normalizeRailDistance(input?.distanceKm),worldBends=normalizeRailWorldBends(input?.worldBends)
 return {trackCount:base.trackCount,tracks,groups:trackGroups(base.trackCount,tracks),...(worldBends.length?{worldBends}:{}),...(distanceKm===null?{}:{distanceKm}),...(turnbackLayouts.length?{turnbackLayouts}:{})}
}
export function resizeTrackConfig(previous,count){
 const base=defaultTrackConfig(count),old=normalizeTrackConfig(previous)
 if(base.trackCount===1&&old.trackCount>1){const speeds=old.tracks.map(t=>t.speed).filter(v=>Number.isFinite(v)&&v>0);return normalizeTrackConfig({...base,distanceKm:old.distanceKm,worldBends:old.worldBends,turnbackLayouts:old.turnbackLayouts,tracks:[{id:1,direction:'both',speed:speeds.length?Math.min(...speeds):null,types:TRAIN_TYPES.filter(type=>old.tracks.some(t=>t.types.includes(type)))}]})}
 return normalizeTrackConfig({...base,distanceKm:old.distanceKm,worldBends:old.worldBends,turnbackLayouts:old.turnbackLayouts,tracks:base.tracks.map(t=>{const found=old.tracks.find(x=>x.id===t.id);return found?{...t,direction:base.trackCount===1&&old.trackCount>1?'both':found.direction,speed:found.speed,...(old.trackCount===4||base.trackCount!==4?{types:found.types}:{})}:t})})
}
export function normalizeRailTransferGroup(value){
 const name=typeof value==='string'?value.trim():''
 return name&&name.length<=60&&!/[\x00-\x1f\x7f]/.test(name)?name:''
}
export function normalizeNodeConfig(input){
 const type=Object.hasOwn(NODE_TYPES,input?.type)?input.type:'station'
 const count=input?.platformCount===null||input?.platformCount===undefined||input?.platformCount===''?null:Number(input.platformCount)
 const platformTracks=[]
 if(isStationType(type)&&Array.isArray(input?.platformTracks)){
  for(const row of input.platformTracks){
   if(typeof row?.sectionId!=='string'||!Number.isInteger(row.trackId)||row.trackId<1||row.trackId>4||!['toward','away'].includes(row.direction))continue
   const left=Object.hasOwn(TRACK_PLATFORM_TYPES,row.left)?row.left:'unspecified',right=Object.hasOwn(TRACK_PLATFORM_TYPES,row.right)?row.right:'unspecified'
   if(left==='unspecified'&&right==='unspecified')continue
   const item={sectionId:row.sectionId,trackId:row.trackId,direction:row.direction,left,right}
   const index=platformTracks.findIndex(p=>p.sectionId===item.sectionId&&p.trackId===item.trackId&&p.direction===item.direction)
   if(index<0)platformTracks.push(item);else platformTracks[index]=item
  }
 }
 const stationLayout=(isTrackLayoutType(type)||type==='junction'&&input?.stationLayout?.approachLinks?.length)?normalizeStationLayout(input?.stationLayout??(type==='turnback'?{trackCount:Math.min(STATION_TRACK_MAX,Math.max(1,Number(input?.sidingCount)||1))}:null),type):null
 if((type==='passing'||type==='turnback')&&stationLayout){
  for(const t of stationLayout.tracks){t.left='none';t.right='none'}
  for(const direction of ['up','down'])stationLayout.turnbacks[direction]={count:0,approach:'',trackIds:[]}
 }
 const sidingCount=Number(input?.sidingCount)
 const sidingConnections=[]
 if(isSidingType(type)&&Array.isArray(input?.sidingConnections)){
  for(const c of input.sidingConnections){
   if(typeof c?.sectionId!=='string'||!Number.isInteger(c.trackId)||c.trackId<1||c.trackId>4||!['toward','away'].includes(c.direction))continue
   if(!sidingConnections.some(x=>x.sectionId===c.sectionId&&x.trackId===c.trackId&&x.direction===c.direction))sidingConnections.push({sectionId:c.sectionId,trackId:c.trackId,direction:c.direction})
  }
 }
 const worldPosition=normalizeRailWorldPosition(input?.worldPosition),worldTurnbackShapes=[]
 if(Array.isArray(input?.worldTurnbackShapes))for(const row of input.worldTurnbackShapes){const dir=row?.direction,index=row?.index;if(!['up','down'].includes(dir)||!Number.isInteger(index)||index<0||index>=(stationLayout?.turnbacks?.[dir]?.count??0)||!Array.isArray(row.bends))continue;const shape={direction:dir,index,bends:normalizeRailWorldBends(row.bends)};if(!worldTurnbackShapes.some(t=>t.direction===dir&&t.index===index))worldTurnbackShapes.push(shape)}
 const transferGroup=['station','construction'].includes(type)&&input?.transfer!==false?normalizeRailTransferGroup(input?.transferGroup):''
 return {type,...(worldPosition?{worldPosition}:{}),...(worldTurnbackShapes.length?{worldTurnbackShapes}:{}),...(transferGroup?{transfer:true,transferGroup}:['station','construction'].includes(type)&&typeof input?.transfer==='boolean'?{transfer:input.transfer}:{}),...(['station','construction','depot'].includes(type)&&typeof input?.formationAllowed==='boolean'?{formationAllowed:input.formationAllowed}:{}),...(['station','construction'].includes(type)&&Number.isInteger(input?.stopMinutes)&&input.stopMinutes>=1&&input.stopMinutes<=120?{stopMinutes:input.stopMinutes}:{}),...(['station','construction'].includes(type)&&Number.isInteger(input?.turnMinutes)&&input.turnMinutes>=1&&input.turnMinutes<=120?{turnMinutes:input.turnMinutes}:{}),platform:isStationType(type)&&Object.hasOwn(PLATFORM_TYPES,input?.platform)?input.platform:'unspecified',platformCount:isStationType(type)&&Number.isSafeInteger(count)&&count>=(type==='closed'?0:1)?count:null,...(platformTracks.length?{platformTracks}:{}),...(stationLayout?{stationLayout}:{}),...(isSidingType(type)?{sidingCount:type==='turnback'?stationLayout.trackCount:Number.isSafeInteger(sidingCount)&&sidingCount>=1?sidingCount:1,sidingConnections}:{})}
}
export function buildRailNetwork(routes,settings={},nodeSettings={}){
 const stations=new Map(),sections=new Map()
 for(const route of routes){
  for(const name of route.stations){
   if(!stations.has(name))stations.set(name,{name,routes:[],...normalizeNodeConfig(Object.hasOwn(nodeSettings??{},name)?nodeSettings[name]:null)})
   const node=stations.get(name)
   if(!node.routes.includes(route.name))node.routes.push(route.name)
  }
  for(let i=1;i<route.stations.length;i++){
   const a=route.stations[i-1],b=route.stations[i]
   if(a===b)continue
   const id=sectionKey(a,b)
   if(!sections.has(id)){
    const raw=Object.hasOwn(settings??{},id)?settings[id]:null
    let config=normalizeTrackConfig(raw)
    // Keep direction attached to the physical endpoints, even if route order changes.
    if(raw?.from===b&&raw?.to===a)config={...config,tracks:config.tracks.map(t=>({...t,direction:t.direction==='forward'?'reverse':t.direction==='reverse'?'forward':'both'}))}
    const reversed=raw?.from===b&&raw?.to===a
    sections.set(id,{id,a,b,...(reversed?{topologyFrom:b,topologyTo:a}:{}),routes:[],...config})
   }
   const edge=sections.get(id)
   if(!edge.routes.includes(route.name))edge.routes.push(route.name)
  }
 }
 const network={stations:[...stations.values()],sections:[...sections.values()]}
 const adjacent=new Map();for(const edge of sections.values())for(const name of [edge.a,edge.b]){const rows=adjacent.get(name)??[];rows.push(edge);adjacent.set(name,rows)}
 for(const node of stations.values())if(!node.stationLayout&&['station','construction','closed','junction','passing'].includes(node.type)){const counts=(adjacent.get(node.name)??[]).map(e=>e.trackCount);if(counts.length>1&&Math.min(...counts)<Math.max(...counts))node.mergeTrackCount=Math.min(...counts)}
 for(const node of stations.values())if(isStationType(node.type)&&node.stationLayout){for(const direction of ['up','down']){const c=node.stationLayout.turnbacks[direction];if(!c.count)continue;c.approach=resolveTurnbackApproach(network,node.name,direction,c.approach);if(c.approach===terminalTurnbackApproach(direction)){const tracks=c.approachTracks??defaultApproachTracks(0,c.count);c.mainCount=tracks.filter(t=>t.role==='main').length;c.positions=turnbackPositionRows(tracks,c.mainCount);c.count=c.positions.length}}}
 for(const edge of sections.values())for(const name of [edge.a,edge.b]){
  const node=stations.get(name),configured=['up','down'].some(d=>node.stationLayout?.turnbacks?.[d]?.approach===edge.id&&node.stationLayout.turnbacks[d].approachTracks?.length)
  if(!configured&&!edge.turnbackLayouts?.some(l=>l.name===name))continue
  const layout=turnbackLayoutForSection(edge,node);if(!layout)continue
  let mains=0;const rows={up:[],down:[]}
  for(const [index,t] of layout.tracks.entries()){
   if(t.role==='main'){mains++;continue}
   rows[t.direction].push({position:mains===0?'left':mains===edge.trackCount?'right':'between:'+mains,order:index,end:t.end})
  }
  for(const dir of ['up','down'])if(rows[dir].length){const c=node.stationLayout.turnbacks[dir];c.count=rows[dir].length;c.positions=rows[dir]}
 }
 return network
}
// Each platform assignment follows a physical connection, track number and travel
// direction relative to the station, independent of route registration order.
export function nodePlatformRows(network,name,assignments=[]){
 const rows=[]
 for(const section of network.sections){
  if(section.a!==name&&section.b!==name)continue
  const atA=section.a===name,neighbor=atA?section.b:section.a
  for(const track of section.tracks){
   for(const direction of ['toward','away']){
    const forward=direction==='toward'?!atA:atA
    if(track.direction!=='both'&&track.direction!==(forward?'forward':'reverse'))continue
    const stored=assignments.find(p=>p.sectionId===section.id&&p.trackId===track.id&&p.direction===direction)
    rows.push({sectionId:section.id,trackId:track.id,direction,neighbor,label:direction==='toward'?neighbor+' → '+name:name+' → '+neighbor,left:stored?.left??'unspecified',right:stored?.right??'unspecified'})
   }
  }
 }
 return rows
}
export function sidingAccessRows(network,name,connections=[]){
 return nodePlatformRows(network,name).map(row=>({sectionId:row.sectionId,trackId:row.trackId,direction:row.direction,neighbor:row.neighbor,label:row.label,enabled:connections.some(c=>c.sectionId===row.sectionId&&c.trackId===row.trackId&&c.direction===row.direction)}))
}
export function updateTrackConfig(save,id,config){
 if(!id)throw Error('구간을 선택해 주세요.')
 const existing=save?.railSegmentSettings
 const current=Array.isArray(config?.endpoints)?config.endpoints:null,physical=Array.isArray(config?.physicalEndpoints)?config.physicalEndpoints:current,endpoints=physical?{from:physical[0],to:physical[1]}:{}
 if(!Object.hasOwn(config??{},'worldBends')&&existing?.[id]?.worldBends)config={...config,worldBends:existing[id].worldBends}
 let normalized=normalizeTrackConfig(config);if(current&&physical&&current[0]===physical[1]&&current[1]===physical[0])normalized={...normalized,tracks:normalized.tracks.map(t=>({...t,direction:t.direction==='forward'?'reverse':t.direction==='reverse'?'forward':'both'}))}
 return {...save,railSegmentSettings:{...(existing&&typeof existing==='object'&&!Array.isArray(existing)?existing:{}),[id]:{...normalized,...endpoints}}}
}
export function updateNodeConfig(save,name,config,{transferOnly=false,layoutOnly=false}={}){
 if(typeof name!=='string'||!name.trim())throw Error('역이나 웨이포인트를 선택해 주세요.')
 const old=save?.railNodeSettings
 const previous=Object.hasOwn(old??{},name)?old[name]:null
 if(transferOnly){const {transfer,transferGroup,...rest}=previous??{};config={...rest,transfer:config?.transfer,transferGroup:config?.transferGroup}}
 if(layoutOnly)config={...previous,type:config?.type??previous?.type??'station',stationLayout:config?.stationLayout}
 if(!Object.hasOwn(config??{},'worldPosition')&&previous?.worldPosition)config={...config,worldPosition:previous.worldPosition}
 if(!Object.hasOwn(config??{},'worldTurnbackShapes')&&previous?.worldTurnbackShapes)config={...config,worldTurnbackShapes:previous.worldTurnbackShapes}
 return {...save,railNodeSettings:{...(old&&typeof old==='object'&&!Array.isArray(old)?old:{}),[name]:normalizeNodeConfig(config)}}
}
// Transfer groups are visual-only relationships; never insert them in network.sections.
export function railTransferGroups(network){
 const groups=new Map()
 for(const n of network.stations){const group=n.transfer!==false&&['station','construction'].includes(n.type)?normalizeRailTransferGroup(n.transferGroup):'';if(!group)continue;const members=groups.get(group)??[];members.push(n.name);groups.set(group,members)}
 return groups
}
// First registered route is the horizontal trunk. Each remaining connected branch
// claims unused cells. Transfer-only connections create adjacent parallel rows.
export function layoutRailNetwork(routes,network){
 const adjacency=new Map(network.stations.map(s=>[s.name,[]]))
 for(const s of network.sections){
  const a=s.topologyFrom??s.a,b=s.topologyTo??s.b;adjacency.get(a).push({name:b,dx:1});adjacency.get(b).push({name:a,dx:-1})
 }
 const groups=railTransferGroups(network),groupOf=new Map([...groups].flatMap(([group,names])=>names.map(name=>[name,group])))
 const positions=new Map(),visited=new Set()
 let rowOffset=0,maxCol=0
 for(const start of network.stations){
  if(visited.has(start.name))continue
  const component=new Set([start.name]),todo=[start.name],discoveredGroups=new Set()
  for(let i=0;i<todo.length;i++){
   const name=todo[i],group=groupOf.get(name)
   const discover=n=>{if(!component.has(n)){component.add(n);todo.push(n)}}
   if(group&&!discoveredGroups.has(group)){discoveredGroups.add(group);for(const member of groups.get(group))discover(member)}
   for(const n of adjacency.get(name)??[])discover(n.name)
  }
  for(const key of component)visited.add(key)
  const trunk=routes.find(r=>r.stations.some(n=>component.has(n)))?.stations??[start.name]
  const placed=new Map(),used=new Set(),queue=[],placedGroups=new Set()
  const place=(name,x,y)=>{placed.set(name,{x,y});used.add(x+','+y);queue.push(name)}
  for(const name of [...new Set(trunk.filter(n=>component.has(n)))])place(name,placed.size,0)
  if(!placed.size)place(start.name,0,0)
  for(let i=0;i<queue.length;i++){
   const name=queue[i],at=placed.get(name),group=groupOf.get(name)
   if(group&&!placedGroups.has(group)){
    placedGroups.add(group)
    let y=at.y+1
    for(const member of groups.get(group)){if(placed.has(member))continue;while(used.has(at.x+','+y))y++;place(member,at.x,y++)}
   }
   for(const n of adjacency.get(name)??[]){
    if(placed.has(n.name))continue
    const x=at.x+n.dx;let y=at.y
    while(used.has(x+','+y))y++
    place(n.name,x,y)
   }
  }
  const values=[...placed.values()],minX=Math.min(...values.map(n=>n.x)),maxX=Math.max(...values.map(n=>n.x)),maxY=Math.max(...values.map(n=>n.y))
  for(const [name,p] of placed)positions.set(name,{x:p.x-minX,y:p.y+rowOffset})
  maxCol=Math.max(maxCol,maxX-minX);rowOffset+=maxY+2
 }
 const transferLinks=[]
 for(const [group,names] of groups){const ordered=[...names].sort((a,b)=>positions.get(a).x-positions.get(b).x||positions.get(a).y-positions.get(b).y);for(let i=1;i<ordered.length;i++)transferLinks.push({group,from:ordered[i-1],to:ordered[i]})}
 return {positions,width:maxCol+1,height:Math.max(1,rowOffset-1),transferLinks}
}

// Fixed one-kilometre logical blocks. Unknown length, single track, and a
// bidirectional running lane keep the existing whole-section exclusion.
export const RAIL_BLOCK_KM=1
export function railTrackBlockRanges(edge,trackId,from=edge?.a){
 const km=Number(edge?.distanceKm),track=edge?.tracks?.find(t=>t.id===trackId),count=edge?.trackCount>=2&&track?.direction&&track.direction!=='both'&&Number.isFinite(km)&&km>RAIL_BLOCK_KM?Math.ceil(km/RAIL_BLOCK_KM):1
 if(count===1)return [{key:JSON.stringify([edge.id,trackId]),index:1,start:0,end:1}]
 const forward=from===edge.a
 return Array.from({length:count},(_,i)=>{
  const k=forward?i:count-1-i,a=k*RAIL_BLOCK_KM/km,b=Math.min(1,(k+1)*RAIL_BLOCK_KM/km)
  return {key:JSON.stringify([edge.id,trackId,k+1]),index:k+1,start:forward?a:1-b,end:forward?b:1-a}
 })
}
export function railBlockAt(ranges,progress){return ranges?.find(r=>progress<r.end-1e-10)??ranges?.at(-1)}
export function railBoundaryBlockKey(edge,trackId,station){return railTrackBlockRanges(edge,trackId,station)[0].key}
