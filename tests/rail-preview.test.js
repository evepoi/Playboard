import test from 'node:test'
import assert from 'node:assert/strict'
import {railPreviewPosition,railStationProfiles} from '../src/lib/rail-preview-geometry.mjs'
import {buildRailNetwork,defaultTrackConfig,sectionKey} from '../src/lib/rail-network.mjs'
import {railPreviewOccupiedBlock,reconcileRailPreview,createRailPreview,advanceRailPreview,railPreviewBlockKey,PREVIEW_TRAIN_KINDS,previewTrainKind,captureRailPreview,restoreRailPreview,previewPassengerStop} from '../src/lib/rail-preview.mjs'
function simulate(preview,seconds,observe){for(let i=0;i<seconds*10;i++){advanceRailPreview(preview,.1);const occupied=preview.trains.filter(t=>t.leg).map(t=>railPreviewOccupiedBlock(t.leg,t.progress));assert.equal(occupied.length,new Set(occupied).size);for(const t of preview.trains.filter(t=>t.leg))assert.equal(preview.blocks.get(railPreviewOccupiedBlock(t.leg,t.progress)),t.id);observe?.(preview)}}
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
 const preview=createRailPreview(routes,buildRailNetwork(routes),123);assert.equal(preview.trains.length,8)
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

test('different allowed categories in opposing directions both receive services',()=>{
 const routes=[{name:'방향별',stations:['A','B','C']}],config=defaultTrackConfig(2)
 config.tracks[0].types=['전철'];config.tracks[1].types=['일반열차']
 const network=buildRailNetwork(routes,{[sectionKey('A','B')]:config,[sectionKey('B','C')]:config})
 const p=createRailPreview(routes,network,123)
 assert.ok(p.trains.some(t=>t.direction==='forward'))
 assert.ok(p.trains.some(t=>t.direction==='reverse'))
 const directions=new Set()
 simulate(p,80,x=>{for(const t of x.trains)if(t.leg){directions.add(t.direction);assert.equal(previewTrainKind(t.kind).trackType,t.direction==='forward'?'전철':'일반열차')}})
 assert.equal(directions.size,2)
})
test('preview snapshot restores train progress, reservations, random stream and future movement',()=>{
 const routes=[{name:'왕복',stations:['A','B','C','D']}],network=buildRailNetwork(routes)
 const p=createRailPreview(routes,network,418)
 simulate(p,21)
 const snapshot=JSON.parse(JSON.stringify(captureRailPreview(p))),restored=restoreRailPreview(routes,network,snapshot)
 assert.deepEqual(captureRailPreview(restored),snapshot)
 assert.deepEqual([...restored.blocks].sort(),[...p.blocks].sort())
 for(let i=0;i<300;i++){advanceRailPreview(p,.1);advanceRailPreview(restored,.1)}
 assert.deepEqual(captureRailPreview(restored),captureRailPreview(p))
 const changed=buildRailNetwork([{name:'다른 노선',stations:['A','B']}])
 assert.notEqual(restoreRailPreview([{name:'다른 노선',stations:['A','B']}],changed,snapshot).signature,snapshot.signature)
})
test('sample traffic keeps its formations in repeated round trips while respecting blocks',()=>{
 const routes=[{name:'복선',stations:['A','B','C','D']}],network=buildRailNetwork(routes),p=createRailPreview(routes,network,2027),events=new Set(),directions=new Set()
 simulate(p,100,x=>{for(const t of x.trains){if(t.wait==='재출발 대기'||t.wait==='회차 대기')events.add(t.wait);if(t.leg)directions.add(t.direction)}})
 assert.ok(!events.has('재출발 대기'));assert.ok(events.has('회차 대기'));assert.equal(directions.size,2)
})

