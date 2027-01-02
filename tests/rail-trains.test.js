import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeRailTrain,upsertRailTrain,removeRailTrain,readRailTrains,updateRailPreviewSettings,readRailPreviewSettings,railPreviewLegend} from '../src/lib/rail-trains.mjs'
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

test('railway map legend automatically follows enabled train models and preview setting',()=>{
 assert.equal(railPreviewLegend([]).length,7)
 assert.deepEqual(railPreviewLegend([train,{...train,id:'t2',name:'제외 차량',kind:'freight',enabled:false}]).map(t=>[t.modelName,t.id]),[['테스트 이음','high-speed']])
 assert.deepEqual(railPreviewLegend([{...train,name:'새 이름',kind:'express'}]).map(t=>[t.modelName,t.id]),[['새 이름','express']])
 assert.deepEqual(railPreviewLegend([{...train,enabled:false}]),[])
 assert.deepEqual(railPreviewLegend([train],{enabled:false}),[])
})

test('a new four-car subway express survives the same owner-stage normalization as existing trains',()=>{
 const base={railRoutes:[{id:'r',name:'공용',stations:['A','B']}],railTrains:[train],railTimetables:[]}
 const express={id:'express4',name:'지하철 급행 4량',kind:'metro-express',formation:'fixed',cars:4,maxSpeed:110,platform:'high',weight:3,enabled:true}
 const draft=upsertRailTrain(base,express),saved=normalizeRailNetworkDraft(draft)
 assert.ok(saved);assert.deepEqual(saved.railTrains,[train,express])
 assert.equal(readRailTrains(upsertRailTrain(saved,{...express,cars:6})).find(t=>t.id==='express4').cars,6)
})

test('train category templates support a formation type without a car count',()=>{
 for(const formation of ['fixed','locomotive']){
  const t={id:formation,name:formation,kind:'metro-local',formation,maxSpeed:110,platform:'high',weight:3,enabled:true}
  assert.deepEqual(normalizeRailTrain(t),t)
  assert.deepEqual(normalizeRailNetworkDraft({railRoutes:[],railTrains:[t]}).railTrains,[t])
 }
})
