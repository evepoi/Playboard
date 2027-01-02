import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,sectionKey,resizeTrackConfig,defaultTrackConfig,railStationDirectionLabel} from '../src/lib/rail-network.mjs'
import {railStationAccessibleTracks,railTrackPoints,railLegPoints,railStationProfiles,railStationDecorations,railTurnbackPosition,transitionThroatKey} from '../src/lib/rail-preview-geometry.mjs'
import {upsertRailRoute} from '../src/lib/rail-routes.mjs'
import {normalizeRailNetworkDraft} from '../worker/src/rail-network-stage.mjs'
import {resolveRailTimetable,activeRailTimetables,upsertRailTimetable,railTimetableConflicts,normalizeRailTimetable,formatRailTime,findRailTimetablePath,railTimetableCommonSections,defaultRailDwell,nextRailTimetableCall,placeUntimedRailTimetable,recommendRailFleet,allocateRailFlexibleLanes,defaultRailTravelMinutes,railTimetableStationChoices,railTimetablePlatformChoices,automaticRailStationOptions,automaticRailStopTrackChoices,buildAutomaticRailLegs,automaticRailTurnback,registerAutomaticRailOperation,rebalanceRailOperations,railOperationStopChoice,railRetiringTerminalNeeded,railOperationGroup,groupedRailOperations,updateRailOperationGroup} from '../src/lib/rail-timetable.mjs'
const model={id:'train',name:'완행',kind:'metro-local',cars:6,maxSpeed:100,platform:'high',weight:3,enabled:true}
const route={id:'route',name:'노선',stations:['A','W','B','Y']}
const nodes={A:{type:'station',platform:'high'},W:{type:'junction'},B:{type:'station',platform:'high'},Y:{type:'turnback',stationLayout:{trackCount:2,tracks:[{id:1,role:'main'},{id:2,role:'turnback',approach:sectionKey('B','Y'),end:'terminal'}]}}}
const network=buildRailNetwork([route],{},nodes)
const row={id:'service',name:'왕복',modelId:'train',departure:'09:00',enabled:true,path:['A','W','B','W','A'],legs:[{trackId:1,minutes:3},{trackId:1,minutes:4},{trackId:2,minutes:4},{trackId:2,minutes:3}],dwell:[0,0,0,0,0],turnIndex:2,turnMode:'station',turnMinutes:2,turnTrack:1}
const at=(h,m,s=0)=>Date.parse('2027-01-02T00:00:00+09:00')+(h*3600+m*60+s)*1000
test('scheduled service runs out and back at standard time, without stopping at waypoint',()=>{
 const p=resolveRailTimetable(row,network,[model]);assert.equal(p.error,undefined);assert.equal(p.cycle,16)
 assert.equal(activeRailTimetables([p],at(8,59)).length,0)
 assert.equal(activeRailTimetables([p],at(9,1))[0].leg.from,'A')
 assert.equal(activeRailTimetables([p],at(9,4))[0].leg.from,'W')
 assert.equal(activeRailTimetables([p],at(9,8))[0].wait,'회차 대기')
 assert.equal(activeRailTimetables([p],at(9,11))[0].direction,'reverse')
 assert.equal(activeRailTimetables([p],at(9,17)).length,0)
 assert.ok(resolveRailTimetable({...row,dwell:[0,1,0,0,0]},network,[model]).error)
 assert.ok(railTimetableConflicts(p,[resolveRailTimetable({...row,id:'other'},network,[model])]))
 assert.throws(()=>upsertRailTimetable({railTimetables:[row]},{...row,id:'other'},network,[model]))
 const repeat=resolveRailTimetable({...row,departure:''},network,[model]);assert.equal(activeRailTimetables([repeat],at(9,5)).length,1)
})
test('roundtrip can use a configured terminal turnback yard and survives shared data serialization',()=>{
 const yard={...row,path:['A','W','B','Y','B','W','A'],legs:[...row.legs.slice(0,2),{trackId:1,minutes:2},{trackId:2,minutes:2},...row.legs.slice(2)],dwell:[0,0,1,0,0,0,0],turnIndex:3,turnMode:'yard',turnTrack:2}
 const p=resolveRailTimetable(yard,network,[model]);assert.equal(p.error,undefined);assert.equal(p.intervals.find(l=>l.turn)?.yardTrack,2)
 const published=normalizeRailNetworkDraft({railRoutes:[route],railNodeSettings:nodes,railTrains:[model],railTimetables:[{...yard,private:'discard'}]})
 assert.deepEqual(published.railTimetables,[yard]);assert.equal(normalizeRailTimetable({...yard,turnIndex:2}),null)
 assert.equal(formatRailTime(1445),'+1일 00:05')
})

test('configured approach turnback must be present for a timetable to use it',()=>{const planned={...row,turnMode:'up',turnTrack:1};assert.equal(normalizeRailTimetable(planned).turnMode,'up');assert.ok(resolveRailTimetable(planned,network,[model]).error);const configured=buildRailNetwork([route],{}, {...nodes,B:{type:'station',stationLayout:{trackCount:2,turnbacks:{up:{count:1,approach:sectionKey('W','B'),trackIds:[1]}}}}});assert.equal(resolveRailTimetable(planned,configured,[model]).error,undefined)})

test('start and destination stations automatically connect across common sections and waypoint branches',()=>{
 const routes=[{name:'공용A',stations:['출발','분기','서쪽']},{name:'공용B',stations:['분기','중간','종착']},{name:'별도',stations:['독립A','독립B']}]
 const net=buildRailNetwork(routes,{}, {'분기':{type:'junction'}})
 const path=findRailTimetablePath(net,'출발','종착');assert.deepEqual(path,['출발','분기','중간','종착'])
 assert.deepEqual(railTimetableCommonSections(net,path),['공용A','공용B'])
 assert.deepEqual(findRailTimetablePath(net,'종착','출발'),[...path].reverse())
 assert.deepEqual(findRailTimetablePath(net,'출발','독립A'),[])
 assert.deepEqual(findRailTimetablePath(net,'분기','종착'),[])
})

test('passenger stop is opt-in even for metro local services',()=>{const node={type:'station',name:'역',platform:'high'},leg={sectionId:'a',trackCount:2,trackId:1,direction:'forward'};assert.equal(defaultRailDwell(node,model,leg),0);assert.equal(defaultRailDwell({...node,platform:'low'},model,leg),0);assert.equal(defaultRailDwell({...node,type:'junction'},model,leg),0);assert.equal(defaultRailDwell(node,{...model,kind:'metro-express'},leg),0)})

test('scheduled turnback includes the actual departure leg for the reversing marker',()=>{const p=resolveRailTimetable(row,network,[model]),train=activeRailTimetables([p],at(9,8))[0];assert.equal(train.wait,'회차 대기');assert.equal(train.nextLeg.from,'B');assert.equal(train.nextLeg.to,'W');assert.equal(train.nextLeg.trackId,2)})

test('headway dispatches every train from the origin with unique instances and stops at last departure',()=>{
 const service={...row,headway:10,lastDeparture:'09:20'},p=resolveRailTimetable(service,network,[model])
 assert.equal(p.error,undefined);assert.deepEqual(p.departures,[540,550,560]);assert.equal(p.headway,10);assert.equal(railTimetableConflicts(p,[]),null)
 const start=activeRailTimetables([p],at(9,0));assert.equal(start.length,1);assert.equal(start[0].leg.from,'A');assert.equal(start[0].progress,0)
 const second=activeRailTimetables([p],at(9,10));assert.equal(second.length,2);assert.equal(new Set(second.map(t=>t.id)).size,2)
 const created=second.find(t=>t.departureAt===at(9,10));assert.equal(created.leg.from,'A');assert.equal(created.progress,0)
 assert.equal(nextRailTimetableCall(p,p.calls[0],at(9,9)).time,'09:10');assert.equal(activeRailTimetables([p],at(9,37)).length,0)
 assert.ok(railTimetableConflicts(resolveRailTimetable({...service,headway:2},network,[model]),[]))
})
test('untimed service starts at its saved standard time, not a random middle station',()=>{
 const anchorAt=at(13,27,30),service={...row,departure:'',headway:10,anchorAt},p=resolveRailTimetable(service,network,[model]);assert.equal(railTimetableConflicts(p,[]),null)
 assert.equal(activeRailTimetables([p],anchorAt-1000).length,0)
 const start=activeRailTimetables([p],anchorAt);assert.equal(start.length,1);assert.equal(start[0].leg.from,'A');assert.equal(start[0].progress,0)
 const next=activeRailTimetables([p],anchorAt+600000).find(t=>t.departureAt===anchorAt+600000);assert.equal(next.leg.from,'A');assert.equal(next.progress,0)
 assert.equal(normalizeRailTimetable(service).anchorAt,anchorAt)
})

