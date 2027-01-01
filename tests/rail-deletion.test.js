import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeFleetRecords} from '../src/lib/rail-run-preview.mjs'
const saved=(id,savedAt)=>({id,savedAt,source:{repository:'DTS'},formations:{}})
test('cloud tombstones hide previously published data without affecting another train',()=>{
 const published=[saved('a',1),saved('b',1)]
 assert.deepEqual(mergeFleetRecords(published,[{formationId:'a',deleted:true,savedAt:2}]).map(r=>r.id),['b'])
 assert.deepEqual(mergeFleetRecords(published,[{formationId:'a',deleted:true,savedAt:0}]).map(r=>r.id),['a','b'])
 assert.equal(mergeFleetRecords(published,[{formationId:'a',deleted:true,savedAt:2},{formationId:'a',formation:saved('a',3),savedAt:3}]).find(r=>r.id==='a').savedAt,3)
})

import worker from '../worker/src/index.js'
import {createHash} from 'node:crypto'
const digest=s=>createHash('sha256').update(s).digest('hex')
const token='a'.repeat(72),id='a'.repeat(64),email='owner@example.com'
function fakeDb({allowed=true,latest={save_id:'saved',payload:'{}',saved_at:100},changes=1}={}){
 const calls=[]
 return {calls,prepare(sql){return {bind(...args){calls.push({sql,args});return {first:async()=>sql.includes('playboard_sessions')?{user_id:'owner',rail_owner_hash:allowed?digest('rail-owner:'+email):'other'}:latest,run:async()=>({meta:{changes}})}}}}}
}
async function remove(db,savedAt=100){return worker.fetch(new Request('https://example.com/api/rail/formations',{method:'DELETE',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({formationId:id,savedAt})}),{DB:db,PLAYBOARD_OWNER_EMAIL:email})}
test('only verified owner may stage a deletion, and only for the expected saved revision',async()=>{
 const denied=fakeDb({allowed:false});assert.equal((await remove(denied)).status,403);assert.equal(denied.calls.length,1)
 const stale=fakeDb();assert.equal((await remove(stale,99)).status,409);assert.equal(stale.calls.length,2)
 const missing=fakeDb({latest:null});assert.equal((await remove(missing)).status,404)
 const valid=fakeDb(),response=await remove(valid);assert.equal(response.status,201);assert.equal((await response.json()).deleted,true)
 const write=valid.calls.find(x=>x.sql.startsWith('INSERT'));assert.ok(write);assert.equal(write.args[1],id);assert.equal(write.args[2],'owner');assert.deepEqual(JSON.parse(write.args[3]),{deleted:true});assert.equal(write.args.at(-1),'saved')
 const raced=fakeDb({changes:0});assert.equal((await remove(raced)).status,409)
})
