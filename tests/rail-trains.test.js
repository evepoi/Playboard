import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeRailTrain,upsertRailTrain,removeRailTrain,readRailTrains,updateRailPreviewSettings,readRailPreviewSettings} from '../src/lib/rail-trains.mjs'
import {normalizeRailNetworkDraft} from '../worker/src/rail-network-stage.mjs'
const train={id:'t1',name:'테스트 이음',kind:'high-speed',cars:6,maxSpeed:260,platform:'high',weight:3,enabled:true}
test('registered trains define the seven-category model without private account fields',()=>{
 const draft=upsertRailTrain({},train)
 assert.deepEqual(readRailTrains(draft),[train])
 assert.throws(()=>upsertRailTrain(draft,{...train,id:'t2'}))
 assert.equal(normalizeRailTrain({...train,maxSpeed:0}),null)
 assert.equal(normalizeRailTrain({...train,kind:'freight'}).platform,'none')
 assert.deepEqual(readRailTrains(removeRailTrain(draft,'t1')),[])
 assert.deepEqual(readRailPreviewSettings(updateRailPreviewSettings(draft,{enabled:false,density:'high'})),{enabled:false,density:'high'})
 const published=normalizeRailNetworkDraft({railRoutes:[],railTrains:[{...train,user_id:'private'}],railPreviewSettings:{enabled:true,density:'low'},user_id:'private'})
 assert.deepEqual(published.railTrains,[train]);assert.deepEqual(published.railPreviewSettings,{enabled:true,density:'low'});assert.equal(published.user_id,undefined)
})