test('random new services may depart at intermediate operating stations, never at closed stops or waypoints',()=>{
 const routes=[{name:'중간역',stations:['A','B','C','D','E']}],network=buildRailNetwork(routes,{}, {B:{type:'closed'},C:{type:'station'},D:{type:'junction'}}),p=createRailPreview(routes,network,2027)
 let appeared=false
 simulate(p,300,x=>{for(const t of x.trains)if(t.wait==='중간역 출발 대기'){appeared=true;assert.equal(t.station,'C');assert.equal(t.lastLeg,null);assert.ok(t.index>0);assert.equal(t.leg,null)}})
 assert.ok(appeared)
})

test('a passing signal can host a single-track meet without an ordinary passenger stop',()=>{const routes=[{name:'단선',stations:['A','대피','B']}],settings={[sectionKey('A','대피')]:defaultTrackConfig(1),[sectionKey('대피','B')]:defaultTrackConfig(1)},network=buildRailNetwork(routes,settings,{대피:{type:'passing',stationLayout:{trackCount:2,tracks:[{id:2,role:'loop'}]}}}),p=createRailPreview(routes,network,42);assert.equal(p.trains.length,2);let meeting=false;simulate(p,45,x=>{if(x.trains.some(t=>t.station==='대피'&&t.wait==='대피선 교행 대기'))meeting=true});assert.ok(meeting)})
test('a later train cannot pass an earlier arrival waiting for the same next block',()=>{const routes=[{name:'복선',stations:['A','B','C']}],p=createRailPreview(routes,buildRailNetwork(routes),7),[a,b]=p.trains.filter(t=>t.direction==='forward');Object.assign(a,{station:'A',index:0,dwell:2,queueOrder:0});Object.assign(b,{station:'A',index:0,dwell:0,queueOrder:1});advanceRailPreview(p,.1);assert.equal(b.leg,null);assert.equal(b.wait,'선행 열차 대기');simulate(p,20)})

test('a blocked reverse approach does not suppress legal reverse services on other multi-track sections',()=>{const routes=[{name:'부분 운행',stations:['A','B','C']}],oneWay=defaultTrackConfig(2);for(const t of oneWay.tracks)t.direction='forward';const net=buildRailNetwork(routes,{[sectionKey('A','B')]:oneWay}),p=createRailPreview(routes,net,1);assert.ok(p.trains.some(t=>t.paths.reverse.length&&t.paths.reverse.every(l=>l.from==='C'&&l.to==='B')));const w=p.warnings.find(w=>w.direction==='reverse');assert.deepEqual(w.blocked,['B → A']);assert.ok(w.partials>0);simulate(p,60)})

test('configured train models control appearance, speed and preview density',()=>{
 const routes=[{name:'관람',stations:['A','B','C','D','E','F']}],network=buildRailNetwork(routes)
 const trains=[{id:'a',name:'완행 A',kind:'metro-local',cars:6,maxSpeed:80,platform:'high',weight:5,enabled:true},{id:'b',name:'미등장',kind:'high-speed',cars:8,maxSpeed:300,platform:'high',weight:1,enabled:false}]
 const low=createRailPreview(routes,network,7,trains,{enabled:true,density:'low'}),high=createRailPreview(routes,network,7,trains,{enabled:true,density:'high'})
 assert.ok(high.trains.length>low.trains.length)
 assert.ok(high.trains.every(t=>t.model.modelName==='완행 A'&&t.kind==='metro-local'&&t.model.cars===6))
 assert.ok(high.trains.every(t=>Object.values(t.paths).flat().every(l=>l.duration>4.6)))
 assert.equal(createRailPreview(routes,network,7,trains,{enabled:false,density:'normal'}).trains.length,0)
 assert.equal(createRailPreview(routes,network,7,trains.map(t=>({...t,enabled:false})),{enabled:true,density:'normal'}).trains.length,0)
 simulate(high,30)
 const snapshot=JSON.parse(JSON.stringify(captureRailPreview(high))),restored=restoreRailPreview(routes,network,snapshot,trains,{enabled:true,density:'high'})
 assert.deepEqual(captureRailPreview(restored),snapshot)
 assert.ok(restored.trains.every(t=>t.model.modelName==='완행 A'))
})

