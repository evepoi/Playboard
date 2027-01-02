import test from 'node:test'
import assert from 'node:assert/strict'
import {parseStationLines,readRailRoutes,upsertRailRoute,removeRailRoute} from '../src/lib/rail-routes.mjs'
import {buildRailNetwork,sectionKey,defaultTrackConfig,initialRailStationLayout,railStationDirectionLabel,normalizeStationLayout} from '../src/lib/rail-network.mjs'
import {createRailStationTiles,editRailStationTile,placeRailStationTile,railStationTileFrame,resizeRailStationTileArea,moveRailApproachTile,moveRailTurnbackTile,editRailPlatformTile,railPlatformTiles,railTileConnections,railStationTileGeometry,applyRailStationTiles} from '../src/lib/rail-station-tiles.mjs'
import {railStationProfiles,railStationDecorations,railTrackPoints} from '../src/lib/rail-preview-geometry.mjs'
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
 assert.match(world,/<RailConnectionEditor v-if="railPublisher&&desktopMode"/)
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

test('station clicks open a side-by-side station settings panel without replacing the operation board',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8'),editor=await readFile(new URL('../src/components/RailNodeEditor.vue',import.meta.url),'utf8')
 assert.equal((world.match(/@select-station="openStationSettings"/g)||[]).length,2)
 assert.match(board,/selected\.value=name;saveView\(\);emit\('select-station',name\)/)
 assert.match(board,/@click="selectStation\(n.name\)"/)
 assert.match(world,/if\(!props\.railPublisher\|\|stationEditName\.value===name/)
 assert.match(world,/<aside v-if="stationPanelVisible" class="station-settings-panel"/)
 assert.match(world,/grid-template-columns:minmax\(0,35fr\) minmax\(0,65fr\)/)
 assert.doesNotMatch(world,/<dialog ref="stationDialog"/)
 assert.match(world,/stationEditor\.value\?\.hasUnsavedChanges\(\)/)
 assert.match(world,/<RailNodeEditor ref="stationEditor" :key="stationEditName" :initial-name="stationEditName" fixed-position/)
 assert.match(editor,/nodes\.find\(n=>n.name===props.initialName\)/)
 assert.match(editor,/<label v-if="!fixedPosition">위치<select/)
 assert.match(world,/:save-node="saveNode" \/>/)
 assert.match(world,/stageRailNetwork\(updateNodeConfig\(railSource.value,name,config,options\)\)/)
})

