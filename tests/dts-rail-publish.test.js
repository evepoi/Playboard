import test from 'node:test'
import assert from 'node:assert/strict'
import {mergeRailStaging} from '../scripts/publish-rail-formations.mjs'
const car={name:'차량',role:'lead',count:1,sourcePath:'src/locomotive/test.png',crop:{x:221,y:0,w:32,h:14},direction:7,spriteSet:'set_test',chromaKey:true}
const f=name=>({name,source:{repository:'DTS-NewGRF/DTS_World',revision:'a'.repeat(40)},order:'left-to-right',formations:{forward:{direction:7,travel:'left',vehicles:[car]},reverse:{direction:7,travel:'right',vehicles:[car]}}})
const row=(n,id='a'.repeat(64))=>({save_id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),formation_id:id,saved_at:n,payload:JSON.stringify(f('편성 '+n)),user_id:'private'})
test('nightly merge publishes the newest revision per formation and excludes private account identifiers',()=>{
 const {output,ack}=mergeRailStaging([row(1),row(2)],[])
 assert.equal(output.length,1);assert.equal(output[0].name,'편성 2');assert.equal(output[0].user_id,undefined);assert.equal(ack.length,2)
 const replay=mergeRailStaging([row(1),row(2)],output)
 assert.deepEqual(replay.output,output)
})
test('nightly merge never replaces existing newer revision with an older retry',()=>{
 const latest=mergeRailStaging([row(3)],[]).output
 assert.deepEqual(mergeRailStaging([row(1)],latest).output,latest)
})

test('nightly merge preserves optional configured operating speed and older saves',()=>{
 const entry=row(4);entry.payload=JSON.stringify({...f('speed'),speedKmh:300})
 assert.equal(mergeRailStaging([entry],[]).output[0].speedKmh,300)
 const legacy=mergeRailStaging([row(1)],[]).output[0]
 assert.equal(legacy.speedKmh,undefined)
 entry.payload=JSON.stringify({...f('invalid speed'),speedKmh:601})
 assert.throws(()=>mergeRailStaging([entry],[]),/Invalid formation/)
})

test('deletion removes only the selected formation and survives save replay and later recreation',()=>{
 const other=row(2,'b'.repeat(64)),first=row(1),deleted={...row(3),payload:JSON.stringify({deleted:true})}
 const published=mergeRailStaging([first,other],[]).output
 const result=mergeRailStaging([deleted],published)
 assert.equal(result.output.length,1);assert.equal(result.output[0].id,other.formation_id);assert.deepEqual(result.ack,[deleted.save_id])
 assert.deepEqual(mergeRailStaging([first,deleted],result.output).output,result.output)
 assert.equal(mergeRailStaging([deleted,row(4)],result.output).output.length,2)
})
