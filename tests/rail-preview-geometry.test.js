import test from 'node:test'
import assert from 'node:assert/strict'
import {railConsistLabelPosition,railConsistMarkers,railTurnbackPath,railTrackPoints,railLegPoints,railLoopPoints,railPointOnPath,railPreviewPosition,verticalRailPoint,verticalRailMarker,railStationProfiles,railStationDecorations,railOperatingEndApproaches,centralTurnbackLayout,terminalCrossoverPairs,terminalCrossoverTrack,stationTransitionPairs,railStationTrackOptions,railStationLaneKey,railStationAccessibleTracks,railStationCanStop} from '../src/lib/rail-preview-geometry.mjs'
const positions={A:{x:76,y:44},B:{x:218,y:44},C:{x:360,y:44},D:{x:360,y:144}}
const point=name=>positions[name]
const edge={id:'AB',a:'A',b:'B',trackCount:2},leg={sectionId:'AB',trackId:2,trackCount:2,from:'A',to:'B'}
test('stopped marker shares actual track endpoint; arrival does not jump off the line',()=>{
 const train={leg,progress:1,direction:'forward',paths:{forward:[leg]}}
 const moving=railPreviewPosition(train,new Map([['AB',edge]]),point)
 const waiting=railPreviewPosition({...train,leg:null,lastLeg:leg,lastDirection:'forward',direction:'reverse'},new Map([['AB',edge]]),point)
 assert.deepEqual(waiting,moving)
 assert.deepEqual(waiting,{x:218,y:49,angle:0})
 assert.deepEqual(railTrackPoints(edge,5,point).at(-1),{x:218,y:49})
})
test('arrival and departure both connect continuously to drawn passing loop',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:1}
 const a={sectionId:'AB',trackId:1,trackCount:1,from:'A',to:'B'},b={sectionId:'BC',trackId:1,trackCount:1,from:'B',to:'C'}
 const edges=new Map([['AB',ab],['BC',bc]]),train={meeting:'B',direction:'forward',paths:{forward:[a,b]},leg:a,progress:1}
 const expected={x:218,y:31,angle:0}
 assert.deepEqual(railPreviewPosition(train,edges,point),expected)
 assert.deepEqual(railPreviewPosition({...train,leg:null,lastLeg:a,lastDirection:'forward'},edges,point),expected)
 assert.deepEqual(railPreviewPosition({...train,leg:b,progress:0},edges,point),expected)
 const loop=railLoopPoints(point('B'));const approach=railLegPoints(ab,a,point,'B')
 assert.ok(approach.some(p=>p.x===loop[0].x&&p.y===loop[0].y))
 assert.ok(approach.some(p=>p.x===loop[1].x&&p.y===loop[1].y))
 assert.deepEqual(railPointOnPath(approach,1),expected)
})
test('reverse mainline and bending section wait at their exact drawn offsets',()=>{
 const bent={id:'BD',a:'B',b:'D',trackCount:4},l={sectionId:'BD',trackId:4,trackCount:4,from:'D',to:'B'}
 const edges=new Map([['BD',bent]])
 const t={leg:l,direction:'reverse',progress:1,paths:{reverse:[l]}}
 const end=railPreviewPosition(t,edges,point)
 assert.deepEqual(end,{x:218,y:59,angle:180})
 assert.deepEqual(railPreviewPosition({...t,leg:null,lastLeg:l,lastDirection:'reverse'},edges,point),end)
})

test('vertical board transposes train heading and track geometry including a stopped marker',()=>{
 const p=railPreviewPosition({leg,progress:1,direction:'forward',paths:{forward:[leg]}},new Map([['AB',edge]]),point)
 const marker=verticalRailMarker(p)
 assert.deepEqual(marker,{x:49,y:218,angle:90})
 assert.deepEqual(railTrackPoints(edge,5,point).map(verticalRailPoint).at(-1),{x:49,y:218})
 assert.deepEqual(verticalRailMarker({x:218,y:49,angle:180}),{x:49,y:218,angle:-90})
})

