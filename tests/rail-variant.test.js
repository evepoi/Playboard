import test from 'node:test'
import assert from 'node:assert/strict'
import {liveryFitsSides,resolveLiverySides,chooseTrainLivery,liveryKey} from '../src/lib/rail-livery.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation,sameFixedFormationBase} from '../worker/src/rail-formation-stage.mjs'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
const rev='a'.repeat(40),base='src/locomotive/KTX/KTX_Eum/KTX_Eum.png',alt='src/locomotive/KTX/KTX_Eum/KTX_Eum_2nd.png'
const row=(id,path)=>({name:id,spriteSet:id,sourcePath:path,role:'middle',direction:7,count:1,crop:{x:1,y:1,w:32,h:14}})
const f=[row('base_H',base),row('base_T',base)],r=[row('base_H_rev',base),row('base_T_rev',base)],vf=[row('alt_H',alt),row('alt_M',alt),row('alt_T',alt)],vr=[row('alt_H_rev',alt),row('alt_M_rev',alt),row('alt_T_rev',alt)]
const sides=(a,b)=>bidirectionalFormationExport('variant','DTS-NewGRF/DTS_World',rev,{7:a,3:b}).formations
const variant={kind:'manual',id:'manual-abc',variantType:'refit',name:'개조형',revision:rev,speedKmh:280,formations:sides(vf,vr)}
test('refit can have different car counts and actual source sprites, paint variant must retain base car counts',async()=>{
 assert.ok(liveryFitsSides(f,r,variant));assert.equal(liveryFitsSides(f,r,{...variant,variantType:'livery'}),false)
 const payload=bidirectionalFormationExport('KTX','DTS-NewGRF/DTS_World',rev,{7:f,3:r},260,false,{trainType:'highspeed',liveries:[variant]})
 const normalized=normalizeRailFormation(payload)
 assert.equal(normalized.liveries[0].variantType,'refit');assert.equal(normalized.liveries[0].speedKmh,280);assert.deepEqual(normalized.liveries[0].formations.forward.vehicles.map(v=>v.spriteSet),vf.map(v=>v.spriteSet));assert.equal(normalizeRailFormation({...payload,liveries:[{...variant,variantType:'livery'}]}),null)
 const result=await resolveLiverySides(f,r,variant,async row=>row)
 assert.deepEqual(result.forward.map(v=>v.spriteSet),vf.map(v=>v.spriteSet))
 assert.equal(result.reverse[0].spriteSet,'alt_H_rev');assert.equal(result.speedKmh,280);assert.equal(liveryKey(variant),'manual-abc')
})
test('random operation selects a base or manually authored variant with the correct direction, car count and speed',()=>{
 const formation={id:'KTX',name:'KTX',trainType:'highspeed',speedKmh:260,forward:f,reverse:r,liveries:[{name:variant.name,speedKmh:280,forward:vf,reverse:vr}]}
 assert.equal(chooseTrainLivery(formation,'reverse',()=>.99).vehicles.length,3)
 const engine=createRandomTraffic([formation],{width:730,zoom:2,metersPerPixel:.4,layout:'through',random:()=>.99})
 let seen=false
 for(let i=0;i<1000;i++){engine.step(.1);for(const t of engine.trains){seen=true;assert.equal(t.speedKmh,280);assert.equal(t.vehicles.length,3);assert.equal(t.liveryName,'개조형')}}
 assert.ok(seen)
})

test('fixed train name retains base graphics while accepting variants on another original PNG',()=>{
 const make=(a,b,variants=[])=>normalizeRailFormation(bidirectionalFormationExport('KTX','DTS-NewGRF/DTS_World',rev,{7:a,3:b},260,false,{trainType:'highspeed',liveries:variants}))
 const original=make(f,r),withVariant=make(f,r,[variant]),differentBase=make(vf,vr)
 assert.equal(sameFixedFormationBase(original,withVariant),true)
 assert.equal(sameFixedFormationBase(original,differentBase),false)
 assert.equal(sameFixedFormationBase({deleted:true},differentBase),true)
 assert.equal(withVariant.name,'KTX');assert.equal(withVariant.liveries[0].name,'개조형')
})
