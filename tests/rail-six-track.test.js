import test from 'node:test'
import assert from 'node:assert/strict'
import {createRandomTraffic,THROUGH_LANES,trafficGroup} from '../src/lib/rail-random-traffic.mjs'
const v={crop:{w:32},count:2}
const make=(id,trainType,speedKmh)=>({id,name:id,trainType,speedKmh,couplingEnabled:true,forward:[v],reverse:[v]})
const fleet=[make('H','highspeed',300),make('U','ultra',450),make('M','metro',90),make('N','conventional',200),make('F','freight',100),make('legacy','',120)]
const geometry={width:730,zoom:2,metersPerPixel:.4}
const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
test('saved random viewing uses six overlapping tracks in the requested back-to-front order',()=>{
 assert.deepEqual(THROUGH_LANES.map(l=>l.id),['high-right','high-left','metro-right','normal-right','normal-left','metro-left'])
 const e=createRandomTraffic(fleet,{...geometry,layout:'through',random:rng(30)}),seen=new Set()
 let prior=new Map()
 for(let i=0;i<20000;i++){
  e.step(.05)
  const trains=e.trains
  assert.ok(trains.length<=6)
  assert.equal(new Set(trains.map(t=>t.laneId)).size,trains.length)
  for(const t of trains){
   const lane=THROUGH_LANES.find(l=>l.id===t.laneId),formation=fleet.find(f=>f.id===t.formationId),partner=fleet.find(f=>f.id===t.partnerId)
   assert.notEqual(t.formationId,'legacy');assert.notEqual(t.partnerId,'legacy');assert.equal(t.kind,'pass');assert.equal(t.phase,'passing');assert.equal(t.direction,lane.direction);assert.equal(trafficGroup(formation),lane.group)
   if(partner)assert.equal(trafficGroup(partner),lane.group)
   assert.equal(t.speedKmh,partner?Math.min(formation.speedKmh,partner.speedKmh):formation.speedKmh)
   if(prior.has(t.id))assert.ok(Math.abs(Math.abs(t.x-prior.get(t.id))-t.speedKmh/3.6/.4*.05)<1e-6)
   seen.add(t.laneId)
  }
  prior=new Map(trains.map(t=>[t.id,t.x]))
 }
 assert.equal(seen.size,6)
 assert.deepEqual(createRandomTraffic(fleet,{...geometry,layout:'through',snapshot:e.snapshot()}).snapshot(),e.snapshot())
})
test('editor preview keeps only two stopping tracks, center dwell, then departure',()=>{
 const e=createRandomTraffic([fleet[0]],{...geometry,layout:'preview',random:rng(32)})
 const states=new Set(),directions=new Set()
 for(let i=0;i<12000;i++){e.step(.05)
  assert.ok(e.trains.length<=2)
  for(const t of e.trains){assert.equal(t.kind,'stop');directions.add(t.direction);states.add(t.phase);if(t.phase==='dwelling')assert.equal(t.x,(geometry.width-t.width)/2)}
 }
 assert.equal(directions.size,2);assert.ok(states.has('entering')&&states.has('dwelling')&&states.has('departing'))
})

test('unclassified trains cannot use any of six tracks, including when resumed from an outdated snapshot',()=>{
 assert.equal(trafficGroup({trainType:''}),null)
 assert.equal(trafficGroup({trainType:'not-a-class'}),null)
 const unclassified=make('legacy','',320),metro=make('M','metro',80)
 const engine=createRandomTraffic([unclassified,metro],{...geometry,layout:'through',random:rng(49)})
 for(let i=0;i<500;i++)engine.step(.05)
 const state=engine.snapshot()
 const wrong=state.lanes.find(l=>l.group==='normal')
 const correct=state.lanes.find(l=>l.group==='metro'&&l.pass)
 const fake={id:800,formationId:'legacy',trainType:'',partnerId:null,coupled:false,kind:'pass',phase:'passing',direction:wrong.direction,laneId:wrong.id,vehicles:[v],width:64,x:20,speedKmh:320,distance:10,elapsed:0}
 wrong.pass=fake
 const next=createRandomTraffic([unclassified,metro],{...geometry,layout:'through',snapshot:state,random:rng(49)})
 assert.ok(next.trains.every(t=>t.formationId==='M'&&t.laneGroup==='metro'))
 if(correct)assert.ok(next.trains.some(t=>t.id===correct.pass.id))
 next.setFleet([{...metro,trainType:'highspeed'}])
 assert.equal(next.trains.length,0)
})