test('station main and loop tracks are drawn in order and share train arrival/departure geometry',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:1}
 const a={sectionId:'AB',trackId:1,trackCount:1,from:'A',to:'B'},b={sectionId:'BC',trackId:1,trackCount:1,from:'B',to:'C'}
 const network={sections:[ab,bc],stations:[{name:'A'},{name:'B',stationLayout:{tracks:[{id:1,role:'main',left:'none',right:'none'},{id:2,role:'loop',left:'high',right:'none'}],turnbacks:{up:{count:1,approach:'AB',trackIds:[1]}}}},{name:'C'}]}
 const profiles=railStationProfiles(network,{includeLegacyAttached:true}),geometry=railStationDecorations(network,profiles,point),edges=new Map([['AB',ab],['BC',bc]])
 assert.equal(geometry.tracks.length,2);assert.equal(geometry.fans.length,2);assert.equal(geometry.platforms[0].kind,'high');assert.equal(geometry.turnbacks.length,1)
 const main=railTrackPoints(ab,0,point,profiles).at(-1)
 const train={meeting:'B',direction:'forward',paths:{forward:[a,b]},leg:a,progress:1}
 const arrived=railPreviewPosition(train,edges,point,profiles)
 const waiting=railPreviewPosition({...train,leg:null,lastLeg:a,lastDirection:'forward'},edges,point,profiles)
 const departure=railPreviewPosition({...train,leg:b,progress:0},edges,point,profiles)
 assert.notEqual(main.y,arrived.y);assert.deepEqual(arrived,waiting);assert.deepEqual(arrived,departure)
 assert.equal(geometry.tracks[1].points[0].y,arrived.y)
 assert.ok(geometry.fans.every(f=>f.points[0].y===arrived.y))
})

test('turnback terminal track has an end stop and only connects on its selected approach',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:1}
 const network={sections:[ab,bc],stations:[{name:'A'},{name:'B',type:'turnback',stationLayout:{tracks:[{id:1,role:'main',end:'through'},{id:2,role:'turnback',end:'terminal',approach:'AB'}]}},{name:'C'}]}
 const profiles=railStationProfiles(network),g=railStationDecorations(network,profiles,point)
 assert.equal(g.endStops.length,1);assert.equal(g.fans.filter(x=>x.role==='turnback').length,1)
 assert.equal(railTrackPoints(ab,0,point,profiles).at(-1).y,railTrackPoints(bc,0,point,profiles)[0].y)
 const disconnected={...network,stations:[network.stations[0],{...network.stations[1],stationLayout:{tracks:[{id:1,role:'turnback',end:'terminal',approach:'AB'}]}},network.stations[2]]}
 const detached=railTrackPoints(bc,0,point,railStationProfiles(disconnected))[0];assert.ok(detached.x>point('B').x)
})

test('central turnbacks widen the main tracks locally and only terminal tracks get end stops',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:2},network={sections:[ab],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main'},{id:2,role:'main'}],turnbacks:{up:{count:2,approach:'AB',trackIds:[1],positions:[{position:'between:1',order:1,end:'terminal'},{position:'between:1',order:2,end:'through'}]}}}}]}
 const profiles=railStationProfiles(network,{includeLegacyAttached:true}),layout=centralTurnbackLayout(profiles.get('B'),ab),g=railStationDecorations(network,profiles,point)
 assert.equal(g.turnbacks.length,2);assert.equal(g.endStops.length,1)
 assert.ok(layout.offsets[0]<layout.turnbacks.get('up:0')&&layout.turnbacks.get('up:1')<layout.offsets[1]);assert.equal(g.turnbacks[1].through,true)
 assert.ok(railTrackPoints(ab,-5,point,profiles).some(p=>p.y===point('B').y+layout.offsets[0]));assert.ok(railTrackPoints(ab,5,point,profiles).some(p=>p.y===point('B').y+layout.offsets[1]))
 assert.equal(g.turnbacks[1].points.at(-1).y,point('B').y-5)
})

