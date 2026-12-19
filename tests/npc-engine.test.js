import {test} from 'node:test'
import assert from 'node:assert/strict'
import {normalizeNPC} from '../src/npc-engine.js'
test('NPC contains only identity fields',()=>{assert.deepEqual(normalizeNPC({name:' A ',age:20,gender:'여성',job:'ignored'}),{name:'A',age:20,gender:'여성'});assert.throws(()=>normalizeNPC({name:'A',age:'',gender:'여성'}));assert.throws(()=>normalizeNPC({name:'A',age:-1,gender:'여성'}))})
