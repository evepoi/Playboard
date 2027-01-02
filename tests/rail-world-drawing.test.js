import test from 'node:test'
import assert from 'node:assert/strict'
import {applyRailWorldDrawing} from '../src/lib/rail-world-drawing.mjs'
import {buildRailNetwork,sectionKey,defaultTrackConfig,RAIL_WORLD_GRID,updateNodeConfig,updateTrackConfig} from '../src/lib/rail-network.mjs'
import {railWorldCenterline,railWorldFrames,railWorldTrackPoints,railWorldLegPoints,railWorldDecorations} from '../src/lib/rail-world-geometry.mjs'
import {railStationProfiles,verticalRailPoint,railPointOnPath,railStationDecorations,railTurnbackPath} from '../src/lib/rail-preview-geometry.mjs'
import {normalizeRailNetworkDraft} from '../worker/src/rail-network-stage.mjs'
const a={id:'r',name:'기존',stations:['A','B']},source={railRoutes:[a],railTrains:[],railTimetables:[],railNodeSettings:{A:{type:'station',stopMinutes:7}},railSegmentSettings:{[sectionKey('A','B')]:{...defaultTrackConfig(2),distanceKm:4.2,from:'A',to:'B'}}}
test('drawing creates a new branch and named locations without replacing existing routes',()=>{
 const saved=applyRailWorldDrawing(source,{route:{id:'new',name:'분기',stations:['B','J','C'],trackCount:1},positions:{A:{x:5,y:5},B:{x:5,y:15},J:{x:10,y:20,type:'junction'},C:{x:15,y:25,type:'station'}},paths:[{from:'B',to:'J',bends:[{x:5,y:20}]},{from:'J',to:'C',bends:[{x:15,y:20}]}]})
 assert.deepEqual(saved.railRoutes,[a,{id:'new',name:'분기',stations:['B','J','C']}])
 assert.equal(saved.railNodeSettings.A.stopMinutes,7);assert.equal(saved.railNodeSettings.J.type,'junction')
 assert.equal(saved.railSegmentSettings[sectionKey('A','B')].distanceKm,4.2)
 assert.equal(saved.railSegmentSettings[sectionKey('B','J')].trackCount,1)
 const staged=normalizeRailNetworkDraft(saved);assert.deepEqual(staged.railNodeSettings.C.worldPosition,{x:15,y:25});assert.deepEqual(staged.railSegmentSettings[sectionKey('B','J')].worldBends,[{x:5,y:20}])
 const next=updateNodeConfig(staged,'A',{type:'station',stopMinutes:8});assert.deepEqual(next.railNodeSettings.A.worldPosition,{x:5,y:5})
 const edge=staged.railSegmentSettings[sectionKey('B','J')],updated=updateTrackConfig(staged,sectionKey('B','J'),{...edge,tracks:edge.tracks.map(t=>({...t,speed:90}))});assert.deepEqual(updated.railSegmentSettings[sectionKey('B','J')].worldBends,[{x:5,y:20}])
 assert.throws(()=>applyRailWorldDrawing(source,{route:{id:'r',name:'기존',stations:['X','Y']},positions:{},paths:[]}))
})
test('custom drawn route geometry bends and reversing trains follow the same physical path',()=>{
 const saved=applyRailWorldDrawing(source,{positions:{A:{x:5,y:5},B:{x:15,y:15}},paths:[{from:'A',to:'B',bends:[{x:15,y:5}]}]})
 const net=buildRailNetwork(saved.railRoutes,saved.railSegmentSettings,saved.railNodeSettings),point=name=>{const p=net.stations.find(n=>n.name===name).worldPosition;return {x:p.x*RAIL_WORLD_GRID,y:p.y*RAIL_WORLD_GRID}},edge=net.sections[0],frames=railWorldFrames(net,point),profiles=railStationProfiles(net)
 assert.deepEqual(railWorldCenterline(edge,point),[{x:80,y:80},{x:240,y:80},{x:240,y:240}])
 const track=railWorldTrackPoints(edge,-5,point,profiles,net,frames),from=railWorldLegPoints(edge,{trackId:1,from:'A',to:'B'},point,profiles,net,frames),back=railWorldLegPoints(edge,{trackId:1,from:'B',to:'A'},point,profiles,net,frames)
 assert.deepEqual(from,track);assert.deepEqual(back,[...from].reverse());assert.ok(from.length>=5)
 const middle=verticalRailPoint(railPointOnPath(from,.5));assert.ok(middle.x>220&&middle.y<110)
 assert.equal(saved.railSegmentSettings[edge.id].distanceKm,4.2)
 const cleared=applyRailWorldDrawing(saved,{positions:{},paths:[{from:'B',to:'A',bends:[]}]});assert.equal(cleared.railSegmentSettings[edge.id].worldBends,undefined)
})

