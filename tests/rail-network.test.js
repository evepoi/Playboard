import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,layoutRailNetwork,sectionKey,updateTrackConfig,defaultTrackConfig,normalizeTrackConfig} from '../src/lib/rail-network.mjs'
import {exportBoardSave} from '../src/lib/board-save.mjs'
const routes=[{id:'a',name:'경부선',stations:['서울','용산','구로','수원']},{id:'b',name:'경인선',stations:['용산','서울','구로','인천']},{id:'c',name:'지선',stations:['구로','용산','서울','인천']}]
test('shared station and reverse segment are deduplicated, unrelated edges remain distinct',()=>{
 const net=buildRailNetwork(routes)
 assert.equal(net.stations.length,5)
 assert.deepEqual(net.sections.find(s=>s.id===sectionKey('서울','용산')).routes,['경부선','경인선','지선'])
 assert.equal(net.sections.filter(s=>s.id===sectionKey('서울','용산')).length,1)
 assert.deepEqual(net.stations.find(s=>s.name==='구로').routes,['경부선','경인선','지선'])
 const layout=layoutRailNetwork(routes,net)
 assert.equal(layout.positions.size,5)
 assert.equal(new Set([...layout.positions.values()].map(p=>JSON.stringify(p))).size,5)
})
test('shared track setup survives save roundtrip and applies to both routes',()=>{
 const shared=sectionKey('용산','서울')
 let save=updateTrackConfig({timeModel:'server-standard-v1',custom:1},shared,defaultTrackConfig(4))
 save=exportBoardSave(save,Date.now())
 const net=buildRailNetwork(routes,save.railSegmentSettings)
 const edge=net.sections.find(s=>s.id===shared)
 assert.equal(edge.trackCount,4)
 assert.deepEqual(edge.groups[0],{id:'outer',types:['전철']})
 assert.ok(edge.groups[1].types.includes('고속열차'))
 assert.equal(net.sections.find(s=>s.id===sectionKey('구로','수원')).trackCount,2)
 assert.equal(save.custom,1)
 assert.deepEqual(normalizeTrackConfig({trackCount:1,groups:[{id:'main',types:['화물열차','fake']}]}),{trackCount:1,groups:[{id:'main',types:['화물열차']}]})
})
test('branch from shared trunk uses distinct row, and disconnected route remains in same plane',()=>{
 const paths=[{name:'A',stations:['서울','구로','수원']},{name:'B',stations:['서울','구로','인천']},{name:'C',stations:['부산','동래']}]
 const net=buildRailNetwork(paths),layout=layoutRailNetwork(paths,net)
 assert.equal(net.stations.length,6)
 assert.equal(net.sections.length,4)
 assert.equal(layout.positions.get('수원').y,layout.positions.get('구로').y)
 assert.notEqual(layout.positions.get('인천').y,layout.positions.get('수원').y)
 assert.ok(layout.positions.get('부산').y>layout.positions.get('인천').y)
})
