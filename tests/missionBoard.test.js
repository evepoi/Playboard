import {test} from 'node:test'
import assert from 'node:assert/strict'
import {missions,offersAt,assign,statusAt,advance,acceptOffer,blankBoard} from '../src/lib/missionBoard.js'
const ms=(text)=>Date.parse(text+'+09:00')
const t=ms('1990-01-01T07:00:00')
const zero=()=>0
test('20 fields make five different four-card boards',()=>{
 const ids=new Set(Array.from({length:5},(_,i)=>offersAt(t,t+i*7200000)).flat().map(o=>o.template.id))
 assert.equal(ids.size,20)
 assert.equal(new Set(missions.map(m=>m.field)).size,20)
})
test('all missions recruit and finish within an eligible work window',()=>{
 for(const template of missions)for(const hour of [0,7,12,23])for(const roll of [0,.999]){
  const now=t+hour*3600000,r=assign({id:'0:'+template.id,template},now,()=>roll)
  assert.equal(statusAt(r,now).filled,0)
  assert.equal(statusAt(r,r.readyAt).filled,template.people)
  assert.ok(r.readyAt<=r.beginsAt)
  const localMinutes=(time)=>(((time+9*3600000)%86400000)+86400000)%86400000/60000
  assert.ok(localMinutes(r.beginsAt)>=template.open*60)
  assert.ok(localMinutes(r.endsAt)<=template.close*60)
  assert.ok((r.endsAt-r.beginsAt)/60000>=template.min)
  assert.ok((r.endsAt-r.beginsAt)/60000<=template.max)
  assert.equal(statusAt(r,r.endsAt-1).label,'진행 중')
  assert.equal(statusAt(r,r.endsAt).label,'완료')
 }
})
test('repeat clicks do not duplicate work or XP and completed work stays finished',()=>{
 const [o]=offersAt(t,t), b=acceptOffer(blankBoard(),o,t,zero)
 assert.equal(acceptOffer(b,o,t,zero),b)
 const d=advance(b,t+86400000)
 assert.equal(d.active.length,0)
 assert.equal(d.xp['물류'],5)
 assert.equal(advance(d,t+2*86400000),d)
 assert.equal(acceptOffer(d,o,t,zero),d)
})