test('ordinary stations no longer show attached turnbacks while separate yard tracks remain visible',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:2},bc={id:'BC',a:'B',b:'C',trackCount:2}
 const network={sections:[ab,bc],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main'},{id:2,role:'main'}],turnbacks:{up:{count:1,approach:'AB',trackIds:[1]}}}},{name:'C',type:'turnback',stationLayout:{tracks:[{id:1,role:'main',end:'through'},{id:2,role:'turnback',end:'terminal',approach:'BC'}]}}]}
 const g=railStationDecorations(network,railStationProfiles(network),point)
 assert.equal(g.turnbacks.length,0);assert.ok(g.tracks.some(t=>t.name==='C'&&t.role==='turnback'));assert.equal(g.endStops.length,1)
})

test('mixed station platform is drawn as consecutive high and low sections with matching stop position',()=>{
 const edge={id:'AB',a:'A',b:'B',trackCount:1},network={sections:[edge],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main',left:'mixed',leftOrder:'high-low',right:'none'}]}}]}
 const profiles=railStationProfiles(network),g=railStationDecorations(network,profiles,point),leg={sectionId:'AB',trackId:1,trackCount:1,from:'A',to:'B'}
 assert.deepEqual(g.platforms.map(p=>p.kind),['high','low']);assert.ok(g.platforms[0].points.at(-1).x<g.platforms[1].points[0].x)
 const a=railLegPoints(edge,leg,point,null,profiles,null,'high').at(-1),b=railLegPoints(edge,leg,point,null,profiles,null,'low').at(-1)
 assert.ok(a.x<b.x);assert.equal(a.y,b.y)
})

test('station-wide high/low ordering aligns different tracks and exact arrival/departure markers',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:2},bc={id:'BC',a:'B',b:'C',trackCount:2},edges=new Map([['AB',ab],['BC',bc]])
 const build=sequence=>({sections:[ab,bc],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{platformSequence:sequence,tracks:[{id:1,role:'main',left:'high',right:'none'},{id:2,role:'main',left:'none',right:'low'}]}},{name:'C'}]})
 const high={sectionId:'AB',trackId:1,trackCount:2,from:'A',to:'B'},low={...high,trackId:2},next={sectionId:'BC',trackId:1,trackCount:2,from:'B',to:'C'}
 for(const sequence of ['high-low','low-high']){
  const network=build(sequence),profiles=railStationProfiles(network),geometry=railStationDecorations(network,profiles,point)
  const highBand=geometry.platforms.find(p=>p.kind==='high'),lowBand=geometry.platforms.find(p=>p.kind==='low')
  const train={leg:high,progress:1,direction:'forward',paths:{forward:[high,next]},model:{platform:'high'}}
  const arrived=railPreviewPosition(train,edges,point,profiles),waiting=railPreviewPosition({...train,leg:null,lastLeg:high,lastDirection:'forward'},edges,point,profiles),departed=railPreviewPosition({...train,leg:next,progress:0},edges,point,profiles)
  const lowArrived=railPreviewPosition({...train,leg:low,paths:{forward:[low]},model:{platform:'low'}},edges,point,profiles)
  assert.equal(arrived.x,(highBand.points[0].x+highBand.points[1].x)/2);assert.equal(lowArrived.x,(lowBand.points[0].x+lowBand.points[1].x)/2)
  assert.deepEqual(waiting,arrived);assert.equal(departed.x,arrived.x);assert.equal(departed.y,arrived.y)
  assert.equal(arrived.x<lowArrived.x,sequence==='high-low')
 }
 const parallel=railStationProfiles(build('parallel'));assert.equal(railLegPoints(ab,high,point,null,parallel,null,'high').at(-1).x,point('B').x)
})

