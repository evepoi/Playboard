<script setup>
import {ref,computed,onMounted,onUnmounted,nextTick,watch} from 'vue'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import projectEntries from '../data/project-entries.json'
import LunaProjectCard from './LunaProjectCard.vue'
import RailRouteEditor from './RailRouteEditor.vue'
import RailNodeEditor from './RailNodeEditor.vue'
import RailConnectionEditor from './RailConnectionEditor.vue'
import RailSectionEditor from './RailSectionEditor.vue'
import RailOperationBoard from './RailOperationBoard.vue'
import RailTrainEditor from './RailTrainEditor.vue'
import RailTimetableEditor from './RailTimetableEditor.vue'
import {readRailTimetables,upsertRailTimetable,removeRailTimetable,resolveRailTimetable,placeUntimedRailTimetable,registerAutomaticRailOperation,rebalanceRailOperations,updateRailOperationGroup} from '../lib/rail-timetable.mjs'
import {readRailTrains,readRailPreviewSettings,upsertRailTrain,removeRailTrain,updateRailPreviewSettings} from '../lib/rail-trains.mjs'
import publishedRailNetwork from '../data/rail-network.json'
import {applyRailWorldDrawing} from '../lib/rail-world-drawing.mjs'
import {orderedRailBends,eraseRailBends,insertRailBend} from '../lib/rail-world-editing.mjs'
import {readRailRoutes,upsertRailRoute,removeRailRoute} from '../lib/rail-routes.mjs'
import {buildRailNetwork,updateTrackConfig,updateNodeConfig} from '../lib/rail-network.mjs'
import {visibleProjectQueue} from '../lib/luna-project-schedule.mjs'
import lunaNpcs from '../data/luna-npcs.json'
import lunaDialogues from '../data/luna-dialogues.json'
import lunaPhotos from '../data/luna-photos.json'
import {resolveLunaDialogue} from '../lib/luna-dialogue.mjs'
import {readBoardSave,writeBoardSave,exportBoardSave,isPristineBoardSave} from '../lib/board-save.mjs'
const npcImage=path=>import.meta.env.BASE_URL+path
const selectedNpc=ref(null),imageDialog=ref(null)
let releaseImagePreview=null
async function openNpcImage(npc){
 if(imageDialog.value?.open)return
 selectedNpc.value=npc
 await nextTick()
 if(!imageDialog.value||imageDialog.value.open)return
 imageDialog.value.showModal()
 releaseImagePreview=beginProtectedRequest()
}
function closeNpcImage(){if(imageDialog.value?.open)imageDialog.value.close()}
function onNpcImageClosed(){selectedNpc.value=null;releaseImagePreview?.();releaseImagePreview=null}