test('station settings show adjacent lines and clickable connection nodes, keeping detailed fields contextual',async()=>{
 const node=await readFile(new URL('../src/components/RailNodeEditor.vue',import.meta.url),'utf8'),diagram=await readFile(new URL('../src/components/RailStationDiagram.vue',import.meta.url),'utf8'),layout=await readFile(new URL('../src/components/RailStationLayoutEditor.vue',import.meta.url),'utf8')
 assert.match(node,/<RailStationTileBoard ref="tileBoard" v-if="fixedPosition&&layoutType"/)
 assert.match(node,/v-show="!fixedPosition\|\|showBasics\|\|!layoutType"/)
 assert.match(node,/:focused-track="focusedTrack"/)
 assert.match(diagram,/network.sections.filter\(e=>e.a===props.node.name\|\|e.b===props.node.name\)/)
 assert.match(diagram,/railStationDecorations\(local,profiles,point\)/)
 assert.match(diagram,/railTrackPoints\(e,/)
 assert.match(diagram,/function connect\(line\)/)
 assert.match(diagram,/emit\('update:modelValue',normalizeStationLayout\(\{...props.modelValue,approachLinks\}/)
 assert.match(layout,/props.compact\?layout.value.tracks.filter\(t=>t.id===props.focusedTrack\)/)
})

test('station wiring traces a guide from the existing node without creating a station',async()=>{
 const diagram=await readFile(new URL('../src/components/RailStationDiagram.vue',import.meta.url),'utf8')
 assert.match(diagram,/@pointermove="moveWire"/)
 assert.match(diagram,/@pointerdown.stop="startWire\(\$event,t.id,sign\)"/)
 assert.match(diagram,/@pointerup.stop="endWire\(\$event,line\)"/)
 assert.match(diagram,/guide.value.setAttribute\('d'/)
 assert.doesNotMatch(diagram,/newDrawingNode|upsertRailRoute/)
})

test('siding endpoint links preserve the selected physical approach track in station wiring',()=>{
 const route={id:'r',name:'경의선',stations:['파주','월롱','금촌']},network=buildRailNetwork([route],{},{}),node=network.stations.find(n=>n.name==='월롱'),edge=network.sections.find(e=>e.a==='파주'||e.b==='파주')
 const stationLayout=normalizeStationLayout({trackCount:3,tracks:[{id:1,role:'main'},{id:2,role:'main'},{id:3,role:'siding',end:'terminal',approach:edge.id,sidingLinks:[{sectionId:edge.id,trackId:1}]}]})
 assert.deepEqual(stationLayout.tracks[2].sidingLinks,[{sectionId:edge.id,trackId:1}])
 const point=name=>({x:({파주:-112,월롱:0,금촌:112})[name],y:0}),make=trackId=>{const layout=normalizeStationLayout({...stationLayout,tracks:stationLayout.tracks.map(t=>t.id===3?{...t,sidingLinks:[{sectionId:edge.id,trackId}]}:t)}),local={...network,stations:[{...node,stationLayout:layout}]};return railStationDecorations(local,railStationProfiles(local),point).fans.find(f=>f.id.includes(':siding:3:'))}
 assert.notEqual(make(1).points.at(-1).y,make(2).points.at(-1).y)
})
test('the station layout preview draws paired rails, a grid, and selectable station and siding nodes',async()=>{
 const diagram=await readFile(new URL('../src/components/RailStationDiagram.vue',import.meta.url),'utf8')
 assert.match(diagram,/station-grid-tile/)
 assert.match(diagram,/class="rail-inner"/)
 assert.match(diagram,/class="station-tile"/)
 assert.match(diagram,/if\(t.role==='siding'\)\{connectSiding\(t,line\);return\}/)
 assert.match(diagram,/text-rendering="geometricPrecision"/)
})

test('station grid imports existing approaches and validates edited connections',()=>{
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['파주','월롱','금촌']}],{},{}),node=network.stations.find(n=>n.name==='월롱'),layout=normalizeStationLayout({trackCount:2,tracks:[{id:1,role:'main',direction:'up'},{id:2,role:'main',direction:'down'}]})
 const {frame,draft}=createRailStationTiles(node,network,layout)
 assert.equal(railTileConnections(frame,draft).filter(c=>c.to.kind==='external').length,4)
 assert.equal(layout.tileLayout,undefined)
 const changed=editRailStationTile(frame,draft,frame.minX,frame.half+1,'EW')
 assert.deepEqual(changed.editedSides,[-1,1]);assert.notEqual(changed,draft)
 const applied=applyRailStationTiles(node,network,layout,changed)
 assert.equal(applied.approachLinks.length,2);assert.equal(applied.tileLayout.cells.length,changed.cells.length)
 assert.deepEqual(normalizeStationLayout(applied).tileLayout,applied.tileLayout)
 const erased={...draft,editedSides:[1],cells:draft.cells.filter(t=>t.y<=frame.half)}
 assert.throws(()=>applyRailStationTiles(node,network,layout,erased),/기존 본선 연결이 끊겼습니다/)
})
test('rail tile crossings do not connect unless the pieces share a port',()=>{
 const frame={sockets:[{id:1,x:0,y:1,port:'S',side:1},{id:2,x:-1,y:2,port:'E',side:1}],external:[{kind:'external',trackId:1,x:0,y:3,port:'N',side:1},{kind:'external',trackId:2,x:1,y:2,port:'W',side:1}],turnbacks:[]}
 const draft={cells:[{x:0,y:2,pieces:['NS','EW']}]}
 assert.deepEqual(railTileConnections(frame,draft).map(c=>[c.from.id,c.to.trackId]),[[1,1],[2,2]])
 draft.cells[0].pieces.push('NE')
 assert.deepEqual(railTileConnections(frame,draft).map(c=>[c.from.id,c.to.trackId]),[[1,1],[1,2],[2,1],[2,2]])
})
test('station tile editor is used by the station side panel with an explicit save-time connectivity check',async()=>{
 const node=await readFile(new URL('../src/components/RailNodeEditor.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(node,/<RailStationTileBoard ref="tileBoard" v-if="fixedPosition&&layoutType"/)
 assert.match(node,/stationLayout.value=tileBoard.value.prepareLayout\(\)/)
 assert.match(board,/editRailStationTile\(frame.value/)
 assert.match(board,/applyRailStationTiles\(current.value/)
 assert.match(board,/@pointerdown="down"/)
 assert.match(board,/지우개/)
 assert.match(board,/되돌리기/)
})

test('station tile board fills the editing viewport, zooms with the wheel and renders diagonal rails as straight segments',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/Math.min\(\(viewportWidth.value\|\|720\)\/sceneBox.value.w,\(viewportHeight.value\|\|520\)\/sceneBox.value.h\)/)
 assert.match(tile,/@wheel.prevent="wheel"/)
 assert.match(tile,/@contextmenu.prevent/)
 assert.match(tile,/event.button===2/)
 assert.match(tile,/return 'M '\+a.join\(' '\)\+' L '\+b.join\(' '\)/)
 assert.doesNotMatch(tile,/Q 0 0/)
})

test('the station tile camera fits both dimensions and keeps hit testing in the rotated grid coordinates',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/const sceneBox=computed\(\(\)=>horizontal.value/)
 assert.match(tile,/:width="canvasWidth" :height="canvasHeight"/)
 assert.match(tile,/tileWorld.value\?\.getScreenCTM\(\)/)
 assert.match(tile,/<g ref="tileWorld" :transform="horizontal\?'rotate\(-90\)'/)
 assert.match(tile,/:x="canvasBox.x" :y="canvasBox.y"/)
})

test('station tile placement moves the existing station origin, not its registered identity',()=>{
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['A','B','C']}],{},{}),node=network.stations.find(n=>n.name==='B'),layout=normalizeStationLayout({trackCount:2,tracks:[{id:1,role:'main',direction:'up'},{id:2,role:'main',direction:'down'}]})
 const initial=createRailStationTiles(node,network,layout),moved=placeRailStationTile(node,network,layout,initial.draft,2,2),movedLayout=normalizeStationLayout({...layout,tileLayout:moved}),frame=railStationTileFrame(node,network,movedLayout)
 assert.deepEqual(frame.origin,{x:0,y:2});assert.equal(frame.signature,moved.signature)
 assert.equal(railTileConnections(frame,moved).filter(c=>c.to.kind==='external').length,4)
 assert.equal(node.name,'B');assert.deepEqual(moved.editedSides,[])
})
test('construction stations can open the editor for the owner and station parts have compact display marks',async()=>{
 const world=await readFile(new URL('../src/components/WorldPreview.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8'),tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8'),editor=await readFile(new URL('../src/components/RailRouteEditor.vue',import.meta.url),'utf8')
 assert.match(world,/:can-edit-stations="railPublisher"/)
 assert.match(board,/props.canEditStations&&n.type==='construction'/)
 assert.match(editor,/const construction=ref\(true\)/)
 assert.match(tile,/Math.min\(\.075,2\/size.value\)/)
 assert.match(tile,/aria-label="역 부품"/)
 assert.match(tile,/placeRailStationTile\(current.value,props.network,\{...props.modelValue,tileLayout:draft.value\},draft.value/)
 assert.doesNotMatch(tile,/\{\{node.name\}\}/)
})

test('station tile SVG isolates global SVG stroke from transparent track selection zones',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/\.tile-map,\.tile-toolbar svg\{fill:none;stroke:none;stroke-width:0;/)
 assert.match(tile,/\.tile-map \.track-zone\{fill:transparent;stroke:none\}/)
})

test('selecting a station rail highlights its stroke instead of covering the track area',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/:class="\{selected:selectedTrack===t.id\}"/)
 assert.match(tile,/class="track-zone"/)
 assert.match(tile,/\.tile-station-track.selected \.tile-rail-outer/)
 assert.doesNotMatch(tile,/\.track-selected\{fill:/)
})