test('departure dwell precedes actual scheduled departure, terminal stops before turnback',()=>{
 const p=resolveRailTimetable({...row,dwell:[2,0,1,0,0]},network,[model]);assert.equal(p.error,undefined);assert.equal(p.cycle,19)
 assert.equal(activeRailTimetables([p],at(8,57)).length,0)
 const waiting=activeRailTimetables([p],at(8,58))[0];assert.equal(waiting.wait,'출발 대기');assert.equal(waiting.leg.from,'A');assert.equal(waiting.progress,0)
 assert.equal(activeRailTimetables([p],at(9,0))[0].wait,'운행 중')
 assert.equal(activeRailTimetables([p],at(9,7))[0].wait,'정차')
 assert.equal(activeRailTimetables([p],at(9,8))[0].wait,'회차 대기')
 assert.equal(nextRailTimetableCall(p,p.calls[0],at(8,59)).time,'09:00')
 const anchorAt=at(13,27,30),q=resolveRailTimetable({...row,dwell:[2,0,0,0,0],departure:'',anchorAt},network,[model])
 assert.equal(activeRailTimetables([q],anchorAt-1000).length,0)
 assert.equal(activeRailTimetables([q],anchorAt)[0].wait,'출발 대기')
 assert.equal(activeRailTimetables([q],anchorAt+120000)[0].progress,0)
 const midnight=resolveRailTimetable({...row,departure:'00:01',dwell:[2,0,0,0,0]},network,[model])
 assert.equal(activeRailTimetables([midnight],at(23,59))[0].wait,'출발 대기')
})
test('transfer station designation survives shared network publication',()=>{
 const routes=[route,{id:'other',name:'연결 노선',stations:['B','C']}]
 const settings={...nodes,A:{type:'station',transfer:true},B:{type:'station',transfer:false},W:{type:'junction',transfer:true}}
 const published=normalizeRailNetworkDraft({railRoutes:routes,railNodeSettings:settings,railTrains:[model],railTimetables:[]})
 assert.equal(published.railNodeSettings.A.transfer,true)
 assert.equal(published.railNodeSettings.B.transfer,false)
 assert.equal(published.railNodeSettings.W.transfer,undefined)
 const net=buildRailNetwork(routes,{},published.railNodeSettings);assert.deepEqual(net.stations.find(n=>n.name==='B').routes,['노선','연결 노선'])
 assert.deepEqual(findRailTimetablePath(net,'A','C'),['A','W','B','C'])
})

test('auto departure chooses a free slot without moving existing trains',()=>{
 const other=resolveRailTimetable({...row,headway:20,lastDeparture:'09:40'},network,[model])
 const draft={...row,id:'auto',departure:'',headway:20}
 const result=placeUntimedRailTimetable(draft,network,[model],[other],at(9,0))
 const p=resolveRailTimetable(result,network,[model])
 assert.equal(p.row.headway,20);assert.equal(railTimetableConflicts(p,[other]),null)
 assert.ok(result.anchorAt>at(9,0));assert.equal(other.row.departure,'09:00')
 assert.equal(activeRailTimetables([p],result.anchorAt)[0].leg.from,'A')
 assert.equal(placeUntimedRailTimetable(result,network,[model],[other],at(10,0)).anchorAt,result.anchorAt)
})
test('automatic frequency leaves room and explicit fleet count sets capacity from roundtrip',()=>{
 const other=resolveRailTimetable({...row,departure:'09:00'},network,[model])
 const full=placeUntimedRailTimetable({...row,id:'auto',departure:'',autoDispatch:true},network,[model],[other],at(9,0))
 const p=resolveRailTimetable(full,network,[model]);assert.ok(p.row.autoDispatch);assert.equal(railTimetableConflicts(p,[other]),null)
 assert.equal(p.row.headway,undefined);assert.ok(p.headway>=p.cycle)
 const fleet=resolveRailTimetable({...row,departure:'',fleetSize:2},network,[model])
 assert.equal(fleet.headway,8);assert.equal(Math.ceil(fleet.cycle/fleet.headway),2)
 assert.equal(normalizeRailTimetable({...row,fleetSize:2,headway:10}),null)
 const fixed=placeUntimedRailTimetable({...row,id:'fixed',autoDispatch:true,departure:'10:00'},network,[model],[other],at(9,0))
 assert.equal(fixed.departure,'10:00');assert.equal(railTimetableConflicts(resolveRailTimetable(fixed,network,[model]),[other]),null)
})

test('configured approach turnback enters, waits at the siding end and exits before departure',()=>{
 const configured=buildRailNetwork([route],{}, {...nodes,B:{type:'station',stationLayout:{trackCount:2,turnbacks:{up:{count:1,approach:sectionKey('W','B'),trackIds:[1]}}}}})
 const p=resolveRailTimetable({...row,turnMode:'up',turnWaitOnly:true},configured,[model]);assert.equal(p.error,undefined);assert.equal(p.cycle,17)
 const enter=activeRailTimetables([p],at(9,7,15))[0],wait=activeRailTimetables([p],at(9,8))[0],exit=activeRailTimetables([p],at(9,9,45))[0]
 assert.equal(enter.turnPhase,'enter');assert.equal(wait.turnPhase,'wait');assert.equal(exit.turnPhase,'exit')
 assert.equal(activeRailTimetables([p],at(9,10))[0].direction,'reverse')
 const point=name=>({x:['A','W','B','Y'].indexOf(name)*150,y:0}),profile=railStationProfiles(configured,{includeLegacyAttached:true}),yard=railStationDecorations(configured,profile,point).turnbacks.find(t=>t.id==='B:up:0')
 assert.ok(yard)
 const arrival={x:300,y:0},departure={x:300,y:5},a=railTurnbackPosition(yard,arrival,departure,'wait',.1),b=railTurnbackPosition(yard,arrival,departure,'wait',.9)
 assert.deepEqual(a,b);assert.equal(a.x,yard.connections[0].points.at(-1).x);assert.equal(a.y,yard.connections[0].points.at(-1).y)
 assert.ok(Math.abs(railTurnbackPosition(yard,arrival,departure,'exit',1).y-departure.y)<1e-8)
 const legacy=resolveRailTimetable({...row,turnMode:'up'},configured,[model]);assert.equal(legacy.cycle,16)
})
test('fleet recommendation fits current reservations and matches its derived dispatch interval',()=>{
 const suggested=recommendRailFleet({...row,departure:''},network,[model],[],at(9,0));assert.ok(suggested?.fleet>=1)
 const p=resolveRailTimetable({...row,departure:'',fleetSize:suggested.fleet},network,[model]);assert.equal(p.headway,suggested.headway);assert.equal(railTimetableConflicts(p,[]),null)
})

test('terminal station reversal reserves both crossing lanes until it clears the throat',()=>{
 const net=buildRailNetwork([{name:'단거리',stations:['A','B']}],{}, {A:{type:'station',platform:'high'},B:{type:'station',platform:'high'}})
 const service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:4},{trackId:2,minutes:4}],dwell:[0,0,0],turnIndex:1},p=resolveRailTimetable(service,net,[model])
 assert.equal(p.error,undefined);const depart=p.intervals.find(l=>!l.dwell&&l.from==='B')
 assert.equal(depart.terminalArrivalTrack,1)
 assert.ok(p.resources.some(r=>r.key===JSON.stringify([sectionKey('A','B'),1])&&r.start===depart.start&&r.end===depart.start+2))
})

