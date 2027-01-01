import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {scheduleProgress} from '../src/lib/luna-project-schedule.mjs'
const sample=JSON.parse(await readFile(new URL('../src/data/project-entries.json',import.meta.url),'utf8'))[0]
const at=t=>Date.parse('2027-01-02T'+t+':00+09:00')
test('fictional drama project has ordered realistic schedule, scheduled for Jan 2',()=>{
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
