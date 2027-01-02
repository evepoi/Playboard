import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeNodeConfig,railTransferGroups,railStationDirectionLabel,STATION_DIRECTIONS,buildRailNetwork,layoutRailNetwork,sectionKey,updateTrackConfig,defaultTrackConfig,normalizeTrackConfig,updateNodeConfig,resizeTrackConfig,nodePlatformRows,sidingAccessRows,normalizeStationLayout,stationTrackPlatforms,stationApproaches,turnbackLayoutForSection,resolveTurnbackApproach,defaultApproachTracks} from '../src/lib/rail-network.mjs'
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

test('depot is an infrastructure node without platforms; station track height remains tied to travel direction',()=>{
 const r=[{name:'본선',stations:['A','역','B']},{name:'차고지선',stations:['역','차고지']}]
 const key=sectionKey('A','역'),config=defaultTrackConfig(4)
 config.tracks[0].direction='both'
 let save=updateTrackConfig({timeModel:'server-standard-v1'},key,{...config,endpoints:['A','역']})
 save=updateNodeConfig(save,'역',{type:'station',platform:'mixed',platformCount:4,platformTracks:[
  {sectionId:key,trackId:1,direction:'toward',left:'high',right:'low'},
  {sectionId:key,trackId:1,direction:'away',left:'low',right:'high'},
  {sectionId:key,trackId:2,direction:'away',left:'none',right:'none'},
  {sectionId:key,trackId:9,direction:'away',left:'high'}
 ]})
 save=updateNodeConfig(save,'차고지',{type:'depot',platform:'high',platformCount:4})
 save=exportBoardSave(save,Date.now())
 const net=buildRailNetwork(r,save.railSegmentSettings,save.railNodeSettings)
 const depot=net.stations.find(n=>n.name==='차고지')
 assert.equal(depot.type,'depot');assert.equal(depot.platformCount,null);assert.equal(depot.platform,'unspecified')
 const station=net.stations.find(n=>n.name==='역')
 assert.equal(station.platformTracks.length,3)
 const rows=nodePlatformRows(net,'역',station.platformTracks).filter(p=>p.sectionId===key)
 assert.deepEqual(rows.filter(p=>p.trackId===1).map(p=>[p.label,p.left,p.right]),[['A → 역','high','low'],['역 → A','low','high']])
 assert.equal(rows.find(p=>p.trackId===2).left,'none')
 const reverse=buildRailNetwork([{name:'본선',stations:['B','역','A']},r[1]],save.railSegmentSettings,save.railNodeSettings)
 assert.deepEqual(nodePlatformRows(reverse,'역',station.platformTracks).filter(p=>p.sectionId===key),rows)
})

test('holding and turnback sidings are separate ordered nodes with independent capacity and direction settings',()=>{
 const routes=[{name:'본선',stations:['A','종착','회차유치선']},{name:'유치 지선',stations:['종착','유치선']}]
 const key=sectionKey('종착','회차유치선')
 const tracks=defaultTrackConfig(2)
 let save=updateTrackConfig({timeModel:'server-standard-v1'},key,{...tracks,endpoints:['종착','회차유치선']})
 save=updateNodeConfig(save,'회차유치선',{type:'turnback',sidingCount:6,sidingConnections:[
  {sectionId:key,trackId:1,direction:'toward'},
  {sectionId:key,trackId:2,direction:'away'},
  {sectionId:key,trackId:2,direction:'away'},
 ]})
 save=updateNodeConfig(save,'유치선',{type:'siding',sidingCount:3,platform:'high',platformCount:4})
 save=exportBoardSave(save,Date.now())
 const net=buildRailNetwork(routes,save.railSegmentSettings,save.railNodeSettings)
 const node=net.stations.find(n=>n.name==='회차유치선')
 assert.equal(node.type,'turnback');assert.equal(node.sidingCount,6)
 assert.equal(node.sidingConnections.length,2)
 assert.equal(net.sections.find(s=>s.id===key).trackCount,2)
 assert.deepEqual(sidingAccessRows(net,node.name,node.sidingConnections).filter(r=>r.enabled).map(r=>r.label),['종착 → 회차유치선','회차유치선 → 종착'])
 const other=net.stations.find(n=>n.name==='유치선')
 assert.equal(other.type,'siding');assert.equal(other.sidingCount,3);assert.equal(other.platformCount,null)
 const reverse=buildRailNetwork([{name:'본선',stations:['회차유치선','종착','A']},routes[1]],save.railSegmentSettings,save.railNodeSettings)
 assert.deepEqual(sidingAccessRows(reverse,node.name,node.sidingConnections),sidingAccessRows(net,node.name,node.sidingConnections))
})

