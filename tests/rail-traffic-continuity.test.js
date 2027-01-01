import test from 'node:test'
import assert from 'node:assert/strict'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
import {cachedViewerFleet,rememberViewerFleet,clearViewerCache,readTrafficSnapshot,registerTrafficSnapshot} from '../src/lib/rail-viewer-cache.mjs'
const v={crop:{w:32},count:2}
const A={id:'a',name:'A',speedKmh:120,forward:[v],reverse:[v]}
const B={id:'b',name:'B',speedKmh:180,forward:[v],reverse:[v]}
const geometry={width:730,zoom:2,metersPerPixel:.4}
test('fleet update does not restart active trains or change their saved consist, phase or position',()=>{
 const engine=createRandomTraffic([A],{...geometry,random:()=>.99})
 engine.step(5.3);engine.step(.1)
 assert.ok(engine.trains.length)
 const before=engine.snapshot()
 engine.setFleet([B])
 assert.deepEqual(engine.snapshot(),before)
 assert.equal(engine.setGeometry({...geometry,zoom:1}),false)
 engine.step(.1)
 assert.ok(engine.trains.every(t=>t.formationId==='a'))
 let newSeen=false
 for(let i=0;i<1000;i++){engine.step(.1);if(engine.trains.some(t=>t.formationId==='b'))newSeen=true}
 assert.ok(newSeen)
})
test('hot replacement restores both directions, ids, phase, timing and position into a new engine',()=>{
 const engine=createRandomTraffic([A],{...geometry,random:()=>.1})
 for(let i=0;i<100;i++)engine.step(.05)
 assert.ok(engine.trains.length)
 const before=engine.snapshot()
 const next=createRandomTraffic([A],{...geometry,random:()=>.1,snapshot:before})
 assert.deepEqual(next.snapshot(),before)
 engine.step(.05);next.step(.05)
 assert.deepEqual(next.snapshot(),engine.snapshot())
 const max=Math.max(...next.trains.map(t=>t.id))
 next.setDraining(true)
 for(let i=0;i<1000&&next.trains.length;i++)next.step(.1)
 assert.equal(next.trains.length,0);assert.equal(next.setGeometry({...geometry,zoom:1,metersPerPixel:.8}),true)
 next.setFleet([B]);next.setDraining(false)
 for(let i=0;i<200&&!next.trains.length;i++)next.step(.1)
 assert.ok(next.trains.length);assert.ok(next.trains.every(t=>t.id>max&&t.formationId==='b'))
})
test('new app reads active view before old unmount, and owner caches are separated',()=>{
 globalThis.window={}
 rememberViewerFleet('owner-a',[A])
 const releaseOld=registerTrafficSnapshot('owner-a',()=>({engine:{time:10}}))
 assert.deepEqual(readTrafficSnapshot('owner-a'),{engine:{time:10}})
 assert.deepEqual(cachedViewerFleet('guest'),[])
 assert.equal(readTrafficSnapshot('owner-b'),null)
 const releaseNew=registerTrafficSnapshot('owner-a',()=>({engine:{time:11}}))
 releaseOld()
 assert.deepEqual(readTrafficSnapshot('owner-a'),{engine:{time:11}})
 releaseNew()
 assert.deepEqual(readTrafficSnapshot('owner-a'),{engine:{time:11}})
 clearViewerCache('owner-a')
 assert.deepEqual(cachedViewerFleet('owner-a'),[]);assert.equal(readTrafficSnapshot('owner-a'),null)
 delete globalThis.window
})
