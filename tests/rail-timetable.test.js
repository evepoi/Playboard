import test from 'node:test'
import assert from 'node:assert/strict'
import {buildRailNetwork,sectionKey} from '../src/lib/rail-network.mjs'
import {normalizeRailNetworkDraft} from '../worker/src/rail-network-stage.mjs'
import {resolveRailTimetable,activeRailTimetables,upsertRailTimetable,railTimetableConflicts,normalizeRailTimetable,formatRailTime} from '../src/lib/rail-timetable.mjs'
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
