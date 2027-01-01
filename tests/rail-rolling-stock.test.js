import test from 'node:test'
import assert from 'node:assert/strict'
import {STOCK_TYPES,isRollingStockType,trainTypeLabel} from '../src/lib/rail-livery.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
import {createRandomTraffic,trafficGroup} from '../src/lib/rail-random-traffic.mjs'
const crop={x:1,y:2,w:32,h:14},revision='a'.repeat(40)
const source='src/locomotive/DEL7000/DEL7000.png',car={name:'Cab',role:'engine',spriteSet:'set_Cab',direction:7,sourcePath:source,crop,count:1}
test('each rolling stock category is a valid independently saved record, but not a train service',()=>{
 assert.deepEqual(STOCK_TYPES.map(t=>t.label),['기관차','객차','화차'])
 for(const {id,label} of STOCK_TYPES){
  assert.equal(trainTypeLabel(id),label);assert.ok(isRollingStockType(id))
  const payload=bidirectionalFormationExport(label,'DTS-NewGRF/DTS_World',revision,{7:[car],3:[car]},100,false,{trainType:id})
  assert.equal(normalizeRailFormation(payload).trainType,id)
  assert.equal(normalizeRailFormation({...payload,couplingEnabled:true}),null)
  assert.equal(trafficGroup(payload),null)
 }
})
test('stock-only vehicles never spawn in six-track public viewing while complete trains still can',()=>{
 const records=STOCK_TYPES.map(type=>({id:type.id,name:type.label,trainType:type.id,speedKmh:100,forward:[car],reverse:[car],couplingEnabled:false}))
 const e=createRandomTraffic([...records,{id:'assembled',name:'Passenger',trainType:'conventional',speedKmh:150,forward:[car],reverse:[car]}],{width:700,zoom:2,metersPerPixel:.4,random:()=>.8,layout:'through'})
 let seen=false
 for(let i=0;i<1000;i++){e.step(.1);for(const t of e.trains){assert.equal(t.formationId,'assembled');seen=true}}
 assert.ok(seen)
})
