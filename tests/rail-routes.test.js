import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStationLines,readRailRoutes,upsertRailRoute,removeRailRoute} from '../src/lib/rail-routes.mjs'
import {buildRailNetwork,sectionKey,defaultTrackConfig,initialRailStationLayout,railStationDirectionLabel} from '../src/lib/rail-network.mjs'
import {exportBoardSave,isPristineBoardSave} from '../src/lib/board-save.mjs'
import {readFile} from 'node:fs/promises'
const base={timeModel:'server-standard-v1',custom:{keep:true}}
test('route editor saves ordered station names and supports multiple routes',()=>{
 let save=upsertRailRoute(base,{id:'a',name:' 경부선 ',stations:parseStationLines('서울역\n 용산역\r\n\n 영등포역')})
 save=upsertRailRoute(save,{id:'b',name:'경인선',stations:['구로','인천']})
 assert.deepEqual(readRailRoutes(save),[{id:'a',name:'경부선',stations:['서울역','용산역','영등포역']},{id:'b',name:'경인선',stations:['구로','인천']}])
 assert.deepEqual(save.custom,base.custom);assert.equal(isPristineBoardSave(save),false)
 assert.deepEqual(readRailRoutes(exportBoardSave(save,Date.now())),readRailRoutes(save))
 save=upsertRailRoute(save,{id:'a',name:'경부선',stations:['영등포역','용산역','서울역']})
 assert.deepEqual(readRailRoutes(save)[0].stations,['영등포역','용산역','서울역'])
 assert.deepEqual(readRailRoutes(removeRailRoute(save,'a')).map(r=>r.id),['b'])
 assert.deepEqual(removeRailRoute(removeRailRoute(save,'a'),'b'),base)
})
test('reject invalid and duplicate names while preserving existing data',()=>{
 assert.throws(()=>upsertRailRoute(base,{id:'a',name:'',stations:['A','B']}))
 assert.throws(()=>upsertRailRoute(base,{id:'a',name:'A',stations:['A']}))
 const save=upsertRailRoute(base,{id:'a',name:'A',stations:['A','B']})
 assert.throws(()=>upsertRailRoute(save,{id:'b',name:'a',stations:['C','D']}))
 assert.deepEqual(readRailRoutes(save)[0].stations,['A','B'])
})
test('rail editor, operation board and world board share the published or owner-staged network without restoring DTS graphics',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8')
 assert.match(world,/<template v-else-if="currentMenu==='rail-editor'"/)
 assert.match(world,/<RailRouteEditor v-if="railPublisher" :routes="railRoutes"/)
 assert.match(world,/<template v-else-if="currentMenu==='rail'"/)
 assert.match(world,/<RailOperationBoard key="rail-normal" :routes="railRoutes"/)
 assert.match(world,/<RailOperationBoard key="rail-world" grid-mode :routes="railRoutes" :network="railNetwork"/)
 assert.match(world,/rail-world[^\n]+pcOnly:true/)
 assert.match(world,/rail-connections[^\n]+pcOnly:true/)
 assert.match(world,/<aside v-if="railPublisher&&desktopMode&&worldPanel"/)
 assert.match(world,/<RailConnectionEditor v-else-if="worldPanel===\'connections\'"/)
 assert.match(world,/readRailRoutes\(railSource.value\)/)
 assert.match(world,/props.stageRailNetwork\(upsertRailRoute\(railSource.value,draft\)\)/)
 assert.doesNotMatch(world,/writeBoardSave\(localStorage,saved\)/)
 assert.doesNotMatch(world,/DtsGraphicsEditor|RailFormationBoard/)
})

test('new appended or reverse-entered sections inherit the existing physical running direction and station lanes',()=>{
 const route={id:'r',name:'경의선',stations:['파주','월롱']},key=sectionKey('파주','월롱'),base={railRoutes:[route],railSegmentSettings:{[key]:{...defaultTrackConfig(2),from:'파주',to:'월롱',tracks:[{...defaultTrackConfig(2).tracks[0],direction:'reverse'},{...defaultTrackConfig(2).tracks[1],direction:'forward'}]}}}
 for(const names of [['파주','월롱','금촌'],['금촌','월롱','파주']]){
  const next=upsertRailRoute(base,{...route,stations:names}),network=buildRailNetwork(readRailRoutes(next),next.railSegmentSettings),added=network.sections.find(e=>e.id===sectionKey('월롱','금촌'))
  assert.equal(added.topologyFrom??added.a,'월롱');assert.equal(added.topologyTo??added.b,'금촌')
  assert.deepEqual(initialRailStationLayout(network,'금촌').tracks.map(t=>t.direction),['up','down'])
  assert.equal(railStationDirectionLabel(network,'금촌','up'),'↑ 월롱 방면')
  assert.deepEqual(next.railSegmentSettings[key],base.railSegmentSettings[key])
 }
})

test('the PC wiring board opens all editors inline and keeps the observation board read-only',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(world,/key="rail-wiring" ref="worldBoardRef" grid-mode :editable="railPublisher&&desktopMode"/)
 assert.match(world,/@edit-node="editWorldNode" @edit-section="editWorldSection"/)
 for(const panel of ['routes','section','node','connections','trains','operations'])assert.ok(world.includes("worldPanel==='"+panel+"'"))
 assert.match(world,/hasUnsavedChanges/)
 assert.match(world,/key="rail-world" grid-mode :routes="railRoutes"/)
 assert.match(world,/key="rail-normal" :routes="railRoutes"/)
 assert.match(board,/<path v-if="editable" class="edit-hit"/)
 assert.match(board,/if\(props.editable\)\{const p=boardPoint\(name\);emit\('edit-node',name,/)
})

test('PC grid drawing creates track geometry and handles mouse navigation directly',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(world,/applyRailWorldDrawing\(railSource.value/)
 assert.match(world,/@grid-point="gridWorldPoint"/)
 assert.match(world,/선로 그리기/)
 assert.match(world,/분기점 삽입/)
 assert.match(board,/@wheel="gridWheel"/)
 assert.match(board,/@pointerdown="pointerDown"/)
 assert.match(board,/event.button!==2/)
 assert.match(board,/railWorldLegPoints/)
})

test('direct drawing starts without entering names and mouse preview stays out of reactive network state',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(world,/if\(!drawStations.value.length\|\|placeNextNode.value\|\|drawNodeName.value.trim\(\)\)\{newDrawingNode\(p\);return\}/)
 assert.match(world,/nextDrawingName\('공용구간'/)
 assert.match(world,/@draw-finish="finishDrawLine"/)
 assert.match(board,/@dblclick.self="gridDoubleClick"/)
 assert.match(board,/requestAnimationFrame\(\(\)=>\{mouseFrame=0/)
 assert.match(board,/rubberBand.value.setAttribute\('d',draftPath\(\[anchor,p\]\)\)/)
 assert.match(board,/const staticTrackDrawings=computed/)
 assert.match(board,/const legGeometryCache=computed/)
})

test('pen and eraser target existing mainline and turning tracks from the same drawing surface',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(world,/id:'erase',label:'지우개'/)
 assert.match(world,/beginTurnbackShape/)
 assert.match(world,/@edit-turnback="editWorldTurnback"/)
 assert.match(board,/class="turnback-edit-targets"/)
 assert.match(board,/class="shape-control-point"/)
})