test('terminal extension is placed on the selected up/down side without inventing a route node',()=>{
 const edge={id:'AB',a:'A',b:'B',trackCount:2},network={sections:[edge],stations:[{name:'A',type:'station',stationLayout:{tracks:[{id:1,role:'main'},{id:2,role:'main'}],turnbacks:{up:{count:1,approach:'@terminal:up',mainCount:0,trackIds:[1],positions:[{position:'left',end:'terminal',order:0}]}}}},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main'},{id:2,role:'main'}],turnbacks:{down:{count:1,approach:'@terminal:down',mainCount:2,trackIds:[1],positions:[{position:'between:1',end:'through',order:1}]}}}}]}
 const g=railStationDecorations(network,railStationProfiles(network,{includeLegacyAttached:true}),point),up=g.turnbacks.find(t=>t.name==='A'),down=g.turnbacks.find(t=>t.name==='B')
 assert.ok(up.points.at(-1).x<point('A').x);assert.ok(down.points.at(-1).x>point('B').x);assert.equal(down.through,true)
 assert.equal(g.fans.filter(t=>t.id.includes(':extension:')).length,2);assert.equal(g.endStops.filter(t=>t.id.includes(':extension:')).length,2)
})

test('configured X crossover joins opposite station and approach lanes',()=>{
 const edge={id:'AB',a:'A',b:'B',trackCount:2},network={sections:[edge],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main'},{id:2,role:'main'}],turnbacks:{up:{count:1,approach:'AB',trackIds:[1,2],connection:'crossover',positions:[{position:'between:1',end:'terminal',order:1}]}}}}]}
 const g=railStationDecorations(network,railStationProfiles(network,{includeLegacyAttached:true}),point),[a,b]=g.crossovers
 assert.equal(g.crossovers.length,2);assert.ok(a.points[0].y<b.points[0].y);assert.ok(a.points[1].y>b.points[1].y)
 assert.equal(g.turnbacks[0].connections.length,2);assert.equal(g.turnbacks[0].connections[0].points.at(-1).y,g.turnbacks[0].connections[1].points.at(-1).y)
 network.stations[1].stationLayout.turnbacks.up.connection='branch';assert.equal(railStationDecorations(network,railStationProfiles(network,{includeLegacyAttached:true}),point).crossovers.length,0)
})

test('physical two-track termini draw X crossovers and the departing train follows the same diagonal',()=>{
 const e={...edge,tracks:[{id:1,direction:'forward',types:['전철']},{id:2,direction:'reverse',types:['전철']}]},network={sections:[e],stations:[{name:'A',type:'station'},{name:'B',type:'station'}]}
 const geo=railStationDecorations(network,railStationProfiles(network),point),x=geo.crossovers.filter(x=>x.name==='B')
 assert.equal(x.length,2);assert.equal(geo.endStops.length,4)
 const inbound={...leg,trackId:1},outbound={...leg,from:'B',to:'A',trackId:2},track=terminalCrossoverTrack(network.stations[1],network.sections,inbound,outbound)
 assert.equal(track,1)
 const path=railLegPoints(e,{...outbound,terminalArrivalTrack:track},point),diagonal=x.find(t=>t.id==='B:terminal:1:2')
 assert.deepEqual(path[0],railLegPoints(e,inbound,point).at(-1))
 assert.ok(path.some((p,i)=>p.x===diagonal.points[0].x&&p.y===diagonal.points[0].y&&path[i+1]?.x===diagonal.points[1].x&&path[i+1]?.y===diagonal.points[1].y))
 assert.equal(terminalCrossoverPairs(network.stations[1],[e,{id:'BC',a:'B',b:'C'}]).length,0)
 assert.equal(terminalCrossoverPairs(network.stations[1],[{...e,tracks:[{...e.tracks[0],direction:'forward'},{...e.tracks[1],direction:'forward'}]}]).length,0)
})

test('single-track station siding uses its selected approach and has an actual terminal end',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:1}
 const network={sections:[ab,bc],stations:[{name:'A'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main',left:'high'},{id:2,role:'siding',end:'terminal',approach:'BC'}]}},{name:'C'}]}
 const profile=railStationProfiles(network,{includeLegacyAttached:true}),geo=railStationDecorations(network,profile,point),fan=geo.fans.filter(x=>x.role==='siding'),cap=geo.endStops.find(x=>x.id==='B:siding:2:end')
 assert.equal(fan.length,1);assert.ok(fan[0].points.at(-1).x>point('B').x);assert.ok(cap.points[0].x<point('B').x)
 assert.notEqual(railTrackPoints(ab,0,point,profile).at(-1).y,cap.points[0].y+3)
 network.stations[1].stationLayout.tracks[1].end='through'
 const through=railStationDecorations(network,railStationProfiles(network,{includeLegacyAttached:true}),point)
 assert.equal(through.fans.filter(x=>x.role==='siding').length,2);assert.equal(through.endStops.filter(x=>x.id==='B:siding:2:end').length,0)
})

test('single-track approaches at an operating station keep the main line straight even with a secondary siding',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:1}
 const stations=[{name:'A',type:'station'},{name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main',left:'high'},{id:2,role:'siding',end:'terminal',approach:'AB'}]}},{name:'C',type:'station'}],network={sections:[ab,bc],stations}
 const profiles=railStationProfiles(network,{includeLegacyAttached:true}),p=profiles.get('B')
 assert.deepEqual(p.tracks.map(t=>t.offset),[0,10])
 assert.ok(railTrackPoints(ab,0,point,profiles).every(v=>v.y===point('B').y));assert.ok(railTrackPoints(bc,0,point,profiles).every(v=>v.y===point('B').y))
 assert.equal(railStationDecorations(network,profiles,point).tracks.filter(t=>t.name==='B').length,2)
 stations[1].stationLayout.tracks=[{id:1,role:'main',left:'high'}]
 const single=railStationProfiles(network);assert.equal(single.get('B').tracks[0].offset,0);assert.equal(railStationDecorations(network,single,point).tracks.filter(t=>t.name==='B').length,1)
})

test('single track to six-track station to double track draws a fan and a real X on the wider throat',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1,tracks:[{id:1,direction:'both',types:['전철']}]},bc={id:'BC',a:'B',b:'C',trackCount:2,tracks:[{id:1,direction:'forward',types:['전철']},{id:2,direction:'reverse',types:['전철']}]}
 const station={name:'B',type:'station',stationLayout:{tracks:Array.from({length:6},(_,i)=>({id:i+1,role:'main',direction:'both',left:'high'}))}},network={sections:[ab,bc],stations:[{name:'A',type:'station'},station,{name:'C',type:'station'}]}
 const profiles=railStationProfiles(network,{includeLegacyAttached:true}),geo=railStationDecorations(network,profiles,point),x=geo.crossovers.filter(x=>x.transition)
 assert.equal(x.length,2);assert.ok(x.every(v=>v.name==='B'&&v.points.every(p=>p.x>point('B').x)))
 const incoming={sectionId:'AB',trackId:1,trackCount:1,from:'A',to:'B',direction:'forward'},outgoing={sectionId:'BC',trackId:1,trackCount:2,from:'B',to:'C',direction:'forward'}
 assert.equal(railStationTrackOptions(station,incoming,network.sections).length,6);assert.equal(railStationTrackOptions(station,outgoing,network.sections).length,6)
 const path=railLegPoints(bc,{...outgoing,originStationTrack:6},point,null,profiles),diagonal=x.find(v=>v.id.endsWith(':2:1'))
 assert.equal(path[0].y,point('B').y+profiles.get('B').tracks[5].offset)
 assert.ok(path.some((p,i)=>p.x===diagonal.points[0].x&&p.y===diagonal.points[0].y&&path[i+1]?.x===diagonal.points[1].x&&path[i+1]?.y===diagonal.points[1].y))
 assert.equal(stationTransitionPairs(station,[{...ab,trackCount:2,tracks:bc.tracks},bc]).length,0)
})

test('all ordinary station lanes share the same fan geometry, including an equally close middle lane',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:2,tracks:[{id:1,direction:'forward',types:['전철']},{id:2,direction:'reverse',types:['전철']}]},bc={...ab,id:'BC',a:'B',b:'C'}
 const station={name:'B',type:'station',stationLayout:{tracks:[{id:1,role:'main',left:'high'},{id:2,role:'secondary',left:'high'},{id:3,role:'passing',hasPlatform:true,left:'high'}]}},network={sections:[ab,bc],stations:[{name:'A'},{name:'C'},station]}
 const profiles=railStationProfiles(network),geo=railStationDecorations(network,profiles,point)
 assert.ok(geo.tracks.filter(t=>t.name==='B').every(t=>t.role==='main'))
 const fans=geo.fans.filter(t=>t.name==='B');assert.equal(fans.length,4)
 for(const trackId of [1,2]){const move={sectionId:'BC',trackId,trackCount:2,from:'B',to:'C',originStationTrack:2,direction:'forward'},path=railLegPoints(bc,move,point,null,profiles);assert.ok(fans.some(f=>f.points.every(p=>path.some(v=>p.x===v.x&&p.y===v.y))))}
})
test('an unconfigured single-to-double junction joins both lanes at the same physical marker point',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:2},node={name:'B',type:'junction',mergeTrackCount:1},network={sections:[ab,bc],stations:[{name:'A'},node,{name:'C'}]},profiles=railStationProfiles(network)
 assert.equal(profiles.get('B').virtual,true)
 const arrival={sectionId:'AB',trackId:1,trackCount:1,from:'A',to:'B'},at=railLegPoints(ab,arrival,point,null,profiles).at(-1)
 for(const trackId of [1,2]){const departure={sectionId:'BC',trackId,trackCount:2,from:'B',to:'C'};assert.deepEqual(railLegPoints(bc,departure,point,null,profiles)[0],at);assert.equal(railStationLaneKey(node,departure),railStationLaneKey(node,arrival))}
})