test('simultaneous turnaround trains use different free sidings and keep each assignment stable',()=>{
 const routes=[{name:'복복선',stations:['A','B']}],id=sectionKey('A','B'),settings={[id]:{trackCount:4,tracks:[1,2,3,4].map((id,i)=>({id,direction:i%2?'reverse':'forward',types:['전철']}))}}
 const nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:4,tracks:[1,2,3,4].map(id=>({id,role:'main',left:'high'})),turnbacks:{down:{count:2,approach:'@terminal:down',trackIds:[1,2,3,4]}}}}}
 const net=buildRailNetwork(routes,settings,nodes),first={...row,path:['A','B','A'],legs:[{trackId:1,minutes:4},{trackId:2,minutes:4}],dwell:[0,0,0],turnIndex:1,turnMode:'down',turnWaitOnly:true,turnMinutes:3},second={...first,id:'second',legs:[{trackId:3,minutes:4},{trackId:4,minutes:4}]}
 const plans=[first,second].map(s=>resolveRailTimetable(s,net,[model]));assert.equal(plans[0].error,undefined);assert.equal(plans[1].error,undefined)
 assert.equal(railTimetableConflicts(plans[1],[plans[0]]),null)
 const allocation=allocateRailFlexibleLanes(plans);assert.equal(allocation.error,undefined)
 const a=activeRailTimetables(plans,at(9,5),allocation),b=activeRailTimetables(plans,at(9,6),allocation)
 assert.equal(a.length,2);assert.equal(new Set(a.map(t=>t.turnTrack)).size,2);assert.deepEqual(a.map(t=>t.turnTrack),b.map(t=>t.turnTrack))
})
test('two trains can dwell at equivalent spare station platform lanes without occupying the same block',()=>{
 const routes=[{name:'복선',stations:['A','B','C']}],nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:4,tracks:[1,2,3,4].map(id=>({id,role:'main',left:'high'}))}},C:{type:'station',platform:'high'}}
 const net=buildRailNetwork(routes,{},nodes),first={...row,path:['A','B','C','B','A'],legs:[{trackId:1,minutes:2},{trackId:1,minutes:2},{trackId:2,minutes:2},{trackId:2,minutes:2}],dwell:[0,6,0,6,0],turnIndex:2,turnMode:'station',turnMinutes:1},second={...first,id:'second',departure:'09:04'}
 const plans=[first,second].map(s=>resolveRailTimetable(s,net,[model]));assert.equal(plans[0].error,undefined);assert.equal(railTimetableConflicts(plans[1],[plans[0]]),null)
 const trains=activeRailTimetables(plans,at(9,7));assert.equal(trains.length,2);assert.ok(trains.every(t=>t.wait==='정차'));assert.equal(new Set(trains.map(t=>t.leg.arrivalStationTrack)).size,2)
})

test('route registration saves shared section distances atomically and preserves speeds when editing reverse route',()=>{
 const id=sectionKey('A','B'),ab={trackCount:2,from:'A',to:'B',tracks:[{id:1,direction:'forward',speed:150},{id:2,direction:'reverse',speed:160}]}
 let save=upsertRailRoute({railSegmentSettings:{[id]:ab}},{id:'a',name:'노선A',stations:['A','B','C'],distances:{[id]:'2.345',[sectionKey('B','C')]:4.5}})
 save=upsertRailRoute(save,{id:'b',name:'노선B',stations:['B','A'],distances:{[id]:2.75}})
 assert.equal(save.railSegmentSettings[id].distanceKm,2.75);assert.equal(save.railSegmentSettings[id].from,'A');assert.equal(save.railSegmentSettings[id].tracks[0].speed,150)
 const published=normalizeRailNetworkDraft(save),net=buildRailNetwork(published.railRoutes,published.railSegmentSettings,published.railNodeSettings)
 assert.equal(net.sections.find(s=>s.id===id).distanceKm,2.75);assert.equal(net.sections.find(s=>s.id===sectionKey('B','C')).distanceKm,4.5)
 assert.equal(resizeTrackConfig(save.railSegmentSettings[id],4).distanceKm,2.75)
 assert.throws(()=>upsertRailRoute(save,{id:'b',name:'노선B',stations:['B','A'],distances:{[id]:-1}}))
 const cleared=upsertRailRoute(save,{id:'b',name:'노선B',stations:['B','A'],distances:{[id]:''}});assert.equal(cleared.railSegmentSettings[id].distanceKm,undefined)
})

test('new automatic travel defaults to one minute without distance and uses the slower speed once distance exists',()=>{
 const id=sectionKey('A','W'),settings={[id]:{trackCount:2,distanceKm:12,tracks:[{id:1,direction:'forward',speed:80},{id:2,direction:'reverse',speed:120}]}},net=buildRailNetwork([route],settings,nodes)
 assert.equal(defaultRailTravelMinutes(undefined,1,model),1)
 assert.equal(defaultRailTravelMinutes(net.sections.find(e=>e.id===id),1,model),9)
 assert.equal(defaultRailTravelMinutes(net.sections.find(e=>e.id===id),2,model),8)
 const service={...row,legs:row.legs.map(l=>({...l,autoMinutes:true}))},p=resolveRailTimetable(service,net,[model]);assert.equal(p.error,undefined)
 assert.deepEqual(p.row.legs.map(l=>l.minutes),[9,1,1,8])
 assert.deepEqual(resolveRailTimetable(row,net,[model]).row.legs.map(l=>l.minutes),[3,4,4,3])
 assert.equal(normalizeRailNetworkDraft({railRoutes:[route],railNodeSettings:nodes,railTrains:[model],railTimetables:[service]}).railTimetables[0].legs[0].autoMinutes,true)
})

test('single-track conversion remaps stale timetable track IDs while distinguishing direction and category errors',()=>{
 const routes=[{name:'도라산-문산',stations:['문산','임진강','도라산']}],id=sectionKey('임진강','도라산'),base=defaultTrackConfig(2)
 base.tracks[0].types=['전철'];base.tracks[0].speed=100;base.tracks[1].types=['일반열차'];base.tracks[1].speed=80
 const single=resizeTrackConfig(base,1);assert.equal(single.tracks[0].direction,'both');assert.equal(single.tracks[0].speed,80);assert.deepEqual(single.tracks[0].types,['전철','일반열차'])
 const nodes=Object.fromEntries(routes[0].stations.map(n=>[n,{type:'station',platform:'high'}])),settings={[id]:single}
 const service={...row,name:'도라산-문산',path:['문산','임진강','도라산','임진강','문산'],legs:[{trackId:1,minutes:3},{trackId:2,minutes:3},{trackId:2,minutes:3},{trackId:2,minutes:3}],dwell:[0,1,0,1,0],turnIndex:2}
 const valid=resolveRailTimetable(service,buildRailNetwork(routes,settings,nodes),[model]);assert.equal(valid.error,undefined);assert.equal(valid.trackChanges.length,2);assert.equal(valid.row.legs[1].trackId,1);assert.equal(valid.row.legs[2].trackId,1)
 const oneWay={...single,tracks:[{...single.tracks[0],direction:'reverse'}]}
 assert.ok(resolveRailTimetable(service,buildRailNetwork(routes,{[id]:oneWay},nodes),[model]).error.includes('양방향'))
 const blocked={...single,tracks:[{...single.tracks[0],types:['화물열차']}]}
 assert.ok(resolveRailTimetable(service,buildRailNetwork(routes,{[id]:blocked},nodes),[model]).error.includes('전철 통행 허용'))
})

test('a six-track station between single and double sections shares the wider throat reservation',()=>{
 const routes=[{name:'문산 접근',stations:['운천','문산','파주']}],ab=sectionKey('운천','문산'),bc=sectionKey('문산','파주'),nodes={'운천':{type:'station',platform:'high'},'문산':{type:'station',stationLayout:{trackCount:6,tracks:Array.from({length:6},(_,i)=>({id:i+1,role:'main',direction:'both',left:'high'}))}},'파주':{type:'station',platform:'high'}}
 const net=buildRailNetwork(routes,{[ab]:defaultTrackConfig(1)},nodes),service={...row,path:['운천','문산','파주','문산','운천'],legs:[{trackId:1,minutes:3},{trackId:1,minutes:3},{trackId:2,minutes:3},{trackId:1,minutes:3}],dwell:[0,2,0,2,0],turnIndex:2}
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined)
 assert.equal(plan.flexVisits.find(v=>v.id==='s:1').candidates.length,6)
 const key=transitionThroatKey(net.stations.find(n=>n.name==='문산'),net.sections,{sectionId:bc,trackId:1});assert.ok(key);assert.equal(plan.resources.filter(r=>r.key===key).length,2)
 assert.equal(transitionThroatKey(net.stations.find(n=>n.name==='문산'),net.sections,{sectionId:ab,trackId:1}),null)
})