test('expanded station platform cells and movable approach groups keep the connected stations intact',()=>{
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['A','B','C']}],{},{}),node=network.stations.find(n=>n.name==='B'),layout=normalizeStationLayout({trackCount:2,tracks:[{id:1,role:'main',direction:'up'},{id:2,role:'main',direction:'down'}]})
 const initial=createRailStationTiles(node,network,{...layout,tileLayout:{signature:'test',gridVersion:2,stationColumns:[1,3],stationLength:7,cells:[],editedSides:[]}}),expanded=resizeRailStationTileArea(node,network,layout,initial.draft,11),frame=railStationTileFrame(node,network,{...layout,tileLayout:expanded})
 assert.equal(frame.stationLength,11);assert.equal(railTileConnections(frame,expanded).length,railTileConnections(initial.frame,initial.draft).length)
 const placed=editRailPlatformTile(node,network,{...layout,tileLayout:expanded},expanded,2,0,'high')
 assert.equal(placed.layout.tracks[0].right,'high');assert.equal(placed.layout.tracks[1].left,'high')
 const mixed=editRailPlatformTile(node,network,placed.layout,placed.draft,2,1,'low')
 assert.equal(mixed.layout.tracks[0].right,'mixed');assert.equal(railPlatformTiles(frame,mixed.layout,mixed.draft).length,4)
 const removed=editRailPlatformTile(node,network,mixed.layout,mixed.draft,2,0,'erase')
 assert.equal(removed.layout.tracks[0].right,'low')
 const edge=frame.external[0],moved=moveRailApproachTile(node,network,{...layout,tileLayout:expanded},expanded,edge.sectionId,4,edge.side*(frame.depth+2))
 assert.notEqual(moved,expanded);assert.ok(moved.approachOrigins.some(p=>p.sectionId===edge.sectionId));assert.equal(railTileConnections(railStationTileFrame(node,network,{...layout,tileLayout:moved}),moved).length,railTileConnections(frame,expanded).length)
})
test('station grid exposes platform tools, approach position edit and confirmation',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8'),node=await readFile(new URL('../src/components/RailNodeEditor.vue',import.meta.url),'utf8')
 assert.match(tile,/mode='platform-high'/);assert.match(tile,/mode='platform-low'/)
 assert.match(tile,/@pointerdown="startApproachDrag\(\$event,a.id\)"/);assert.match(tile,/확인 · 적용/)
 assert.match(node,/@apply="save"/)
})