const props=defineProps({standardClock:{type:Function,required:true},clockMode:{type:String,default:'loading'},syncBusy:Boolean,railPublisher:Boolean,railDraft:{type:Object,default:null},railBusy:Boolean,railNotice:{type:String,default:''},stageRailNetwork:{type:Function,required:true}})
const now=ref(props.standardClock()),world=ref(readBoardSave(localStorage))
const legacyRail=computed(()=>({railRoutes:readRailRoutes(world.value),railSegmentSettings:world.value?.railSegmentSettings??{},railNodeSettings:world.value?.railNodeSettings??{}}))
const hasPublished=!!publishedRailNetwork.savedAt
const railSource=computed(()=>props.railPublisher&&props.railDraft&&(!hasPublished||props.railDraft.savedAt>=publishedRailNetwork.savedAt)?props.railDraft:hasPublished?publishedRailNetwork:legacyRail.value)
const railRoutes=computed(()=>readRailRoutes(railSource.value))
const railTimetables=computed(()=>readRailTimetables(railSource.value))
const railTrains=computed(()=>readRailTrains(railSource.value))
const railPreviewSettings=computed(()=>readRailPreviewSettings(railSource.value))
const railNetwork=computed(()=>buildRailNetwork(railRoutes.value,railSource.value?.railSegmentSettings,railSource.value?.railNodeSettings))
const canImportLegacy=computed(()=>props.railPublisher&&legacyRail.value.railRoutes.length>0&&!props.railDraft&&!hasPublished)
const railStatus=computed(()=>props.railPublisher&&props.railDraft?(props.railDraft.publishedAt||hasPublished&&publishedRailNetwork.savedAt>=props.railDraft.savedAt?'공용 고정자료 · 발행 완료':'소유자 임시자료 · 자정 발행 대기'):hasPublished?'GitHub 공용 고정자료':'미발행 · 기존 기기 자료 미리보기')
const railImportError=ref('')
function ensureRailEdit(){if(!props.railPublisher)throw Error('공용 철도망 편집은 소유자 로그인 후 가능합니다.');if(props.syncBusy||props.railBusy)throw Error('저장이 완료된 뒤 다시 시도해 주세요.')}
async function saveNode(name,config,options){ensureRailEdit();if(!railNetwork.value.stations.some(n=>n.name===name))throw Error('등록된 위치를 선택해 주세요.');await props.stageRailNetwork(updateNodeConfig(railSource.value,name,config,options))}
async function saveSection(id,config){ensureRailEdit();if(!railNetwork.value.sections.some(s=>s.id===id))throw Error('등록된 구간을 선택해 주세요.');await props.stageRailNetwork(updateTrackConfig(railSource.value,id,config))}
async function saveRoute(draft){ensureRailEdit();await props.stageRailNetwork(upsertRailRoute(railSource.value,draft))}
async function removeRoute(id){ensureRailEdit();await props.stageRailNetwork(removeRailRoute(railSource.value,id))}
async function saveRailTrain(draft){ensureRailEdit();await props.stageRailNetwork(upsertRailTrain(railSource.value,draft))}
async function deleteRailTrain(id){ensureRailEdit();await props.stageRailNetwork(removeRailTrain(railSource.value,id))}
async function saveRailTimetable(draft){ensureRailEdit();if(draft.autoRoute){const saved=registerAutomaticRailOperation(railSource.value,draft,railNetwork.value,railTrains.value,props.standardClock());await props.stageRailNetwork(saved.source);return saved.schedule}const schedule=draft.departure===''||draft.autoDispatch?placeUntimedRailTimetable(draft,railNetwork.value,railTrains.value,readRailTimetables(railSource.value).map(t=>resolveRailTimetable(t,railNetwork.value,railTrains.value)),props.standardClock()):draft;await props.stageRailNetwork(upsertRailTimetable(railSource.value,schedule,railNetwork.value,railTrains.value));return schedule}
async function rebalanceRailTimetables(){ensureRailEdit();const saved=rebalanceRailOperations(railSource.value,railNetwork.value,railTrains.value,props.standardClock());await props.stageRailNetwork(saved.source);return saved.skipped??[]}
async function saveRailOperationGroup(id,group){ensureRailEdit();await props.stageRailNetwork(updateRailOperationGroup(railSource.value,id,group))}
async function deleteRailTimetable(id){ensureRailEdit();await props.stageRailNetwork(removeRailTimetable(railSource.value,id))}
async function saveRailPreviewSettings(settings){ensureRailEdit();if(railTimetables.value.length)throw Error('시간표가 등록되어 시범 관람 설정은 비활성화되었습니다.');await props.stageRailNetwork(updateRailPreviewSettings(railSource.value,settings))}
async function importLegacyRail(){try{ensureRailEdit();await props.stageRailNetwork(legacyRail.value);railImportError.value=''}catch(e){railImportError.value=e.message||'발행 예약 실패'}}
const worldBoardRef=ref(null)
const drawMode=ref('select'),drawRouteName=ref(''),drawTrackCount=ref(2),drawNodeName=ref(''),drawNodeType=ref('station'),placeNextNode=ref(false),drawNodes=ref([]),drawStations=ref([]),drawPaths=ref([]),drawBends=ref([]),movePositions=ref({}),moveTarget=ref(''),shapeEdge=ref(null),shapeEnds=ref([]),shapeBends=ref([]),shapeHistory=ref([]),shapeInsert=ref(false),splitDraft=ref(null),drawNotice=ref(''),drawError=ref('')
const drawDirty=computed(()=>drawStations.value.length>0||Object.keys(movePositions.value).length>0||shapeBends.value.length>0||!!shapeEdge.value||!!splitDraft.value)
let drawRelease
watch(drawDirty,v=>{if(v&&!drawRelease)drawRelease=beginProtectedRequest();else if(!v&&drawRelease){drawRelease();drawRelease=null}})
onUnmounted(()=>drawRelease?.())
const wiringPanels=[{id:'routes',label:'공용구간'},{id:'section',label:'구간 선로'},{id:'node',label:'역·시설'},{id:'connections',label:'분기·회차'},{id:'trains',label:'열차'},{id:'operations',label:'열차운행'}]
const WIRING_VIEW_KEY='playboard-rail-wiring-panel-v1'
function loadWiringView(){try{return JSON.parse(sessionStorage.getItem(WIRING_VIEW_KEY)||'{}')??{}}catch{return {}}}
const wiringView=loadWiringView(),worldPanel=ref(wiringPanels.some(p=>p.id===wiringView.panel)?wiringView.panel:''),worldNodeTarget=ref(typeof wiringView.node==='string'?wiringView.node:''),worldSectionTarget=ref(typeof wiringView.section==='string'?wiringView.section:''),worldEditorKey=ref(0),worldEditorRef=ref(null)
function persistWiringView(){try{sessionStorage.setItem(WIRING_VIEW_KEY,JSON.stringify({panel:worldPanel.value,node:worldNodeTarget.value,section:worldSectionTarget.value}))}catch{}}
function canLeaveWiringEditor(){return !props.syncBusy&&!props.railBusy&&(!worldEditorRef.value?.hasUnsavedChanges?.()||confirm('저장하지 않은 수정사항을 취소할까요?'))}
function canLeaveDrawing(){return !drawDirty.value||confirm('아직 저장하지 않은 배선을 취소할까요?')}
function resetDrawing(){drawNodes.value=[];drawStations.value=[];drawPaths.value=[];drawBends.value=[];movePositions.value={};moveTarget.value='';shapeEdge.value=null;shapeEnds.value=[];shapeBends.value=[];shapeHistory.value=[];shapeInsert.value=false;splitDraft.value=null;placeNextNode.value=false;drawNodeName.value='';drawError.value=''}
function setDrawMode(mode){if(mode===drawMode.value||mode==='draw'&&drawMode.value==='shape')return;if(shapeEdge.value&&['shape','erase'].includes(drawMode.value)&&['draw','erase'].includes(mode)){drawMode.value=mode==='draw'?'shape':'erase';shapeInsert.value=mode==='draw';return}if(!canLeaveWiringEditor()||!canLeaveDrawing())return;worldPanel.value='';resetDrawing();drawMode.value=mode;drawNotice.value='';persistWiringView()}
const cadCommand=ref(''),cadMessage=ref('명령어 입력 후 Enter')
function railKeyboard(e){
 if(currentMenu.value!=='rail-connections'||!props.railPublisher||!desktopMode.value)return
 const field=e.target?.closest?.('input,textarea,select,[contenteditable]');if(field&&field.type!=='range'&&field.type!=='checkbox'&&field.type!=='radio'&&e.code!=='Escape')return
 if(props.railBusy||props.syncBusy){cadMessage.value='동기화 중 · 편집 대기';return}
 if(e.ctrlKey&&e.code==='KeyZ'){e.preventDefault();undoDrawing();return}
 if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
 const commands={KeyL:'L',KeyP:'PL',KeyM:'M',KeyE:'E',KeyB:'BR',KeyS:'S',KeyU:'U',Escape:'ESC',Enter:'END',Space:'END'}
 const cmd=commands[e.code]??commands['Key'+String(e.key).toUpperCase()];if(cmd){e.preventDefault();e.stopPropagation();if(field)field.blur();cadCommand.value=cmd;executeCadCommand()}
}
onMounted(()=>window.addEventListener('keydown',railKeyboard,true))
onUnmounted(()=>window.removeEventListener('keydown',railKeyboard,true))
function executeCadCommand(){
 const cmd=cadCommand.value.trim().toUpperCase();cadCommand.value=''
 const modes={L:'draw',LINE:'draw',PL:'draw',PLINE:'draw',M:'move',MOVE:'move',E:'erase',ERASE:'erase',BR:'split',BREAK:'split',S:'select',SELECT:'select'}
 if(Object.hasOwn(modes,cmd)){setDrawMode(modes[cmd]);cadMessage.value=cmd+' · '+({draw:'시작점 또는 기존 선로 선택',move:'이동할 역 선택',erase:'수정할 선로 선택 (굴곡점 삭제)',split:'분기점을 삽입할 선로 선택',select:'선택 모드'})[drawMode.value] ;return}
 if(cmd==='U'||cmd==='UNDO'){undoDrawing();cadMessage.value='실행 취소 요청';return}
 if(cmd==='END'){finishDrawLine();cadMessage.value='선 그리기 종료 요청';return}
 if(cmd==='SAVE'){saveDrawing();cadMessage.value='저장 요청 · 결과 메시지 확인';return}
 if(cmd==='ESC'){setDrawMode('select');cadMessage.value='선택 모드 전환 요청';return}
 cadMessage.value=cmd?'지원하지 않는 명령: '+cmd:'명령어를 입력하세요.'
}
function startNewDrawing(){if(!canLeaveDrawing())return;resetDrawing();drawMode.value='draw'}
const drawingState=computed(()=>{const lines=drawPaths.value.map(p=>p.points);if(drawStations.value.length&&drawBends.value.length)lines.push([drawStations.value.at(-1),...drawBends.value]);if(shapeEdge.value)lines.push([shapeEnds.value[0],...shapeBends.value,shapeEnds.value[1]]);const liveAnchor=drawMode.value==='draw'?drawBends.value.at(-1)??drawStations.value.at(-1):drawMode.value==='shape'&&shapeEdge.value&&!shapeInsert.value?shapeBends.value.at(-1)??shapeEnds.value[0]:null;return {mode:drawMode.value,liveAnchor,editSectionId:shapeEdge.value?.id,shapePoints:shapeEdge.value?shapeBends.value:[],drawingStarted:drawStations.value.length>0,draftNodes:[...drawNodes.value,...(splitDraft.value?[{name:splitDraft.value.name,...splitDraft.value.position,type:'junction'}]:[])],previewPaths:lines,previewPoints:[...lines.flat(),...drawNodes.value,...Object.values(movePositions.value),...(splitDraft.value?[splitDraft.value.position]:[])]}})
function nextDrawingName(prefix,existing){const used=new Set(existing);let i=1;while(used.has(prefix+' '+i))i++;return prefix+' '+i}
function sameGridPoint(a,b){return !!a&&!!b&&a.x===b.x&&a.y===b.y}
function addBend(points,p){if(!sameGridPoint(points.at(-1),p))points.push(p)}
function newDrawingNode(p){
 const existing=Object.entries(worldBoardRef.value?.getWorldPositions()??{}).find(([,v])=>sameGridPoint(v,p)),temporary=drawNodes.value.find(n=>sameGridPoint(n,p))
 if(existing||temporary){addDrawLocation(existing?.[0]??temporary.name,p);placeNextNode.value=false;return true}
 let name=drawNodeName.value.trim(),type=drawNodeType.value,used=[...railNetwork.value.stations.map(n=>n.name),...drawNodes.value.map(n=>n.name)]
 if(!name)name=nextDrawingName(({station:'새 역',junction:'웨이포인트',construction:'건설중역',passing:'대피신호장',depot:'차고지'})[type]??'새 위치',used)
 if(used.includes(name)||name.length>120){drawError.value='이미 있는 이름이거나 너무 긴 이름입니다.';return false}
 addDrawLocation(name,p,type);drawNodeName.value='';placeNextNode.value=false;return true
}
function finishDrawLine(p){
 if(drawMode.value!=='draw'||!drawStations.value.length)return
 const target=p??drawBends.value.at(-1);if(!target||sameGridPoint(target,drawStations.value.at(-1)))return
 while(sameGridPoint(drawBends.value.at(-1),target))drawBends.value.pop()
 return newDrawingNode(target)
}
function addDrawLocation(name,p,type){drawError.value='';if(!name||!p)return;const last=drawStations.value.at(-1);if(last?.name===name||sameGridPoint(last,p))return;while(sameGridPoint(drawBends.value.at(-1),p))drawBends.value.pop();const item={name,x:p.x,y:p.y};if(last){drawPaths.value.push({from:last.name,to:name,bends:[...drawBends.value],points:[last,...drawBends.value,item]});drawBends.value=[]}drawStations.value.push(item);if(type)drawNodes.value.push({...item,type})}
function replaceShapeBends(bends){if(JSON.stringify(shapeBends.value)===JSON.stringify(bends))return;shapeHistory.value.push([...shapeBends.value]);shapeBends.value=bends}
function eraseShapePoint(i){if(drawMode.value==='erase'&&shapeEdge.value)replaceShapeBends(shapeBends.value.filter((_,index)=>index!==i))}
function beginTurnbackShape(item,erase,p){if(!item?.points||item.points.length<2)return;if(shapeEdge.value&&shapeEdge.value.id!==item.id&&!canLeaveDrawing())return;const node=railNetwork.value.stations.find(n=>n.name===item.name),saved=node?.worldTurnbackShapes?.find(t=>t.direction===item.direction&&t.index===item.index),original=saved?.bends??item.points.slice(1,-1).map(p=>({x:Math.round(p.x),y:Math.round(p.y)}));shapeEdge.value={...item,kind:'turnback',a:item.name+' '+(item.direction==='up'?'상행':'하행')+' '+(item.index+1)+'번 회차선',b:''};shapeEnds.value=[item.points[0],item.points.at(-1)];shapeHistory.value=[];shapeBends.value=original;drawMode.value=erase?'erase':'shape';shapeInsert.value=false;replaceShapeBends(erase?eraseRailBends(original,p,{clearLine:true}):[]);drawError.value=''}
function beginShape(edge,erase,p){const positions=worldBoardRef.value?.getWorldPositions();if(!positions)return;if(shapeEdge.value&&shapeEdge.value.id!==edge.id&&!canLeaveDrawing())return;const original=orderedRailBends(edge);shapeEdge.value=edge;shapeEnds.value=[positions[edge.a],positions[edge.b]];shapeHistory.value=[];shapeBends.value=original;drawMode.value=erase?'erase':'shape';shapeInsert.value=false;replaceShapeBends(erase?eraseRailBends(original,p,{clearLine:true}):[]);drawError.value=''}
function gridWorldPoint(p){if(props.railBusy||props.syncBusy)return;drawError.value=''
 if(drawMode.value==='move'){if(!moveTarget.value){drawError.value='이동할 역 또는 웨이포인트를 먼저 클릭하세요.';return}movePositions.value={...movePositions.value,[moveTarget.value]:p};moveTarget.value='';return}
 if(drawMode.value==='erase'){if(shapeEdge.value)replaceShapeBends(eraseRailBends(shapeBends.value,p));return}
 if(drawMode.value==='shape'){if(!shapeEdge.value){drawError.value='먼저 다시 그릴 기존 선로를 클릭하세요.';return}if(shapeEnds.value.some(q=>sameGridPoint(q,p))||shapeBends.value.some(q=>sameGridPoint(q,p)))return;replaceShapeBends(shapeInsert.value?insertRailBend(shapeEnds.value[0],shapeEnds.value[1],shapeBends.value,p):[...shapeBends.value,p]);return}
 if(drawMode.value!=='draw')return
 if(!drawStations.value.length||placeNextNode.value||drawNodeName.value.trim()){newDrawingNode(p);return}
 if(!sameGridPoint(drawStations.value.at(-1),p))addBend(drawBends.value,p)
}
function undoDrawing(){if(drawMode.value==='split'){splitDraft.value=null;return}if(drawMode.value==='shape'||drawMode.value==='erase'){if(shapeHistory.value.length)shapeBends.value=shapeHistory.value.pop();return}if(drawMode.value==='move'){const key=Object.keys(movePositions.value).at(-1);if(key){const next={...movePositions.value};delete next[key];movePositions.value=next}return}if(drawBends.value.length){drawBends.value.pop();return}const last=drawStations.value.pop();if(last&&!drawStations.value.some(n=>n.name===last.name))drawNodes.value=drawNodes.value.filter(n=>n.name!==last.name);if(drawPaths.value.length)drawBends.value=drawPaths.value.pop().bends}
async function saveDrawing(){if(!drawDirty.value||props.railBusy||props.syncBusy)return;try{ensureRailEdit();if(drawMode.value==='draw'&&drawBends.value.length&&!finishDrawLine())throw Error(drawError.value||'끝점을 확인해 주세요.');const positions={...worldBoardRef.value?.getWorldPositions(),...movePositions.value,...Object.fromEntries(drawNodes.value.map(n=>[n.name,n]))},existingEdges=new Set(railNetwork.value.sections.map(e=>e.id));let route=null,paths=[],turnbacks=[]
  if(drawMode.value==='draw'){if(drawStations.value.length<2||drawBends.value.length)throw Error('선로를 역 또는 웨이포인트까지 이어 주세요.');route={id:crypto.randomUUID(),name:drawRouteName.value.trim()||nextDrawingName('공용구간',railRoutes.value.map(r=>r.name)),trackCount:drawTrackCount.value,stations:drawStations.value.map(n=>n.name)};paths=drawPaths.value.filter(p=>p.bends.length||!existingEdges.has(JSON.stringify([p.from,p.to].sort())))}
  if(drawMode.value==='shape'||drawMode.value==='erase'){if(!shapeEdge.value)throw Error('수정할 기존 선로를 선택하세요.');if(shapeEdge.value.kind==='turnback')turnbacks=[{name:shapeEdge.value.name,direction:shapeEdge.value.direction,index:shapeEdge.value.index,bends:shapeBends.value}];else paths=[{from:shapeEdge.value.a,to:shapeEdge.value.b,bends:shapeBends.value}]}
  await props.stageRailNetwork(applyRailWorldDrawing(railSource.value,{positions,route,paths,turnbacks,split:drawMode.value==='split'?splitDraft.value:null}));resetDrawing();drawNotice.value='격자 배선 저장 완료 · 자정 발행 대기';drawMode.value='select'
 }catch(e){drawError.value=e.message||'배선을 저장하지 못했습니다.'}}

