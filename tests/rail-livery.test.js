import test from 'node:test'
import assert from 'node:assert/strict'
import {matchLiveryFrames,liveryRows,chooseTrainLivery,trainTypeLabel} from '../src/lib/rail-livery.mjs'
import {bidirectionalFormationExport} from '../src/lib/dts-formation.mjs'
import {normalizeRailFormation} from '../worker/src/rail-formation-stage.mjs'
import {createRandomTraffic} from '../src/lib/rail-random-traffic.mjs'
const base='src/locomotive/KTX/KTX_Eum/KTX_Eum.png',alt='src/locomotive/KTX/KTX_Eum/KTX_Eum_2nd.png'
const crop={x:221,y:0,w:32,h:14},revision='a'.repeat(40)
const row=(suffix,role)=>({name:'set_KTX_Eum_'+suffix,role,count:1,sourcePath:base,spriteSet:'set_KTX_Eum_'+suffix,direction:7,crop})
const forward=[row('engineH','lead'),row('wagon_M2','middle'),row('engineT','tail')],reverse=[row('engineH_Rev','lead'),row('wagon_M2','middle'),row('engineT_Rev','tail')]
const sets=['engineH','engineH_Rev','wagon_M2','engineT','engineT_Rev'].map((suffix,i)=>({id:'set_KTX_Eum_2nd_'+suffix,directions:{7:{...crop,y:i*27}}}))
const frames=matchLiveryFrames(base,[...forward,...reverse],alt,sets),livery={name:'2세대 도색',sourcePath:alt,revision,frames}
test('authored sprite mapping preserves reverse cab, position and car count, rejects incompatible sheets',()=>{
 assert.ok(frames)
 assert.equal(liveryRows(reverse,livery)[0].spriteSet,'set_KTX_Eum_2nd_engineH_Rev')
 assert.equal(liveryRows(forward,livery)[1].role,'middle')
 assert.equal(liveryRows(forward,livery).length,3)
 assert.equal(matchLiveryFrames(base,[...forward,...reverse],alt,sets.slice(0,4)),null)
 assert.equal(matchLiveryFrames(base,forward,alt,sets.map(s=>({...s,directions:{7:{...crop,w:21}}}))),null)
 assert.equal(trainTypeLabel('highspeed'),'고속열차')
})
test('type and compact livery metadata survive export and staging; old payloads unchanged',()=>{
 const out=bidirectionalFormationExport('KTX','DTS-NewGRF/DTS_World',revision,{7:forward,3:reverse},260,true,{trainType:'highspeed',baseLiveryName:'기본',liveries:[livery]})
 const normalized=normalizeRailFormation(out)
 assert.equal(normalized.trainType,'highspeed');assert.equal(normalized.baseLiveryName,'기본');assert.deepEqual(normalized.liveries,[livery]);assert.equal(normalized.speedKmh,260)
 assert.equal(normalizeRailFormation({...out,trainType:'invalid'}),null)
 assert.equal(normalizeRailFormation({...out,liveries:[{...livery,frames:{}}]}),null)
 assert.equal(normalizeRailFormation({...out,liveries:[{...livery,sourcePath:'src/locomotive/AGV/AGV.png'}]}),null)
 assert.equal(normalizeRailFormation(bidirectionalFormationExport('KTX','DTS-NewGRF/DTS_World',revision,{7:forward,3:reverse},260)).liveries,undefined)
})
test('random livery selection does not alter maximum speed, base or direction',()=>{
 const variant={name:'2세대',forward:liveryRows(forward,livery),reverse:liveryRows(reverse,livery)}
 const formation={id:'a',name:'KTX',trainType:'highspeed',baseLiveryName:'기본',speedKmh:260,couplingEnabled:true,forward,reverse,liveries:[variant]}
 assert.equal(chooseTrainLivery(formation,'reverse',()=>.99).vehicles[0].spriteSet,'set_KTX_Eum_2nd_engineH_Rev')
 let seed=44;const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 const e=createRandomTraffic([formation],{width:740,zoom:2,metersPerPixel:.4,random:rng});let seenBase=false,seenAlt=false,mixed=false
 for(let i=0;i<24000;i++){e.step(.05);for(const t of e.trains){
  assert.equal(t.speedKmh,260);assert.equal(t.trainType,'highspeed')
  if(t.liveryName==='기본')seenBase=true
  if(t.liveryName==='2세대')seenAlt=true
  if(t.coupled&&t.liveryName!==t.partnerLiveryName)mixed=true
 }}
 assert.ok(seenBase&&seenAlt&&mixed)
})
