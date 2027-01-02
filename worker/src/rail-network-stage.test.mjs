import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeRailNetworkDraft} from './rail-network-stage.mjs'
test('rail network stage accepts a single sanitized global snapshot',()=>{
 const input={railRoutes:[{id:'a',name:'A선',stations:['A','B']}],railNodeSettings:{A:{type:'station',platform:'high',platformCount:1}},user_id:'private',balance:5}
 const clean=normalizeRailNetworkDraft(input)
 assert.equal(clean.recordType,'rail-network')
 assert.equal(clean.user_id,undefined);assert.equal(clean.balance,undefined)
 assert.equal(clean.railNodeSettings.A.platform,'high')
 assert.equal(normalizeRailNetworkDraft({...input,railRoutes:[...input.railRoutes,...input.railRoutes]}),null)
 assert.equal(normalizeRailNetworkDraft({railRoutes:[{id:'bad',name:'B',stations:['A']}]}),null)
})
