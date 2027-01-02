import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {normalizeRailNetworkDraft,RAIL_NETWORK_ROW_KEY} from '../worker/src/rail-network-stage.mjs'
import {mergeRailNetworkStaging} from '../scripts/publish-rail-formations.mjs'
import {sectionKey} from '../src/lib/rail-network.mjs'
const id=createHash('sha256').update(RAIL_NETWORK_ROW_KEY).digest('hex')
const edge=sectionKey('A','B')
const draft={recordType:'rail-network',railRoutes:[{id:'a',name:'공용구간',stations:['A','B']}],railSegmentSettings:{[edge]:{trackCount:2,from:'A',to:'B'},ghost:{trackCount:4}},railNodeSettings:{A:{type:'station',stationLayout:{trackCount:2,turnbacks:{up:{count:1,approach:edge,trackIds:[1]}}}},ghost:{type:'depot'}},user_id:'private',profile:{email:'private'}}
const row=(n,value)=>({save_id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),formation_id:id,saved_at:n,payload:JSON.stringify(value),user_id:'private'})
test('public network whitelist excludes user state and deleted infrastructure',()=>{
 const clean=normalizeRailNetworkDraft(draft)
 assert.equal(clean.user_id,undefined);assert.equal(clean.profile,undefined)
 assert.equal(Object.hasOwn(clean.railSegmentSettings,'ghost'),false)
 assert.equal(Object.hasOwn(clean.railNodeSettings,'ghost'),false)
 assert.equal(clean.railNodeSettings.A.stationLayout.turnbacks.up.approach,edge)
})
test('network publication is a fixed single snapshot with newest revision and idempotent retry',()=>{
 const empty={recordType:'rail-network',savedAt:0,railRoutes:[],railNodeSettings:{},railSegmentSettings:{}}
 const second={...draft,railRoutes:[{id:'a',name:'교체',stations:['A','B']}]}
 const merged=mergeRailNetworkStaging([row(2,second),row(1,draft)],empty)
 assert.equal(merged.output.railRoutes[0].name,'교체');assert.equal(merged.ack.length,2)
 assert.equal(merged.output.user_id,undefined);assert.equal(merged.output.savedAt,2)
 assert.deepEqual(mergeRailNetworkStaging([row(1,draft)],merged.output).output,merged.output)
 const removed=mergeRailNetworkStaging([row(3,{recordType:'rail-network',railRoutes:[]})],merged.output).output
 assert.deepEqual(removed.railRoutes,[]);assert.equal(removed.savedAt,3)
 assert.throws(()=>mergeRailNetworkStaging([{...row(4,draft),formation_id:'x'}],merged.output),/Invalid network/)
})
