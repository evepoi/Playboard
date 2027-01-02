import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const catalog=JSON.parse(await readFile(new URL('../src/data/dts-graphics.json',import.meta.url),'utf8'))
test('DTS source graphics catalog covers all three source folders at pinned revision',()=>{
 assert.equal(catalog.repository,'DTS-NewGRF/DTS_World')
 assert.match(catalog.revision,/^[a-f0-9]{40}$/)
 assert.equal(catalog.license,'CC-BY-NC-SA-3.0')
 const ids=new Set(catalog.entries.map(e=>e.path))
 assert.equal(ids.size,catalog.entries.length)
 for(const e of catalog.entries){assert.match(e.path,/^src\/(locomotive|metro|wagon)\/.+\.png$/i);assert.ok(e.bytes>0)}
 assert.equal(catalog.entries.length,527)
 assert.ok(ids.has('src/locomotive/KTX/KTX_Eum/KTX_Eum.png'))
})
test('DTS editor source remains archived but neither its UI nor graphic viewer is mounted',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 const editor=await readFile(new URL('../src/components/DtsGraphicsEditor.vue',import.meta.url),'utf8')
 assert.doesNotMatch(world,/DtsGraphicsEditor|RailFormationBoard/)
 assert.match(world,/id:'rail-editor',label:'철도망'/)
 assert.match(world,/id:'rail-stations',label:'역'/)
 assert.ok(editor.includes('raw.githubusercontent.com/'))
 assert.ok(editor.includes('catalog.revision'))
 assert.ok(editor.includes('image-rendering:pixelated'))
})