test('ordinary station tracks are selected by compatible platform and physical connection, not main/secondary labels',()=>{
 const route={name:'단선',stations:['A','B','C']},ab=sectionKey('A','B'),bc=sectionKey('B','C'),net=buildRailNetwork([route],{[ab]:defaultTrackConfig(1),[bc]:defaultTrackConfig(1)},{A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main',left:'low'},{id:2,role:'secondary',left:'high'}]}},C:{type:'station',platform:'high'}})
 const service={...row,path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:2})),dwell:[0,1,0,1,0],turnIndex:2}
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined)
 const train=activeRailTimetables([plan],at(9,2,30))[0];assert.equal(train.leg.arrivalStationTrack,2)
 const next=activeRailTimetables([plan],at(9,3))[0];assert.equal(next.leg.originStationTrack,2)
})

test('per-direction selected platform and passing track persist and control marker routing',()=>{
 const route={id:'s',name:'선로선택',stations:['A','B','C']},ab=sectionKey('A','B'),bc=sectionKey('B','C'),nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:4,tracks:[{id:1,role:'main',left:'low'},{id:2,role:'main',left:'high'},{id:3,role:'main',left:'high'},{id:4,role:'main',left:'none'}]}},C:{type:'station',platform:'high'}}
 const net=buildRailNetwork([route],{[ab]:defaultTrackConfig(1),[bc]:defaultTrackConfig(1)},nodes),service={...row,path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:2})),dwell:[0,1,0,0,0],stationTracks:[0,3,0,4,0],turnIndex:2,turnMinutes:1}
 assert.deepEqual(railTimetablePlatformChoices(service,net,model,1).map(t=>t.id).sort(),[2,3])
 assert.deepEqual(railTimetableStationChoices(service,net,model,3,false).map(t=>t.id).sort(),[1,2,3,4])
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined);assert.equal(plan.calls[1].platformTrack,3);assert.equal(plan.calls[3].platformTrack,4)
 assert.equal(activeRailTimetables([plan],at(9,2,30))[0].leg.arrivalStationTrack,3)
 assert.equal(activeRailTimetables([plan],at(9,3))[0].leg.originStationTrack,3)
 assert.equal(activeRailTimetables([plan],at(9,7))[0].leg.arrivalStationTrack,4)
 assert.ok(resolveRailTimetable({...service,stationTracks:[0,4,0,4,0]},net,[model]).error.includes('승강장'))
 assert.deepEqual(normalizeRailNetworkDraft({railRoutes:[route],railNodeSettings:nodes,railTrains:[model],railTimetables:[service]}).railTimetables[0].stationTracks,service.stationTracks)
})
test('a specified platform is reserved exclusively rather than silently switching to a different one',()=>{
 const route={name:'복선',stations:['A','B','C']},nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:4,tracks:[1,2,3,4].map(id=>({id,role:'main',left:'high'}))}},C:{type:'station',platform:'high'}},net=buildRailNetwork([route],{},nodes)
 const first={...row,path:['A','B','C','B','A'],legs:[{trackId:1,minutes:2},{trackId:1,minutes:2},{trackId:2,minutes:2},{trackId:2,minutes:2}],dwell:[0,6,0,6,0],stationTracks:[0,1,0,4,0],turnIndex:2,turnMinutes:1}
 const a=resolveRailTimetable(first,net,[model]),b=resolveRailTimetable({...first,id:'other',departure:'09:04'},net,[model]);assert.equal(a.error,undefined);assert.equal(b.error,undefined);assert.ok(railTimetableConflicts(b,[a]).includes('역내 선로'))
 const c=resolveRailTimetable({...first,id:'other',departure:'09:04',stationTracks:[0,2,0,3,0]},net,[model]);assert.equal(c.error,undefined);assert.equal(railTimetableConflicts(c,[a]),null)
})

test('the selected terminal platform is used before the configured approach turnback',()=>{
 const route={name:'회차',stations:['A','B']},nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:3,tracks:[1,2,3].map(id=>({id,role:'main',left:'high'})),turnbacks:{down:{count:1,approach:'@terminal:down',trackIds:[1,2]}}}}}
 const net=buildRailNetwork([route],{[sectionKey('A','B')]:defaultTrackConfig(1)},nodes),service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:2},{trackId:1,minutes:2}],turnIndex:1,turnMode:'down',turnWaitOnly:true,dwell:[0,1,0],stationTracks:[0,2,0]}
 assert.deepEqual(railTimetablePlatformChoices(service,net,model,1).map(t=>t.id).sort(),[1,2])
 const p=resolveRailTimetable(service,net,[model]);assert.equal(p.error,undefined);assert.equal(activeRailTimetables([p],at(9,2,30))[0].leg.arrivalStationTrack,2);assert.equal(activeRailTimetables([p],at(9,3,10))[0].turnPhase,'enter')
 assert.ok(resolveRailTimetable({...service,stationTracks:[0,3,0]},net,[model]).error)
})

test('automatic operation uses station train rules and distance-derived tracks',()=>{
 const route={id:'auto',name:'자동',stations:['A','B','C']},ab=sectionKey('A','B'),bc=sectionKey('B','C'),nodes={A:{type:'station',platform:'high'},B:{type:'station',stopMinutes:2,stationLayout:{trackCount:2,tracks:[{id:1,role:'main',left:'high',stopRule:{mode:'none'},passRule:{mode:'none'}},{id:2,role:'main',left:'high',stopRule:{mode:'selected',trainIds:['train']},passRule:{mode:'none'}}]}},C:{type:'station',platform:'high'}}
 const net=buildRailNetwork([route],{[ab]:defaultTrackConfig(1),[bc]:defaultTrackConfig(1)},nodes)
 const draft={...row,id:'automatic',name:'A ↔ C',departure:'',autoRoute:true,autoFleet:true,autoDispatch:true,path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,1,0,1,0],turnIndex:2,...automaticRailTurnback(net,['A','B','C'],model)}
 assert.deepEqual(automaticRailStationOptions(draft,net,model,1),{pass:false,stop:true})
 const built=buildAutomaticRailLegs(draft,net,model);assert.equal(built.error,undefined);assert.equal(built.legs.length,4)
 const plan=resolveRailTimetable(draft,net,[model]);assert.equal(plan.error,undefined);assert.equal(plan.row.dwell[1],2);assert.equal(plan.calls[1].platformTrack,2)
 const result=registerAutomaticRailOperation({railTimetables:[]},draft,net,[model],at(9,0));assert.equal(result.schedule.autoRoute,true);assert.equal(result.schedule.autoFleet,true)
 const placed=resolveRailTimetable(result.schedule,net,[model]);assert.equal(placed.error,undefined);assert.ok(placed.headway>=1)
 const first=activeRailTimetables([placed],result.schedule.anchorAt)[0];assert.ok(first.id.includes(':fleet:'));assert.equal(first.destination,'C행')
 assert.deepEqual(normalizeRailNetworkDraft({railRoutes:[route],railNodeSettings:nodes,railTrains:[model],railTimetables:[result.schedule]}).railNodeSettings.B.stationLayout.tracks[1].stopRule,{mode:'selected',trainIds:['train']})
})
test('new branch entered in reverse inherits existing physical direction',()=>{
 let save=upsertRailRoute({}, {id:'a',name:'기존선',stations:['A','B']});save=upsertRailRoute(save,{id:'b',name:'고속 분기',stations:['B','A','X']})
 const net=buildRailNetwork(save.railRoutes,save.railSegmentSettings),edge=net.sections.find(e=>e.id===sectionKey('A','X'))
 assert.equal(edge.topologyFrom,'X');assert.equal(edge.topologyTo,'A');assert.equal(edge.tracks[0].direction,'reverse')
})

test('ten kilometre double track allows scheduled trains in separate blocks',()=>{
 const id=sectionKey('A','B'),net=buildRailNetwork([{id:'long',name:'장거리',stations:['A','B']}],{[id]:{...defaultTrackConfig(2),distanceKm:10}})
 const service={...row,id:'long1',path:['A','B','A'],legs:[{trackId:1,minutes:10},{trackId:2,minutes:10}],dwell:[0,0,0],turnIndex:1,turnMinutes:1,headway:3,lastDeparture:'09:30'}
 const plan=resolveRailTimetable(service,net,[model])
 assert.equal(plan.error,undefined)
 assert.equal(railTimetableConflicts(plan,[]),null)
 const running=activeRailTimetables([plan],at(9,7)).filter(t=>t.direction==='forward')
 assert.ok(running.length>=2)
 assert.equal(new Set(running.map(t=>t.block)).size,running.length)
 const single=buildRailNetwork([{id:'long',name:'장거리',stations:['A','B']}],{[id]:{...defaultTrackConfig(1),distanceKm:10}})
 const one=resolveRailTimetable({...service,legs:[{trackId:1,minutes:10},{trackId:1,minutes:10}]},single,[model])
 assert.equal(one.error,undefined);assert.ok(railTimetableConflicts(one,[]))
})

