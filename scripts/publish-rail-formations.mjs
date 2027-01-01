import {writeFile,readFile} from 'node:fs/promises'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
import {normalizeRailOperations} from '../worker/src/rail-operations.mjs'
export function mergeRailStaging(rows,existing){
 const next=new Map(existing.map(row=>[row.id,row])),latest=new Map(existing.map(row=>[row.id,row])),ack=[]
 for(const row of [...rows].sort((a,b)=>a.saved_at-b.saved_at||a.save_id.localeCompare(b.save_id))){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(row.save_id)||!(/^[a-f0-9]{64}$/.test(row.formation_id))||!Number.isSafeInteger(row.saved_at)||row.saved_at<=0)throw Error('Invalid staging record')
  const payload=JSON.parse(row.payload),deleted=payload?.deleted===true&&Object.keys(payload).length===1
  const safe=deleted?null:payload?.recordType==='rail-operations'?normalizeRailOperations(payload):normalizeRailFormation(payload)
  if(!deleted&&!safe)throw Error('Invalid formation in staging')
  const current=latest.get(row.formation_id)
  if(!current||current.savedAt<row.saved_at||current.savedAt===row.saved_at&&current.revisionId<=row.save_id){
   const revision={id:row.formation_id,revisionId:row.save_id,savedAt:row.saved_at}
   latest.set(row.formation_id,revision)
   if(deleted)next.delete(row.formation_id)
   else next.set(row.formation_id,{...revision,...safe})
  }
  ack.push(row.save_id)
 }
 const output=[...next.values()].sort((a,b)=>a.id.localeCompare(b.id))
 return {output,ack}
}
async function run(){
 const [queryPath,dataPath,ackPath]=process.argv.slice(2)
 const result=JSON.parse(await readFile(queryPath,'utf8'))
 if(!Array.isArray(result)||!Array.isArray(result[0]?.results))throw Error('Unexpected staging query result')
 const rows=result[0].results,existing=JSON.parse(await readFile(dataPath,'utf8'))
 const {output,ack}=mergeRailStaging(rows,existing)
 const changed=JSON.stringify(output)!==JSON.stringify(existing)
 if(changed)await writeFile(dataPath,JSON.stringify(output,null,2)+'\n')
 if(ack.length)await writeFile(ackPath,"UPDATE rail_formation_staging SET published_at="+Date.now()+" WHERE published_at IS NULL AND save_id IN ("+ack.map(id=>"'"+id+"'").join(',')+");\n")
 await writeFile(process.env.GITHUB_OUTPUT,"pending="+ack.length+"\nchanged="+changed+"\n",{flag:'a'})
 console.log('Pending formation saves: '+ack.length+'; repository changes: '+changed)
}
if(process.argv[1]?.endsWith('publish-rail-formations.mjs'))await run()