function openWorldPanel(tab,target){
 if(!props.railPublisher||!desktopMode.value)return
 const same=worldPanel.value===tab&&(target===undefined||target===(tab==='section'?worldSectionTarget.value:worldNodeTarget.value))
 if(same)return
 if(!canLeaveWiringEditor())return
 if(target!==undefined){if(tab==='section')worldSectionTarget.value=target;else worldNodeTarget.value=target}
 worldPanel.value=tab;worldEditorKey.value++;persistWiringView()
}
function closeWorldPanel(){if(!canLeaveWiringEditor())return;worldPanel.value='';worldEditorKey.value++;persistWiringView()}
function editWorldNode(name,p){if(drawMode.value==='draw'){addDrawLocation(name,p);return}if(drawMode.value==='move'){moveTarget.value=name;return}if(drawMode.value==='shape'||drawMode.value==='erase'||drawMode.value==='split')return;const n=railNetwork.value.stations.find(s=>s.name===name);if(n)openWorldPanel(n.type==='junction'||worldPanel.value==='connections'&&['station','construction','closed','passing'].includes(n.type)?'connections':'node',name)}
function syncWorldNode(name){worldNodeTarget.value=name;persistWiringView()}
function syncWorldSection(id){worldSectionTarget.value=id;persistWiringView()}
function editWorldTurnback(item,p){if(drawMode.value==='erase'){if(shapeEdge.value?.id===item.id)replaceShapeBends(eraseRailBends(shapeBends.value,p,{clearLine:true}));else beginTurnbackShape(item,true,p);return}if(drawMode.value==='shape'){if(shapeEdge.value?.id===item.id){if(p)gridWorldPoint(p)}else beginTurnbackShape(item,false,p);return}if(drawMode.value==='draw'&&!drawStations.value.length){beginTurnbackShape(item,false,p);return}if(drawMode.value==='select')openWorldPanel('connections',item.name)}
function editWorldSection(id,p){const edge=railNetwork.value.sections.find(e=>e.id===id);if(!edge)return;if(drawMode.value==='split'){const name=drawNodeName.value.trim()||nextDrawingName('웨이포인트',railNetwork.value.stations.map(n=>n.name));if(!p||railNetwork.value.stations.some(n=>n.name===name)){drawError.value='새 분기점 이름을 입력하고 기존 선로를 클릭하세요.';return}splitDraft.value={sectionId:id,name,position:p};drawError.value='';return}if(drawMode.value==='erase'){if(shapeEdge.value?.id===id)replaceShapeBends(eraseRailBends(shapeBends.value,p,{clearLine:true}));else beginShape(edge,true,p);return}if(drawMode.value==='shape'){if(shapeEdge.value?.id===id){if(p)gridWorldPoint(p)}else beginShape(edge,false,p);return}if(drawMode.value==='draw'&&!drawStations.value.length){beginShape(edge,false,p);return}if(drawMode.value==='select')openWorldPanel('section',id)}
const visibleProjects=computed(()=>visibleProjectQueue(projectEntries,now.value))
const currentDialogue=computed(()=>resolveLunaDialogue(lunaDialogues,lunaNpcs,visibleProjects.value,now.value))
const minyoungPhotos=computed(()=>lunaPhotos.filter(photo=>photo.npcId==='park-min-young'&&photo.fictional===true&&Number.isFinite(Date.parse(photo.capturedAt))&&Date.parse(photo.capturedAt)<=now.value).sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt)))
const menus=[
 {id:'rail',label:'철도',icon:'M6 19l-2 2m14-2 2 2M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 9h16M8 15h.01M16 15h.01'},
 {id:'rail-world',label:'철도 월드판',title:'철도 월드판 격자',desktopOnly:true,pcOnly:true,icon:'M3 3h18v18H3ZM9 3v18M15 3v18M3 9h18M3 15h18'},
 {id:'rail-editor',label:'철도망',title:'철도망 설정',desktopOnly:true,icon:'M4 4h16v16H4ZM8 8h8m-8 4h8m-8 4h4'},
 {id:'rail-stations',label:'역',title:'역 및 철도 시설 설정',desktopOnly:true,icon:'M3 20h18M5 20V7l7-4 7 4v13M8 11h8M8 15h8'},
 {id:'rail-connections',label:'배선편집판',title:'배선편집판 · 철도 설정',desktopOnly:true,pcOnly:true,icon:'M5 3v18M19 3v5l-7 7v6M5 12l7-7V3'},
 {id:'rail-trains',label:'열차',title:'철도 열차 설정',desktopOnly:true,icon:'M6 3h12v14H6ZM6 12h12M8 15h.01M16 15h.01M9 17l-3 4m9-4 3 4'},
 {id:'rail-timetable',label:'열차운행',title:'열차운행 등록',desktopOnly:true,icon:'M4 4h16v16H4ZM4 9h16M10 9v11M14 4v5'},
 {id:'air',label:'항공',icon:'M12 2v20M12 7 3 13v3l9-3 9 3v-3l-9-6ZM12 18l-4 3m4-3 4 3'},
 {id:'ship',label:'선박',icon:'M4 13V8h16v5M8 8V4h8v4M3 17l-1-3 10-4 10 4-1 3M2 19c2 0 2 2 5 2s3-2 5-2 2 2 5 2 3-2 5-2'},
 {id:'luna',label:'루나 프로젝트',icon:'M6 5h3m6 0h3a2 2 0 0 1 2 2v13H4V7a2 2 0 0 1 2-2Zm3-2h6v4H9ZM8 11h8m-8 4h8'}
]
const MENU_KEY='playboard.menu.v1'
function savedMenu(){try{const id=sessionStorage.getItem(MENU_KEY);return menus.some(m=>m.id===id)?id:'rail'}catch{return 'rail'}}
const activeMenu=ref(savedMenu())
const desktopMedia=window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)')
const desktopMode=ref(desktopMedia.matches),mobileRailOpen=ref(false)
const updateDesktop=e=>{desktopMode.value=e.matches;mobileRailOpen.value=false}
const visibleMenus=computed(()=>menus.filter(menu=>!menu.desktopOnly||desktopMode.value))
const currentMenu=computed(()=>menus.some(menu=>menu.id===activeMenu.value&&(!menu.pcOnly||desktopMode.value))?activeMenu.value:'rail')
const activeLabel=computed(()=>{const menu=menus.find(m=>m.id===currentMenu.value);return menu?.title||menu?.label||'철도'})
function selectMenu(id){if(currentMenu.value==='rail-connections'&&id!=='rail-connections'){if(!canLeaveWiringEditor()||!canLeaveDrawing())return;resetDrawing();drawMode.value='select';}mobileRailOpen.value=!desktopMode.value&&id==='rail'?(currentMenu.value==='rail'?!mobileRailOpen.value:true):false;activeMenu.value=id;try{sessionStorage.setItem(MENU_KEY,id)}catch{}}

