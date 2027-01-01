import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {scheduleProgress,projectCountdown,visibleProjectQueue} from '../src/lib/luna-project-schedule.mjs'
const projects=JSON.parse(await readFile(new URL('../src/data/project-entries.json',import.meta.url),'utf8'))
const sample={fictional:true,schedule:[['10:00','12:00'],['14:00','14:40'],['16:30','17:00']].map(([start,end],index)=>({id:'fixture-'+index,title:'일정 '+index,startsAt:'2027-01-02T'+start+':00+09:00',endsAt:'2027-01-02T'+end+':00+09:00'}))}
const at=t=>Date.parse('2027-01-02T'+t+':00+09:00')
test('fictional sample project has ordered realistic schedule',()=>{
 assert.equal(sample.fictional,true)
 const s=scheduleProgress(sample.schedule,at('09:00'))
 assert.equal(s.status,'upcoming');assert.equal(s.progress,0);assert.equal(s.rows.length,3)
 assert.equal(s.start,at('10:00'));assert.equal(s.end,at('17:00'))
})
test('progress advances in scheduled intervals, pauses between them, ends at 100%',()=>{
 let s=scheduleProgress(sample.schedule,at('11:00'))
 assert.equal(s.status,'active');assert.equal(s.rows[0].status,'active')
 assert.ok(Math.abs(s.progress-100*60/190)<0.00001)
 assert.equal(scheduleProgress(sample.schedule,at('12:30')).progress,scheduleProgress(sample.schedule,at('13:30')).progress)
 assert.equal(scheduleProgress(sample.schedule,at('17:00')).progress,100)
 assert.equal(scheduleProgress(sample.schedule,at('17:30')).status,'ended')
})
test('invalid time entries are ignored safely',()=>{
 assert.equal(scheduleProgress([{startsAt:'bad',endsAt:'bad'}],0).status,'unscheduled')
})

test('countdown switches from start to deadline and stops at end',()=>{
 const statusAt=now=>projectCountdown(scheduleProgress(sample.schedule,now),now)
 assert.deepEqual(statusAt(at('09:00')),{label:'시작까지',text:'01:00:00'})
 assert.deepEqual(statusAt(at('10:00')),{label:'마감까지',text:'07:00'})
 assert.deepEqual(statusAt(at('13:00')),{label:'마감까지',text:'04:00'})
 assert.deepEqual(statusAt(at('16:59')+59000),{label:'마감까지',text:'00:00:01'})
 assert.equal(statusAt(at('17:00')),null)
})
test('countdown uses D-day for at least 24 hours and seconds inside two hours',()=>{
 const start=at('10:00'),end=at('17:00')
 const state={status:'upcoming',start,end}
 assert.equal(projectCountdown(state,start-86400000).text,'D-1')
 assert.equal(projectCountdown(state,start-90000000).text,'D-2')
 assert.equal(projectCountdown(state,start-9*3600000).text,'09:00')
 assert.equal(projectCountdown(state,start-7200000).text,'02:00:00')
 assert.equal(projectCountdown(state,start-1000).text,'00:00:01')
 assert.equal(projectCountdown({status:'unscheduled'},start),null)
})

test('projects are appended chronologically without overlapping prior projects',()=>{
 let previousEnd=-Infinity
 const ids=new Set()
 for(const project of projects){
  assert.equal(project.fictional,true);assert.ok(!ids.has(project.id));ids.add(project.id)
  const state=scheduleProgress(project.schedule,0)
  assert.equal(state.rows.length,project.schedule.length);assert.ok(state.start>=previousEnd)
  let last=-Infinity
  for(const row of state.rows){assert.ok(row.start>=last);last=row.end}
  previousEnd=state.end
 }
})
test('multi-day project includes all detailed tasks in its progress calculation',()=>{
 const schedule=Array.from({length:9},(_,i)=>({id:'multi-'+i,title:'일정 '+i,startsAt:'2027-01-'+String(3+Math.floor(i/3)).padStart(2,'0')+'T'+String(9+(i%3)*2).padStart(2,'0')+':00:00+09:00',endsAt:'2027-01-'+String(3+Math.floor(i/3)).padStart(2,'0')+'T'+String(10+(i%3)*2).padStart(2,'0')+':00:00+09:00'}))
 const state=scheduleProgress(schedule,Date.parse('2027-01-04T12:30:00+09:00'))
 assert.equal(state.rows.length,9);assert.equal(state.status,'active')
 assert.ok(state.progress>0&&state.progress<100)
 assert.equal(scheduleProgress(schedule,state.end).progress,100)
})

test('project card uses third row as disclosure when more than three schedules exist',async()=>{
 const card=await readFile(new URL('../src/components/LunaProjectCard.vue',import.meta.url),'utf8')
 assert.ok(card.includes('state.rows.slice(0,state.rows.length>3?2:3)'));assert.ok(card.includes('state.rows.slice(2)'))
 assert.ok(card.includes('<details v-if="state.rows.length>3"'))
})

test('ended projects leave display queue and remaining project numbers shift automatically',()=>{
 const first=projects[0],second=projects[1]
 const firstState=scheduleProgress(first.schedule,0),secondState=scheduleProgress(second.schedule,0)
 assert.equal(visibleProjectQueue(projects,firstState.start-1)[0].id,first.id)
 assert.equal(visibleProjectQueue(projects,firstState.end)[0].id,second.id)
 const last=secondState.end
 assert.ok(!visibleProjectQueue(projects,last).some(p=>p.id===second.id))
 assert.equal(projects[0].id,first.id)
})