test('an operation owns multiple car-count candidates and keeps the selected count for a whole run',()=>{
 const service={...row,formationCars:[4,6,5],headway:20,lastDeparture:'10:00'}
 const plan=resolveRailTimetable(service,network,[model])
 assert.equal(plan.error,undefined);assert.deepEqual(plan.row.formationCars,[4,6,5]);assert.equal(plan.model.cars,6)
 const a=activeRailTimetables([plan],at(9,1))[0],b=activeRailTimetables([plan],at(9,11))[0],c=activeRailTimetables([plan],at(9,21))[0],d=activeRailTimetables([plan],at(9,41))[0]
 assert.equal(a.cars,b.cars);assert.equal(new Set([a.cars,c.cars,d.cars]).size,3)
 assert.ok([4,6,5].includes(a.cars))
 assert.equal(normalizeRailTimetable({...service,formationCars:[0]}),null)
 const staged=normalizeRailNetworkDraft({railRoutes:[route],railTrains:[model],railTimetables:[service]})
 assert.deepEqual(staged.railTimetables[0].formationCars,[4,6,5])
})

test('automatic reallocation fits multiple services to subdivided blocks instead of full-roundtrip spacing',()=>{
 const id=sectionKey('A','B'),net=buildRailNetwork([{id:'long',name:'장거리',stations:['A','B']}],{[id]:{...defaultTrackConfig(2),distanceKm:10}})
 const service={...row,departure:'',path:['A','B','A'],legs:[{trackId:1,minutes:10,autoMinutes:true},{trackId:2,minutes:10,autoMinutes:true}],dwell:[0,0,0],turnIndex:1,turnMinutes:1,autoRoute:true,autoFleet:true,headway:90,formationCars:[4,6]}
 const rows=[0,1,2,3,4].map(i=>({...service,id:'s'+i,name:'운행'+i}))
 const result=rebalanceRailOperations({railTimetables:rows},net,[model],at(9,0)),plans=result.source.railTimetables.map(r=>resolveRailTimetable(r,net,[model]))
 assert.equal(plans.length,5);assert.ok(plans.every(p=>!p.error&&p.headway<90))
 assert.ok(plans.every(p=>!railTimetableConflicts(p,plans.filter(q=>q!==p))))
 assert.deepEqual(result.source.railTimetables.map(r=>r.formationCars),rows.map(r=>r.formationCars))
})

test('Wollong-style outer local stopping tracks and inner through tracks give legal automatic visits',()=>{
 const names=['파주','월롱','금촌'],routes=[{id:'w',name:'경의선',stations:names}]
 const tracks=[{id:1,role:'main',direction:'up',left:'high',stopRule:{mode:'selected',trainIds:['train']},passRule:{mode:'none'}},{id:2,role:'main',direction:'up',left:'high',stopRule:{mode:'none'}},{id:3,role:'main',direction:'down',right:'high',stopRule:{mode:'none'}},{id:4,role:'main',direction:'down',right:'high',stopRule:{mode:'selected',trainIds:['train']},passRule:{mode:'none'}}]
 const net=buildRailNetwork(routes,{}, {'월롱':{type:'station',stationLayout:{trackCount:4,tracks}}})
 assert.equal(railStationDirectionLabel(net,'월롱','up'),'↑ 파주 방면');assert.equal(railStationDirectionLabel(net,'월롱','down'),'↓ 금촌 방면')
 const service={...row,path:['파주','월롱','금촌','월롱','파주'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,1,0,1,0],turnIndex:2,turnMode:'station',autoRoute:true}
 assert.deepEqual(automaticRailStationOptions(service,net,model,1),{pass:true,stop:true})
 assert.deepEqual(automaticRailStationOptions(service,net,model,3),{pass:true,stop:true})
 const plan=resolveRailTimetable(service,net,[model])
 assert.equal(plan.error,undefined);assert.equal(plan.calls[1].platformTrack,4);assert.equal(plan.calls[3].platformTrack,1)
})

test('local trains default to stopping at compatible stations and stale pass settings cannot block a stop-only station',()=>{
 assert.equal(railOperationStopChoice({pass:true,stop:true},undefined,'metro-local'),true)
 assert.equal(railOperationStopChoice({pass:true,stop:true},false,'metro-local'),false)
 assert.equal(railOperationStopChoice({pass:false,stop:true},false,'metro-local'),true)
 const a={id:'g',name:'경의선',stations:['월롱','금촌','금능']},n=buildRailNetwork([a],{}, {'금촌':{type:'station',stationLayout:{trackCount:2,tracks:[1,2].map(id=>({id,role:'main',left:'high',stopRule:{mode:'selected',trainIds:['train']},passRule:{mode:'none'}}))}}})
 const service={...row,path:['월롱','금촌','금능','금촌','월롱'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,0,0,0,0],turnIndex:2,autoRoute:true}
 const plan=resolveRailTimetable(service,n,[model]);assert.equal(plan.error,undefined);assert.equal(plan.row.dwell[1],1);assert.equal(plan.row.dwell[3],1)
})
test('automatic routing bypasses an intermediate station which allows neither a stop nor a pass',()=>{
 const a={id:'a',name:'직행',stations:['A','B','D']},b={id:'b',name:'우회',stations:['A','C','E','D']}
 const blocked={type:'station',stationLayout:{trackCount:2,tracks:[1,2].map(id=>({id,role:'main',left:'high',stopRule:{mode:'none'},passRule:{mode:'none'}}))}}
 const n=buildRailNetwork([a,b],{}, {B:blocked});assert.deepEqual(findRailTimetablePath(n,'A','D',model),['A','C','E','D'])
})
test('invalid prior automatic route does not prevent registration of an unrelated service',()=>{
 const a={id:'a',name:'기존',stations:['A','B','C']},b={id:'b',name:'신규',stations:['D','E']},blocked={type:'station',stationLayout:{trackCount:2,tracks:[1,2].map(id=>({id,role:'main',left:'high',stopRule:{mode:'none'},passRule:{mode:'none'}}))}}
 const n=buildRailNetwork([a,b],{}, {B:blocked}),old={...row,id:'old',path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,0,0,0,0],turnIndex:2,autoRoute:true,autoFleet:true,departure:''}
 const draft={...row,id:'new',path:['D','E','D'],legs:[{trackId:1,minutes:1},{trackId:2,minutes:1}],dwell:[0,0,0],turnIndex:1,departure:'',autoRoute:true,autoFleet:true}
 const saved=registerAutomaticRailOperation({railTimetables:[old]},draft,n,[model],at(9,0));assert.equal(saved.source.railTimetables.length,2);assert.equal(saved.skipped[0].id,'old');assert.equal(saved.schedule.id,'new');assert.equal(resolveRailTimetable(saved.schedule,n,[model]).error,undefined)
})

test('recalculation does not force a short independent railway to adopt a long corridor headway',()=>{
 const routes=[{id:'a',name:'단선 장거리',stations:['A','B']},{id:'b',name:'복선 단거리',stations:['C','D']}]
 const network=buildRailNetwork(routes,{[sectionKey('A','B')]:{...defaultTrackConfig(1),distanceKm:30},[sectionKey('C','D')]:{...defaultTrackConfig(2),distanceKm:2}})
 const base={...row,departure:'',dwell:[0,0,0],turnIndex:1,turnMinutes:2,autoRoute:true,autoFleet:true,headway:60}
 const slow={...base,id:'slow',name:'단선',path:['A','B','A'],legs:[{trackId:1,minutes:18,autoMinutes:true},{trackId:1,minutes:18,autoMinutes:true}]}
 const fast={...base,id:'fast',name:'복선',path:['C','D','C'],legs:[{trackId:1,minutes:2,autoMinutes:true},{trackId:2,minutes:2,autoMinutes:true}]}
 const result=rebalanceRailOperations({railTimetables:[slow,fast]},network,[model],at(9,0))
 const plans=result.source.railTimetables.map(s=>resolveRailTimetable(s,network,[model]))
 assert.ok(plans[0].headway>plans[1].headway)
 assert.ok(plans[1].headway<10)
 assert.equal(railTimetableConflicts(plans[0],[plans[1]]),null)
 assert.equal(railTimetableConflicts(plans[1],[plans[0]]),null)
})

