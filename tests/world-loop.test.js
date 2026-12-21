import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,advance,accept,fields} from '../src/world/loop.js'
test('repeat work settles once and reappears',()=>{
 let s=advance(initial(0),0)
 assert.equal(s.offers.length,fields.length)
 s=accept(s,s.offers[0].id,0)
 s=advance(s,60000)
 assert.equal(s.cash,11000)
 assert.equal(s.offers[0].kind,'work')
 assert.equal(advance(s,61000).cash,11000)
})
test('company formation costs cash and unlocks larger rewards',()=>{
 let s=advance({...initial(0),cash:20000},0)
 s=accept(s,s.offers.find(o=>o.kind==='upgrade'&&o.field==='logistics').id,0)
 assert.equal(s.cash,0)
 s=advance(s,600000)
 assert.equal(s.levels.logistics,1)
 assert.equal(s.offers.find(o=>o.field==='logistics').reward,3000)
 assert.equal(s.offers.length,fields.length)
 assert.ok(s.offers.every(o=>o.kind==='work'))
})
test('elapsed time settles accepted work but not unaccepted offers',()=>{
 let s=advance(initial(0),0)
 assert.equal(advance(s,86400000).cash,10000)
 s=accept(s,s.offers[0].id,0)
 assert.equal(advance(s,86400000).cash,11000)
})
