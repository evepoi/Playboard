import test from 'node:test'
import assert from 'node:assert/strict'
import {runTiming,validRunSpeed,passTravelSeconds,sidingRunTiming,CATENARY_SPAN_METERS,CATENARY_SPAN_PIXELS,sidingBlend,sidingPaths,fittedPreviewZoom,stationSidingPaths} from '../src/lib/rail-run-preview.mjs'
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

test('a car follows its rail at each turnout and reaches the shared siding gradually',()=>{
 assert.equal(sidingBlend(0,1000),0);assert.equal(sidingBlend(80,1000),0)
 assert.ok(Math.abs(sidingBlend(110,1000)-.5)<1e-9)
 assert.equal(sidingBlend(150,1000),1);assert.equal(sidingBlend(500,1000),1)
 assert.ok(Math.abs(sidingBlend(890,1000)-.5)<1e-9);assert.equal(sidingBlend(950,1000),0)
 const paths=sidingPaths(1000,57,66,75);assert.equal(paths.length,5);const coords=paths[2].split(' ');assert.ok(Math.abs(Number(coords[1])-140)<1e-9);assert.ok(Math.abs(Number(coords[4])-860)<1e-9)
})
test('long consist fits inside the central siding and preserves simulated distance scale',()=>{
 const zoom=fittedPreviewZoom(700,640)
 assert.ok(zoom*640<=700*.70+1e-9)
 assert.equal(fittedPreviewZoom(700,64),2)
 assert.equal(passTravelSeconds(300,500,100,.8),passTravelSeconds(300,500,100,.4)*2)
})

test('station layout uses four distinct tracks, each siding branches outward without crossing',()=>{
 const [back,front]=stationSidingPaths(1000,61,70,52,79)
 assert.match(back,/ H /);assert.match(front,/ H /)
 assert.ok(back.includes(' 52 H '));assert.ok(front.includes(' 79 H '))
 assert.match(back,/^M 80 61 C /);assert.match(front,/^M 80 70 C /)
})
