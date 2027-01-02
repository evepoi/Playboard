import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,layoutRailNetwork,sectionKey,updateTrackConfig,defaultTrackConfig,normalizeTrackConfig,updateNodeConfig,resizeTrackConfig} from '../src/lib/rail-network.mjs'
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
 assert.deepEqual(normalizeTrackConfig({trackCount:1,groups:[{id:'main',types:['화물열차','fake']}]}).tracks[0],{id:1,direction:'both',speed:null,types:['화물열차']})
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

test('individual track speeds and traffic directions survive saving and reversed section order',()=>{
 const r=[{name:'공용',stations:['A','B']}],id=sectionKey('A','B'),config=defaultTrackConfig(4)
 config.tracks[0].speed=110;config.tracks[1].speed=125;config.tracks[2].speed=220;config.tracks[3].speed=100
 config.tracks[0].direction='both'
 const save=exportBoardSave(updateTrackConfig({timeModel:'server-standard-v1'},id,{...config,endpoints:['A','B']}),Date.now())
 const edge=buildRailNetwork(r,save.railSegmentSettings).sections[0]
 assert.deepEqual(edge.tracks.map(t=>t.speed),[110,125,220,100])
 assert.deepEqual(edge.tracks.map(t=>t.direction),['both','reverse','forward','reverse'])
 const reversed=buildRailNetwork([{name:'공용',stations:['B','A']}],save.railSegmentSettings).sections[0]
 assert.deepEqual(reversed.tracks.map(t=>t.direction),['both','forward','reverse','forward'])
 assert.equal(resizeTrackConfig(config,6).tracks.length,4)
 assert.equal(resizeTrackConfig(config,6).tracks[2].speed,220)
 assert.equal(normalizeTrackConfig({trackCount:3}).tracks[2].direction,'both')
})
test('closed stations and junctions are shared by name and keep their platform configuration',()=>{
 let save=updateNodeConfig({timeModel:'server-standard-v1'},'폐역',{type:'closed',platform:'low',platformCount:0})
 save=updateNodeConfig(save,'분기',{type:'junction',platform:'high',platformCount:2})
 save=updateNodeConfig(save,'A',{type:'station',platform:'mixed',platformCount:4})
 save=exportBoardSave(save,Date.now())
 const net=buildRailNetwork([{name:'구간1',stations:['A','폐역','분기','B']},{name:'구간2',stations:['분기','C']}],{},save.railNodeSettings)
 assert.deepEqual(net.stations.find(n=>n.name==='폐역'),{name:'폐역',routes:['구간1'],type:'closed',platform:'low',platformCount:0})
 assert.deepEqual(net.stations.find(n=>n.name==='분기'),{name:'분기',routes:['구간1','구간2'],type:'junction',platform:'unspecified',platformCount:null})
 assert.equal(net.stations.find(n=>n.name==='A').platform,'mixed')
 assert.equal(net.stations.find(n=>n.name==='A').platformCount,4)
 assert.equal(net.sections.length,4)
})
