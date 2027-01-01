import test from 'node:test'
import assert from 'node:assert/strict'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
const v={crop:{w:32},count:2},fleet=[{id:'a',name:'A',speedKmh:300,forward:[v],reverse:[v]},{id:'b',name:'B',speedKmh:160,forward:[v],reverse:[v]}]
function rng(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
test('independent random queues permit through-only, station stops and staggered arrivals',()=>{
 const engine=createRandomTraffic(fleet,{width:730,zoom:2,metersPerPixel:.4,random:rng(16)})
 let stop=false,passOnly=false,paired=false,oneDirection=false,reverse=false,seen=new Set()
 for(let i=0;i<20000;i++){
  engine.step(.05)
  const trains=engine.trains
  assert.ok(trains.length<=4)
  if(trains.length===1)oneDirection=true
  for(const t of trains){seen.add(t.id);if(t.direction==='right')reverse=true}
  for(const dir of ['left','right']){
   const same=trains.filter(t=>t.direction===dir),a=same.find(t=>t.kind==='stop'),b=same.find(t=>t.kind==='pass')
   if(a)stop=true;if(b&&!a)passOnly=true;if(a&&b){paired=true;assert.equal(a.phase,'dwelling')}
  }
 }
 assert.ok(stop&&passOnly&&paired&&oneDirection&&reverse&&seen.size>10)
})
test('through train moves at its configured maximum speed in preview units',()=>{
 const engine=createRandomTraffic(fleet,{width:730,zoom:2,metersPerPixel:.4,random:()=>.99})
 engine.step(5.3)
 const t=engine.trains.find(t=>t.kind==='pass')
 assert.ok(t);const x=t.x
 engine.step(.1)
 assert.ok(Math.abs(Math.abs(t.x-x)-t.speedKmh/3.6/.4*.1)<1e-6)
})
