import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeRailOperations} from '../worker/src/rail-operations.mjs'
import {effectiveRailOperations,operationalRecords} from '../src/lib/rail-operations.mjs'
import {mergeRailStaging} from '../scripts/publish-rail-formations.mjs'
const id=n=>String(n).repeat(64)
const row=(n,type)=>({id:id(n),formation:{name:'Train '+n,trainType:type}})
const records=[row(1,'highspeed'),row(2,'ultra'),row(3,'coach'),row(4,'metro')]
const g={id:'group-a',name:'Express',baseId:id(1),variants:[{formationId:id(2),kind:'refit'},{formationId:id(3),kind:'livery'}]}
const config={recordType:'rail-operations',groups:[g],roster:[{kind:'formation',id:id(2)},{kind:'group',id:g.id}]}
test('independent saved formations are linked by id without rewriting graphics, category or speed',()=>{
 const result=normalizeRailOperations(config)
 assert.deepEqual(result,config)
 const selected=operationalRecords(records,result)
 assert.deepEqual(selected.map(r=>r.id),[id(1),id(2)])
 assert.equal(selected[1].formation.trainType,'ultra')
 assert.equal(selected[1].displayName,'Express · Train 2')
 assert.equal(records[1].displayName,undefined)
})
test('default keeps all runnable formations; explicit empty roster is valid; deleted references are skipped',()=>{
 assert.deepEqual(operationalRecords(records,{roster:null}).map(r=>r.id),[id(1),id(2),id(4)])
 assert.deepEqual(operationalRecords(records,{...config,roster:[]}),[])
 assert.deepEqual(operationalRecords(records.filter(r=>r.id!==id(1)),config).map(r=>r.id),[id(2)])
 assert.equal(normalizeRailOperations({...config,groups:[{...g,variants:[{formationId:id(1),kind:'refit'}]}]}),null)
 assert.equal(normalizeRailOperations({...config,roster:[{kind:'group',id:'group-missing'}]}),null)
})
test('configuration has its own staged revision and does not replace independent train data',()=>{
 const entry={save_id:'00000000-0000-4000-8000-000000000001',formation_id:id(9),saved_at:100,payload:JSON.stringify(config)}
 const existing=[{id:id(1),savedAt:1,revisionId:'original',name:'Train'}]
 const {output,ack}=mergeRailStaging([entry],existing)
 assert.equal(output.length,2);assert.deepEqual(output[0],existing[0]);assert.equal(output[1].recordType,'rail-operations');assert.equal(ack.length,1)
 assert.deepEqual(effectiveRailOperations(output,null).groups,[g])
 assert.deepEqual(effectiveRailOperations(output,{...config,savedAt:200,roster:[]}).roster,[])
})

import worker from '../worker/src/index.js'
import {createHash} from 'node:crypto'
const email='owner@example.com',token='a'.repeat(72)
const hash=s=>createHash('sha256').update(s).digest('hex')
function dbMock({owner=true,last=null,changes=1}={}){
 const calls=[]
 return {calls,prepare(sql){return {bind(...args){calls.push({sql,args});return {first:async()=>sql.includes('playboard_sessions')?{user_id:'owner',rail_owner_hash:owner?hash('rail-owner:'+email):'other'}:last,run:async()=>({meta:{changes}}),all:async()=>({results:[{save_id:'1',formation_id:id(1),saved_at:1,published_at:null,payload:JSON.stringify({name:'Train'})},{save_id:'2',formation_id:id(9),saved_at:100,published_at:null,payload:JSON.stringify(config)}]})}}}}}
}
const request=(db,method,body)=>worker.fetch(new Request('https://example.com/api/rail/formations',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{DB:db,PLAYBOARD_OWNER_EMAIL:email})
test('only the owner saves configuration separately from train data; concurrent configuration edits are rejected',async()=>{
 const denied=dbMock({owner:false});assert.equal((await request(denied,'POST',{...config,expectedSavedAt:0})).status,403)
 const db=dbMock(),response=await request(db,'POST',{...config,expectedSavedAt:0});assert.equal(response.status,201)
 const write=db.calls.find(x=>x.sql.startsWith('INSERT'));assert.equal(write.args[1],hash('rail-operations:owner'));assert.deepEqual(JSON.parse(write.args[3]),config)
 assert.equal((await request(dbMock({changes:0}),'POST',{...config,expectedSavedAt:0})).status,409)
 const get=await (await request(db,'GET')).json()
 assert.equal(get.formations.length,1);assert.equal(get.operations.recordType,'rail-operations');assert.equal(get.operations.savedAt,100)
})
