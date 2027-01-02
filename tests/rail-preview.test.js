import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,defaultTrackConfig,sectionKey} from '../src/lib/rail-network.mjs'
import {createRailPreview,advanceRailPreview,railPreviewBlockKey} from '../src/lib/rail-preview.mjs'
function simulate(preview,seconds,observe){for(let i=0;i<seconds*10;i++){advanceRailPreview(preview,.1);const occupied=preview.trains.filter(t=>t.leg).map(t=>railPreviewBlockKey(t.leg.sectionId,t.leg.trackId));assert.equal(occupied.length,new Set(occupied).size);for(const t of preview.trains.filter(t=>t.leg))assert.equal(preview.blocks.get(railPreviewBlockKey(t.leg.sectionId,t.leg.trackId)),t.id);observe?.(preview)}}
test('single track without a passing loop shuttles one train and reserves a whole stretch',()=>{
 const routes=[{name:'A선',stations:['A','B','C']}],settings={[sectionKey('A','B')]:defaultTrackConfig(1),[sectionKey('B','C')]:defaultTrackConfig(1)}
 const preview=createRailPreview(routes,buildRailNetwork(routes,settings))
 assert.equal(preview.trains.length,1)
 let both=false,reserved=false
 simulate(preview,90,p=>{if(p.trains[0].direction==='reverse')both=true;if(p.blocks.size===2)reserved=true})
 assert.ok(both);assert.ok(reserved)
})
test('single track trains wait and meet at a configured passing loop, then reverse at termini',()=>{
 const routes=[{name:'A선',stations:['A','B','C','D']}],settings=Object.fromEntries([['A','B'],['B','C'],['C','D']].map(([a,b])=>[sectionKey(a,b),defaultTrackConfig(1)]))
 const nodes={B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main'},{id:2,role:'loop'}]}}}
 const preview=createRailPreview(routes,buildRailNetwork(routes,settings,nodes))
 assert.equal(preview.trains.length,2)
 let waited=false,reversed=false,bothMet=false
 simulate(preview,120,p=>{if(p.trains.some(t=>t.station==='B'&&!t.leg&&t.wait==='대피선 교행 대기'))waited=true;if(p.trains[0].direction==='reverse')reversed=true;if(p.trains.every(t=>t.meetRound>=2))bothMet=true})
 assert.ok(waited);assert.ok(reversed);assert.ok(bothMet)
})
test('double tracks use separate direction blocks and shared route blocks never overlap',()=>{
 const routes=[{name:'A선',stations:['A','B','C']},{name:'B선',stations:['A','B','D']}]
 const preview=createRailPreview(routes,buildRailNetwork(routes));assert.equal(preview.trains.length,4)
 let simultaneous=false,reversals=0
 simulate(preview,90,p=>{if(p.trains.filter(t=>t.leg?.sectionId===sectionKey('A','B')).length===2)simultaneous=true;if(p.trains[0].direction==='reverse')reversals++})
 assert.ok(simultaneous);assert.ok(reversals>0)
})
test('depot and standalone holding tracks do not get passenger preview movements',()=>{
 const routes=[{name:'본선',stations:['A','B','D']}],nodes={D:{type:'depot'}}
 const p=createRailPreview(routes,buildRailNetwork(routes,{},nodes))
 assert.ok(p.trains.every(t=>Object.values(t.paths).flat().every(l=>l.to!=='D'&&l.from!=='D')))
})

