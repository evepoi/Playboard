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

test('mobile suspend freezes monotonic time and resume renews server anchor once',async()=>{
 let mono=100,wall=1000000,calls=0
 const c=createStandardClock({wallNow:()=>wall,monotonicNow:()=>mono,fetchTime:async()=>({serverTime:5000000+60000*calls++})})
 await c.sync()
 wall+=60000
 assert.equal(c.hasDrift(),true)
 await Promise.all([c.resume(),c.resume(),c.resume()])
 assert.equal(c.now(),5060000);assert.equal(calls,2);assert.equal(c.hasDrift(),false)
 mono+=1000;wall+=1000
 await c.resume()
 assert.equal(c.now(),5061000);assert.equal(calls,2)
})
test('offline sample retries on foreground after a delay, no per-second server polling',async()=>{
 let wall=1000,calls=0
 const c=createStandardClock({wallNow:()=>wall,monotonicNow:()=>0,fetchTime:async()=>{if(++calls===1)throw Error('offline');return {serverTime:6000000}}})
 assert.equal(await c.sync(),'device')
 assert.equal(await c.resume(),'device');assert.equal(calls,1)
 wall+=16000
 assert.equal(await c.resume(),'server');assert.equal(calls,2)
})
