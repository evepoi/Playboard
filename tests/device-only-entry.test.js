import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
test('Playboard entry uses device time, no Google auth, cloud save or synchronization',async()=>{
 const app=await readFile(new URL('../src/App.vue',import.meta.url),'utf8')
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 const property=await readFile(new URL('../src/components/PropertyBoard.vue',import.meta.url),'utf8')
 assert.match(app,/deviceClock=\(\)=>Date.now\(\)/)
 assert.doesNotMatch(app,/accounts.google.com|\/api\/auth|\/api\/save|accountMode/)
 assert.doesNotMatch(world,/propertyRequest|serverEstate|BroadcastChannel|accountMode|props.readOnly/)
 assert.match(world,/localStorage.setItem\(KEY/)
 assert.doesNotMatch(property,/workers.dev|fetch\(/)
 assert.match(property,/propertyMarket\(props.now\)/)
 assert.match(property,/starterJobs\(props.now\)/)
})