test('platform-free passing loops and signalling points never create passenger stops',()=>{
 const passing={type:'passing',stationLayout:{tracks:[{role:'loop',left:'none',right:'none'}]}},bareStation={type:'station',stationLayout:passing.stationLayout}
 const t={kind:'metro-local',direction:'forward',model:{platform:'high'}}
 assert.equal(previewPassengerStop(passing,t,true),false)
 assert.equal(previewPassengerStop(bareStation,t,true),false)
 assert.equal(previewPassengerStop({...bareStation,stationLayout:{tracks:[{role:'loop',left:'high',right:'none'}]}},t,true),true)
 assert.equal(previewPassengerStop({...bareStation,stationLayout:{tracks:[{role:'loop',left:'low',right:'none'}]}},t,true),false)
 assert.equal(previewPassengerStop({type:'station'},{kind:'freight'},false),false)
})

test('waypoint never has a passenger stop and intermediate through traffic continues',()=>{
 const routes=[{name:'연결',stations:['A','W','B']}],network=buildRailNetwork(routes,{}, {W:{type:'junction'}}),p=createRailPreview(routes,network,1)
 assert.equal(previewPassengerStop({type:'junction'},{kind:'local'}),false)
 let passed=false;simulate(p,30,x=>{if(x.trains.some(t=>t.leg?.from==='W'||t.leg?.to==='W'))passed=true;assert.ok(x.trains.every(t=>t.station!=='W'||!['정차','회차 대기'].includes(t.wait)))})
 assert.ok(passed)
 const track={sectionId:'AB',trackId:1,trackCount:1}
 assert.equal(previewPassengerStop({type:'station',stationLayout:{tracks:[{id:1,role:'passing',hasPlatform:false,left:'none',right:'none'}]}},{kind:'local',lastLeg:track}),false)
 assert.equal(previewPassengerStop({type:'station',stationLayout:{tracks:[{id:1,role:'passing',hasPlatform:true,left:'none',right:'none'}]}},{kind:'local',lastLeg:track}),true)
})

test('registered trains only stop at compatible platforms on the actual arrival track',()=>{
 const leg={sectionId:'AB',trackId:1,trackCount:2}
 const node={type:'station',stationLayout:{tracks:[{id:1,role:'main',left:'high',right:'none'},{id:2,role:'secondary',left:'low',right:'none'}]}}
 const t={kind:'local',model:{platform:'high'},lastLeg:leg}
 assert.equal(previewPassengerStop(node,t),true)
 assert.equal(previewPassengerStop(node,{...t,lastLeg:{...leg,trackId:2}}),false)
 assert.equal(previewPassengerStop(node,{...t,model:{platform:'low'}}),false)
 assert.equal(previewPassengerStop({type:'station',platform:'unspecified'},t),false)
 assert.equal(previewPassengerStop({type:'station',platform:'mixed'},t),true)
})

test('passing-track platform direction applies to both train directions',()=>{
 const n={type:'station',stationLayout:{tracks:[{id:1,role:'passing',hasPlatform:true,platformDirection:'up',left:'high',right:'none'}]}}
 const t={kind:'local',model:{platform:'high'},lastLeg:{trackId:1,trackCount:1}}
 assert.equal(previewPassengerStop(n,{...t,direction:'forward'}),false)
 assert.equal(previewPassengerStop(n,{...t,direction:'reverse'}),true)
})

