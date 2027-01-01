import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolveLunaDialogue} from '../src/lib/luna-dialogue.mjs'
test('Luna NPC uses a local AI-generated portrait asset with clear fictional designation',async()=>{
 const npcs=JSON.parse(await readFile(new URL('../src/data/luna-npcs.json',import.meta.url),'utf8'))
 assert.equal(npcs.length,1)
 assert.equal(npcs[0].name,'박민영')
 assert.equal(npcs[0].fictional,true)
 const bytes=await readFile(new URL('../public/'+npcs[0].image,import.meta.url))
 assert.equal(bytes.subarray(0,4).toString(),'RIFF')
 assert.equal(bytes.subarray(8,12).toString(),'WEBP')
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 assert.doesNotMatch(world,/가상 NPC · AI 생성 디자인/)
 assert.match(world,/게임 속 NPC 대화/)
 assert.match(world,/v-if="currentDialogue"/)
 assert.match(world,/상반신 프로필/)
 assert.match(world,/aria-label="NPC 전신 프로필"/)
 assert.match(world,/@click="openNpcImage\(npc\)"/)
 assert.match(world,/@click="openNpcImage\(currentDialogue.npc\)"/)
 assert.match(world,/imageDialog.value.showModal\(\)/)
 assert.match(world,/@click.self="closeNpcImage"/)
 assert.match(world,/@close="onNpcImageClosed"/)
 assert.match(world,/max-height:calc\(90dvh - 68px\)/)
})

test('dialogue resolves from project situation and supports time-bounded events',()=>{
 const npcs=[{id:'a'}],base=[{id:'hello',npcId:'a',when:'no-projects',text:'hello'},{id:'active',npcId:'a',when:'has-projects',text:'active'}]
 assert.equal(resolveLunaDialogue(base,npcs,[],0).id,'hello')
 assert.equal(resolveLunaDialogue(base,npcs,[{}],0).id,'active')
 const event={id:'event',npcId:'a',when:'any',text:'event',startsAt:'2027-01-01T00:00:00Z',endsAt:'2027-01-02T00:00:00Z'}
 assert.equal(resolveLunaDialogue([event,...base],npcs,[],Date.parse('2027-01-01T12:00:00Z')).id,'event')
 assert.equal(resolveLunaDialogue([event,...base],npcs,[],Date.parse('2027-01-02T12:00:00Z')).id,'hello')
})