test('side turnbacks branch once from the merged single mainline, not directly from six station lanes',()=>{
 const ab={id:'AB',a:'A',b:'B',trackCount:1},bc={id:'BC',a:'B',b:'C',trackCount:2}
 const station={name:'B',type:'station',stationLayout:{tracks:Array.from({length:6},(_,i)=>({id:i+1,role:'main'})),turnbacks:{up:{count:2,approach:'AB',trackIds:[1,2,3,4,5,6],positions:[{position:'left',order:0,end:'terminal'},{position:'left',order:1,end:'terminal'}]}}}},network={sections:[ab,bc],stations:[{name:'A',type:'station'},station,{name:'C',type:'station'}]}
 const profiles=railStationProfiles(network,{includeLegacyAttached:true}),g=railStationDecorations(network,profiles,point),yards=g.turnbacks.filter(v=>v.name==='B')
 assert.equal(yards.length,2);assert.deepEqual(yards[0].points.slice(0,2),yards[1].points.slice(0,2));assert.ok(yards[0].points[0].x<point('B').x-20)
 assert.equal(yards[0].connections.length,6);assert.ok(yards[0].connections.every(c=>c.points.some(v=>v.x===yards[0].points[0].x&&v.y===yards[0].points[0].y)))
 assert.equal(g.fans.filter(v=>v.role==='turnback').length,0)
})

