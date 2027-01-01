import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeRailFormation,isVerifiedRailOwner} from './rail-formation-stage.mjs'
const row={name:'차량',role:'lead',count:1,sourcePath:'src/locomotive/KTX/KTX_Eum/KTX_Eum.png',crop:{x:221,y:0,w:32,h:14},direction:7,spriteSet:'set_KTX_Eum_engineH',chromaKey:true}
const fixture=()=>({name:'편성 1',source:{repository:'DTS-NewGRF/DTS_World',revision:'a'.repeat(40)},order:'left-to-right',formations:{forward:{direction:7,travel:'left',vehicles:[{...row}]},reverse:{direction:7,travel:'right',vehicles:[{...row}]}}})
test('owner must be a verified exact email, fail closed when not configured',()=>{
 assert.equal(isVerifiedRailOwner('OWNER@example.test',true,'owner@example.test'),true)
 assert.equal(isVerifiedRailOwner('owner@example.test',false,'owner@example.test'),false)
 assert.equal(isVerifiedRailOwner('other@example.test',true,'owner@example.test'),false)
 assert.equal(isVerifiedRailOwner('owner@example.test',true,''),false)
})
test('sanitize public formation data and require both manually arranged direction 7 sets',()=>{
 const f=fixture();f.email='private@example.test';f.formations.forward.vehicles[0].private='not exported'
 const safe=normalizeRailFormation(f)
 assert.equal(safe.formations.reverse.direction,7);assert.equal(safe.email,undefined);assert.equal(safe.formations.forward.vehicles[0].private,undefined)
 f.formations.reverse.vehicles[0].direction=3;assert.equal(normalizeRailFormation(f),null)
})
test('reject paths outside DTS sprites and invalid dimensions',()=>{
 const f=fixture();f.formations.forward.vehicles[0].sourcePath='src/locomotive/../private.png';assert.equal(normalizeRailFormation(f),null)
 const g=fixture();g.formations.reverse.vehicles[0].crop={x:8191,y:0,w:32,h:14};assert.equal(normalizeRailFormation(g),null)
})
