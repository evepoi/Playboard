import test from 'node:test'
import assert from 'node:assert/strict'
import {formationFile,formationsForFile} from '../src/lib/dts-file-formations.mjs'
const a='src/locomotive/AGV/AGV.png',b='src/locomotive/KTX/KTX.png'
const record=(path,savedAt,name)=>({savedAt,formation:{name,formations:{forward:{vehicles:[{sourcePath:path}]},reverse:{vehicles:[{sourcePath:path}]}}}})
test('select only the chosen image file and restore latest matching fixed formation',()=>{
 const rows=[record(a,1,'AGV first'),record(b,3,'KTX'),record(a,2,'AGV latest')]
 assert.deepEqual(formationsForFile(rows,a).map(r=>r.formation.name),['AGV latest','AGV first'])
 assert.deepEqual(formationsForFile(rows,b).map(r=>r.formation.name),['KTX'])
 assert.deepEqual(formationsForFile(rows,'unknown'),[])
 assert.equal(formationFile(rows[0]),a)
})