test('registered formations retain exactly their car count and follow individual curve tangents',()=>{
 const points=[{x:0,y:0},{x:50,y:0},{x:50,y:60}]
 for(const count of [1,4,10,20,200]){
  const cars=railConsistMarkers(points,50/110,count)
  assert.equal(cars.length,count)
  assert.ok(cars.every(c=>c.x===50||c.y===0))
  assert.equal(new Set(cars.map(c=>c.x+','+c.y)).size,count)
  if(count>1){assert.equal(cars[0].angle,90);assert.equal(cars.at(-1).angle,0)}
 }
 const reversed=railConsistMarkers([...points].reverse(),60/110,10)
 assert.equal(reversed.length,10);assert.equal(reversed[0].angle,180)
})
test('cars continue across matching station boundaries but not disconnected lanes',()=>{
 const a=[{x:0,y:0},{x:50,y:0}],b=[{x:50,y:0},{x:50,y:50}]
 const incoming=railConsistMarkers(a,1,10,[],b),outgoing=railConsistMarkers(b,0,10,a)
 assert.deepEqual(incoming,outgoing)
 const disconnected=railConsistMarkers(a,1,10,[],[{x:50,y:8},{x:100,y:8}])
 assert.ok(disconnected.every(c=>c.y===0&&c.x<=50))
 const noCount=railConsistMarkers(a,1,undefined);assert.deepEqual(noCount,[])
})
test('turnback formation follows side lead and reversing keeps the same occupied coordinates',()=>{
 const yard={points:[{x:40,y:0},{x:50,y:10},{x:90,y:10}]},arrival={x:0,y:0}
 const entry=railTurnbackPath(yard,arrival,arrival,'enter'),exit=railTurnbackPath(yard,arrival,arrival,'exit')
 const atEnd=railConsistMarkers(entry,1,6),atStart=railConsistMarkers(exit,0,6)
 assert.deepEqual(atEnd.map(c=>[c.x,c.y]).reverse(),atStart.map(c=>[c.x,c.y]))
 assert.ok(atStart.every(c=>c.y===10))
})

