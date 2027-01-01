import test from 'node:test'
import assert from 'node:assert/strict'
import {createStandardClock} from '../src/lib/standard-clock.mjs'
test('standard clock uses a single cloud sample and monotonic local elapsed time',async()=>{
 let mono=100,wall=1000000,calls=0
 const c=createStandardClock({wallNow:()=>wall,monotonicNow:()=>mono,fetchTime:async()=>{calls++;mono=120;return {serverTime:5000000}}})
 assert.equal(c.mode,'loading')
 assert.equal(await c.sync(),'server')
 assert.equal(c.now(),5000010)
 mono=1120;wall=9000000
 assert.equal(c.now(),5001010)
 assert.equal(await c.sync(),'server')
 assert.equal(calls,1)
})
test('offline clock falls back to device time, never claims server time',async()=>{
 let wall=1000
 const c=createStandardClock({wallNow:()=>wall,monotonicNow:()=>0,fetchTime:async()=>{throw Error('offline')}})
 assert.equal(await c.sync(),'device')
 wall=2000;assert.equal(c.now(),2000)
})
test('invalid timestamp also falls back',async()=>{
 const c=createStandardClock({fetchTime:async()=>({serverTime:null})})
 assert.equal(await c.sync(),'device')
})
