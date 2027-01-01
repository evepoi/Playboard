import test from 'node:test'
import assert from 'node:assert/strict'
import {validSpriteCrop,cropFromPoints,formationExport} from '../src/lib/dts-formation.mjs'
test('sprite crop stays inside original pixel coordinates even when dragged backward',()=>{
 assert.deepEqual(cropFromPoints({x:30,y:20},{x:10,y:5},279,265),{x:10,y:5,w:20,h:15})
 assert.deepEqual(cropFromPoints({x:-10,y:3},{x:300,y:280},279,265),{x:0,y:3,w:279,h:262})
 assert.equal(validSpriteCrop({x:270,y:0,w:10,h:1},279,265),false)
 assert.equal(validSpriteCrop({x:10,y:5,w:20,h:15},279,265),true)
 assert.equal(validSpriteCrop({x:0,y:0,w:0,h:1},279,265),false)
})
test('formation export includes source, order, quantities and sprite rectangles without temporary identifiers',()=>{
 const rows=[{id:22,name:'선두',role:'lead',count:1,sourcePath:'src/locomotive/a.png',crop:{x:1,y:2,w:30,h:10}},{id:23,name:'중간',role:'middle',count:4,sourcePath:'src/locomotive/a.png',crop:{x:1,y:20,w:30,h:10}}]
 const out=formationExport(' 테스트 ', 'DTS-NewGRF/DTS_World','rev',rows)
 assert.equal(out.name,'테스트');assert.deepEqual(out.vehicles.map(r=>r.count),[1,4]);assert.equal(out.vehicles[0].id,undefined);assert.equal(out.vehicles[0].crop.w,30)
})
