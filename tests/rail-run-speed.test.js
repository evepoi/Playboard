import test from 'node:test'
import assert from 'node:assert/strict'
import {runTiming,validRunSpeed,passTravelSeconds,sidingRunTiming,CATENARY_SPAN_METERS,CATENARY_SPAN_PIXELS} from '../src/lib/rail-run-preview.mjs'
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

test('siding waits until the two main-line through trains have fully cleared',()=>{
 for(const speed of [10,120,300,600])for(const widths of [[400,300,600],[100,1600,200],[400,0,600]]){
  const t=sidingRunTiming(speed,740,...widths)
  if(widths[1]){assert.ok(t.forwardDelay>=t.dwellStart);assert.ok(t.forwardDelay+t.forwardDuration<=t.dwellEnd);assert.equal(t.forwardDuration,passTravelSeconds(speed,740,widths[1]))}
  if(widths[2]){assert.ok(t.reverseDelay>=t.dwellStart);assert.ok(t.reverseDelay+t.reverseDuration<=t.dwellEnd);assert.equal(t.reverseDuration,passTravelSeconds(speed,740,widths[2]))}
 }
})

test('representative 60m catenary support span uses the preview scale',()=>{assert.equal(CATENARY_SPAN_METERS,60);assert.equal(CATENARY_SPAN_PIXELS,150)})
