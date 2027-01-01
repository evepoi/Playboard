import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseFleetTrip,mergeFleetRecords,sidingRunTiming,passTravelSeconds} from '../src/lib/rail-run-preview.mjs'
const fleet=[{id:'a',name:'A',forward:[1],reverse:[2],speedKmh:300},{id:'b',name:'B',forward:[1],reverse:[2],speedKmh:150},{id:'c',name:'C',forward:[1],reverse:[2],speedKmh:80}]
test('random saved fleet uses different trains where possible, and both directions work',()=>{
 for(const direction of ['left','right']){const t=chooseFleetTrip(fleet,direction,()=>0);assert.deepEqual([t.main.id,t.forward.id,t.reverse.id],['a','b','c'])}
 const t=chooseFleetTrip([fleet[0]],'right',()=>0);assert.deepEqual([t.main.id,t.forward.id,t.reverse.id],['a','a','a'])
})
test('each randomly selected through train uses its own maximum speed',()=>{
 const t=sidingRunTiming(300,700,100,100,100,.4,150,300)
 assert.equal(t.forwardDuration,passTravelSeconds(150,700,100))
 assert.equal(t.reverseDuration,passTravelSeconds(300,700,100))
 assert.ok(t.forwardDelay+t.forwardDuration<=t.dwellEnd)
})
test('staged revisions override published records only when newer',()=>{
 const old={id:'a',name:'old',savedAt:2,source:{},formations:{}}
 const stage={formationId:'a',savedAt:3,formation:{name:'new',source:{},formations:{}}}
 assert.equal(mergeFleetRecords([old],[stage])[0].formation.name,'new')
 assert.equal(mergeFleetRecords([old],[{...stage,savedAt:1}])[0].formation.name,'old')
})
