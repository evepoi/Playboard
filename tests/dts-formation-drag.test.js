import test from 'node:test'
import assert from 'node:assert/strict'
import {reorderFormation,spriteRole} from '../src/lib/dts-formation.mjs'
test('drop before and at end preserves order and existing rows',()=>{
 const a=[{id:1},{id:2},{id:3}]
 assert.deepEqual(reorderFormation(a,0,3).map(x=>x.id),[2,3,1])
 assert.deepEqual(reorderFormation(a,2,0).map(x=>x.id),[3,1,2])
 assert.deepEqual(a.map(x=>x.id),[1,2,3])
 assert.equal(reorderFormation(a,-1,1),a)
})
test('explicit PNML cab and wagon identifiers assign intuitive roles',()=>{
 assert.equal(spriteRole('set_KTX_Eum_engineH'),'lead')
 assert.equal(spriteRole('set_KTX_Eum_engineT'),'tail')
 assert.equal(spriteRole('set_KTX_Eum_panto_wagon_M1'),'middle')
})
