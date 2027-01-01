import test from 'node:test'
import assert from 'node:assert/strict'
import {coupledVehicles,extinguishCabLights,lampReferenceFrame} from '../src/lib/rail-coupling.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
const row=(name,role)=>({name,role,count:1,sourcePath:'src/locomotive/AGV/AGV.png',crop:{x:221,y:0,w:32,h:14},direction:7,spriteSet:name,chromaKey:true})
const rows=[row('head','lead'),row('middle','middle'),row('tail','tail')]
test('middle two cabs only go dark; both directions retain the original order',()=>{
 for(const source of [rows,[...rows].reverse()]){
  const result=coupledVehicles(source)
  assert.deepEqual(result.map(v=>v.name),[...source,...source].map(v=>v.name))
  assert.deepEqual(result.map(v=>v.lampOffEnd),[undefined,undefined,'right','left',undefined,undefined])
  assert.equal(source.some(v=>v.lampOffEnd),false)
 }
 const repeated=coupledVehicles([{...rows[0],count:2}])
 assert.deepEqual(repeated.map(v=>[v.count,v.lampOffEnd]),[[1,undefined],[1,'right'],[1,'left'],[1,undefined]])
})
test('flag survives export and server normalization, legacy records stay single',()=>{
 const payload=bidirectionalFormationExport('AGV','DTS-NewGRF/DTS_World','a'.repeat(40),{7:rows,3:[...rows].reverse()},300,true)
 assert.equal(normalizeRailFormation(payload).couplingEnabled,true)
 assert.equal(normalizeRailFormation({...payload,couplingEnabled:false}).couplingEnabled,undefined)
 assert.equal(normalizeRailFormation({...payload,couplingEnabled:'true'}),null)
})
test('original counterpart identifies changed nose lamps without touching paint or outer end',()=>{
 const w=12,h=4,data=new Uint8ClampedArray(w*h*4)
 for(let i=0;i<data.length;i+=4)data.set([80,80,80,255],i)
 const ref=data.slice()
 const lamp=(x,y)=>4*(y*w+x)
 data.set([252,252,192,255],lamp(1,2));ref.set([196,0,0,255],lamp(1,2))
 data.set([232,232,232,255],lamp(2,1));ref.set([232,232,232,255],lamp(2,1))
 data.set([252,252,192,255],lamp(10,1));ref.set([196,0,0,255],lamp(10,1))
 assert.equal(extinguishCabLights(data,w,h,'left',ref),1)
 assert.deepEqual([...data.slice(lamp(1,2),lamp(1,2)+4)],[64,64,64,255])
 assert.deepEqual([...data.slice(lamp(2,1),lamp(2,1)+4)],[232,232,232,255])
 assert.deepEqual([...data.slice(lamp(10,1),lamp(10,1)+4)],[252,252,192,255])
 assert.equal(extinguishCabLights(data,w,h,'right',null),0)
 assert.deepEqual(lampReferenceFrame([{id:'cab_Rev',directions:{7:{x:10}}}],'cab'),{x:10})
})
test('random traffic uses single and double for checked formations and never doubles unchecked ones',()=>{
 let seed=4
 const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 const fleet=[{id:'yes',name:'AGV',speedKmh:300,couplingEnabled:true,forward:rows,reverse:rows},{id:'no',name:'Other',speedKmh:120,forward:rows,reverse:rows}]
 const e=createRandomTraffic(fleet,{width:820,zoom:2,metersPerPixel:.4,random:rng});let single=false,double=false
 for(let i=0;i<20000;i++){e.step(.05);for(const train of e.trains){
  if(train.formationId==='no')assert.equal(train.vehicles.length,3)
  else if(train.coupled){double=true;assert.equal(train.vehicles.length,6);assert.equal(train.vehicles.filter(r=>r.lampOffEnd).length,2)}
  else{single=true;assert.equal(train.vehicles.length,3)}
 }}
 assert.ok(single&&double)
})
test('checked different formations can couple; unchecked partners never join and direction order stays intact',()=>{
 const make=(id,speed,enabled,count)=>({id,name:id,speedKmh:speed,couplingEnabled:enabled,forward:Array.from({length:count},(_,i)=>row(id+'F'+i,'middle')),reverse:Array.from({length:count},(_,i)=>row(id+'R'+i,'middle'))})
 const fleet=[make('A',300,true,3),make('B',160,true,4),make('C',80,false,5)]
 let seed=83;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 const e=createRandomTraffic(fleet,{width:820,zoom:2,metersPerPixel:.4,random:rng})
 let mixedLeft=false,mixedRight=false,same=false,single=false
 for(let i=0;i<24000;i++){e.step(.05);for(const train of e.trains){
  if(!train.coupled){single=true;assert.equal(train.partnerId,null);continue}
  assert.notEqual(train.formationId,'C');assert.notEqual(train.partnerId,'C')
  const a=fleet.find(f=>f.id===train.formationId),b=fleet.find(f=>f.id===train.partnerId)
  const side=train.direction==='left'?'forward':'reverse',left=train.direction==='left'?a:b,right=train.direction==='left'?b:a
  assert.deepEqual(train.vehicles.map(v=>v.name),[...left[side],...right[side]].map(v=>v.name))
  assert.equal(train.vehicles[left[side].length-1].lampOffEnd,'right')
  assert.equal(train.vehicles[left[side].length].lampOffEnd,'left')
  assert.equal(train.vehicles.filter(v=>v.lampOffEnd).length,2)
  assert.equal(train.speedKmh,Math.min(a.speedKmh,b.speedKmh))
  if(a.id===b.id)same=true
  else if(train.direction==='left')mixedLeft=true
  else mixedRight=true
 }}
 assert.ok(single&&same&&mixedLeft&&mixedRight)
 assert.ok(fleet.every(f=>[...f.forward,...f.reverse].every(v=>!v.lampOffEnd)))
})
