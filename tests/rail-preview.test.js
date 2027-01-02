import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,defaultTrackConfig,sectionKey} from '../src/lib/rail-network.mjs'
import {createRailPreview,advanceRailPreview,railPreviewBlockKey,PREVIEW_TRAIN_KINDS,previewTrainKind} from '../src/lib/rail-preview.mjs'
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
 const preview=createRailPreview(routes,buildRailNetwork(routes));assert.equal(preview.trains.length,8)
 let simultaneous=false,reversals=0
 simulate(preview,90,p=>{if(p.trains.filter(t=>t.leg?.sectionId===sectionKey('A','B')).length===2)simultaneous=true;if(p.trains[0].direction==='reverse')reversals++})
 assert.ok(simultaneous);assert.ok(reversals>0)
})
test('depot and standalone holding tracks do not get passenger preview movements',()=>{
 const routes=[{name:'본선',stations:['A','B','D']}],nodes={D:{type:'depot'}}
 const p=createRailPreview(routes,buildRailNetwork(routes,{},nodes))
 assert.ok(p.trains.every(t=>Object.values(t.paths).flat().every(l=>l.to!=='D'&&l.from!=='D')))
})


test('seven preview designs appear only on tracks accepting their category and longer double lines carry more trains',()=>{
 const routes=[{name:'복복선',stations:['A','B','C','D','E','F']}]
 const settings=Object.fromEntries(routes[0].stations.slice(1).map((name,i)=>[sectionKey(routes[0].stations[i],name),defaultTrackConfig(4)]))
 const network=buildRailNetwork(routes,settings),preview=createRailPreview(routes,network),seen=new Set()
 assert.ok(preview.trains.length>2)
 simulate(preview,220,p=>{for(const t of p.trains){seen.add(t.kind);if(t.leg){const section=network.sections.find(s=>s.id===t.leg.sectionId),track=section.tracks.find(k=>k.id===t.leg.trackId);assert.ok(track.types.includes(previewTrainKind(t.kind).trackType))}}})
 assert.deepEqual([...seen].sort(),PREVIEW_TRAIN_KINDS.map(k=>k.id).sort())
})
test('metro-only infrastructure never previews other categories',()=>{
 const routes=[{name:'전철선',stations:['A','B','C']}],config=defaultTrackConfig(2)
 for(const t of config.tracks)t.types=['전철']
 const network=buildRailNetwork(routes,{[sectionKey('A','B')]:config,[sectionKey('B','C')]:config})
 const preview=createRailPreview(routes,network),seen=new Set()
 simulate(preview,40,p=>{for(const t of p.trains)seen.add(t.kind)})
 assert.deepEqual([...seen].sort(),['metro-express','metro-local'])
})
