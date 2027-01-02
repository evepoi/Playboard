import {normalizeRailTrainList,normalizeRailPreviewSettings} from '../../src/lib/rail-trains.mjs'
import {normalizeRailTimetableList} from '../../src/lib/rail-timetable.mjs'
import {sectionKey,normalizeTrackConfig,normalizeNodeConfig} from '../../src/lib/rail-network.mjs'
// A single, public, versioned railway snapshot. No account data is accepted.
export const RAIL_NETWORK_RECORD='rail-network'
export const RAIL_NETWORK_ROW_KEY='playboard-shared-rail-network-v1'
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const clean=(v,max=120)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f\x7f]/.test(v)?v.trim():null
export function normalizeRailNetworkDraft(input){
 if(!record(input)||!Array.isArray(input.railRoutes)||input.railRoutes.length>1000)return null
 const routes=[],ids=new Set(),names=new Set(),nodes=new Set(),segments=new Map()
 let total=0
 for(const raw of input.railRoutes){
  const id=clean(raw?.id,120),name=clean(raw?.name)
  if(!id||!name||ids.has(id)||names.has(name.toLowerCase())||!Array.isArray(raw.stations)||raw.stations.length<2||raw.stations.length>2000)return null
  const stations=raw.stations.map(s=>clean(s))
  if(stations.some(s=>!s))return null
  total+=stations.length;if(total>30000)return null
  ids.add(id);names.add(name.toLowerCase());routes.push({id,name,stations})
  for(const n of stations)nodes.add(n)
  for(let i=1;i<stations.length;i++){const a=stations[i-1],b=stations[i];if(a!==b&&!segments.has(sectionKey(a,b)))segments.set(sectionKey(a,b),{a,b})}
 }
 const rawSegments=record(input.railSegmentSettings)?input.railSegmentSettings:{}
 const railSegmentSettings=Object.fromEntries([...segments.entries()].filter(([id])=>Object.hasOwn(rawSegments,id)).map(([id,{a,b}])=>{
  const raw=rawSegments[id],config=normalizeTrackConfig(raw),reverse=raw?.from===b&&raw?.to===a
  if(config.turnbackLayouts)config.turnbackLayouts=config.turnbackLayouts.filter(l=>l.name===a||l.name===b)
  return [id,{...config,from:reverse?b:a,to:reverse?a:b}]
 }))
 const rawNodes=record(input.railNodeSettings)?input.railNodeSettings:{}
 const railNodeSettings=Object.fromEntries([...nodes].filter(n=>Object.hasOwn(rawNodes,n)).map(name=>{
  const node=normalizeNodeConfig(rawNodes[name])
  const linked=id=>{const e=segments.get(id);return !!e&&(e.a===name||e.b===name)}
  const allowed=c=>linked(c.sectionId)&&c.trackId<=(railSegmentSettings[c.sectionId]?.trackCount??2)
  if(node.platformTracks)node.platformTracks=node.platformTracks.filter(allowed)
  if(node.sidingConnections)node.sidingConnections=node.sidingConnections.filter(allowed)
  if(node.stationLayout?.approachLinks)node.stationLayout.approachLinks=node.stationLayout.approachLinks.filter(row=>linked(row.sectionId)).map(row=>({...row,lanes:row.lanes.filter(l=>l.trackId<=(railSegmentSettings[row.sectionId]?.trackCount??2))}))
  if(node.stationLayout)for(const t of node.stationLayout.tracks)if(t.approach&&!linked(t.approach))t.approach=''
  if(node.stationLayout)for(const direction of ['up','down']){
   const turn=node.stationLayout.turnbacks[direction]
   if(turn.approach&&!linked(turn.approach)&&turn.approach!=='@terminal:'+direction)turn.approach=''
   if(turn.position?.startsWith('between:')&&(!turn.approach||Number(turn.position.split(':')[1])>=(railSegmentSettings[turn.approach]?.trackCount??2)))delete turn.position
  }
  return [name,node]
 }))
 const railTrains=normalizeRailTrainList(input.railTrains),railPreviewSettings=normalizeRailPreviewSettings(input.railPreviewSettings)
 const railTimetables=normalizeRailTimetableList(input.railTimetables)
 if(!railTrains||!railPreviewSettings||!railTimetables)return null
 return {recordType:RAIL_NETWORK_RECORD,railRoutes:routes,railSegmentSettings,railNodeSettings,railTrains,railPreviewSettings,railTimetables}
}