test('station interior track arrangement is independent of mainline and turnback approaches are directional',()=>{
 const routes=[{name:'본선',stations:['A','역','B']}],a=sectionKey('A','역'),b=sectionKey('역','B')
 const layout=normalizeStationLayout({trackCount:6,tracks:[
  {id:1,role:'loop',direction:'up',left:'high',right:'none'},
  {id:2,role:'main',direction:'both',left:'low',right:'high'},
  {id:3,role:'passing',direction:'down',left:'none',right:'none'},
  {id:6,role:'secondary',direction:'down',left:'high',right:'low'},
 ],turnbacks:{up:{count:1,approach:a,trackIds:[1,2]},down:{count:2,approach:b,trackIds:[2,6]}}})
 const save=exportBoardSave(updateNodeConfig({timeModel:'server-standard-v1'},'역',{type:'station',platform:'mixed',platformCount:4,stationLayout:layout}),Date.now())
 const network=buildRailNetwork(routes,{},save.railNodeSettings),station=network.stations.find(n=>n.name==='역')
 assert.equal(station.stationLayout.trackCount,6)
 assert.deepEqual(network.sections.map(s=>s.trackCount),[2,2])
 assert.deepEqual(station.stationLayout.tracks.map(t=>t.id),[1,2,3,4,5,6])
 assert.deepEqual(station.stationLayout.turnbacks,{up:{count:1,approach:a,trackIds:[1,2]},down:{count:2,approach:b,trackIds:[2,6]}})
 assert.deepEqual(stationTrackPlatforms(station.stationLayout.tracks[1],'down'),{left:'high',right:'low'})
 assert.deepEqual(stationApproaches(network,'역'),[{id:a,name:'A'},{id:b,name:'B'}])
 assert.deepEqual(normalizeStationLayout({...layout,trackCount:3}).turnbacks.down.trackIds,[2])
 assert.equal(normalizeStationLayout({...layout,turnbacks:{up:{count:0,approach:a,trackIds:[1]}}}).turnbacks.up.approach,'')
 assert.equal(normalizeStationLayout({trackCount:999}).trackCount,64)
})

test('reducing a multi-track section to one track defaults to two-way traffic without altering explicit single-track settings',()=>{assert.equal(resizeTrackConfig(defaultTrackConfig(2),1).tracks[0].direction,'both');const single=defaultTrackConfig(1);single.tracks[0].direction='forward';assert.equal(resizeTrackConfig(single,1).tracks[0].direction,'forward')})

test('passing signal location has its own track plan but no passenger platform or turnback facilities',()=>{const save=updateNodeConfig({},'대피',{type:'passing',platform:'high',platformCount:2,stationLayout:{trackCount:2,tracks:[{id:2,role:'loop',left:'high'}],turnbacks:{up:{count:1}}}});const n=buildRailNetwork([{name:'단선',stations:['A','대피','B']}],{},save.railNodeSettings).stations[1];assert.equal(n.type,'passing');assert.equal(n.platformCount,null);assert.equal(n.stationLayout.tracks[1].role,'loop');assert.equal(n.stationLayout.tracks[1].left,'none');assert.equal(n.stationLayout.turnbacks.up.count,0)})