test('click-inserting a waypoint splits the existing drawn segment and preserves its distance and tracks',()=>{
 const saved=applyRailWorldDrawing(source,{positions:{A:{x:5,y:5},B:{x:15,y:15}},paths:[{from:'A',to:'B',bends:[{x:15,y:5}]}]})
 const next=applyRailWorldDrawing(saved,{positions:{},paths:[],split:{sectionId:sectionKey('A','B'),name:'J',position:{x:15,y:10}}})
 assert.deepEqual(next.railRoutes[0].stations,['A','J','B'])
 assert.equal(next.railNodeSettings.J.type,'junction')
 const first=next.railSegmentSettings[sectionKey('A','J')],last=next.railSegmentSettings[sectionKey('J','B')]
 assert.equal(first.trackCount,2);assert.equal(last.trackCount,2)
 assert.equal(Math.round((first.distanceKm+last.distanceKm)*1000),4200)
 assert.deepEqual(first.worldBends,[{x:15,y:5}]);assert.equal(last.worldBends,undefined)
})

test('existing turnback drawing persists only its geometry and the actual reversing path follows it',()=>{
 const src={railRoutes:[a],railNodeSettings:{B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main',left:'high'},{id:2,role:'main',left:'high'}],turnbacks:{down:{count:1,approach:'@terminal:down',trackIds:[1,2]}}}}},railTrains:[],railTimetables:[]}
 const saved=applyRailWorldDrawing(src,{positions:{A:{x:5,y:5},B:{x:5,y:15}},turnbacks:[{name:'B',direction:'down',index:0,bends:[{x:10,y:17}]}]})
 const staged=normalizeRailNetworkDraft(saved);assert.equal(staged.railNodeSettings.B.stationLayout.turnbacks.down.count,1);assert.deepEqual(staged.railNodeSettings.B.worldTurnbackShapes,[{direction:'down',index:0,bends:[{x:10,y:17}]}])
 const net=buildRailNetwork(staged.railRoutes,staged.railSegmentSettings,staged.railNodeSettings),profiles=railStationProfiles(net,{includeLegacyAttached:true}),auto=name=>({x:name==='A'?80:240,y:80}),point=name=>verticalRailPoint(auto(name)),frames=railWorldFrames(net,point),original=railStationDecorations(net,profiles,auto),world=railWorldDecorations(original,auto,point,frames,net,profiles),yard=world.turnbacks.find(y=>y.id==='B:down:0')
 assert.ok(yard);const marker=verticalRailPoint({x:160,y:272});assert.ok(yard.points.some(p=>p.x===marker.x&&p.y===marker.y));assert.ok(railTurnbackPath(yard,yard.points[0],yard.points[0],'enter').some(p=>p.x===marker.x&&p.y===marker.y))
 const change=updateNodeConfig(staged,'B',{...staged.railNodeSettings.B,stopMinutes:3});assert.deepEqual(change.railNodeSettings.B.worldTurnbackShapes,staged.railNodeSettings.B.worldTurnbackShapes)
})
