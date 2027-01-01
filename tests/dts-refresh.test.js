import test from 'node:test'
import assert from 'node:assert/strict'
import {buildDtsCatalog} from '../scripts/refresh-dts-catalog.mjs'
import {createDtsResolver} from '../src/lib/dts-resolver.mjs'
import {opaqueHorizontalBounds,removeBlueBackground} from '../src/lib/dts-chroma-key.mjs'
const file='src/locomotive/AGV/AGV.png',script='src/locomotive/AGV/AGV_graphic.pnml',old='a'.repeat(40),current='b'.repeat(40),repository='DTS-NewGRF/DTS_World'
const before={repository,revision:old,license:'CC-BY-NC-SA-3.0',entries:[{path:file,bytes:10}],graphicScripts:[script],templateSource:'template DTS_temp(x,y) {}'}
const snapshot=buildDtsCatalog(before,current,{tree:[{type:'blob',path:file,size:20},{type:'blob',path:script,size:1},{type:'blob',path:'README.md',size:1}]},before.templateSource)
test('DTS catalog follows upstream SHA, keeps repository and license, filters to vehicle assets',()=>{
 assert.equal(snapshot.revision,current);assert.equal(snapshot.entries[0].bytes,20);assert.deepEqual(snapshot.graphicScripts,[script]);assert.equal(snapshot.license,before.license)
 assert.throws(()=>buildDtsCatalog(before,current,{tree:[],truncated:true},before.templateSource))
})
test('saved vehicle ID resolves changed seventh sprite coordinates without changing formation identity',async()=>{
 const definition='spriteset(set_AGV_engineH,"'+file+'"){ '+Array.from({length:8},(_,i)=>'['+(i*10)+',4,8,6,0,0]').join(' ')+' }'
 const resolver=createDtsResolver(snapshot,{fetchText:async()=>definition,fetchImage:async url=>({url,width:100,height:20})})
 const saved={sourcePath:file,spriteSet:'set_AGV_engineH',count:2,name:'AGV',role:'lead',crop:{x:4,y:0,w:8,h:6},direction:7}
 const result=await resolver.resolve(saved,old)
 assert.equal(result.crop.x,60);assert.equal(result.resolvedRevision,current);assert.equal(result.count,2);assert.equal(result.name,'AGV');assert.equal(saved.crop.x,4)
 const fallback=await resolver.resolve(saved,old,{latest:false});assert.equal(fallback.crop.x,4);assert.equal(fallback.resolvedRevision,old)
 await assert.rejects(resolver.resolve({...saved,spriteSet:'removed'},old),/ID/)
})
test('formation trim removes transparent side columns without cutting visible pixels',()=>{
 const data=new Uint8ClampedArray(5*2*4);for(let i=0;i<10;i++){data[i*4+2]=255;data[i*4+3]=255}
 for(let y=0;y<2;y++)for(let x=1;x<=3;x++)data[(y*5+x)*4+2]=10
 removeBlueBackground(data,5,2);assert.deepEqual(opaqueHorizontalBounds(data,5,2),{left:1,width:3})
})
