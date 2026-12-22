import {test} from 'node:test'
import assert from 'node:assert/strict'
import {projectCatalog} from '../src/lib/projectCatalog.js'
import {projectOffers, projectStatus, acceptProject, advanceProjects, blankProjects} from '../src/lib/projectBoard.js'

const t=Date.parse('1990-01-01T07:00:00+09:00')
const zero=()=>0
test('project data supports cross-field and single-field larger projects',()=>{
 assert.equal(projectCatalog.length,3)
 assert.equal(new Set(projectCatalog[0].stages.map(s=>s.field)).size,3)
 assert.equal(new Set(projectCatalog[2].stages.map(s=>s.field)).size,1)
})
test('one acceptance schedules every stage after its prerequisite',()=>{
 for(const offer of projectOffers(t)){
  const b=acceptProject(blankProjects(),offer,t,zero)
  const r=b.active[0]
  assert.equal(projectStatus(r,t).label,'모집 중')
  assert.equal(projectStatus(r,r.stages[0].beginsAt).label,'진행 중')
  for(let i=1;i<r.stages.length;i++){
   assert.equal(r.stages[i].acceptedAt,r.stages[i-1].endsAt)
   assert.ok(r.stages[i].beginsAt>=r.stages[i].acceptedAt+r.stages[i].people*60000)
   const next=projectStatus(r,r.stages[i-1].endsAt)
   assert.equal(next.index,i);assert.equal(next.filled,0)
  }
  assert.equal(acceptProject(b,offer,t,zero),b)
 }
})
test('skipped offline phases settle by field once, without another click',()=>{
 const o=projectOffers(t)[0],b=acceptProject(blankProjects(),o,t,zero)
 const r=b.active[0]
 const partial=advanceProjects(b,r.stages[0].endsAt)
 assert.deepEqual(partial.xp,{물류:20})
 assert.equal(partial.active[0].earned,1)
 const done=advanceProjects(partial,r.stages.at(-1).endsAt)
 assert.equal(done.active.length,0)
 assert.deepEqual(done.xp,{물류:20,건설:30,전력:10})
 assert.equal(done.recent.length,1)
 assert.equal(advanceProjects(done,r.stages.at(-1).endsAt+90000000),done)
 assert.equal(acceptProject(done,o,t,zero),done)
})
test('time-bound offers change without a menu',()=>{
 const night=Date.parse('1990-01-01T23:00:00+09:00')
 assert.ok(projectOffers(t).some(o=>o.template.id==='road-reopen'))
 assert.ok(!projectOffers(night).some(o=>o.template.id==='road-reopen'))
})
