import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {parseSideSpriteSets,relatedGraphicScripts} from '../src/lib/dts-side-sprites.mjs'
const catalog=JSON.parse(await readFile(new URL('../src/data/dts-graphics.json',import.meta.url),'utf8'))
const path='src/locomotive/KTX/KTX_Eum/KTX_Eum.png'
test('original DTS template yields only direction 3 and 7 exact coordinates',()=>{
 const source="spriteset(set_KTX_Eum_engineH, ZOOM_LEVEL_NORMAL, BIT_DEPTH_32BPP, \"src/locomotive/KTX/KTX_Eum/KTX_Eum.png\", \"src/locomotive/KTX/KTX_Eum/KTX_Eum_2cc.png\"){\r\n    DTS_temp(80, 0)\r\n}"
 const sets=parseSideSpriteSets(source,path,catalog.templateSource)
 assert.equal(sets.length,1)
 assert.deepEqual(Object.keys(sets[0].directions),['3','7'])
 assert.deepEqual(sets[0].directions[3],{x:119,y:0,w:32,h:14,offsetX:-16,offsetY:-10})
 assert.deepEqual(sets[0].directions[7],{x:221,y:0,w:32,h:14,offsetX:-16,offsetY:-10})
 assert.equal(parseSideSpriteSets(source,path.replace('.png','_2cc.png'),catalog.templateSource).length,0)
})
test('source selection loads related graphic definition only',()=>{
 assert.ok(relatedGraphicScripts(path,catalog.graphicScripts).includes('src/locomotive/KTX/KTX_Eum/KTX_Eum_graphic.pnml'))
})
