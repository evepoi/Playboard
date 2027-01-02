import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('rail schematic and train overlay use the same explicit CSS pixel dimensions',()=>{
 const component=readFileSync(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(component,/const mapSize=computed/)
 for(const name of ['track-map','train-overlay']){
  const tag=component.match(new RegExp('<svg class="'+name+'"[^>]*>'))?.[0]
  assert.ok(tag)
  assert.ok(tag.includes(':style="mapSize"'))
  assert.ok(tag.includes(':viewBox='))
 }
})