test('platform tool events reach grid instead of being intercepted by station lane labels',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/nodeSelectMode=\(\)=>mode.value==='select'/)
 assert.match(tile,/if\(event.button===0&&nodeSelectMode\(\)\)event.stopPropagation\(\)/)
})

test('compact grid puts platform-free rails in adjacent cells and expands only where edited',()=>{
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['A','B','C']}],{},{}),node=network.stations.find(n=>n.name==='B'),layout=normalizeStationLayout({trackCount:3,tracks:[{id:1,role:'main'},{id:2,role:'main'},{id:3,role:'siding'}]})
 const initial=createRailStationTiles(node,network,layout),f=initial.frame
 assert.deepEqual(f.station.map(t=>t.x),[1,2,3])
 assert.equal(f.gridVersion,2)
 const edge=editRailStationTile(f,initial.draft,f.maxX,f.maxY,'EW'),grown=railStationTileFrame(node,network,{...layout,tileLayout:edge})
 assert.ok(grown.maxX>f.maxX);assert.ok(grown.maxY>f.maxY)
 const replaced=editRailStationTile(grown,edge,f.maxX,f.maxY,'NS'),joined=editRailStationTile(grown,replaced,f.maxX,f.maxY,'EW',true)
 assert.deepEqual(replaced.cells.find(t=>t.x===f.maxX&&t.y===f.maxY).pieces,['NS'])
 assert.deepEqual(joined.cells.find(t=>t.x===f.maxX&&t.y===f.maxY).pieces,['NS','EW'])
 const geometry=railStationTileGeometry({...node,stationLayout:{...layout,tileLayout:initial.draft}},network)
 assert.ok(geometry.railPieces.length);assert.ok(geometry.routes.every(r=>r.points.length>2))
})
test('world board uses the saved station tile geometry and railway paths share its projected connection',async()=>{
 const board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8'),geometry=await readFile(new URL('../src/lib/rail-preview-geometry.mjs',import.meta.url),'utf8')
 assert.match(board,/railStationTileGeometry\(node,props.network\)/)
 assert.match(board,/profile.tileProjection=/)
 assert.match(geometry,/const start=projectedTileRoute/)
 assert.match(geometry,/tileProjection.pieces/)
})

