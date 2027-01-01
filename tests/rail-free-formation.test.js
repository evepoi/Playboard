import test from 'node:test'
import assert from 'node:assert/strict'
import {formationDraftKey,formationsForMode,formationsForFile} from '../src/lib/dts-file-formations.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
const engine='src/locomotive/DEL7000/DEL7000.png',coach='src/wagon/Passenger/PEX/PEX_N_wagon.png',goods='src/wagon/Flat_car/Flat_1F_Car/Flat_1F.png'
const make=(name,sourcePath,role)=>({name,sourcePath,role,count:1,direction:7,spriteSet:name,crop:{x:1,y:2,w:32,h:14}})
const forward=[make('Engine',''+engine,'engine'),make('Coach',coach,'wagon'),make('Freight',goods,'wagon')],reverse=[...forward].reverse()
const create=(mode)=>bidirectionalFormationExport('train','DTS-NewGRF/DTS_World','a'.repeat(40),{7:forward,3:reverse},100,false,{formationMode:mode,trainType:'conventional'})
test('switching graph files does not change the free composition draft key',()=>{
 assert.equal(formationDraftKey('free',engine),formationDraftKey('free',coach))
 assert.notEqual(formationDraftKey('fixed',engine),formationDraftKey('fixed',coach))
 assert.notEqual(formationDraftKey('free',engine),formationDraftKey('fixed',engine))
})
test('independent drafts and saved lists do not confuse fixed and free formations',()=>{
 const fixed={formationId:'fixed',formation:create('fixed'),savedAt:1},free={formationId:'free',formation:create('free'),savedAt:2},list=[fixed,free]
 assert.deepEqual(formationsForMode(list,'free',coach),[free])
 assert.deepEqual(formationsForMode(list,'fixed',engine),[fixed])
 assert.deepEqual(formationsForFile(list,engine),[fixed])
})
test('free composition saves multiple original graphics in both authored orders',()=>{
 const normalized=normalizeRailFormation(create('free'))
 assert.equal(normalized.formationMode,'free')
 assert.deepEqual(normalized.formations.forward.vehicles.map(v=>v.sourcePath),[engine,coach,goods])
 assert.deepEqual(normalized.formations.reverse.vehicles.map(v=>v.sourcePath),[goods,coach,engine])
 assert.equal(normalized.speedKmh,100)
 assert.equal(normalizeRailFormation(create('fixed')).formationMode,undefined)
 assert.equal(normalizeRailFormation({...create('free'),formationMode:'invalid'}),null)
})
