import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
test('Luna NPC uses a local AI-generated portrait asset with clear fictional designation',async()=>{
 const npcs=JSON.parse(await readFile(new URL('../src/data/luna-npcs.json',import.meta.url),'utf8'))
 assert.equal(npcs.length,1)
 assert.equal(npcs[0].name,'박민영')
 assert.equal(npcs[0].fictional,true)
 const bytes=await readFile(new URL('../public/'+npcs[0].image,import.meta.url))
 assert.equal(bytes.subarray(0,4).toString(),'RIFF')
 assert.equal(bytes.subarray(8,12).toString(),'WEBP')
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 assert.match(world,/가상 NPC · AI 생성 디자인/)
 assert.match(world,/v-for="npc in lunaNpcs"/)
 assert.match(world,/@click="openNpcImage\(npc\)"/)
 assert.match(world,/imageDialog.value.showModal\(\)/)
 assert.match(world,/@click.self="closeNpcImage"/)
 assert.match(world,/@close="onNpcImageClosed"/)
 assert.match(world,/max-height:calc\(90dvh - 68px\)/)
})
