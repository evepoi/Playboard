import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeColorRules,recolorPixels,sourcePalette} from '../src/lib/dts-color-palette.mjs'
import {liveryRows,liveryFits,chooseTrainLivery} from '../src/lib/rail-livery.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
const car={name:'set_AGV_engineH',role:'lead',count:1,sourcePath:'src/locomotive/AGV/AGV.png',crop:{x:1,y:2,w:32,h:14},direction:7,spriteSet:'set_AGV_engineH'},rev='a'.repeat(40)
const colors=[{from:'#a00000',to:'#0055ff'},{from:'#0055ff',to:'#22aa22'}]
const custom={kind:'custom',id:'custom-test',name:'파란 도색',revision:rev,colors}
test('direct colors alter exact original pixels only, do not chain and preserve alpha, keyed blue and off lights',()=>{
 const data=new Uint8ClampedArray([160,0,0,255,0,85,255,255,0,0,255,255,160,0,0,32,64,64,64,255,160,0,0,255])
 const original=data.slice();original.set([252,252,192,255],16)
 const mask=original.slice();mask.set([64,64,64,255],20)
 assert.equal(recolorPixels(data,colors,original,mask),2)
 assert.deepEqual([...data],[0,85,255,255,34,170,34,255,0,0,255,255,160,0,0,32,64,64,64,255,160,0,0,255])
 assert.ok(sourcePalette([original]).includes('#a00000'));assert.ok(!sourcePalette([original]).includes('#0000ff'))
 assert.equal(normalizeColorRules([{from:'#0000ff',to:'#123456'}]),null)
})
test('custom livery works even with only one original PNG, keeps both directional crops and persists through Worker',()=>{
 const reverse=[{...car,spriteSet:'set_AGV_engineH_Rev',crop:{...car.crop,y:29}}],forward=[car]
 const p=bidirectionalFormationExport('AGV','DTS-NewGRF/DTS_World',rev,{7:forward,3:reverse},330,true,{trainType:'highspeed',liveries:[custom]})
 assert.deepEqual(normalizeRailFormation(p).liveries,[custom])
 assert.ok(liveryFits([...forward,...reverse],custom))
 assert.equal(liveryRows(reverse,custom)[0].sourcePath,car.sourcePath)
 assert.deepEqual(liveryRows(reverse,custom)[0].crop,reverse[0].crop)
 assert.deepEqual(liveryRows(forward,custom)[0].liveryColors,colors)
 const formation={forward,reverse,liveries:[{name:custom.name,forward:liveryRows(forward,custom),reverse:liveryRows(reverse,custom)}]}
 assert.deepEqual(chooseTrainLivery(formation,'reverse',()=>.99).vehicles[0].liveryColors,colors)
 assert.equal(normalizeRailFormation({...p,liveries:[{...custom,colors:[{from:'#0000ff',to:'#ff0000'}]}]}),null)
})
test('six-track selection is independent with replacement and permits consecutive repeats',()=>{
 const make=id=>({id,name:id,trainType:'highspeed',speedKmh:300,forward:[car],reverse:[car]})
 // A constant random draw must keep choosing B, even after B has passed.
 const e=createRandomTraffic([make('A'),make('B')],{width:730,zoom:2,metersPerPixel:.4,layout:'through',random:()=>.99})
 const ids=new Set()
 for(let i=0;i<1600;i++){e.step(.1);for(const t of e.trains){assert.equal(t.formationId,'B');ids.add(t.id)}}
 assert.ok(ids.size>=4)
})
