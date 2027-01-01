import test from 'node:test'
import assert from 'node:assert/strict'
import {generateNpcNames,SUR_NAMES} from '../src/lib/npc-name-generator.mjs'
test('generates distinct plausible three-syllable Korean names without selecting one',()=>{
 const names=generateNpcNames({gender:'female',count:6},()=>.31)
 assert.equal(names.length,6);assert.equal(new Set(names).size,6)
 assert.ok(names.every(n=>/^[가-힣]{3}$/.test(n)&&SUR_NAMES.includes(n[0])))
})
test('fixed surname and refresh avoid previous batch',()=>{
 const prior=generateNpcNames({gender:'male',surname:'한'},()=>.1)
 const next=generateNpcNames({gender:'male',surname:'한',exclude:prior},()=>.1)
 assert.ok(next.every(n=>n.startsWith('한')&&!prior.includes(n)))
 assert.equal(new Set(next).size,6)
})
test('invalid options are refused',()=>{
 assert.throws(()=>generateNpcNames({gender:'x'}))
 assert.throws(()=>generateNpcNames({surname:'x'}))
})
