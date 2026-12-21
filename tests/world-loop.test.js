import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initial,advance,accept,fields,moveTo,places,industryLevelsFor,facilitiesFor} from '../src/world/loop.js'
test('region filters repeat work and settlement occurs once',()=>{
 let s=advance(initial(0),0)
 assert.ok(s.offers.length>0)
 assert.ok(s.offers.filter(o=>o.kind==='work').length<fields.length)
 const offer=s.offers.find(o=>o.kind==='work')
 s=accept(s,offer.id,0)
 assert.ok(s.active.worker.name)
 const {duration,reward,variable}=s.active
 assert.ok(variable)
 s=advance(s,duration*1000)
 assert.equal(s.cash,10000+reward)
 assert.equal(advance(s,(duration+1)*1000).cash,10000+reward)
})
test('company formation remains available in matching region',()=>{
 let s=advance({...initial(0),cash:20000},0)
 const upgrade=s.offers.find(o=>o.kind==='upgrade')
 assert.ok(upgrade)
 s=accept(s,upgrade.id,0)
 assert.equal(s.cash,0)
 s=advance(s,s.active.duration*1000)
 assert.equal(s.levels[upgrade.field],1)
})
test('travel follows neighboring cities and takes real time',()=>{
 let s=advance(initial(0),0)
 s=moveTo(s,'suwon',0)
 assert.equal(s.region,'seoul')
 assert.equal(s.travel.destination,'suwon')
 s=advance(s,75*60000)
 assert.equal(s.region,'suwon')
 assert.equal(s.travel,null)
 assert.ok(s.offers.filter(o=>o.kind==='work').every(o=>['manufacturing','technology','food','retail'].includes(o.field)))
})
test('unaccepted offers do not pay rewards',()=>{
 let s=advance(initial(0),0)
 assert.equal(advance(s,86400000).cash,10000)
})

test('city levels and facilities are separate',()=>{
 assert.equal(places.length,85)
 assert.equal(industryLevelsFor('suwon').logistics,0)
 assert.equal(facilitiesFor('suwon').length,0)
 assert.equal(facilitiesFor('incheon').length,1)
 assert.equal(industryLevelsFor('suwon',{suwon:{logistics:2}}).logistics,2)
})

test('variable outcome persists between ticks',()=>{let s=advance(initial(0),0);const offer=s.offers.find(o=>o.kind==='work');s=accept(s,offer.id,0);const active=JSON.stringify(s.active);s=advance(s,1000);assert.equal(JSON.stringify(s.active),active);assert.equal(s.active.end,s.active.duration)})
