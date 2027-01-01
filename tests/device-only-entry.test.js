import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
test('Playboard runs locally, with login and deliberate save actions only, no worker polling',async()=>{
 const app=await readFile(new URL('../src/App.vue',import.meta.url),'utf8')
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 const property=await readFile(new URL('../src/components/PropertyBoard.vue',import.meta.url),'utf8')
 assert.match(app,/standardClock=\(\)=>clock.now\(\)/)
 assert.match(app,/API\+'\/api\/time'/)
 assert.match(world,/표준시간/)
 assert.match(app,/await synchronizeLogin\(\)/)
 assert.match(app,/\/api\/save/)
 assert.doesNotMatch(app,/setInterval|\/api\/property\/state/)
 assert.doesNotMatch(world,/propertyRequest|serverEstate|BroadcastChannel|accountMode|props.readOnly/)
 assert.match(world,/localStorage.setItem\(KEY/)
 assert.doesNotMatch(property,/workers.dev|fetch\(/)
 assert.match(property,/propertyMarket\(props.now\)/)
 assert.match(property,/starterJobs\(props.now\)/)
})