test('formation label is centered beside the entire train and does not switch ends on reversal',()=>{
 const vertical=[{x:10,y:2,angle:90},{x:10,y:12,angle:90},{x:10,y:22,angle:90},{x:10,y:32,angle:90}]
 const reverse=[...vertical].reverse().map(p=>({...p,angle:-90}))
 assert.deepEqual(railConsistLabelPosition(vertical),{x:17,y:17,anchor:'start'})
 assert.deepEqual(railConsistLabelPosition(reverse),railConsistLabelPosition(vertical))
 const horizontal=[{x:8,y:20,angle:0},{x:18,y:20,angle:0},{x:28,y:20,angle:0}]
 assert.deepEqual(railConsistLabelPosition(horizontal),{x:18,y:11,anchor:'middle'})
})

test('directional outer stopping lines and inner passing lines connect to the correct running direction',()=>{
 const route={name:'월롱',stations:['파주','월롱','금촌']},tracks=[
 {id:1,role:'main',direction:'up',left:'high',stopRule:{mode:'selected',trainIds:['local']},passRule:{mode:'none'}},
 {id:2,role:'main',direction:'up',left:'high',stopRule:{mode:'none'}},
 {id:3,role:'main',direction:'down',right:'high',stopRule:{mode:'none'}},
 {id:4,role:'main',direction:'down',right:'high',stopRule:{mode:'selected',trainIds:['local']},passRule:{mode:'none'}}
 ]
 const network={stations:[{name:'파주',type:'station'},{name:'월롱',type:'station',stationLayout:{tracks}},{name:'금촌',type:'station'}],sections:[{id:'P-W',a:'파주',b:'월롱',topologyFrom:'파주',trackCount:2,tracks:[{id:1,direction:'forward'},{id:2,direction:'reverse'}]},{id:'W-G',a:'월롱',b:'금촌',topologyFrom:'월롱',trackCount:2,tracks:[{id:1,direction:'forward'},{id:2,direction:'reverse'}]}]}
 const node=network.stations[1],local={id:'local',kind:'metro-local',platform:'high'}
 for(const e of network.sections){
  const down={sectionId:e.id,trackCount:2,trackId:1,from:e.a,to:e.b,travelDirection:'down'},up={...down,trackId:2,from:e.b,to:e.a,travelDirection:'up'}
  assert.deepEqual(railStationTrackOptions(node,down,network.sections,local,true),[4])
  assert.deepEqual(railStationTrackOptions(node,up,network.sections,local,true),[1])
  assert.deepEqual(railStationAccessibleTracks(node,down,network.sections,local,'pass'),[3])
  assert.deepEqual(railStationAccessibleTracks(node,up,network.sections,local,'pass'),[2])
 }
 const p=name=>({x:route.stations.indexOf(name)*142,y:50}),profiles=railStationProfiles(network)
 const layout=railStationDecorations(network,profiles,p),station=profiles.get('월롱')
 for(const e of network.sections)for(const offset of [-5,5]){
  const path=railTrackPoints(e,offset,p,profiles),pointAtStation=e.a==='월롱'?path[0]:path.at(-1)
  assert.ok((offset<0?station.tracks.slice(2):station.tracks.slice(0,2)).some(t=>pointAtStation.y===50+t.offset))
 }
 assert.ok(layout.fans.some(x=>x.name==='월롱'))
})