test('shared mixed corridor can retain single-track spacing while increasing a dedicated double-track service',()=>{
 const names=['도라산','임진강','운천','문산','파주','월롱','금촌','금릉','서울역'],distances=[3,3,3,2,2.2,4.6,2,20],routes=[{id:'r',name:'경의선',stations:names}]
 const settings=Object.fromEntries(names.slice(1).map((n,i)=>[sectionKey(names[i],n),{...defaultTrackConfig(i<3?1:2),distanceKm:distances[i]}]))
 const net=buildRailNetwork(routes,settings),models=[{...model,id:'local',maxSpeed:100,cars:4},{...model,id:'express',kind:'metro-express',maxSpeed:120,cars:6}]
 const spans=[[0,3,'local'],[0,3,'express'],[3,8,'local'],[3,8,'express'],[0,8,'local']]
 const source={railTimetables:spans.map(([start,end,modelId],i)=>{const outward=names.slice(start,end+1),path=[...outward,...outward.slice(0,-1).reverse()];return {...row,id:'service'+i,name:'운행'+i,modelId,path,legs:path.slice(1).map(()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:path.map(()=>0),turnIndex:outward.length-1,turnMode:'station',departure:'',autoRoute:true,autoFleet:true,headway:60}})}
 const result=rebalanceRailOperations(source,net,models,at(19,18)),plans=result.source.railTimetables.map(r=>resolveRailTimetable(r,net,models))
 assert.ok(plans[2].headway<60||plans[3].headway<60)
 assert.ok(plans.every(p=>!railTimetableConflicts(p,plans.filter(q=>q!==p))))
})

test('route names alone are sufficient for a passenger service from origin to destination and return',()=>{
 const route={id:'simple',name:'기본 철도망',stations:['A','B','C','D']},net=buildRailNetwork([route])
 for(const platform of ['high','low']){
  const stock={...model,platform}
  const outward=findRailTimetablePath(net,'A','D',stock),path=[...outward,...outward.slice(0,-1).reverse()]
  assert.deepEqual(outward,route.stations)
  const service={...row,path,legs:path.slice(1).map(()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:path.map((_,i)=>i>0&&i<path.length-1?1:0),turnIndex:outward.length-1,turnMode:'station',turnTrack:1,autoRoute:true}
  for(let i=1;i<path.length-1;i++)assert.equal(automaticRailStationOptions(service,net,stock,i).stop,true)
  const plan=resolveRailTimetable(service,net,[stock]);assert.equal(plan.error,undefined)
  assert.ok(plan.row.legs.every(l=>l.minutes===1));assert.equal(plan.calls[plan.row.turnIndex].station,'D')
  assert.ok(plan.calls.slice(1,-1).every(c=>c.stop))
  assert.equal(activeRailTimetables([plan],at(9,1,30))[0].leg.to,'B')
  assert.equal(activeRailTimetables([plan],at(9,5,30))[0].leg.to,'D')
  assert.equal(activeRailTimetables([plan],at(9,9,30))[0].direction,'reverse')
 }
})
test('setting an explicit incompatible or absent platform still prevents a stop',()=>{
 const route={id:'simple',name:'명시 설정',stations:['A','B','C']},stock={...model,platform:'high'}
 const service={...row,path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,1,0,1,0],turnIndex:2,autoRoute:true}
 const noPlatform=buildRailNetwork([route],{}, {B:{type:'station',stationLayout:{trackCount:2,tracks:[1,2].map(id=>({id,role:'main',left:'none',right:'none'}))}}})
 const low=buildRailNetwork([route],{}, {B:{type:'station',platform:'low'}})
 for(const net of [noPlatform,low]){assert.equal(automaticRailStationOptions(service,net,stock,1).stop,false);assert.ok(resolveRailTimetable(service,net,[stock]).error)}
})

test('adding track beyond an existing service terminal preserves the old turnaround and running interval',()=>{
 const service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:2,minutes:1,autoMinutes:true}],dwell:[0,1,0],turnIndex:1,turnMode:'station',autoRoute:true,departure:'09:00'}
 const nodes={B:{type:'station',stationLayout:{trackCount:2,tracks:[{id:1,role:'main',direction:'down',left:'high'},{id:2,role:'main',direction:'up',left:'high'}]}}}
 const old=buildRailNetwork([{id:'r',name:'선',stations:['A','B']}],{},nodes),next=buildRailNetwork([{id:'r',name:'선',stations:['A','B','C']}],{},nodes)
 const before=resolveRailTimetable(service,old,[model]),after=resolveRailTimetable(service,next,[model])
 assert.equal(before.error,undefined);assert.equal(after.error,undefined);assert.deepEqual(after.calls,before.calls)
 assert.equal(activeRailTimetables([after],at(9,1,30))[0].id,activeRailTimetables([before],at(9,1,30))[0].id)
 assert.ok(after.intervals.some(i=>i.terminalArrivalTrack))
 const point=name=>({x:['A','B','C'].indexOf(name)*142,y:50}),graphics=railStationDecorations(next,railStationProfiles(next),point,new Map([['B',new Set([sectionKey('A','B')])]]))
 assert.ok(graphics.crossovers.some(c=>c.name==='B'&&c.terminal));assert.ok(!graphics.endStops.some(c=>c.id.startsWith('B:terminal')))
})
test('inserting a station preserves existing shared routes, single-track configuration and recorded operating endpoints',()=>{
 const oldKey=sectionKey('A','B'),route={id:'r',name:'공용',stations:['A','B','C']},reverse={id:'q',name:'역순 공용',stations:['B','A']}
 const service={...row,path:['A','B','C','B','A'],legs:[{trackId:1,minutes:2},{trackId:1,minutes:1},{trackId:2,minutes:1},{trackId:1,minutes:2}],dwell:[0,0,0,0,0],turnIndex:2,autoRoute:true,departure:'09:00'}
 const source={railRoutes:[route,reverse],railSegmentSettings:{[oldKey]:{...defaultTrackConfig(1),from:'A',to:'B',distanceKm:2}},railTimetables:[service],railTrains:[model]}
 const saved=upsertRailRoute(source,{...route,stations:['A','X','B','C'],distances:{[sectionKey('A','X')]:1,[sectionKey('X','B')]:1}})
 assert.deepEqual(saved.railRoutes[1].stations,['B','X','A'])
 assert.equal(saved.railSegmentSettings[sectionKey('A','X')].trackCount,1);assert.equal(saved.railSegmentSettings[sectionKey('X','B')].trackCount,1)
 assert.deepEqual(saved.railTimetables[0].path,['A','X','B','C','B','X','A']);assert.equal(saved.railTimetables[0].turnIndex,3)
 const net=buildRailNetwork(saved.railRoutes,saved.railSegmentSettings),plan=resolveRailTimetable(saved.railTimetables[0],net,[model])
 assert.equal(plan.error,undefined);assert.equal(plan.calls[plan.row.turnIndex].station,'C');assert.equal(plan.row.dwell[1],0)
 assert.deepEqual(source.railTimetables[0].path,['A','B','C','B','A'])
})

