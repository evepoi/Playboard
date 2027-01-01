import {trafficGroup} from './rail-random-traffic.mjs'
export const emptyRailOperations=()=>({recordType:'rail-operations',groups:[],roster:null})
export function effectiveRailOperations(published,cloud){
 const publicConfig=published.filter(r=>r.recordType==='rail-operations').sort((a,b)=>Number(b.savedAt)-Number(a.savedAt))[0]
 const latest=cloud&&(!publicConfig||Number(cloud.savedAt)>=Number(publicConfig.savedAt))?cloud:publicConfig
 return latest??{...emptyRailOperations(),savedAt:0}
}
export const groupMemberIds=g=>[g.baseId,...g.variants.map(v=>v.formationId)]
export const eligibleRailRecord=row=>!!row&&!!trafficGroup(row.formation)
export function operationalRecords(records,config){
 const available=records.filter(eligibleRailRecord),byId=new Map(available.map(r=>[r.id,r]))
 // Before an explicit roster is saved, preserve the existing randomized display.
 if(config?.roster==null)return available
 const groups=new Map((config.groups??[]).map(g=>[g.id,g])),selected=new Map()
 // A formation appears at most once even if selected in more than one group.
 for(const item of [...config.roster].sort((a,b)=>Number(b.kind==='group')-Number(a.kind==='group'))){
  if(item.kind==='group'){const group=groups.get(item.id);if(!group)continue
   for(const id of groupMemberIds(group)){const row=byId.get(id);if(row&&!selected.has(id))selected.set(id,{...row,displayName:group.name+' · '+row.formation.name})}
  }else{const row=byId.get(item.id);if(row&&!selected.has(row.id))selected.set(row.id,row)}
 }
 return [...selected.values()]
}
