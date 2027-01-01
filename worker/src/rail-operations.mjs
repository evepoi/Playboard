const formationId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)
const groupId=value=>typeof value==='string'&&/^group-[a-z0-9_-]{1,80}$/i.test(value)
const label=value=>typeof value==='string'?value.trim().slice(0,100):''
export function normalizeRailOperations(input){
 if(input?.recordType!=='rail-operations'||!Array.isArray(input.groups)||input.groups.length>300||!(input.roster===null||Array.isArray(input.roster)&&input.roster.length<=2000))return null
 const groups=[],ids=new Set()
 for(const g of input.groups){
  if(!groupId(g?.id)||ids.has(g.id)||!label(g.name)||!formationId(g.baseId)||!Array.isArray(g.variants)||g.variants.length>100)return null
  const members=new Set([g.baseId]),variants=[]
  for(const v of g.variants){if(!formationId(v?.formationId)||members.has(v.formationId)||!['livery','refit'].includes(v.kind))return null;members.add(v.formationId);variants.push({formationId:v.formationId,kind:v.kind})}
  ids.add(g.id);groups.push({id:g.id,name:label(g.name),baseId:g.baseId,variants})
 }
 let roster=null
 if(input.roster!==null){
  roster=[];const entries=new Set()
  for(const r of input.roster){
   if(!r||!(r.kind==='formation'&&formationId(r.id)||r.kind==='group'&&ids.has(r.id)))return null
   const key=r.kind+':'+r.id;if(entries.has(key))return null
   entries.add(key);roster.push({kind:r.kind,id:r.id})
  }
 }
 return {recordType:'rail-operations',groups,roster}
}