test('turnback yard track arrangement retains count and terminal/continuation without platforms',()=>{
 const route=[{name:'본선',stations:['A','회차','B']}],a=sectionKey('A','회차')
 const data=updateNodeConfig({},'회차',{type:'turnback',platform:'high',platformCount:3,stationLayout:{trackCount:3,tracks:[{id:1,role:'main',left:'high'},{id:2,role:'turnback',end:'terminal',approach:a,left:'low'},{id:3,role:'turnback',end:'through'}]}})
 const n=buildRailNetwork(route,{},data.railNodeSettings).stations[1]
 assert.equal(n.stationLayout.trackCount,3);assert.equal(n.sidingCount,3);assert.equal(n.platformCount,null)
 assert.deepEqual(n.stationLayout.tracks.map(t=>[t.role,t.end,t.approach,t.left,t.right]),[['main','through','','none','none'],['turnback','terminal',a,'none','none'],['turnback','through','','none','none']])
 const station=normalizeStationLayout({trackCount:3,tracks:[{id:1,role:'main',left:'high'},{id:2,role:'passing',hasPlatform:false,left:'high'},{id:3,role:'passing',hasPlatform:true}]})
 assert.equal(station.tracks[0].left,'high');assert.equal(station.tracks[1].left,'none');assert.equal(station.tracks[2].hasPlatform,true)
})

test('approach turnout slots can insert turnback tracks between main tracks and preserve terminal or through ends',()=>{
 const routes=[{name:'본선',stations:['A','B','C']}],id=sectionKey('A','B')
 const nodes={B:{type:'station',stationLayout:{trackCount:2,turnbacks:{up:{count:1,approach:id,trackIds:[1]}}}}}
 const baseline=buildRailNetwork(routes,{},nodes),edge=baseline.sections[0],b=baseline.stations[1]
 const initial=turnbackLayoutForSection(edge,b);assert.equal(initial.tracks.length,3)
 const section={...defaultTrackConfig(2),turnbackLayouts:[{name:'B',tracks:[{role:'main',id:1},{role:'turnback',direction:'up',id:1,end:'through'},{role:'turnback',direction:'up',id:2,end:'terminal'},{role:'main',id:2}]}]}
 const n=buildRailNetwork(routes,{[id]:section},nodes),layout=n.stations[1].stationLayout.turnbacks.up
 assert.equal(n.sections[0].trackCount,2);assert.equal(layout.count,2)
 assert.deepEqual(layout.positions.map(t=>[t.position,t.end]),[['between:1','through'],['between:1','terminal']])
})

test('station platform order is stored independently from per-track platform sides',()=>{
 const routes=[{name:'혼용역',stations:['A','B']}],layout={trackCount:2,platformSequence:'low-high',tracks:[{id:1,role:'main',left:'high'},{id:2,role:'secondary',right:'low'}]}
 const save=updateNodeConfig({},'B',{type:'station',stationLayout:layout}),n=buildRailNetwork(routes,{},save.railNodeSettings).stations[1]
 assert.equal(n.stationLayout.platformSequence,'low-high');assert.equal(n.stationLayout.tracks[0].left,'high');assert.equal(n.stationLayout.tracks[1].right,'low');assert.equal(normalizeStationLayout({...layout,platformSequence:'invalid'}).platformSequence,undefined)
})

test('directional turnback approaches default to the correct neighbor and retain inline lanes',()=>{
 const routes=[{name:'본선',stations:['A','B','C']}],network=buildRailNetwork(routes)
 assert.equal(resolveTurnbackApproach(network,'B','up'),sectionKey('A','B'))
 assert.equal(resolveTurnbackApproach(network,'B','down'),sectionKey('B','C'))
 assert.equal(resolveTurnbackApproach(network,'A','up'),'@terminal:up')
 const slots=defaultApproachTracks(2,1);assert.deepEqual(slots.map(t=>t.role),['main','turnback','main'])
 const settings={B:{type:'station',stationLayout:{trackCount:2,turnbacks:{up:{count:1,approach:sectionKey('B','C'),approachTracks:[{role:'main'},{role:'turnback',end:'through'},{role:'main'}]},down:{count:1,approachTracks:slots}}}},C:{type:'station',stationLayout:{trackCount:2,turnbacks:{down:{count:1,approachTracks:[{role:'turnback',end:'terminal'}]}}}}}
 const n=buildRailNetwork(routes,{},settings),b=n.stations[1].stationLayout.turnbacks,c=n.stations[2].stationLayout.turnbacks.down
 assert.equal(b.up.approach,sectionKey('A','B'));assert.equal(b.down.approach,sectionKey('B','C'));assert.equal(b.up.positions[0].position,'between:1');assert.equal(b.up.positions[0].end,'through')
 assert.equal(c.approach,'@terminal:down');assert.equal(c.mainCount,0);assert.equal(c.positions[0].end,'terminal')
})