test('an active outbound train continues into an explicitly extended service before the new repeating fleet starts',()=>{
 const route={id:'r',name:'연장선',stations:['A','B','C']},net=buildRailNetwork([route]),now=at(9,0,30)
 const previous={...row,id:'service-extension',name:'A-B',departure:'',enabled:true,path:['A','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:2,minutes:1,autoMinutes:true}],dwell:[0,0,0],turnIndex:1,turnMode:'station',turnMinutes:2,turnTrack:1,autoRoute:true,autoFleet:true,headway:10,formationCars:[4],anchorAt:at(9,0)}
 const draft={...previous,name:'A-C',path:['A','B','C','B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,0,0,0,0],turnIndex:2}
 const old=resolveRailTimetable(previous,net,[model]),moving=activeRailTimetables([old],now)[0]
 assert.ok(moving)
 const saved=registerAutomaticRailOperation({railTimetables:[previous]},draft,net,[model],now),plan=resolveRailTimetable(saved.schedule,net,[model])
 assert.ok(saved.schedule.continuation);assert.equal(saved.schedule.continuation.trainId,moving.id)
 const continued=activeRailTimetables([plan],now).find(t=>t.id===moving.id)
 assert.equal(continued.leg.from,moving.leg.from);assert.equal(continued.leg.to,moving.leg.to);assert.equal(continued.progress,moving.progress);assert.equal(continued.cars,4)
 const extended=activeRailTimetables([plan],at(9,1,30)).find(t=>t.id===moving.id)
 assert.equal(extended.leg.to,'C');assert.equal(extended.destination,'C행')
 assert.ok(saved.schedule.anchorAt>=saved.schedule.continuation.until)
})

test('construction extension remains unavailable as a destination until opened, existing terminal stays operational',()=>{
 const route={id:'r',name:'연장',stations:['A','B']},old={...row,path:['A','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:2,minutes:1,autoMinutes:true}],dwell:[0,0,0],turnIndex:1,turnMode:'station',autoRoute:true}
 const source={railRoutes:[route],railTimetables:[old]},added=upsertRailRoute(source,{...route,stations:['A','B','C'],newStationsUnderConstruction:true}),net=buildRailNetwork(added.railRoutes,added.railSegmentSettings,added.railNodeSettings)
 assert.equal(net.stations.find(n=>n.name==='C').type,'construction');assert.equal(net.stations.find(n=>n.name==='B').type,'station')
 assert.deepEqual(findRailTimetablePath(net,'A','C',model),[]);assert.equal(resolveRailTimetable(added.railTimetables[0],net,[model]).error,undefined)
 const open=buildRailNetwork(added.railRoutes,added.railSegmentSettings,{...added.railNodeSettings,C:{type:'station'}})
 assert.deepEqual(findRailTimetablePath(open,'A','C',model),['A','B','C'])
})
test('a construction station inserted into an operating line is traversed without a passenger stop',()=>{
 const route={id:'r',name:'공용',stations:['A','B']},service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:1},{trackId:2,minutes:1}],dwell:[0,0,0],turnIndex:1,autoRoute:true}
 const saved=upsertRailRoute({railRoutes:[route],railTimetables:[service]},{...route,stations:['A','X','B'],newStationsUnderConstruction:true}),net=buildRailNetwork(saved.railRoutes,saved.railSegmentSettings,saved.railNodeSettings),plan=resolveRailTimetable(saved.railTimetables[0],net,[model])
 assert.equal(plan.error,undefined);assert.equal(plan.calls[1].station,'X');assert.equal(plan.calls[1].stop,false);assert.deepEqual(automaticRailStationOptions(plan.row,net,model,1),{pass:true,stop:false})
})

test('former terminal crossover only stays until the last old outbound train clears the departure switch',()=>{
 const routes=[{id:'r',name:'연장',stations:['A','B','C']}],net=buildRailNetwork(routes),old={...row,id:'old',departure:'09:00',path:['A','B','A'],legs:[{trackId:1,minutes:2},{trackId:2,minutes:2}],dwell:[0,0,0],turnIndex:1,turnMode:'station',turnMinutes:2}
 const p=resolveRailTimetable(old,net,[model]),fake={row:{retiring:{row:old,cutoffAt:at(9,0,30),until:at(9,6)}},retiringPlan:p}
 assert.equal(railRetiringTerminalNeeded(fake,at(9,1)),true)
 assert.equal(railRetiringTerminalNeeded(fake,at(9,4,15)),true)
 assert.equal(railRetiringTerminalNeeded(fake,at(9,5,30)),false)
})

test('operation groups organize the display without changing any schedule or fleet metadata',()=>{
 const a={...row,id:'local',name:'기본',group:'경의선',anchorAt:undefined},b={...row,id:'local2',name:'자동'},c={...row,id:'another',name:'별도',group:'공항철도'}
 const source={railRoutes:[route],railTrains:[model],railTimetables:[a,b,c]}
 const groups=groupedRailOperations(source.railTimetables,[model]);assert.deepEqual(groups.map(g=>g.name),['경의선','공항철도','지하철 완행'])
 assert.equal(railOperationGroup(b,[model]),'지하철 완행')
 const changed=updateRailOperationGroup(source,'local2','경의선')
 const expected=normalizeRailTimetable({...b,group:'경의선'})
 assert.deepEqual(changed.railTimetables[1],expected)
 assert.deepEqual(changed.railTimetables[0],normalizeRailTimetable(a))
 assert.deepEqual(normalizeRailNetworkDraft(changed).railTimetables.map(t=>t.group),['경의선','경의선','공항철도'])
 assert.equal(updateRailOperationGroup(changed,'local2','').railTimetables[1].group,undefined)
})

test('transfer group survives publication and cannot create a railway path',()=>{
 const routes=[{id:'g',name:'경의선',stations:['곡산','대곡','능곡']},{id:'s',name:'교외선',stations:['대곡(교외선)','원릉']}]
 const data=normalizeRailNetworkDraft({railRoutes:routes,railNodeSettings:{대곡:{type:'station',transferGroup:'대곡'},'대곡(교외선)':{type:'station',transferGroup:'대곡'}},railTrains:[model],railTimetables:[]})
 assert.equal(data.railNodeSettings.대곡.transferGroup,'대곡')
 assert.equal(data.railNodeSettings['대곡(교외선)'].transferGroup,'대곡')
 const net=buildRailNetwork(data.railRoutes,data.railSegmentSettings,data.railNodeSettings)
 assert.deepEqual(findRailTimetablePath(net,'곡산','능곡',model),['곡산','대곡','능곡'])
 assert.deepEqual(findRailTimetablePath(net,'곡산','원릉',model),[])
 assert.deepEqual(findRailTimetablePath(net,'대곡(교외선)','원릉',model),['대곡(교외선)','원릉'])
})

test('automatic operations select only valid stops and reserve the chosen track in both directions',()=>{
 const routes=[{id:'r',name:'복선',stations:['A','B','C']}],nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:6,tracks:[{id:1,direction:'down',left:'high'},{id:2,direction:'down',left:'high'},{id:3,direction:'down',left:'low'},{id:4,direction:'up',left:'high',stopRule:{mode:'none'}},{id:5,direction:'up',left:'high'},{id:6,direction:'up',left:'high'}]}},C:{type:'station',platform:'high'}}
 const net=buildRailNetwork(routes,{},nodes),service={...row,id:'auto-stops',path:['A','B','C','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:1,minutes:1,autoMinutes:true},{trackId:2,minutes:1,autoMinutes:true},{trackId:2,minutes:1,autoMinutes:true}],dwell:[0,1,0,1,0],turnIndex:2,turnMode:'station',turnMinutes:1,autoRoute:true,stopTracks:[0,2,0,5,0]}
 assert.deepEqual(automaticRailStopTrackChoices(service,net,model,1).map(t=>t.id),[1,2])
 assert.deepEqual(automaticRailStopTrackChoices(service,net,model,3).map(t=>t.id),[5,6])
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined)
 assert.equal(plan.calls[1].platformTrack,2);assert.equal(plan.calls[3].platformTrack,5)
 assert.equal(plan.intervals.find(i=>!i.dwell&&i.arrivalVisit===1).arrivalStationTrack,2)
 assert.equal(plan.intervals.find(i=>!i.dwell&&i.originVisit===1).originStationTrack,2)
 assert.equal(plan.flexVisits.some(v=>v.id==='s:1'||v.id==='s:3'),false)
 const auto=resolveRailTimetable({...service,stopTracks:[0,0,0,0,0]},net,[model]);assert.equal(auto.error,undefined);assert.ok(auto.flexVisits.some(v=>v.id==='s:1'))
 assert.ok(resolveRailTimetable({...service,stopTracks:[0,3,0,5,0]},net,[model]).error)
 const stored=normalizeRailNetworkDraft({railRoutes:routes,railNodeSettings:nodes,railTrains:[model],railTimetables:[service]});assert.deepEqual(stored.railTimetables[0].stopTracks,[0,2,0,5,0])
 const extended=upsertRailRoute(stored,{...routes[0],stations:['A','X','B','C']});assert.deepEqual(extended.railTimetables[0].stopTracks,[0,0,2,0,5,0,0])
})

test('automatic terminal stop selection uses only the platforms connected to its turnback',()=>{
 const routes=[{id:'terminal',name:'회차',stations:['A','B']}],nodes={A:{type:'station',platform:'high'},B:{type:'station',stationLayout:{trackCount:3,tracks:[1,2,3].map(id=>({id,role:'main',left:'high'})),turnbacks:{down:{count:1,approach:'@terminal:down',trackIds:[1,2]}}}}}
 const net=buildRailNetwork(routes,{[sectionKey('A','B')]:defaultTrackConfig(1)},nodes),service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:1,minutes:1,autoMinutes:true}],turnIndex:1,turnMode:'down',turnWaitOnly:true,dwell:[0,1,0],autoRoute:true,autoFleet:true,stopTracks:[0,2,0]}
 assert.deepEqual(automaticRailStopTrackChoices(service,net,model,1).map(t=>t.id),[1,2])
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined);assert.equal(plan.calls[1].platformTrack,2)
 const live=activeRailTimetables([plan],at(9,1,30))[0];assert.equal(live.leg.arrivalStationTrack,2)
 assert.ok(resolveRailTimetable({...service,stopTracks:[0,3,0]},net,[model]).error)
 const result=rebalanceRailOperations({railTimetables:[service]},net,[model],at(9,0))
 assert.deepEqual(result.source.railTimetables[0].stopTracks,[0,2,0])
 assert.equal(resolveRailTimetable(result.source.railTimetables[0],net,[model]).calls[1].platformTrack,2)
})