test('all interactive SVG railway components suppress scaled native focus outlines',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/\.tile-map \[role=button\]\{outline:none\}/)
 assert.match(tile,/\.tile-station-building:focus-visible rect/)
})

test('ordinary rail painting combines shared-port pieces and approach tiles support direct dragging',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/editRailStationTile\(frame.value,next,p.x,p.y,mode.value,true\)/)
 assert.match(tile,/c.pieces.map\(railPath\).join/)
 assert.match(tile,/@pointerdown="startApproachDrag\(\$event,a.sectionId\)"/)
 assert.match(tile,/relocateApproach\(drag.id,approachDragPoint\(p,drag\)\)/)
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['월롱','금촌','금릉']}],{},{}),node=network.stations.find(n=>n.name==='금촌'),layout=normalizeStationLayout({trackCount:4,tracks:[{id:1,role:'main',direction:'up',left:'high'},{id:2,role:'main',direction:'up'},{id:3,role:'main',direction:'down'},{id:4,role:'siding',direction:'down'}]})
 const initial=createRailStationTiles(node,network,layout),f=initial.frame
 const painted=editRailStationTile(f,initial.draft,f.station[0].x,f.origin.y-1,'NE',true)
 assert.deepEqual(painted.cells.find(c=>c.x===f.station[0].x&&c.y===f.origin.y-1).pieces,['NS','NE'])
 const edge=f.external[0],moved=moveRailApproachTile(node,network,{...layout,tileLayout:initial.draft},initial.draft,edge.sectionId,2,-15),movedFrame=railStationTileFrame(node,network,{...layout,tileLayout:moved})
 const nextEdge=movedFrame.external.at(-1),finished=moveRailApproachTile(node,network,{...layout,tileLayout:moved},moved,nextEdge.sectionId,3,18),finishedFrame=railStationTileFrame(node,network,{...layout,tileLayout:finished})
 assert.notEqual(moved,initial.draft);assert.notEqual(finished,moved)
 assert.equal(finished.approachOrigins.length,2)
 assert.ok(railTileConnections(finishedFrame,finished).length>0)
 assert.doesNotThrow(()=>applyRailStationTiles(node,network,{...layout,tileLayout:finished},finished))
})

