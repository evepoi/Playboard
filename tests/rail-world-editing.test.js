import test from 'node:test'
import assert from 'node:assert/strict'
import {orderedRailBends,eraseRailBends,insertRailBend} from '../src/lib/rail-world-editing.mjs'
test('eraser removes a single control point or clears the line shape without deleting its connection',()=>{
 const bends=[{x:4,y:5},{x:8,y:9}],edge={a:'B',b:'A',worldBends:bends}
 assert.deepEqual(orderedRailBends(edge),[...bends].reverse())
 assert.deepEqual(eraseRailBends(bends,{x:5,y:5},{clearLine:true}),[{x:8,y:9}])
 assert.deepEqual(eraseRailBends(bends,{x:20,y:20},{clearLine:true}),[])
 assert.deepEqual(eraseRailBends(bends,{x:20,y:20}),bends)
 assert.deepEqual(edge.worldBends,bends)
 assert.deepEqual(insertRailBend({x:0,y:0},{x:10,y:10},[{x:5,y:0}],{x:2,y:1}),[{x:2,y:1},{x:5,y:0}])
})
