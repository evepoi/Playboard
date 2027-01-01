import test from 'node:test'
import assert from 'node:assert/strict'
import {runTiming,validRunSpeed,passTravelSeconds} from '../src/lib/rail-run-preview.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
test('configured speed affects travel duration but preserves a two-second turnaround gap',()=>{
 const slow=runTiming(80),fast=runTiming(300)
 assert.ok(slow.duration>fast.duration)
 assert.equal(slow.entryDelay,2);assert.equal(fast.entryDelay,2)
 assert.ok(fast.passingDelay>fast.entryDelay)
 assert.ok(fast.passingDelay+fast.passingDuration<fast.entryDelay+fast.duration)
 assert.ok(Math.abs(passTravelSeconds(150,600,150)-passTravelSeconds(300,600,150)*2)<1e-9)
 assert.ok(Math.abs(passTravelSeconds(300,600,150)-passTravelSeconds(600,600,150)*2)<1e-9)
 assert.ok(Math.abs(passTravelSeconds(300,600,150)-3.6)<1e-9)
 assert.equal(validRunSpeed(0),false);assert.equal(validRunSpeed(600),true)
})
test('configured speed is stored once per fixed formation',()=>{
 const row={name:'test',role:'lead',count:1,sourcePath:'src/locomotive/AGV/AGV.png',crop:{x:0,y:0,w:32,h:14},direction:7}
 const output=bidirectionalFormationExport('AGV','DTS-NewGRF/DTS_World','a'.repeat(40),{7:[row],3:[row]},300)
 assert.equal(output.speedKmh,300)
 assert.equal(output.formations.forward.direction,7)
 assert.equal(output.formations.reverse.direction,7)
})
