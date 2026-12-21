import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {loadWorld} from './world-loader.js'
test('initial state selects only introductory mission',()=>{
 const world=loadWorld()
 assert.deepEqual(world.missions.map(m=>m.id),['delivery-intro'])
 assert.equal(world.npcs.length,1)
})
test('company growth unlocks another mission',()=>{
 const world=loadWorld({player:{regionId:'seoul',cash:5000000},company:{level:2}})
 assert.equal(world.missions.length,2)
})
test('unknown region yields no candidates',()=>{
 assert.equal(loadWorld({player:{regionId:'unknown',cash:0},company:{level:1}}).missions.length,0)
})
