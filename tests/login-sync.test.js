import test from 'node:test'
import assert from 'node:assert/strict'
import {canonicalSave,saveDigest,decideLoginSync} from '../src/lib/login-sync.mjs'
const decide=(localDigest,remoteDigest,remoteRevision=2,base=null,more={})=>decideLoginSync({localDigest,remoteDigest,remoteRevision,base,...more})
test('login resolves unmodified device, new device, local changes and simultaneous changes',()=>{
 const base={revision:2,digest:'a'}
 assert.equal(decide('a','b',3,base),'pull')
 assert.equal(decide('b','a',2,base),'push')
 assert.equal(decide('b','c',3,base),'conflict')
 assert.equal(decide('b','b',3,base),'same')
 assert.equal(decide('new','old',2,null,{pristine:true}),'pull')
 assert.equal(decide('changed','old'),'conflict')
 assert.equal(decide('x',null,0),'push')
 assert.equal(decide('x',null,0,null,{foreignOwner:true}),'conflict')
})
test('save fingerprint ignores property ordering and detects changes',async()=>{
 assert.equal(canonicalSave({b:2,a:1}),canonicalSave({a:1,b:2}))
 assert.equal(await saveDigest({b:2,a:1}),await saveDigest({a:1,b:2}))
 assert.notEqual(await saveDigest({a:1}),await saveDigest({a:2}))
})
