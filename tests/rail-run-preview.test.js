import test from 'node:test'
import assert from 'node:assert/strict'
import {nextRunDirection} from '../src/lib/rail-run-preview.mjs'
test('fixed-formation preview alternates both original orders without mutating them',()=>{
 assert.equal(nextRunDirection(null,6,6),'left')
 assert.equal(nextRunDirection('left',6,6),'right')
 assert.equal(nextRunDirection('right',6,6),'left')
})
test('an unfinished formation previews only its existing direction',()=>{
 assert.equal(nextRunDirection(null,0,0),null)
 assert.equal(nextRunDirection(null,0,3),'right')
 assert.equal(nextRunDirection('right',0,3),'right')
 assert.equal(nextRunDirection('left',3,0),'left')
})
