import test from 'node:test'
import assert from 'node:assert/strict'
import {removeBlueBackground} from '../src/lib/dts-chroma-key.mjs'
const b=[0,0,255,255],r=[30,30,100,255],blueLivery=[0,0,222,255]
test('remove exact blue background only when connected to image edge',()=>{
 const data=new Uint8ClampedArray([b,b,b,b,b,b,r,r,r,b,b,r,b,r,b,b,r,r,blueLivery,b,b,b,b,b,b].flat())
 assert.equal(removeBlueBackground(data,5,5),16)
 assert.equal(data[(2*5+2)*4+3],255) // enclosed exact blue retained
 assert.equal(data[(3*5+3)*4+3],255) // other blue shade retained
 assert.equal(data[3],0)
})
test('already transparent source remains transparent without affecting other colors',()=>{
 const data=new Uint8ClampedArray([0,0,255,0,0,20,240,255])
 assert.equal(removeBlueBackground(data,2,1),0)
 assert.equal(data[3],0);assert.equal(data[7],255)
})