test('both terminal arrivals can use a chosen compatible platform even without passenger dwell',()=>{
 const routes=[{id:'terminal',name:'회차',stations:['A','B']}],stationLayout={trackCount:3,tracks:[1,2,3].map(id=>({id,role:'main',left:'high'}))},nodes={A:{type:'station',stationLayout},B:{type:'station',stationLayout}}
 const net=buildRailNetwork(routes,{[sectionKey('A','B')]:defaultTrackConfig(1)},nodes)
 const service={...row,path:['A','B','A'],legs:[{trackId:1,minutes:1,autoMinutes:true},{trackId:1,minutes:1,autoMinutes:true}],turnIndex:1,turnMode:'station',turnWaitOnly:true,dwell:[0,0,0],autoRoute:true,stopTracks:[0,2,3]}
 assert.deepEqual(automaticRailStopTrackChoices(service,net,model,1).map(t=>t.id),[1,2,3])
 assert.deepEqual(automaticRailStopTrackChoices(service,net,model,2).map(t=>t.id),[1,2,3])
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined)
 assert.deepEqual(plan.row.dwell,[0,0,0]);assert.equal(plan.calls[1].platformTrack,2);assert.equal(plan.calls[2].platformTrack,3)
 assert.equal(activeRailTimetables([plan],at(9,2))[0].leg.arrivalStationTrack,2)
 assert.equal(activeRailTimetables([plan],at(9,4,30))[0].leg.arrivalStationTrack,3)
 assert.equal(plan.flexVisits.some(v=>v.id==='s:1'||v.id==='s:2'),false)
 assert.ok(resolveRailTimetable({...service,stopTracks:[0,2,4]},net,[model]).error)
})

test('eight-track branch station keeps inner and outer paths physically separate and persists its wiring',()=>{
 const routes=[{id:'g',name:'경의선',stations:['A','B','G']},{id:'s',name:'서해선',stations:['B','S']}],ids=['A','G','S'].map(n=>sectionKey('B',n)),all=defaultTrackConfig(4);all.tracks=all.tracks.map(t=>({...t,types:['전철']}))
 const segments=Object.fromEntries(ids.map(id=>[id,all]))
 const rowOf=(sectionId,stationIds,trackIds)=>({sectionId,lanes:stationIds.map((stationTrackId,i)=>({stationTrackId,trackId:trackIds[i]}))})
 const layout={trackCount:8,tracks:Array.from({length:8},(_,i)=>({id:i+1,direction:i%2?'up':'down',left:'high'})),approachLinks:[rowOf(ids[0],[1,2,3,4,5,6,7,8],[1,2,1,2,3,4,3,4]),rowOf(ids[1],[1,2,7,8],[1,2,3,4]),rowOf(ids[2],[3,4,5,6],[1,2,3,4])]}
 const source=normalizeRailNetworkDraft({railRoutes:routes,railNodeSettings:{B:{type:'station',stationLayout:layout}},railSegmentSettings:segments,railTrains:[model],railTimetables:[]})
 const net=buildRailNetwork(source.railRoutes,source.railSegmentSettings,source.railNodeSettings),b=net.stations.find(n=>n.name==='B'),leg=(to,id)=>({sectionId:sectionKey('B',to),trackCount:4,trackId:id,from:'B',to,travelDirection:'down'})
 assert.deepEqual(railStationAccessibleTracks(b,leg('G',1),net.sections,model,'pass'),[1])
 assert.deepEqual(railStationAccessibleTracks(b,leg('S',1),net.sections,model,'pass'),[3])
 assert.deepEqual(railStationAccessibleTracks(b,leg('G',3),net.sections,model,'pass'),[7])
 const service=(to,stop)=>({...row,path:['A','B',to,'B','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,1,0,1,0],turnIndex:2,turnMode:'station',autoRoute:true,stopTracks:[0,stop,0,0,0]})
 const g=resolveRailTimetable(service('G',7),net,[model]),s=resolveRailTimetable(service('S',5),net,[model])
 assert.equal(g.error,undefined);assert.equal(g.calls[1].platformTrack,7);assert.equal(s.error,undefined);assert.equal(s.calls[1].platformTrack,5)
 assert.ok(resolveRailTimetable(service('S',7),net,[model]).error)
 assert.ok(resolveRailTimetable({...service('S',0),path:['G','B','S','B','G']},net,[model]).error)
 const profiles=railStationProfiles(net),point=name=>({x:name==='A'?0:name==='B'?150:300,y:name==='S'?200:0}),out=net.sections.find(e=>e.id===ids[1]),points=railTrackPoints(out,5,point,profiles)
 assert.equal(points[0].y,profiles.get('B').tracks.find(t=>t.id===7).offset)
 const gmove=g.intervals.find(l=>!l.dwell&&l.from==='B'&&l.to==='G');assert.equal(railLegPoints(out,gmove,point,null,profiles)[0].y,profiles.get('B').tracks.find(t=>t.id===7).offset)
 const extended=upsertRailRoute(source,{...routes[0],stations:['A','X','B','G']});assert.ok(extended.railNodeSettings.B.stationLayout.approachLinks.some(r=>r.sectionId===sectionKey('B','X')))
})

test('a waypoint uses its drawn non-stopping junction lanes',()=>{
 const routes=[{id:'trunk',name:'본선',stations:['A','J','B']},{id:'branch',name:'분기',stations:['J','C']}],ids=['A','B','C'].map(n=>sectionKey(n,'J'))
 const settings=Object.fromEntries(ids.map(id=>[id,defaultTrackConfig(2)]))
 const links=(sectionId,lanes)=>({sectionId,lanes:lanes.map(([stationTrackId,trackId])=>({stationTrackId,trackId}))})
 const nodes={J:{type:'junction',stationLayout:{trackCount:4,tracks:[{id:1,direction:'down'},{id:2,direction:'up'},{id:3,direction:'down'},{id:4,direction:'up'}],approachLinks:[links(ids[0],[[1,1],[2,2],[3,1],[4,2]]),links(ids[1],[[1,1],[2,2]]),links(ids[2],[[3,1],[4,2]])]}}}
 const net=buildRailNetwork(routes,settings,nodes),service={...row,path:['A','J','C','J','A'],legs:Array.from({length:4},()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:[0,0,0,0,0],turnIndex:2,turnMode:'station',autoRoute:true}
 const plan=resolveRailTimetable(service,net,[model]);assert.equal(plan.error,undefined)
 assert.equal(plan.calls[1].stop,false);assert.equal(plan.calls[1].platformTrack,3);assert.equal(plan.calls[3].platformTrack,4)
 assert.equal(railStationProfiles(net).get('J').type,'junction')
 assert.equal(railStationDecorations(net,railStationProfiles(net),name=>({x:name==='A'?0:name==='J'?150:300,y:name==='C'?200:0})).platforms.filter(p=>p.id.startsWith('J:')).length,0)
})