test('turnback connection configuration survives normalization and route resolution',()=>{
 const routes=[{name:'본선',stations:['A','B']}],id=sectionKey('A','B'),layout={trackCount:2,turnbacks:{up:{count:1,connection:'crossover',trackIds:[1,2],approachTracks:[{role:'main'},{role:'turnback',end:'terminal'},{role:'main'}]}}}
 const save=updateNodeConfig({},'B',{type:'station',stationLayout:layout}),b=buildRailNetwork(routes,{},save.railNodeSettings).stations[1]
 assert.equal(b.stationLayout.turnbacks.up.connection,'crossover');assert.equal(b.stationLayout.turnbacks.up.approach,id)
})

test('station direction choices display unspecified separately from the single down direction',()=>{
 const net=buildRailNetwork([{id:'r',name:'경의선',stations:['파주','월롱','금촌']}])
 const labels=Object.keys(STATION_DIRECTIONS).map(direction=>railStationDirectionLabel(net,'월롱',direction))
 assert.deepEqual(labels,['미설정','↑ 파주 방면','↓ 금촌 방면','양방향'])
 assert.equal(new Set(labels).size,labels.length)
})

test('transfer grouping puts independent railways next to each other without connecting their tracks',()=>{
 const routes=[{name:'경의선',stations:['곡산','대곡','능곡']},{name:'교외선',stations:['대곡(교외선)','대정','원릉']},{name:'GTX-A',stations:['운정중앙','대곡(GTX-A)','연신내']},{name:'3호선',stations:['백석','대곡(3호선)','화정']},{name:'기타',stations:['X','Y']}]
 const names=['대곡','대곡(교외선)','대곡(GTX-A)','대곡(3호선)'],settings=Object.fromEntries(names.map(name=>[name,{transferGroup:' 대곡 '}]))
 const before=buildRailNetwork(routes),net=buildRailNetwork(routes,{},settings),layout=layoutRailNetwork(routes,net)
 assert.deepEqual(net.sections,before.sections)
 assert.deepEqual(railTransferGroups(net).get('대곡'),names)
 const points=names.map(name=>layout.positions.get(name))
 assert.equal(new Set(points.map(p=>p.x)).size,1)
 assert.deepEqual(points.map(p=>p.y).sort((a,b)=>a-b),[0,1,2,3])
 assert.equal(new Set([...layout.positions.values()].map(p=>JSON.stringify(p))).size,net.stations.length)
 assert.equal(layout.transferLinks.length,3)
 assert.ok(layout.transferLinks.every(l=>l.group==='대곡'&&names.includes(l.from)&&names.includes(l.to)))
 assert.ok(layout.positions.get('X').y>Math.max(...points.map(p=>p.y)))
 assert.equal(net.stations.find(n=>n.name==='대곡').transfer,true)
 assert.equal(net.stations.find(n=>n.name==='곡산').transferGroup,undefined)
})
test('transfer-only editing preserves omitted and existing physical station settings',()=>{
 const data={railNodeSettings:{A:{type:'station',stationLayout:{trackCount:4,tracks:[{id:1,direction:'down',left:'high'}]},stopMinutes:7}}}
 const previous=normalizeNodeConfig(data.railNodeSettings.A)
 const next=updateNodeConfig(data,'A',{transferGroup:'환승',stationLayout:{trackCount:2}},{transferOnly:true})
 const {transfer,transferGroup,...physical}=next.railNodeSettings.A
 assert.deepEqual(physical,previous)
 assert.equal(transfer,true);assert.equal(transferGroup,'환승')
 const added=updateNodeConfig(next,'B',{transferGroup:'환승',stationLayout:{trackCount:2}},{transferOnly:true})
 assert.equal(added.railNodeSettings.B.stationLayout,undefined)
 const removed=updateNodeConfig(added,'A',{transfer:false,transferGroup:'환승'},{transferOnly:true})
 assert.equal(removed.railNodeSettings.A.transferGroup,undefined)
 assert.equal(removed.railNodeSettings.A.transfer,false)
 assert.equal(removed.railNodeSettings.A.stationLayout.trackCount,4)
 assert.equal(normalizeNodeConfig({type:'depot',transferGroup:'환승'}).transferGroup,undefined)
})
