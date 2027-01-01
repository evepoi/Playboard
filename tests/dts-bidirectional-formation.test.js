import test from 'node:test'
import assert from 'node:assert/strict'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
test('forward 7 and reverse 3 are independently ordered and exported together',()=>{
 const v=(name,direction)=>({name,role:'lead',count:1,sourcePath:'src/test.png',crop:{x:0,y:0,w:32,h:14},direction})
 const input={7:[v('left-head',7),v('left-tail',7)],3:[v('right-tail',3),v('right-head',3)]}
 const out=bidirectionalFormationExport(' test ','DTS-NewGRF/DTS_World','sha',input)
 assert.equal(out.name,'test');assert.equal(out.order,'left-to-right')
 assert.equal(out.formations.forward.direction,7);assert.equal(out.formations.forward.travel,'left')
 assert.equal(out.formations.reverse.direction,3);assert.equal(out.formations.reverse.travel,'right')
 assert.deepEqual(out.formations.forward.vehicles.map(v=>v.name),['left-head','left-tail'])
 assert.deepEqual(out.formations.reverse.vehicles.map(v=>v.name),['right-tail','right-head'])
})
