// Pure composition layer. Each engine owns its own rules and records.
import {eligibleRules} from '../core/rule-engine.js'
import {regions,npcTemplates,missionTemplates,initialState} from './sample-data.js'
export function loadWorld(state=initialState,data={regions,npcTemplates,missionTemplates}) {
 const region=data.regions.find(r=>r.id===state.player?.regionId)
 if(!region)return {region:null,missions:[],npcs:[]}
 const available=eligibleRules(data.missionTemplates.filter(m=>m.regionId===region.id),state)
 const npcIds=new Set(available.map(m=>m.npcTemplateId))
 return {region,missions:available,npcs:data.npcTemplates.filter(n=>n.homeRegion===region.id&&npcIds.has(n.id))}
}