test('one-way station track ignores obsolete contradictory platform direction; bidirectional restrictions remain',()=>{
 const model={kind:'metro-local',platform:'high'},leg={sectionId:'AB',trackId:1,trackCount:2,travelDirection:'up'},track={id:1,direction:'up',role:'main',left:'high',platformDirection:'down'}
 const node={type:'station',stationLayout:{tracks:[track]}}
 assert.equal(railStationCanStop(node,model,leg,{override:1}),true)
 assert.equal(railStationCanStop(node,model,{...leg,travelDirection:'down'},{override:1}),false)
 node.stationLayout.tracks[0]={...track,direction:'both'}
 assert.equal(railStationCanStop(node,model,leg,{override:1}),false)
 assert.equal(railStationCanStop(node,model,{...leg,travelDirection:'down'},{override:1}),true)
})

test('automatic crossover at the former terminal disappears when the last retiring operation has finished',()=>{
 const routes=[{id:'r',name:'연장',stations:['A','B','C']}],edge=(a,b)=>({id:JSON.stringify([a,b]),a,b,trackCount:2,tracks:[{id:1,direction:'forward',types:['전철']},{id:2,direction:'reverse',types:['전철']}]})
 const network={stations:['A','B','C'].map(name=>({name,type:'station'})),sections:[edge('A','B'),edge('B','C')]}
 const old={enabled:true,path:['A','B','A'],turnMode:'station',turnIndex:1},current={enabled:true,path:['A','B','C','B','A'],turnMode:'station',turnIndex:2,retiring:{row:old,until:100}}
 const point=name=>({x:['A','B','C'].indexOf(name)*142,y:50}),profiles=railStationProfiles(network)
 const before=railStationDecorations(network,profiles,point,railOperatingEndApproaches(routes,[current],network,99))
 const after=railStationDecorations(network,profiles,point,railOperatingEndApproaches(routes,[current],network,100))
 assert.ok(before.crossovers.some(c=>c.name==='B'&&c.terminal));assert.ok(!after.crossovers.some(c=>c.name==='B'&&c.terminal))
 assert.ok(after.crossovers.some(c=>c.name==='C'&&c.terminal))
})

test('retired roundtrip that is already clear of its turnaround no longer draws an automatic X',()=>{
 const routes=[{id:'r',name:'연장',stations:['A','B','C']}],edge=(a,b)=>({id:JSON.stringify([a,b]),a,b,trackCount:2,tracks:[{id:1,direction:'forward',types:['전철']},{id:2,direction:'reverse',types:['전철']}]})
 const network={stations:['A','B','C'].map(name=>({name,type:'station'})),sections:[edge('A','B'),edge('B','C')]}
 const old={path:['A','B','A'],turnMode:'station',turnIndex:1,enabled:true},current={id:'s',path:['A','C','A'],turnMode:'station',turnIndex:1,enabled:true,retiring:{row:old,until:1000}}
 const point=name=>({x:['A','B','C'].indexOf(name)*142,y:50}),profiles=railStationProfiles(network)
 const active=railStationDecorations(network,profiles,point,railOperatingEndApproaches(routes,[current],network,99,new Set(['s'])))
 const cleared=railStationDecorations(network,profiles,point,railOperatingEndApproaches(routes,[current],network,99,new Set()))
 assert.ok(active.crossovers.some(c=>c.name==='B'&&c.terminal));assert.ok(!cleared.crossovers.some(c=>c.name==='B'&&c.terminal))
})
