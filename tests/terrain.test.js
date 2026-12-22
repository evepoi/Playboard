import test from 'node:test'
import assert from 'node:assert/strict'
import {randomTerrain, adjustTerrain, validTerrain, TERRAIN_TYPES} from '../src/lib/terrain.js'

test('random terrain is an integer percentage composition and differs from previous', () => {
 let previous = randomTerrain()
 for (let i=0;i<1000;i++) {
  const next=randomTerrain(previous)
  assert.ok(validTerrain(next))
  assert.notDeepEqual(next, previous)
  previous=next
 }
 assert.notDeepEqual(randomTerrain({land:0,mountain:0,water:100},()=>0),{land:0,mountain:0,water:100})
})
test('editing any percentage redistributes the remaining values exactly', () => {
 for (const key of TERRAIN_TYPES) {
  for (let amount=0;amount<=100;amount++) {
   const result = adjustTerrain({land:30,mountain:30,water:40}, key, amount)
   assert.equal(result[key],amount)
   assert.ok(validTerrain(result))
  }
 }
 assert.deepEqual(adjustTerrain({land:100,mountain:0,water:0},'land',20),{land:20,mountain:40,water:40})
})
test('invalid input is ignored and out of range values are clamped', () => {
 const initial={land:30,mountain:30,water:40}
 assert.deepEqual(adjustTerrain(initial,'land',''),initial)
 assert.equal(adjustTerrain(initial,'water',150).water,100)
 assert.equal(adjustTerrain(initial,'water',-3).water,0)
 assert.equal(validTerrain({land:33,mountain:33,water:33}),false)
})