test('moving a station-local approach keeps the shared middle of the main line straight',()=>{
 const network=buildRailNetwork([{id:'r',name:'경의선',stations:['A','B']}],{},{}),edge=network.sections[0],point=name=>({x:name===edge.a?0:160,y:0}),offset=-5
 const profilesFor=(x,y)=>new Map([edge.a,edge.b].map((name,i)=>[name,{type:'station',tracks:[{id:1,role:'main',offset:0}],tileProjection:{routes:[{from:{id:1},to:{kind:'external',sectionId:edge.id,trackId:1},points:[{x:0,y:0},{x:i?-x:x,y}]}]}}]))
 const one=railTrackPoints(edge,offset,point,profilesFor(40,24)),two=railTrackPoints(edge,offset,point,profilesFor(53,-32))
 const spine=points=>points.filter(p=>p.x>=68&&p.x<=92)
 assert.deepEqual(spine(one),spine(two));assert.ok(spine(two).length>=4)
 assert.ok(spine(two).every(p=>p.y===offset))
 assert.notDeepEqual(one,two)
})
test('approach movement uses a visible handle and station edits do not re-space the world grid',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/class="approach-badge"/)
 assert.match(tile,/movingApproach===a.id/)
 assert.match(board,/const maxExtent=computed\(\(\)=>Math.max\(0,\.\.\.\[\.\.\.baseProfiles.value.values\(\)\]/)
})

test('world board uses the same uniform scale on both axes and offers deeper zoom',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8'),board=await readFile(new URL('../src/components/RailOperationBoard.vue',import.meta.url),'utf8')
 assert.match(board,/WORLD_TILE=5,WORLD_ZOOMS=\[.*6\]/)
 assert.match(board,/longScale=props.gridMode\?WORLD_TILE/)
 assert.match(board,/crossScale=props.gridMode\?WORLD_TILE/)
 assert.match(board,/background-size:5px 5px,5px 5px,25px 25px,25px 25px/)
 assert.match(tile,/Math.min\(6,value\)/)
})

test('turnback endpoint can be moved, saved, normalized and rendered while preserving its rail connections',()=>{
 const network=buildRailNetwork([{id:'r',name:'본선',stations:['A','B','C']}],{},{}),node=network.stations.find(n=>n.name==='B'),layout=normalizeStationLayout({trackCount:2,tracks:[{id:1,role:'main',direction:'up'},{id:2,role:'main',direction:'down'}],turnbacks:{up:{count:1,trackIds:[1]}}})
 const initial=createRailStationTiles(node,network,layout),frame=initial.frame,a=frame.turnbacks[0],moved=moveRailTurnbackTile(node,network,{...layout,tileLayout:initial.draft},initial.draft,a.direction,a.index,a.x+2,a.y-2)
 const updatedFrame=railStationTileFrame(node,network,{...layout,tileLayout:moved})
 assert.notEqual(moved,initial.draft)
 assert.deepEqual(moved.turnbackOrigins,[{direction:'up',index:0,x:a.x+2,y:a.y-2,port:'S'}])
 assert.equal(railTileConnections(updatedFrame,moved).length,railTileConnections(frame,initial.draft).length)
 const applied=applyRailStationTiles(node,network,{...layout,tileLayout:moved},moved)
 assert.deepEqual(normalizeStationLayout(applied).tileLayout.turnbackOrigins,moved.turnbackOrigins)
 assert.equal(railStationTileGeometry({...node,stationLayout:applied},network).routes.filter(r=>r.to.kind==='turnback').length,1)
 assert.equal(moveRailTurnbackTile(node,network,{...layout,tileLayout:moved},moved,a.direction,a.index,updatedFrame.external[0].x,updatedFrame.external[0].y),moved)
})
test('turnback anchor and its visible badge both support dragging and keyboard selection',async()=>{
 const tile=await readFile(new URL('../src/components/RailStationTileBoard.vue',import.meta.url),'utf8')
 assert.match(tile,/turnbackLabels=computed/)
 assert.match(tile,/class="turnback-hit"/)
 assert.match(tile,/@pointerdown="startApproachDrag\(\$event,turnbackHandleId\(a\)\)"/)
 assert.match(tile,/@keydown.enter.prevent="chooseApproach\(turnbackHandleId\(a\)\)"/)
 assert.match(tile,/moveRailTurnbackTile\(current.value/)
})
