import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recordKey,DATA_VERSION} from '../src/data-engine.js'
test('data namespaces are independent',()=>{
 assert.equal(DATA_VERSION,1)
 assert.equal(recordKey('play','npc','001'),'play:npc:001')
 assert.equal(recordKey('personal','schedule','rows'),'personal:schedule:rows')
 assert.throws(()=>recordKey('other','npc','001'))
 assert.throws(()=>recordKey('play','npc:bad','001'))
})