test('shared station lane reservations keep waiting and moving train markers mutually exclusive',()=>{
 const routes=[{name:'공용1',stations:['A','B','C']},{name:'공용2',stations:['A','B','D']}],net=buildRailNetwork(routes,{}, {B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main',left:'high'},{id:2,role:'main',left:'high'}]}}}),p=createRailPreview(routes,net,42)
 let moved=false
 simulate(p,120,x=>{const reserved=[];for(const t of x.trains){if(t.leg)moved=true;for(const slot of new Set([t.stationSlot,t.arrivalSlot,...t.departureSlots].filter(Boolean))){assert.equal(x.stationSlots.get(slot),t.id);reserved.push(slot)}}assert.equal(reserved.length,new Set(reserved).size)})
 assert.ok(moved)
})

test('configured track platform overrides removed location-level and legacy approach platform settings',()=>{
 const node={type:'station',platform:'high',platformTracks:[{sectionId:'AB',trackId:1,direction:'toward',left:'high',right:'none'}],stationLayout:{tracks:[{id:1,role:'main',left:'unspecified',right:'unspecified'}]}}
 const t={kind:'local',model:{platform:'high'},lastLeg:{sectionId:'AB',trackId:1,trackCount:1}}
 assert.equal(previewPassengerStop(node,t),false)
 assert.equal(previewPassengerStop({...node,stationLayout:{tracks:[{id:1,role:'main',left:'high',right:'none'}]}},t),true)
})

test('preview round trips reserve a real configured turnback and restore mid-wait',()=>{
 const routes=[{id:'turn',name:'회차',stations:['A','B']}],nodes={B:{type:'station',stationLayout:{trackCount:2,turnbacks:{down:{count:1,approach:'@terminal:down',trackIds:[1,2]}}}}}
 const network=buildRailNetwork(routes,{},nodes),preview=createRailPreview(routes,network,123);let seen=false
 simulate(preview,100,p=>{for(const t of p.trains.filter(t=>t.turnback)){assert.equal(p.stationSlots.get(t.turnback.slot),t.id);if(!seen){seen=true;const restored=restoreRailPreview(routes,network,captureRailPreview(p));assert.equal(restored.trains.find(n=>n.id===t.id).turnback.slot,t.turnback.slot);assert.equal(restored.stationSlots.get(t.turnback.slot),t.id)}}})
 assert.ok(seen)
})

test('terminal preview reverses through X and reserves its incoming track during the crossing',()=>{
 const routes=[{id:'terminal',name:'종단',stations:['A','B']}],network=buildRailNetwork(routes),preview=createRailPreview(routes,network,345);let seen=false
 simulate(preview,120,p=>{for(const t of p.trains.filter(t=>t.leg?.terminalArrivalTrack&&t.progress<.5)){seen=true;assert.equal(p.blocks.get(railPreviewBlockKey(t.leg.sectionId,t.leg.terminalArrivalTrack)),t.id);if(t.progress>.1){const restored=restoreRailPreview(routes,network,captureRailPreview(p));assert.equal(restored.trains.find(n=>n.id===t.id).leg.terminalArrivalTrack,t.leg.terminalArrivalTrack)}}})
 assert.ok(seen)
})

test('equivalent station lanes can admit another train while primary arrival lane is occupied',()=>{
 const routes=[{name:'공용',stations:['A','B','C']}],nodes={B:{type:'station',stationLayout:{trackCount:4,tracks:[1,2,3,4].map(id=>({id,role:'main',left:'high'}))}}},net=buildRailNetwork(routes,{},nodes),preview=createRailPreview(routes,net,123)
 const train=preview.trains.find(t=>t.paths[t.direction][t.index]?.to==='B'&&t.direction==='forward')
 assert.ok(train)
 const key=JSON.stringify(['B','station:1']);preview.stationSlots.set(key,'occupied');train.dwell=0
 advanceRailPreview(preview,.1)
 assert.equal(train.leg?.arrivalStationTrack,2)
 assert.equal(preview.stationSlots.get(JSON.stringify(['B','station:2'])),train.id)
})

test('preview reserves the wider transition throat and retains its reservation on snapshot restore',()=>{
 const routes=[{name:'문산',stations:['A','B','C']}],net=buildRailNetwork(routes,{[sectionKey('A','B')]:defaultTrackConfig(1)},{B:{type:'station',stationLayout:{trackCount:6,tracks:Array.from({length:6},(_,i)=>({id:i+1,role:'main',left:'high'}))}}}),preview=createRailPreview(routes,net,100);let seen=false
 simulate(preview,80,p=>{for(const t of p.trains.filter(t=>t.leg?.sectionId===sectionKey('B','C')&&t.progress<.4)){const key=JSON.stringify(['throat',JSON.stringify(['B',sectionKey('B','C')])]);assert.equal(p.blocks.get(key),t.id);if(!seen){seen=true;const restored=restoreRailPreview(routes,net,captureRailPreview(p));assert.equal(restored.blocks.get(key),t.id)}}})
 assert.ok(seen)
})

test('mixed single-double route recognizes six-track Munsan as a meet and leaves the same platform',()=>{
 const names=['도라산','임진강','운천','문산','파주','서울역'],routes=[{id:'dorasan-seoul',name:'도라산-서울역',stations:names}],settings=Object.fromEntries(names.slice(1,4).map((n,i)=>[sectionKey(names[i],n),defaultTrackConfig(1)]))
 const nodes={'문산':{type:'station',stationLayout:{trackCount:6,tracks:Array.from({length:6},(_,i)=>({id:i+1,role:i%2?'secondary':'main',direction:i<3?'down':'up',left:'high'}))}}}
 const network=buildRailNetwork(routes,settings,nodes),preview=createRailPreview(routes,network,432)
 assert.equal(preview.trains.length,2);assert.ok(preview.trains.every(t=>t.meeting==='문산'))
 assert.ok(!preview.warnings.some(w=>w.reason?.includes('한 편성 왕복')))
 let departures=0;const point=name=>({x:names.indexOf(name)*142,y:70}),edges=new Map(network.sections.map(e=>[e.id,e])),profiles=railStationProfiles(network,{includeLegacyAttached:true})
 simulate(preview,240,p=>{for(const t of p.trains.filter(t=>t.leg?.from==='문산'&&t.lastLeg?.to==='문산'&&t.lastDirection===t.direction)){departures++;assert.equal(t.leg.originStationTrack,t.lastLeg.arrivalStationTrack);const waiting=railPreviewPosition({...t,leg:null,progress:0},edges,point,profiles),start=railPreviewPosition({...t,progress:0},edges,point,profiles);assert.ok(Math.abs(waiting.x-start.x)<1e-8&&Math.abs(waiting.y-start.y)<1e-8)}})
 assert.ok(departures>0);assert.ok(preview.trains.every(t=>t.meetRound>=2))
})
test('a storage siding alone is not a usable opposing-train meeting lane',()=>{
 const routes=[{name:'단선',stations:['A','B','C']}],settings={[sectionKey('A','B')]:defaultTrackConfig(1),[sectionKey('B','C')]:defaultTrackConfig(1)},nodes={B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main'},{id:2,role:'siding'}]}}}
 const preview=createRailPreview(routes,buildRailNetwork(routes,settings,nodes),12)
 assert.equal(preview.trains.length,1);assert.ok(preview.warnings.some(w=>w.reason?.includes('한 편성 왕복')))
})

test('unscheduled preview runs through passenger platforms without dwelling',()=>{
 const route={name:'관람',stations:['A','B','C']},net=buildRailNetwork([route],{}, {B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main',left:'high'},{id:2,role:'main',left:'high'}]}}}),preview=createRailPreview([route],net,168);let seen=false
 simulate(preview,120,p=>{for(const t of p.trains){if(t.lastLeg?.to==='B')seen=true;assert.notEqual(t.wait,'정차')}})
 assert.ok(seen)
})

test('editing registered car count refreshes the existing preview fleet without teleporting it',()=>{
 const routes=[{name:'공용',stations:['A','B','C']}],network=buildRailNetwork(routes)
 const model={id:'express4',name:'급행',kind:'metro-express',cars:4,maxSpeed:110,platform:'high',weight:3,enabled:true},settings={enabled:true,density:'normal'}
 const previous=createRailPreview(routes,network,123,[model],settings)
 simulate(previous,8,()=>{})
 assert.ok(previous.trains.length)
 const snapshot=previous.trains.map(t=>[t.id,t.progress,t.station,t.index])
 const updated=reconcileRailPreview(previous,routes,network,[{...model,cars:8,name:'급행 8량'}],settings)
 assert.deepEqual(updated.trains.map(t=>[t.id,t.progress,t.station,t.index]),snapshot)
 assert.ok(updated.trains.every(t=>t.model.cars===8&&t.model.modelName==='급행 8량'))
})

test('long directed double track admits following trains into different one-kilometre blocks',()=>{
 const routes=[{name:'장거리',stations:['A','B']}],id=sectionKey('A','B'),network=buildRailNetwork(routes,{[id]:{...defaultTrackConfig(2),distanceKm:10}})
 const preview=createRailPreview(routes,network,50,[],{enabled:true,density:'high'});let shared=false
 simulate(preview,150,p=>{const forward=p.trains.filter(t=>t.leg?.from==='A'&&t.leg?.to==='B');if(forward.length>1){shared=true;assert.equal(new Set(forward.map(t=>railPreviewOccupiedBlock(t.leg,t.progress))).size,forward.length)}})
 assert.ok(shared)
 const restored=restoreRailPreview(routes,network,captureRailPreview(preview),[],{enabled:true,density:'high'});assert.deepEqual(captureRailPreview(restored),captureRailPreview(preview))
})
test('long single track still retains whole-section opposing protection',()=>{
 const routes=[{name:'장거리 단선',stations:['A','B']}],id=sectionKey('A','B'),network=buildRailNetwork(routes,{[id]:{...defaultTrackConfig(1),distanceKm:10}})
 const preview=createRailPreview(routes,network,50,[],{enabled:true,density:'high'})
 assert.equal(preview.trains.length,1)
 simulate(preview,80,p=>{for(const t of p.trains.filter(t=>t.leg))assert.equal(t.leg.blocks.length,1)})
})

test('appending unopened stations preserves trains and never previews beyond the current operating endpoint',()=>{
 const before=[{id:'r',name:'공용',stations:['A','B']}],after=[{...before[0],stations:['A','B','C']}],oldNet=buildRailNetwork(before),newNet=buildRailNetwork(after,{}, {C:{type:'construction'}}),settings={enabled:true,density:'normal'},preview=createRailPreview(before,oldNet,123,[],settings)
 simulate(preview,2,()=>{})
 const ids=preview.trains.map(t=>t.id),positions=preview.trains.map(t=>[t.id,t.progress,t.station])
 const next=reconcileRailPreview(preview,after,newNet,[],settings)
 assert.deepEqual(next.trains.map(t=>t.id),ids);assert.deepEqual(next.trains.map(t=>[t.id,t.progress,t.station]),positions)
 simulate(next,100,x=>assert.ok(x.trains.every(t=>t.station!=='C'&&t.leg?.to!=='C')))
})

test('preview selects the explicitly connected common mainline at a drawn waypoint branch',()=>{
 const routes=[{id:'r',name:'분기 운행',stations:['A','J','C']}],aj=sectionKey('A','J'),jc=sectionKey('J','C'),common=defaultTrackConfig(4);common.tracks=common.tracks.map(t=>({...t,types:['전철']}))
 const net=buildRailNetwork(routes,{[aj]:common,[jc]:defaultTrackConfig(2)},{J:{type:'junction',stationLayout:{trackCount:4,tracks:[{id:1,direction:'down'},{id:2,direction:'up'},{id:3,direction:'down'},{id:4,direction:'up'}],approachLinks:[{sectionId:aj,lanes:[1,2,3,4].map(id=>({stationTrackId:id,trackId:id}))},{sectionId:jc,lanes:[{stationTrackId:3,trackId:1},{stationTrackId:4,trackId:2}]}]}}})
 const preview=createRailPreview(routes,net,42)
 assert.ok(preview.trains.length>0);assert.ok(preview.trains.every(t=>t.paths.forward[0].trackId===3&&t.paths.reverse.at(-1).trackId===4))
 let passed=false;simulate(preview,25,p=>{if(p.trains.some(t=>t.leg?.from==='J'&&t.leg.to==='C'))passed=true});assert.ok(passed)
})