function exportSave(){return exportBoardSave(world.value,props.standardClock())}
function importSave(save){
 if(!save||typeof save!=='object'||Array.isArray(save))return
 world.value=exportBoardSave(save,props.standardClock());writeBoardSave(localStorage,world.value)
}
function isPristine(){return isPristineBoardSave(world.value)}
defineExpose({exportSave,importSave,isPristine})
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const clockDate=computed(()=>dateFormat.format(now.value).replaceAll('-','.'))
const clockTime=computed(()=>timeFormat.format(now.value))
let timer
function updateClock(){now.value=props.standardClock()}
function onVisible(){if(!document.hidden)updateClock()}
onMounted(()=>{
 desktopMedia.addEventListener('change',updateDesktop)
 updateClock();timer=setInterval(updateClock,1000);document.addEventListener('visibilitychange',onVisible);window.addEventListener('pageshow',onVisible);window.addEventListener('focus',onVisible)
})
onUnmounted(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);window.removeEventListener('pageshow',onVisible);window.removeEventListener('focus',onVisible);desktopMedia.removeEventListener('change',updateDesktop);releaseImagePreview?.()})
</script>
<template>
 <div class="board">
  <header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock" :class="{'clock-offline':clockMode!=='server'}"><div class="clock-meta"><span class="clock-label">{{clockMode==='server'?'표준시간':clockMode==='loading'?'시간 확인 중':'기기시간'}}</span><span class="clock-date">{{clockDate}}</span></div><strong class="clock-time">{{clockTime}}</strong></div></header>
  <slot name="account"/>
  <main data-pb-scroll>
   <section class="project-home" aria-label="프로젝트 보드">
    <nav class="content-menu" aria-label="콘텐츠 메뉴" @keydown.esc="mobileRailOpen=false">
     <button v-for="menu in visibleMenus" :key="menu.id" type="button" :class="{'sub-menu':menu.desktopOnly}" :aria-label="menu.title||menu.label" :aria-pressed="currentMenu===menu.id||(!desktopMode&&menu.id==='rail'&&currentMenu.startsWith('rail-'))" :aria-expanded="!desktopMode&&menu.id==='rail'?mobileRailOpen:undefined" @click="selectMenu(menu.id)">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="menu.icon"/></svg>
      <span>{{menu.label}}<span v-if="!desktopMode&&menu.id==='rail'" class="rail-drop-indicator" aria-hidden="true">{{mobileRailOpen?'▾':'▴'}}</span></span>
     </button>
     <div v-if="!desktopMode&&mobileRailOpen" class="rail-dropup" aria-label="철도 하위 메뉴"><button v-for="menu in menus.filter(m=>m.desktopOnly&&!m.pcOnly)" :key="menu.id" type="button" :aria-pressed="currentMenu===menu.id" @click="selectMenu(menu.id)"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="menu.icon"/></svg>{{menu.label}}</button></div>
    </nav>
    <div class="content-view" data-pb-scroll @click="mobileRailOpen=false">
    <div class="project-heading"><h1>{{activeLabel}}</h1></div>
    <template v-if="currentMenu==='luna'">
     <section v-if="currentDialogue" class="luna-dialogue" aria-label="게임 속 NPC 대화">
      <button type="button" class="npc-dialogue-profile" :aria-label="currentDialogue.npc.name+' 이미지 확대'" @click="openNpcImage(currentDialogue.npc)">
       <img :src="npcImage(currentDialogue.npc.image)" :alt="currentDialogue.npc.name+' NPC 상반신 프로필'" width="1086" height="1448" decoding="async" />
      </button>
      <div class="npc-dialogue-text">
       <strong>{{currentDialogue.npc.name}}</strong>
       <p>{{currentDialogue.text}}</p>
      </div>
     </section>
     <details class="luna-photo-album" aria-label="민영 사진첩">
      <summary><strong>민영 사진첩</strong><span>{{minyoungPhotos.length}}장</span></summary>
      <p v-if="!minyoungPhotos.length" class="album-empty">아직 등록된 사진이 없습니다.</p>
      <div v-else class="album-grid">
       <button v-for="photo in minyoungPhotos" :key="photo.id" type="button" class="album-photo" :class="{'album-photo-full':photo.kind==='profile'}" :aria-label="photo.title+' 이미지 확대'" @click="openNpcImage({name:photo.title,image:photo.image,scene:true})">
        <img :src="npcImage(photo.image)" :alt="photo.title+' 가상 장면'" loading="lazy" decoding="async" />
        <span>{{photo.title}}</span><small>{{dateFormat.format(Date.parse(photo.capturedAt)).replaceAll('-','.')}} {{timeFormat.format(Date.parse(photo.capturedAt))}}</small>
       </button>
      </div>
     </details>
     <div v-if="!visibleProjects.length" class="project-empty"><p>진행 예정인 프로젝트가 없습니다.</p></div>
     <div v-else class="luna-project-grid">
      <LunaProjectCard v-for="(project,index) in visibleProjects" :key="project.id" :project="project" :now="now" :number="index+1" />
     </div>
    </template>
    <template v-else-if="currentMenu==='rail-world'"><div class="rail-data-status"><strong>{{railStatus}}</strong><span>기존 철도망을 격자 위에서 관람</span></div><RailOperationBoard key="rail-world" grid-mode :routes="railRoutes" :network="railNetwork" :train-models="railTrains" :preview-settings="railPreviewSettings" :timetables="railTimetables" :standard-clock="standardClock" /></template>
    <template v-else-if="currentMenu==='rail-editor'">
      <section class="rail-data-status"><strong>{{railStatus}}</strong><span v-if="railNotice">{{railNotice}}</span><span v-if="!railPublisher">편집·자정 발행은 소유자 계정으로 로그인하면 가능합니다.</span><button v-if="canImportLegacy" :disabled="railBusy||syncBusy" @click="importLegacyRail">기존 기기 노선 발행 예약</button><span v-if="railImportError" role="alert">{{railImportError}}</span></section>
      <RailRouteEditor v-if="railPublisher" :routes="railRoutes" :busy="syncBusy||railBusy" :save-route="saveRoute" :remove-route="removeRoute" :network="railNetwork" :save-section="saveSection" />
    </template>
    <template v-else-if="currentMenu==='rail-stations'"><div class="rail-data-status"><strong>{{railStatus}}</strong><span v-if="!railPublisher">편집은 소유자 로그인 후 가능</span></div><RailNodeEditor v-if="railPublisher" :nodes="railNetwork.stations" :network="railNetwork" :models="railTrains" :busy="syncBusy||railBusy" :save-node="saveNode" /><p v-if="railPublisher&&!railNetwork.stations.length" class="project-empty">철도망에서 공용구간을 먼저 등록하세요.</p></template>
    
    <template v-else-if="currentMenu==='rail-connections'">

      <div class="rail-data-status"><strong>{{railStatus}}</strong><span v-if="!railPublisher">편집은 소유자 로그인 후 가능</span><span v-else>역·웨이포인트 또는 선로를 누르면 설정창이 열립니다.</span></div>
      <div v-if="railPublisher&&desktopMode" class="direct-drawing-toolbar" aria-label="격자 직접 그리기"><form class="cad-command-bar" @submit.prevent="executeCadCommand"><label for="rail-cad-command">명령:</label><input id="rail-cad-command" v-model="cadCommand" autocomplete="off" spellcheck="false" placeholder="L, PL, M, E, BR, U, END, SAVE" :disabled="railBusy||syncBusy" @keydown.esc.stop.prevent="cadCommand='';setDrawMode('select')"/><button type="submit" :disabled="railBusy||syncBusy">실행</button><span role="status">{{cadMessage}}</span></form><details class="drawing-options"><summary>사용 가능한 명령어</summary><span>L / PL 선로 그리기 · M 역 이동 · E 굴곡점 지우기 · BR 분기점 삽입 · S 선택 · U 실행 취소 · END 선 종료 · SAVE 저장 · ESC 선택 모드</span></details><div class="wiring-toolbar"><button v-for="m in [{id:'draw',label:'선로 그리기'},{id:'select',label:'설정 선택'},{id:'move',label:'역 이동'},{id:'erase',label:'지우개'},{id:'split',label:'분기점 삽입'}]" :key="m.id" :class="{active:drawMode===m.id||m.id==='draw'&&drawMode==='shape'}" :aria-pressed="drawMode===m.id||m.id==='draw'&&drawMode==='shape'" :disabled="railBusy||syncBusy" @click="setDrawMode(m.id)">{{m.label}}</button><span>휠 확대·축소 · 우클릭 드래그 이동</span></div><template v-if="drawMode==='draw'"><div class="wiring-toolbar"><button :class="{active:placeNextNode}" @click="placeNextNode=!placeNextNode">{{placeNextNode?"새 역 배치 대기":"역 추가"}}</button><button :disabled="!drawBends.length" @click="finishDrawLine()">선로 끝내기</button><span>{{drawStations.length?"클릭: 굴곡점 · 더블클릭: 끝점":"빈 격자에서 새 선로 · 기존 선로 클릭으로 다시 그리기"}}</span></div><details class="drawing-options"><summary>이름·선로 수 설정 (선택)</summary><div class="drawing-fields"><label>공용구간 이름<input v-model="drawRouteName" placeholder="비우면 자동 이름"/></label><label>신규 본선<select v-model.number="drawTrackCount"><option v-for="n in 4" :key="n" :value="n">{{n}}선</option></select></label><label>새 위치 이름<input v-model="drawNodeName" placeholder="비우면 자동 역 이름"/></label><label>위치 유형<select v-model="drawNodeType"><option value="station">역</option><option value="junction">웨이포인트</option><option value="construction">건설중역</option><option value="passing">대피신호장</option><option value="depot">차고지</option></select></label></div></details><p>첫 클릭으로 시작하고, 마우스로 방향을 잡아 다음 클릭을 하세요. 더블클릭으로 역을 놓거나 기존 역을 클릭해 연결합니다.</p><p v-if="drawStations.length">{{drawStations.map(n=>n.name).join(' → ')}}</p></template><p v-else-if="drawMode==='move'">{{moveTarget?moveTarget+' 선택됨 · 새 격자 위치 클릭':'이동할 역 또는 웨이포인트를 클릭하세요.'}}</p><div v-else-if="drawMode==='split'" class="drawing-fields"><label>새 분기점 이름<input v-model="drawNodeName" placeholder="선택 입력 · 비우면 자동 이름"/></label><p>{{splitDraft?splitDraft.name+' 위치 선택됨 · 저장하면 웨이포인트가 삽입됩니다.':'분기점을 삽입할 선로를 클릭하세요.'}}</p></div><div v-else-if="drawMode==='shape'||drawMode==='erase'" class="wiring-toolbar"><span v-if="shapeEdge">{{shapeEdge.a}}{{shapeEdge.kind==='turnback'?'':' ↔ '+shapeEdge.b}} · {{drawMode==='erase'?'굴곡점 클릭으로 삭제':'격자 클릭으로 새 굴곡 추가'}}</span><span v-else>지우거나 다시 그릴 기존 선로를 클릭하세요.</span><button v-if="shapeEdge" @click="replaceShapeBends([])">굴곡 전체 지우기</button><button v-if="shapeEdge" @click="startNewDrawing">새 선로</button></div><p v-if="drawMode==='erase'">지우개는 배선 모양만 수정합니다. 기존 역 연결과 열차 운행은 그대로 유지됩니다.</p><div v-if="drawMode!=='select'" class="wiring-toolbar"><button :disabled="!drawDirty||railBusy||syncBusy" @click="undoDrawing">한 단계 취소</button><button :disabled="!drawDirty||railBusy||syncBusy" @click="resetDrawing">전체 취소</button><button class="active" :disabled="!drawDirty||railBusy||syncBusy" @click="saveDrawing">배선 저장</button></div><p v-if="drawNotice" role="status">{{drawNotice}}</p><p v-if="drawError" class="draw-error" role="alert">{{drawError}}</p></div>
      <div v-if="railPublisher&&desktopMode&&drawMode==='select'" class="wiring-toolbar" aria-label="배선편집판 메뉴">
       <button v-for="panel in wiringPanels" :key="panel.id" :class="{active:worldPanel===panel.id}" :aria-pressed="worldPanel===panel.id" :disabled="railBusy||syncBusy" @click="openWorldPanel(panel.id)">{{panel.label}}</button>
      </div>
      <div class="wiring-workspace" :class="{'has-panel':railPublisher&&desktopMode&&worldPanel}">
       <div class="wiring-map"><RailOperationBoard key="rail-wiring" ref="worldBoardRef" grid-mode :editable="railPublisher&&desktopMode" :drawing="drawingState" :draw-positions="movePositions" :edit-node-name="worldNodeTarget" :edit-section-id="worldSectionTarget" :routes="railRoutes" :network="railNetwork" :train-models="railTrains" :preview-settings="railPreviewSettings" :timetables="railTimetables" :standard-clock="standardClock" @edit-node="editWorldNode" @edit-section="editWorldSection" @edit-turnback="editWorldTurnback" @grid-point="gridWorldPoint" @draw-finish="finishDrawLine" @erase-point="eraseShapePoint" /></div>
       <aside v-if="railPublisher&&desktopMode&&worldPanel" class="wiring-panel" aria-label="배선편집 설정창">
        <div class="wiring-panel-head"><strong>{{wiringPanels.find(p=>p.id===worldPanel)?.label}}</strong><button :disabled="railBusy||syncBusy" @click="closeWorldPanel">닫기</button></div>
        <RailRouteEditor v-if="worldPanel==='routes'" :key="worldEditorKey" ref="worldEditorRef" route-only :routes="railRoutes" :busy="syncBusy||railBusy" :save-route="saveRoute" :remove-route="removeRoute" :network="railNetwork" :save-section="saveSection" />
        <RailSectionEditor v-else-if="worldPanel==='section'" :key="worldEditorKey" ref="worldEditorRef"  :initial-section-id="worldSectionTarget" @select-section="syncWorldSection" :network="railNetwork" :busy="syncBusy||railBusy" :save-section="saveSection" />
        <RailNodeEditor v-else-if="worldPanel==='node'" :key="worldEditorKey" ref="worldEditorRef"  :initial-name="worldNodeTarget" @select-position="syncWorldNode" :nodes="railNetwork.stations" :network="railNetwork" :models="railTrains" :busy="syncBusy||railBusy" :save-node="saveNode" />
        <RailConnectionEditor v-else-if="worldPanel==='connections'" :key="worldEditorKey" ref="worldEditorRef"  :initial-name="worldNodeTarget" @select-position="syncWorldNode" :network="railNetwork" :busy="syncBusy||railBusy" :save-node="saveNode" />
        <RailTrainEditor v-else-if="worldPanel==='trains'" :key="worldEditorKey" ref="worldEditorRef" :models="railTrains" :settings="railPreviewSettings" :has-timetables="railTimetables.length>0" :can-edit="railPublisher" :busy="syncBusy||railBusy" :save-train="saveRailTrain" :remove-train="deleteRailTrain" :save-settings="saveRailPreviewSettings" />
        <RailTimetableEditor v-else-if="worldPanel==='operations'" :key="worldEditorKey" ref="worldEditorRef" :routes="railRoutes" :network="railNetwork" :models="railTrains" :timetables="railTimetables" :can-edit="railPublisher" :busy="syncBusy||railBusy" :save-timetable="saveRailTimetable" :remove-timetable="deleteRailTimetable" :rebalance-timetables="rebalanceRailTimetables" :save-group="saveRailOperationGroup" :standard-clock="standardClock" />
       </aside>
      </div>
    </template>
    <template v-else-if="currentMenu==='rail-trains'"><div class="rail-data-status"><strong>{{railStatus}}</strong><span v-if="!railPublisher">편집은 소유자 로그인 후 가능</span></div><RailTrainEditor :models="railTrains" :settings="railPreviewSettings" :has-timetables="railTimetables.length>0" :can-edit="railPublisher" :busy="syncBusy||railBusy" :save-train="saveRailTrain" :remove-train="deleteRailTrain" :save-settings="saveRailPreviewSettings" /></template>
    <template v-else-if="currentMenu==='rail-timetable'"><div class="rail-data-status"><strong>{{railStatus}}</strong><span v-if="!railPublisher">편집은 소유자 로그인 후 가능</span></div><RailTimetableEditor :routes="railRoutes" :network="railNetwork" :models="railTrains" :timetables="railTimetables" :can-edit="railPublisher" :busy="syncBusy||railBusy" :save-timetable="saveRailTimetable" :remove-timetable="deleteRailTimetable" :rebalance-timetables="rebalanceRailTimetables" :save-group="saveRailOperationGroup" :standard-clock="standardClock" /></template>
    <template v-else-if="currentMenu==='rail'"><div class="rail-data-status"><strong>{{railStatus}}</strong></div><RailOperationBoard key="rail-normal" :routes="railRoutes" :network="railNetwork" :train-models="railTrains" :preview-settings="railPreviewSettings" :timetables="railTimetables" :standard-clock="standardClock" /></template>
    <div v-else class="project-empty"><p>준비 중</p></div>
    </div>
   </section>
  </main>
  <dialog ref="imageDialog" class="npc-lightbox" aria-labelledby="npc-preview-title" @click.self="closeNpcImage" @close="onNpcImageClosed">
   <div v-if="selectedNpc" class="npc-lightbox-inner">
    <div class="npc-lightbox-bar"><div><strong id="npc-preview-title">{{selectedNpc.name}}</strong></div><button type="button" aria-label="이미지 닫기" @click="closeNpcImage" autofocus>✕</button></div>
    <img :src="npcImage(selectedNpc.image)" :alt="selectedNpc.name+(selectedNpc.scene?' 확대 이미지':' 전신 확대 이미지')" />
   </div>
  </dialog>
 </div>
</template>
<style scoped>
.board{position:fixed;inset:0;background:#101722;color:#e8edf5;display:flex;flex-direction:column;font:14px/1.45 system-ui,sans-serif}
.board header,.board main{border:0!important;box-shadow:none!important;border-radius:0!important;width:100%;box-sizing:border-box}
.board header.game-head{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;background:#202c3d!important;border-bottom:1px solid #39485c!important}
.game-brand{display:flex;align-items:center;gap:8px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:15px;letter-spacing:.1em;color:#f2e3c2}
.game-clock{font-variant-numeric:tabular-nums}
.board main{flex:1;min-height:0;overflow:auto;scrollbar-width:none;background:transparent!important;position:relative!important;inset:auto!important}
.board header.game-head{padding:calc(7px + env(safe-area-inset-top)) 12px 7px;gap:8px}
.board .game-clock{display:flex;align-items:center;justify-content:flex-end;gap:10px;line-height:1.15;text-align:right;flex:none;padding:3px 0}
.clock-meta{display:grid;gap:4px;justify-items:end;white-space:nowrap}
.clock-label{font-size:10px;font-weight:650;letter-spacing:.045em;color:#d8b97e}
.clock-date{font-size:12px;font-weight:600;color:#b9c7d8}
.clock-time{font-size:24px;line-height:1;font-weight:750;letter-spacing:.015em;color:#f4f7fc;white-space:nowrap}
.clock-offline .clock-label{color:#aab8ca}
@media(max-width:400px){.board .game-brand{gap:4px}.board .game-brand strong{font-size:12px;letter-spacing:0}.board .game-logo{width:22px;height:22px}.board .game-logo svg{width:21px;height:21px}.board header.game-head{padding-left:8px;padding-right:8px;gap:6px}.board .game-clock{gap:7px}.clock-date{font-size:11px}.clock-time{font-size:21px}}
@media(max-width:340px){.board .game-brand strong{font-size:11px}.board .game-clock{gap:5px}.clock-time{font-size:19px}}

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;width:100%!important;max-width:none!important;margin:0!important;height:auto!important;padding:0!important;gap:0;overflow:hidden!important}

.project-home{width:100%;max-width:760px;height:100%;min-height:0;margin:0 auto;display:grid;grid-template-rows:minmax(0,1fr) auto;grid-template-areas:'view' 'menu';gap:0;min-width:0}
.content-view{grid-area:view;display:grid;align-content:start;gap:14px;min-width:0;min-height:0;overflow:auto;padding:16px 14px;scrollbar-width:none}
.content-menu{position:relative;grid-area:menu;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;width:100%;padding:5px 8px calc(5px + env(safe-area-inset-bottom));background:#192332;border-top:1px solid #344154;z-index:2}
.content-menu button{appearance:none;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:5px;min-width:0;min-height:58px;padding:7px 2px;border:1px solid transparent;border-radius:8px;background:transparent;color:#aab8ca;font:600 12px/1.25 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
.content-menu button svg{width:23px;height:23px;flex:none}
.content-menu button[aria-pressed="true"]{background:#253347;color:#f2e3c2;border-color:#39485c;box-shadow:inset 0 2px #d8b97e}
.rail-drop-indicator{font-size:10px;margin-left:4px;color:#d8b97e}
.rail-dropup{position:absolute;left:8px;bottom:calc(100% + 7px);z-index:5;background:#202c3d;border:1px solid #536177;border-radius:8px;padding:5px;min-width:142px;box-shadow:0 8px 24px #0007}
.content-menu .rail-dropup button{width:100%;min-height:42px;display:flex;flex-direction:row;gap:8px;justify-content:flex-start;padding:8px 10px;color:#f2e3c2;font-size:13px}
.content-menu .rail-dropup button svg{width:18px;height:18px}
.content-menu button:focus-visible{outline:2px solid #d8b97e;outline-offset:2px}
@media(max-width:360px){.content-menu{gap:5px}.content-menu button{font-size:10px;min-height:56px;gap:5px}.content-menu button svg{width:21px;height:21px}}
.project-heading{display:flex;align-items:center;justify-content:space-between;padding:8px 0 10px;border-bottom:1px solid #344154}
.project-heading h1{font:650 18px/1.4 system-ui,sans-serif;margin:0;color:#e8edf5;animation:none}
.project-empty{padding:34px 0;text-align:center;color:#8fa0b6;font-size:13px}
.project-empty p{margin:0;font:inherit;color:inherit}
.luna-dialogue{display:flex;align-items:center;gap:16px;min-width:0;width:100%;max-width:780px;padding:12px;border:1px solid #344154;border-radius:10px;background:#172131}
.npc-dialogue-profile{display:block;position:relative;overflow:hidden;flex:0 0 144px;width:144px;aspect-ratio:4/5;min-height:0;padding:0;border:0;border-radius:8px;background:#c8c8c8;cursor:zoom-in}
.npc-dialogue-profile:active{transform:none}
.npc-dialogue-profile:focus-visible{outline:2px solid #d8b97e;outline-offset:2px}
.npc-dialogue-profile img{position:absolute;left:50%;top:0;transform:translateX(-50%);display:block;width:180%;max-width:none;height:auto}
.npc-dialogue-text{align-self:center;min-width:0;display:grid;gap:10px;padding:4px 3px}
.npc-dialogue-text strong{font-size:15px;font-weight:650;color:#f2e3c2}
.npc-dialogue-text p{font:14px/1.6 system-ui,sans-serif;color:#e8edf5;margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
@media(max-width:600px){.luna-dialogue{gap:12px;padding:10px}.npc-dialogue-profile{flex-basis:108px;width:108px}.npc-dialogue-text{gap:6px}.npc-dialogue-text p{font-size:13px}}
.npc-lightbox{padding:0;border:1px solid #526177;border-radius:12px;background:#172131;color:#e8edf5;max-width:96vw;max-height:94dvh;width:max-content;overflow:auto;box-shadow:0 16px 60px #0009}
.npc-lightbox::backdrop{background:rgba(6,10,18,.82)}
.npc-lightbox-inner{display:grid;justify-items:center}
.npc-lightbox-bar{display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;padding:8px 12px;background:#202c3d}
.npc-lightbox-bar>div{display:grid;gap:2px}
.npc-lightbox-bar strong{font-size:15px;color:#e8edf5}
.npc-lightbox-bar span{font-size:11px;color:#aab8ca}
.npc-lightbox-bar button{min-width:40px;min-height:40px;padding:8px;border:1px solid #536177;border-radius:6px;background:#293345;color:#e8edf5;font:600 17px/1 system-ui}
.npc-lightbox img{display:block;width:auto;height:auto;max-width:94vw;max-height:calc(90dvh - 68px);object-fit:contain}
.project-entry{padding:14px 0;border-bottom:1px solid #344154;display:grid;gap:5px}
.project-entry h2{margin:0;font-size:16px;font-weight:650;color:#e8edf5}
.project-entry p{margin:0;font-size:13px;color:#aab8ca;white-space:pre-wrap}

/* Touch/small screens keep a bottom navigation bar. Desktop keeps the sidebar. */
@media(min-width:768px) and (hover:hover) and (pointer:fine){
 .board main{padding:0!important;overflow:hidden!important;gap:0}
 .project-home{width:100%;max-width:none;min-height:0;height:100%;margin:0;grid-template-columns:230px minmax(0,1fr);grid-template-rows:minmax(0,1fr);grid-template-areas:'menu view';gap:0}
 .content-menu{display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;gap:6px;padding:22px 14px;background:#172131;border-top:0;border-right:1px solid #344154;overflow:auto}
 .content-menu button{flex-direction:row;justify-content:flex-start;gap:12px;min-height:48px;padding:11px 14px;font-size:14px;text-align:left;border-color:transparent;background:transparent}
 .content-menu button svg{width:22px;height:22px}
 .content-menu button.sub-menu{margin-left:15px;width:calc(100% - 15px);min-height:42px;font-size:13px;padding-left:12px;border-left:1px solid #344154;border-radius:0 7px 7px 0}
 .content-menu button.sub-menu svg{width:18px;height:18px}
 .content-menu button:hover{background:#202d3f;color:#e8edf5}
 .content-menu button[aria-pressed="true"]{background:#29384c;color:#f2e3c2;border-color:#39485c;box-shadow:inset 3px 0 #d8b97e}
 .content-view{height:100%;overflow:auto;padding:22px 30px 30px;gap:16px;scrollbar-width:none}
 .project-heading{padding:5px 0 15px}
 .project-heading h1{font-size:22px}
 .luna-dialogue{max-width:none;box-sizing:border-box}
 .project-empty{padding:44px 0}
}
.luna-project-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;min-width:0;align-items:start}
.luna-project-grid > *{min-width:0;box-sizing:border-box}
@media(min-width:1024px) and (hover:hover) and (pointer:fine){.luna-project-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:stretch}}
.luna-photo-album{width:100%;min-width:0;box-sizing:border-box;padding:8px;border:1px solid #344154;border-radius:10px;background:#172131}
.luna-photo-album summary{display:flex;align-items:center;gap:10px;cursor:pointer;list-style:none;min-height:28px}
.luna-photo-album summary::-webkit-details-marker{display:none}
.luna-photo-album summary strong{font-size:14px;color:#e8edf5}
.luna-photo-album summary span{margin-left:auto;color:#aab8ca;font-size:12px}
.luna-photo-album summary::after{content:'▾';color:#d8b97e}
.luna-photo-album[open] summary::after{content:'▴'}
.album-empty{margin:12px 0 3px;font-size:12px;color:#aab8ca}
.album-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:7px;align-items:start}
.album-photo{display:grid;align-content:start;gap:3px;text-align:left;padding:3px;min-width:0;background:#202c3d;border:1px solid #344154;border-radius:8px;color:#e8edf5;cursor:zoom-in}
.album-photo img{width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;display:block;border-radius:5px}
.album-photo-full img{aspect-ratio:3/4;object-fit:contain;background:transparent}
.album-photo span{font-size:12px;font-weight:650;overflow-wrap:anywhere}.album-photo small{font-size:10px;color:#aab8ca}
@media(min-width:1024px) and (hover:hover) and (pointer:fine){.album-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.content-view,.content-menu,.npc-lightbox{scrollbar-width:none;-ms-overflow-style:none}
.content-view::-webkit-scrollbar,.content-menu::-webkit-scrollbar,.npc-lightbox::-webkit-scrollbar{display:none}
.rail-data-status{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:#aab8ca;font:12px/1.4 system-ui}.rail-data-status strong{color:#d8b97e;font:600 12px system-ui}.rail-data-status button{width:auto;min-width:0;min-height:30px;white-space:nowrap;padding:5px 9px;border:1px solid #d8b97e;border-radius:6px;background:#253347;color:#f2e3c2;font:600 12px system-ui}
.wiring-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.wiring-toolbar button,.wiring-panel-head button{width:auto;min-height:34px;padding:6px 11px;border:1px solid #45546a;border-radius:6px;color:#e8edf5;background:#253347;font:600 12px system-ui;white-space:nowrap}.wiring-toolbar button.active{background:#d8b97e;color:#172131}.wiring-workspace{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;min-width:0;gap:12px}.wiring-workspace.has-panel{grid-template-columns:minmax(0,1fr) minmax(380px,520px)}.wiring-map{min-width:0}.wiring-panel{display:grid;gap:10px;min-width:0;min-height:0;max-height:78dvh;overflow:auto;scrollbar-width:thin;padding:8px;border:1px solid #344154;border-radius:8px;background:#101722}.wiring-panel-head{display:flex;justify-content:space-between;align-items:center;color:#f2e3c2;position:sticky;top:0;z-index:3;background:#101722;padding:4px 0}.wiring-panel :deep(.route-editor),.wiring-panel :deep(.operation-editor),.wiring-panel :deep(.train-editor){grid-template-columns:minmax(0,1fr)}.wiring-panel :deep(.wiring-scroll){max-width:100%}@media(max-width:1100px){.wiring-workspace.has-panel{grid-template-columns:minmax(0,1fr)}.wiring-panel{max-height:none}}
.direct-drawing-toolbar{display:grid;gap:8px;padding:10px;background:#172131;border:1px solid #344154;border-radius:8px}.direct-drawing-toolbar p,.direct-drawing-toolbar span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.direct-drawing-toolbar .draw-error{color:#eda6a6}.drawing-options{color:#b9c7d8;font:12px system-ui}.drawing-options summary{cursor:pointer;padding:4px 0}.drawing-fields{display:flex;gap:8px;flex-wrap:wrap}.drawing-fields label{display:grid;gap:3px;flex:1 1 120px;font:12px system-ui;color:#b9c7d8;min-width:0}.drawing-fields input,.drawing-fields select{width:100%;min-width:0;box-sizing:border-box;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;padding:7px}.direct-drawing-toolbar .wiring-toolbar button:disabled{opacity:.45}
.cad-command-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.cad-command-bar input{flex:1;min-width:120px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:5px;padding:8px;font:13px monospace}.cad-command-bar span{flex-basis:100%}
</style>
