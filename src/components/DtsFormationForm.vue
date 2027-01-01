<script setup>
import {computed,ref,watch} from 'vue'
import DtsSprite from './DtsSprite.vue'
import RailRandomTraffic from './RailRandomTraffic.vue'
import {DEFAULT_RUN_SPEED_KMH,validRunSpeed,mergeFleetRecords} from '../lib/rail-run-preview.mjs'
import catalog from '../data/dts-graphics.json'
import published from '../data/rail-formations.json'
import {createDtsResolver} from '../lib/dts-resolver.mjs'
import {sourcePalette,normalizeColorRules} from '../lib/dts-color-palette.mjs'
import {TRAIN_TYPES,STOCK_TYPES,isRollingStockType,trainTypeLabel,liveryKey,liveryRows,sameLiveryFolder,matchLiveryFrames,liveryFits,resolveLiverySides} from '../lib/rail-livery.mjs'
import {parseSideSpriteSets,relatedGraphicScripts} from '../lib/dts-side-sprites.mjs'
import {dtsRawUrl} from '../lib/dts-resolver.mjs'
import {formationDraftKey,formationsForMode} from '../lib/dts-file-formations.mjs'
import {validSpriteCrop,bidirectionalFormationExport,spriteRole,reorderFormation} from '../lib/dts-formation.mjs'
const props=defineProps({repository:String,revision:String,sourcePath:String,mode:{type:String,default:'fixed'},active:{type:Boolean,default:true},signedIn:Boolean,cloudSave:Function,cloudList:Function})

const draftRevision=ref(props.revision)
const resolver=createDtsResolver(catalog)
const speedKmh=ref(DEFAULT_RUN_SPEED_KMH),couplingEnabled=ref(false)
const name=ref(''),formations=ref({7:[],3:[]}),notice=ref('')
const trainType=ref(''),baseLiveryName=ref(''),liveries=ref([]),liveryPath=ref(''),liveryName=ref(''),liveryBusy=ref(false),liveryNotice=ref(''),previewLivery=ref(null)
const customName=ref(''),fromColor=ref('#808080'),toColor=ref('#3366cc'),paintRules=ref([]),paletteColors=ref([])
const baseRows=computed(()=>[...formations.value[7],...formations.value[3]])
const liveryCandidates=computed(()=>catalog.entries.filter(e=>sameLiveryFolder(props.sourcePath,e.path)&&!/(?:logo|2cc|mask)/i.test(e.path.split('/').at(-1))&&!liveries.value.some(l=>l.sourcePath===e.path)))
const displayFile=path=>path.split('/').at(-1).replace(/\.png$/i,'')
const validLiveries=computed(()=>liveries.value.every(l=>liveryFits(baseRows.value,l)))
const previewForward=computed(()=>previewLivery.value?.forward??formations.value[7]),previewReverse=computed(()=>previewLivery.value?.reverse??formations.value[3])
const previewFleet=computed(()=>[{id:'draft',name:name.value.trim()||'편성 미리보기',speedKmh:speedKmh.value,trainType:trainType.value,couplingEnabled:couplingEnabled.value,forward:previewForward.value,reverse:previewReverse.value}])
const activeDirection=ref(7)
const tracks=[{id:7,label:'← 순방향 편성 영역'},{id:3,label:'역방향 편성 영역 →'}]
const selectTrack=direction=>{activeDirection.value=direction}
const countDirection=direction=>formations.value[direction].reduce((sum,row)=>sum+row.count,0)
const canExport=computed(()=>!!name.value.trim()&&validRunSpeed(speedKmh.value)&&formations.value[7].length>0&&formations.value[3].length>0&&validLiveries.value)
let uid=0
const movingId=ref(null),dropAt=ref(null),formRoot=ref(null)
const cloudBusy=ref(false),cloudNotice=ref(''),cloudRows=ref([]),cloudOpen=ref(false)
const fileRows=computed(()=>formationsForMode(cloudRows.value,props.mode,props.sourcePath))
const stockRows=computed(()=>mergeFleetRecords(published,cloudRows.value).filter(row=>isRollingStockType(row.formation.trainType)).map(row=>({formationId:row.id,formation:row.formation})))
const stockOpen=ref(false)
const drafts=new Map(),touched=ref(false)
let fileSequence=0,cloudFetched=false,listPromise=null
const hasDraft=()=>touched.value||!!name.value.trim()||!!formations.value[7].length||!!formations.value[3].length
let rowPointer=null
const json=computed(()=>JSON.stringify(bidirectionalFormationExport(name.value,props.repository,draftRevision.value,formations.value,speedKmh.value,couplingEnabled.value&&!isRollingStockType(trainType.value),{formationMode:props.mode,trainType:trainType.value,baseLiveryName:baseLiveryName.value,liveries:liveries.value.map(l=>l.kind==='custom'?{...l,revision:draftRevision.value}:({...l,frames:Object.fromEntries(baseRows.value.filter(r=>Object.hasOwn(l.frames,r.spriteSet)).map(r=>[r.spriteSet,l.frames[r.spriteSet]]))}))}),null,2))

function readBasePalette(){
 const buffers=[]
 for(const canvas of formRoot.value?.querySelectorAll('.formation-track canvas')??[]){try{const ctx=canvas.getContext('2d');if(ctx&&canvas.width&&canvas.height)buffers.push(ctx.getImageData(0,0,canvas.width,canvas.height).data)}catch{}}
 paletteColors.value=sourcePalette(buffers)
 if(paletteColors.value.length){fromColor.value=paletteColors.value[0];liveryNotice.value='원본 색상을 선택하세요.'}
 else liveryNotice.value='순방향·역방향 편성 그래픽을 먼저 추가하세요.'
}
function previewPaint(){
 if(!paintRules.value.length){previewLivery.value=null;return}
 const livery={kind:'custom',colors:paintRules.value,name:customName.value.trim()||'직접 도색'}
 if(!formations.value[7].length||!formations.value[3].length)return
 previewLivery.value={name:livery.name,key:'draft-paint',forward:liveryRows(formations.value[7],livery),reverse:liveryRows(formations.value[3],livery)}
}
function addPaintRule(){
 const from=fromColor.value.toLowerCase(),to=toColor.value.toLowerCase()
 const next=normalizeColorRules([...paintRules.value.filter(r=>r.from!==from),{from,to}])
 if(!next){liveryNotice.value='원본색과 변경색을 다르게 선택하세요. 최대 32개 색상을 지정할 수 있습니다.';return}
 paintRules.value=next;liveryNotice.value='색상을 적용했습니다.';previewPaint()
}
function addCustomLivery(){
 const colors=normalizeColorRules(paintRules.value)
 if(!colors||!formations.value[7].length||!formations.value[3].length||liveries.value.length>=12)return
 const livery={kind:'custom',id:'custom-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)),name:customName.value.trim()||'도색 '+(liveries.value.length+2),revision:draftRevision.value,colors}
 liveries.value.push(livery);previewLivery.value={name:livery.name,key:liveryKey(livery),forward:liveryRows(formations.value[7],livery),reverse:liveryRows(formations.value[3],livery)}
 customName.value='';paintRules.value=[];touched.value=true;liveryNotice.value='직접 도색을 등록했습니다.'
}
const liveryScriptCache=new Map()
async function readLiveryScript(path){
 if(!liveryScriptCache.has(path))liveryScriptCache.set(path,fetch(dtsRawUrl(props.repository,props.revision,path)).then(r=>{if(!r.ok)throw Error('도색 정의를 불러오지 못했습니다.');return r.text()}).catch(error=>{liveryScriptCache.delete(path);throw error}))
 return liveryScriptCache.get(path)
}
async function addLivery(){
 if(liveryBusy.value||!liveryPath.value||!formations.value[7].length||!formations.value[3].length||liveries.value.length>=12)return
 const sequence=fileSequence,path=liveryPath.value,base=props.sourcePath,rows=baseRows.value.slice()
 liveryBusy.value=true;liveryNotice.value=''
 try{
  if(draftRevision.value!==props.revision)throw Error('최신 원본 편성으로 복원한 후 도색을 등록하세요.')
  let frames=null
  for(const script of relatedGraphicScripts(path,catalog.graphicScripts)){
   try{const sets=parseSideSpriteSets(await readLiveryScript(script),path,catalog.templateSource);frames=matchLiveryFrames(base,rows,path,sets);if(frames)break}catch{}
  }
  if(!frames)throw Error('차량 구성이 같지 않거나 원본 7번 정의가 없습니다. 별도 편성으로 설정하세요.')
  const livery={name:liveryName.value.trim()||displayFile(path),sourcePath:path,revision:props.revision,frames}
  const preview=await resolveLiverySides(formations.value[7],formations.value[3],livery,(r,rev)=>resolver.resolve(r,rev))
  if(sequence!==fileSequence||!liveryFits(baseRows.value,livery))return
  liveries.value.push(livery);previewLivery.value={...preview,key:liveryKey(livery)};touched.value=true;liveryPath.value='';liveryName.value='';liveryNotice.value='도색을 등록했습니다.'
 }catch(error){if(sequence===fileSequence)liveryNotice.value=error.message||'도색을 등록하지 못했습니다.'}
 finally{liveryBusy.value=false}
}
async function showLivery(livery){
 if(liveryBusy.value)return
 const sequence=fileSequence;liveryBusy.value=true;liveryNotice.value=''
 try{if(livery.kind==='custom'){previewLivery.value={name:livery.name,key:liveryKey(livery),forward:liveryRows(formations.value[7],livery),reverse:liveryRows(formations.value[3],livery)};return}const preview=await resolveLiverySides(formations.value[7],formations.value[3],livery,async(r,rev)=>{try{return await resolver.resolve(r,rev)}catch{return resolver.resolve(r,rev,{latest:false})}});if(sequence===fileSequence)previewLivery.value={...preview,key:liveryKey(livery)}}
 catch(error){if(sequence===fileSequence)liveryNotice.value=error.message||'도색 미리보기를 불러오지 못했습니다.'}
 finally{liveryBusy.value=false}
}
function removeLivery(key){liveries.value=liveries.value.filter(l=>liveryKey(l)!==key);if(previewLivery.value?.key===key)previewLivery.value=null;touched.value=true}
watch(()=>baseRows.value.map(r=>[r.id,r.count,r.spriteSet]),()=>{previewLivery.value=null;paletteColors.value=[]},{deep:true})
function insertVehicle(data,direction,index){
 if(!data?.sourcePath||data.sourcePath!==props.sourcePath||data.direction!==7||!validSpriteCrop(data.crop,data.sourceWidth,data.sourceHeight))return
 if(draftRevision.value!==props.revision){if(formations.value[7].length||formations.value[3].length){notice.value='이전 원본으로 복원한 편성입니다. 새 그래픽을 추가하려면 기존 차량을 모두 제거하세요.';return}draftRevision.value=props.revision}
 const row={...data,id:++uid,crop:{...data.crop},directions:Object.fromEntries(Object.entries(data.directions||{}).map(([n,frame])=>[n,{...frame}]))}
 formations.value[direction].splice(index,0,row);touched.value=true;selectTrack(direction)
 notice.value='편성에 차량을 추가했습니다.'
}
function vehicleRole(data){return data.sourcePath.startsWith('src/wagon/')?'wagon':spriteRole(data.spriteSet)}
function addFromPalette(data){const direction=activeDirection.value;insertVehicle({...data,role:vehicleRole(data),count:1},direction,formations.value[direction].length)}
function hitDrop(x,y){
 const root=formRoot.value,target=document.elementFromPoint(x,y),slot=target?.closest('[data-dts-drop-index]')
 if(!root||!slot||!root.contains(slot))return null
 const index=Number(slot.dataset.dtsDropIndex),direction=Number(slot.dataset.dtsDirection)
 return (direction===7||direction===3)&&Number.isInteger(index)&&index>=0&&index<=formations.value[direction].length?{direction,index}:null
}
function isDrop(direction,index){return dropAt.value?.direction===direction&&dropAt.value?.index===index}
function previewDrop(x,y){dropAt.value=hitDrop(x,y)}
function clearDrop(){dropAt.value=null}
function dropFromPalette(data,x,y){
 const target=hitDrop(x,y)
 if(target)insertVehicle({...data,role:vehicleRole(data),count:1},target.direction,target.index)
 clearDrop()
}
defineExpose({previewDrop,clearDrop,dropFromPalette,addFromPalette})
function startRowDrag(event,row,direction){
 if(event.button!==0||event.target.closest('button,input,select,textarea'))return
 selectTrack(direction);rowPointer={id:row.id,direction,pointerId:event.pointerId,x:event.clientX,y:event.clientY}
 event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId)
}
function moveRowDrag(event){
 if(!rowPointer||rowPointer.pointerId!==event.pointerId)return
 if(movingId.value===null&&Math.hypot(event.clientX-rowPointer.x,event.clientY-rowPointer.y)<5)return
 movingId.value=rowPointer.id;previewDrop(event.clientX,event.clientY)
}
function endRowDrag(event){
 if(!rowPointer||rowPointer.pointerId!==event.pointerId)return
 if(movingId.value!==null||Math.hypot(event.clientX-rowPointer.x,event.clientY-rowPointer.y)>=5){
  const target=hitDrop(event.clientX,event.clientY),direction=rowPointer.direction,rows=formations.value[direction],from=rows.findIndex(r=>r.id===rowPointer.id)
  if(target?.direction===direction&&from>=0){formations.value[direction]=reorderFormation(rows,from,target.index);touched.value=true;notice.value='편성 순서를 변경했습니다.'}
 }
 cancelRowDrag()
}
function cancelRowDrag(){rowPointer=null;movingId.value=null;clearDrop()}
function move(direction,index,delta){const rows=formations.value[direction],target=index+delta;if(target<0||target>=rows.length)return;[rows[index],rows[target]]=[rows[target],rows[index]];touched.value=true}
function remove(direction,index){formations.value[direction].splice(index,1);touched.value=true;selectTrack(direction)}
const dateLabel=value=>new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
async function saveCloud(){
 if(!canExport.value||!props.signedIn||!props.cloudSave||cloudBusy.value)return
 const sequence=fileSequence,payload=JSON.parse(json.value)
 cloudBusy.value=true;cloudNotice.value=''
 try{
  const receipt=await props.cloudSave(payload)
  if(sequence===fileSequence)cloudNotice.value=receipt.publishedAt?'동일한 편성이 이미 발행되어 있습니다.':'클라우드 임시 저장 완료 · 다음 한국시간 자정 발행 예정'
  try{await refreshCloudRows(true)}catch{cloudFetched=false}
 }catch(error){if(sequence===fileSequence)cloudNotice.value=error.message||'저장을 확인하지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function refreshCloudRows(force=false){
 if(!props.signedIn||!props.cloudList)return
 if(listPromise)return listPromise
 if(cloudFetched&&!force)return
 listPromise=(async()=>{const data=await props.cloudList(force);if(props.signedIn){cloudRows.value=Array.isArray(data.formations)?data.formations:[];cloudFetched=true}})()
 try{await listPromise}finally{listPromise=null}
}
async function autoRestore(sequence){
 if(!props.sourcePath||!props.signedIn||!props.cloudList||hasDraft())return
 try{await refreshCloudRows();if(sequence===fileSequence&&!hasDraft()&&fileRows.value[0])await restoreCloud(fileRows.value[0],true,sequence)}catch{if(sequence===fileSequence)cloudNotice.value='저장 편성 목록을 불러오지 못했습니다.'}
}
async function toggleStock(){
 if(!props.signedIn||!props.cloudList||cloudBusy.value)return
 if(stockOpen.value){stockOpen.value=false;return}
 const sequence=fileSequence;cloudBusy.value=true;cloudNotice.value=''
 try{await refreshCloudRows(true);if(sequence===fileSequence)stockOpen.value=true}catch(error){if(sequence===fileSequence)cloudNotice.value=error.message||'등록 차량을 불러오지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function addRegisteredStock(record,direction){
 if(props.mode!=='free'||cloudBusy.value)return
 const stored=record?.formation,side=direction===7?'forward':'reverse',sequence=fileSequence
 if(!isRollingStockType(stored?.trainType)||stored?.source?.repository!==props.repository)return
 const rows=stored.formations?.[side]?.vehicles
 if(!rows?.length)return
 if(countDirection(direction)+rows.reduce((n,row)=>n+row.count,0)>100){notice.value='한 방향에 최대 100량까지 편성할 수 있습니다.';return}
 if(draftRevision.value!==props.revision&&baseRows.value.length){notice.value='이전 원본 편성입니다. 새 차량을 추가하려면 기존 차량을 모두 제거하세요.';return}
 cloudBusy.value=true;cloudNotice.value=''
 try{
  const resolved=await Promise.all(rows.map(async row=>({...await resolver.resolve(row,stored.source.revision),id:++uid})))
  if(sequence!==fileSequence)return
  draftRevision.value=props.revision;formations.value[direction].push(...resolved);selectTrack(direction);touched.value=true
  notice.value=stored.name+' 차량을 '+(direction===7?'순방향':'역방향')+' 편성에 추가했습니다.'
 }catch(error){if(sequence===fileSequence)cloudNotice.value=error.message||'등록 차량을 추가하지 못했습니다.'}
 finally{cloudBusy.value=false}
}
function newFreeFormation(){
 if(props.mode!=='free'||(hasDraft()&&!confirm('새 자유편성을 시작할까요? 현재 초안만 비워지며 저장 자료는 유지됩니다.')))return
 fileSequence++;cancelRowDrag();drafts.delete('free:');name.value='';formations.value={7:[],3:[]};draftRevision.value=props.revision;speedKmh.value=DEFAULT_RUN_SPEED_KMH;couplingEnabled.value=false;trainType.value='';baseLiveryName.value='';liveries.value=[];previewLivery.value=null;activeDirection.value=7;touched.value=true;notice.value='새 자유편성을 시작했습니다.';cloudNotice.value=''
}
function switchFile(next,previous){
 if(previous&&hasDraft())drafts.set(previous,{name:name.value,formations:formations.value,revision:draftRevision.value,speed:speedKmh.value,couplingEnabled:couplingEnabled.value,trainType:trainType.value,baseLiveryName:baseLiveryName.value,liveries:liveries.value,active:activeDirection.value,touched:touched.value})
 fileSequence++;cancelRowDrag();notice.value='';cloudNotice.value='';cloudOpen.value=false;stockOpen.value=false
 const draft=drafts.get(next)
 name.value=draft?.name??'';formations.value=draft?.formations??{7:[],3:[]};draftRevision.value=draft?.revision??props.revision;speedKmh.value=draft?.speed??DEFAULT_RUN_SPEED_KMH;couplingEnabled.value=draft?.couplingEnabled===true;trainType.value=draft?.trainType??'';baseLiveryName.value=draft?.baseLiveryName??'';liveries.value=draft?.liveries??[];liveryPath.value='';liveryName.value='';liveryNotice.value='';previewLivery.value=null;customName.value='';paintRules.value=[];paletteColors.value=[];activeDirection.value=draft?.active??7;touched.value=draft?.touched??false
 if(!draft)void autoRestore(fileSequence)
}
async function openCloud(){
 if(!props.signedIn||!props.cloudList||cloudBusy.value)return
 if(cloudOpen.value){cloudOpen.value=false;return}
 cloudBusy.value=true;cloudNotice.value=''
 try{await refreshCloudRows(true);cloudOpen.value=true}catch(error){cloudNotice.value=error.message||'목록을 불러오지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function restoreCloud(row,automatic=false,sequence=fileSequence){
 if(!automatic&&cloudBusy.value)return
 if(sequence!==fileSequence||automatic&&hasDraft())return
 const stored=row?.formation
 if((stored?.formationMode==='free'?'free':'fixed')!==props.mode){cloudNotice.value='현재 편성 방식과 다른 저장 자료입니다.';return}
 if(stored?.source?.repository!==props.repository){cloudNotice.value='지원하지 않는 원본 그래픽입니다.';return}
 if(!automatic&&(formations.value[7].length||formations.value[3].length)&&!confirm('현재 편성 초안을 저장된 편성으로 바꿀까요?'))return
 if(!automatic)cloudBusy.value=true;cloudNotice.value=''
 try{
  const read=async(side,latest)=>Promise.all(side.vehicles.map(async row=>({...await resolver.resolve(row,stored.source.revision,{latest}),id:++uid})))
  const both=latest=>Promise.all([read(stored.formations.forward,latest),read(stored.formations.reverse,latest)])
  let forward,reverse,usedLatest=true
  try{[forward,reverse]=await both(true)}catch(error){if(stored.source.revision===props.revision)throw error;usedLatest=false;[forward,reverse]=await both(false)}
  if(sequence!==fileSequence||automatic&&hasDraft())return
  formations.value={7:forward,3:reverse};name.value=stored.name;draftRevision.value=usedLatest?props.revision:stored.source.revision;speedKmh.value=validRunSpeed(stored.speedKmh)?stored.speedKmh:DEFAULT_RUN_SPEED_KMH;couplingEnabled.value=stored.couplingEnabled===true;trainType.value=stored.trainType??'';baseLiveryName.value=stored.baseLiveryName??'';liveries.value=stored.liveries??[];previewLivery.value=null;touched.value=true
  cloudNotice.value=usedLatest?'클라우드 편성을 불러왔습니다.':'변경된 원본에서 일부 차량을 찾지 못해 저장 당시 그래픽으로 복원했습니다.'
 }catch(error){if(sequence===fileSequence)cloudNotice.value=error.message||'편성을 불러오지 못했습니다.'}
 finally{if(!automatic)cloudBusy.value=false}
}
async function copyJson(){try{await navigator.clipboard.writeText(json.value);notice.value='편성 JSON을 복사했습니다.'}catch{notice.value='아래 JSON을 직접 선택해서 복사해 주세요.'}}
function downloadJson(){const blob=new Blob([json.value+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(name.value.trim()||'formation').replace(/[^\p{L}\p{N}_-]+/gu,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
watch(()=>formationDraftKey(props.mode,props.sourcePath),switchFile,{immediate:true})
watch(()=>props.signedIn,signed=>{if(!signed){cloudRows.value=[];cloudFetched=false;stockOpen.value=false;fileSequence++}else void autoRestore(fileSequence)})
</script>
<template>
 <section ref="formRoot" class="formation-form" aria-label="편성 세팅">
  <div class="form-heading"><h2>{{mode==='free'?'자유편성 세팅':'편성 세팅'}}</h2><span>← {{countDirection(7)}}량 · {{countDirection(3)}}량 →</span></div>
  <div v-if="mode==='free'" class="free-header"><p class="selection-note">원본 파일을 바꿔도 현재 편성은 유지됩니다. 기관차·객차·화차를 순서대로 연결하세요.</p><button type="button" @click="newFreeFormation">새 편성</button></div>
  <div v-if="mode==='free'" class="stock-picker"><button type="button" :disabled="!signedIn||cloudBusy" @click="toggleStock">{{stockOpen?'등록 차량 접기':'등록 차량 추가'}}</button><div v-if="stockOpen" class="cloud-list"><p v-if="!stockRows.length" class="selection-note">등록된 기관차·객차·화차가 없습니다.</p><div v-for="record in stockRows" :key="record.formationId" class="cloud-row"><div><strong>{{record.formation.name}}</strong><small>{{trainTypeLabel(record.formation.trainType)}}</small></div><button type="button" :disabled="cloudBusy" @click="addRegisteredStock(record,7)">← 추가</button><button type="button" :disabled="cloudBusy" @click="addRegisteredStock(record,3)">추가 →</button></div></div></div>
  <div class="formation-basics"><label class="form-name">편성명<input v-model="name" @input="touched=true" placeholder="예: KTX-이음 6량" /></label><label class="speed-field">최고속도 (km/h)<input v-model.number="speedKmh" @input="touched=true" type="number" min="10" max="600" step="1" /></label></div>
  <label>열차·차량 종류<select v-model="trainType" @change="touched=true;if(isRollingStockType(trainType))couplingEnabled=false"><option value="">미분류</option><optgroup label="운행 열차"><option v-for="kind in TRAIN_TYPES" :key="kind.id" :value="kind.id">{{kind.label}}</option></optgroup><optgroup label="차량 단품"><option v-for="kind in STOCK_TYPES" :key="kind.id" :value="kind.id">{{kind.label}}</option></optgroup></select></label>
  <p v-if="!trainType" class="selection-note">미분류 편성은 저장할 수 있지만 랜덤 운행 관람에는 등장하지 않습니다.</p>
  <p v-if="isRollingStockType(trainType)" class="selection-note">차량 단품으로 저장됩니다. 자유편성에서 불러와 순서대로 연결할 수 있습니다.</p>
  <label v-else class="coupling-field"><input v-model="couplingEnabled" @change="touched=true" type="checkbox" /> 복합열차 허용 (단독·중련)</label>
  <div v-for="track in tracks" :key="track.id" class="track-block">
   <button type="button" class="track-heading" :aria-pressed="activeDirection===track.id" @click="selectTrack(track.id)"><strong>{{track.label}}</strong><span>{{countDirection(track.id)}}량</span></button>
   <div class="formation-track" :class="{'track-active':activeDirection===track.id}" role="list" :aria-label="track.label" :data-dts-direction="track.id" :data-dts-drop-index="formations[track.id].length" @click.self="selectTrack(track.id)">
    <div v-if="!formations[track.id].length" class="track-empty" :class="{'drop-highlight':isDrop(track.id,0)}" @click="selectTrack(track.id)">차량 그래픽을 끌어놓으세요.</div>
    <div v-for="(row,index) in formations[track.id]" :key="row.id" class="track-group" :class="{'drop-highlight':isDrop(track.id,index),'dragging':movingId===row.id}" role="listitem" tabindex="0" :aria-label="(index+1)+'번 차량 · '+row.count+'량'" :data-dts-direction="track.id" :data-dts-drop-index="index" @pointerdown="startRowDrag($event,row,track.id)" @pointermove="moveRowDrag" @pointerup="endRowDrag" @pointercancel="cancelRowDrag" @lostpointercapture="cancelRowDrag" @keydown.alt.left.prevent="move(track.id,index,-1)" @keydown.alt.right.prevent="move(track.id,index,1)">
     <button type="button" class="remove-car" :aria-label="track.label+' '+(index+1)+'번 차량 삭제'" title="차량 삭제" @click.stop="remove(track.id,index)">×</button>
     <DtsSprite v-for="n in row.count" :key="n" :source-url="row.sourceUrl" :crop="row.crop" :source-width="row.sourceWidth" :source-height="row.sourceHeight" :zoom="2" :chroma-key="row.chromaKey" :trim-horizontal="true" />
    </div>
    <div v-if="formations[track.id].length" class="track-end" :class="{'drop-highlight':isDrop(track.id,formations[track.id].length)}" :data-dts-direction="track.id" :data-dts-drop-index="formations[track.id].length" @click="selectTrack(track.id)">＋</div>
   </div>
  </div>
  <div v-if="mode==='fixed'" class="livery-section">
   <div class="form-heading"><h2>도색 설정</h2><span>{{1+liveries.length}}개 도색</span></div>
   <label>기본 도색명<input v-model="baseLiveryName" @input="touched=true" maxlength="80" placeholder="기본 도색" /></label>
   <p v-if="!liveryCandidates.length" class="selection-note">이 원본에는 별도 도색 PNG가 없습니다. 아래에서 직접 도색할 수 있습니다.</p>
   <div v-if="liveryCandidates.length" class="livery-add"><label>추가 도색 그래픽<select v-model="liveryPath" @change="liveryName=liveryPath?displayFile(liveryPath):''"><option value="">선택</option><option v-for="entry in liveryCandidates" :key="entry.path" :value="entry.path">{{displayFile(entry.path)}}</option></select></label><label>도색명<input v-model="liveryName" maxlength="80" placeholder="도색명" /></label><button type="button" :disabled="liveryBusy||!liveryPath||!formations[7].length||!formations[3].length||liveries.length>=12" @click="addLivery">추가</button></div>
   <div class="paint-editor"><h3>직접 도색</h3><div class="paint-inputs"><label>원본색<input v-model="fromColor" type="color" /></label><label>변경색<input v-model="toColor" type="color" /></label><button type="button" @click="readBasePalette" :disabled="!baseRows.length">원본 색상</button><button type="button" @click="addPaintRule" :disabled="!baseRows.length">적용</button></div><div v-if="paletteColors.length" class="paint-swatches"><button v-for="color in paletteColors" :key="color" type="button" :style="{background:color}" :aria-label="'원본색 '+color" :aria-pressed="fromColor===color" @click="fromColor=color"></button></div><div v-for="rule in paintRules" :key="rule.from" class="paint-rule"><span :style="{background:rule.from}"></span> → <span :style="{background:rule.to}"></span><small>{{rule.from}} → {{rule.to}}</small><button type="button" :aria-label="rule.from+' 색상 변경 삭제'" @click="paintRules=paintRules.filter(r=>r.from!==rule.from);previewPaint()">×</button></div><div class="livery-add custom-save"><label>직접 도색명<input v-model="customName" maxlength="80" placeholder="예: 파랑 도색" /></label><button type="button" :disabled="!paintRules.length||!formations[7].length||!formations[3].length||liveries.length>=12" @click="addCustomLivery">도색 등록</button></div></div>
   <div v-for="livery in liveries" :key="liveryKey(livery)" class="livery-row"><span>{{livery.name}}<small v-if="!liveryFits(baseRows,livery)"> · 차량 불일치</small></span><button type="button" :disabled="liveryBusy||!liveryFits(baseRows,livery)" @click="showLivery(livery)">미리보기</button><button type="button" :aria-label="livery.name+' 삭제'" @click="removeLivery(liveryKey(livery))">×</button></div>
   <p v-if="liveryNotice" class="selection-note" role="status">{{liveryNotice}}</p>
   <p v-if="previewLivery" class="selection-note">{{previewLivery.name}} 도색 미리보기 <button type="button" @click="previewLivery=null">기본 도색</button></p>
   <p v-if="!validLiveries" class="selection-note">편성 구성이 변경되었습니다. 일치하지 않는 도색을 제거하고 다시 등록하세요.</p>
  </div>
  <RailRandomTraffic v-if="active" :fleet="previewFleet" layout="preview" title="운행 미리보기" />
  <div class="cloud-actions"><button type="button" class="cloud-save" :disabled="!canExport||!signedIn||cloudBusy" @click="saveCloud">{{cloudBusy?'처리 중…':'클라우드 임시 저장'}}</button><button type="button" :disabled="!signedIn||cloudBusy" @click="openCloud">{{cloudOpen?'저장 목록 접기':'클라우드 저장 목록'}}</button></div>
  <p class="selection-note" v-if="!signedIn">구글 로그인 후 클라우드 임시 저장을 이용할 수 있어요.</p>
  <p class="selection-note">저장한 편성은 매일 한국시간 자정에 공개 GitHub 자료로 발행됩니다.</p>
  <p v-if="cloudNotice" role="status" class="selection-note">{{cloudNotice}}</p>
  <div v-if="cloudOpen" class="cloud-list"><p v-if="!fileRows.length" class="selection-note">{{mode==='free'?'저장된 자유편성이 없습니다.':'이 파일에 저장된 편성이 없습니다.'}}</p><div v-for="row in fileRows" :key="row.formationId" class="cloud-row"><div><strong>{{row.formation.name}}</strong><small>{{dateLabel(row.savedAt)}} · {{row.publishedAt?'발행 완료':'자정 발행 예정'}}</small></div><button type="button" :disabled="cloudBusy" @click="restoreCloud(row)">불러오기</button></div></div>
  <div class="export-buttons"><button type="button" :disabled="!canExport" @click="copyJson">양방향 JSON 복사</button><button type="button" :disabled="!canExport" @click="downloadJson">양방향 JSON 저장</button></div>
  <p v-if="!validRunSpeed(speedKmh)" class="selection-note">최고속도는 10~600km/h 사이로 입력하세요.</p>
  <p v-else-if="!canExport" class="selection-note">편성명과 순방향·역방향 편성을 모두 설정하면 저장할 수 있습니다.</p>
  <details v-if="formations[7].length||formations[3].length"><summary>편성 데이터 보기</summary><textarea readonly :value="json" aria-label="편성 JSON"></textarea></details>
  <p v-if="notice" role="status" class="selection-note">{{notice}}</p>
 </section>
</template>
<style scoped>
.formation-form{display:grid;gap:12px;min-width:0;padding-top:16px;border-top:1px solid #344154}
.form-heading,.export-buttons{display:flex;justify-content:space-between;align-items:center;gap:10px}
.form-heading h2{margin:0;font-size:17px;color:#e8edf5}.form-heading span{font-size:13px;color:#d8b97e}
.formation-form label{display:grid;gap:5px;min-width:0;color:#b9c7d8;font-size:12px}
.formation-form :is(input,select,button,textarea){font:inherit;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;padding:8px;min-width:0;box-sizing:border-box}
.formation-form input,.formation-form select{width:100%}.formation-basics{display:grid;grid-template-columns:minmax(0,1fr) minmax(110px,150px);gap:8px}.speed-field input{text-align:right;font-variant-numeric:tabular-nums}
.stock-picker{display:grid;gap:8px}.stock-picker>button{justify-self:end}.free-header{display:flex;align-items:center;justify-content:space-between;gap:8px}.formation-form .coupling-field{display:flex;align-items:center;gap:8px;color:#d8b97e}.formation-form .coupling-field input{width:16px;height:16px;margin:0;accent-color:#c5a56b;cursor:pointer}
.paint-editor{display:grid;gap:7px;padding:8px 0;border-top:1px solid #344154}.paint-editor h3{font-size:13px;margin:0;color:#d8b97e}.paint-inputs{display:grid;grid-template-columns:minmax(44px,1fr) minmax(44px,1fr) auto auto;align-items:end;gap:6px}.paint-inputs input[type=color]{height:34px;padding:2px;cursor:pointer}.paint-swatches{display:flex;flex-wrap:wrap;gap:4px}.paint-swatches button{width:22px;height:22px;border:1px solid #566378;padding:0;border-radius:4px}.paint-swatches button[aria-pressed=true]{outline:2px solid #f2e3c2;outline-offset:1px}.paint-rule{display:flex;gap:5px;align-items:center}.paint-rule span{width:16px;height:16px;border:1px solid #697688;border-radius:3px;flex:none}.paint-rule small{flex:1;color:#aab8ca}.paint-rule button{padding:3px 7px}.custom-save{grid-template-columns:minmax(0,1fr) auto!important}.livery-section{display:grid;gap:8px;padding:10px;border:1px solid #344154;border-radius:8px}.livery-add{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:end;gap:8px}.livery-row{display:flex;align-items:center;gap:6px}.livery-row span{flex:1;min-width:0;overflow-wrap:anywhere}.livery-row small{color:#d8b97e}.formation-form button{cursor:pointer;white-space:nowrap}.formation-form button:disabled{opacity:.45;cursor:default}
.selection-note{margin:0;color:#aab8ca;font-size:12px;line-height:1.5}
.export-buttons{justify-content:flex-end}.formation-form summary{cursor:pointer;color:#d8b97e;font-size:12px}
.formation-form textarea{display:block;width:100%;min-height:150px;margin-top:6px;resize:vertical;scrollbar-width:none;white-space:pre}
.track-block{display:grid;gap:5px;min-width:0}.formation-form .track-heading{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#d8b97e;text-align:left;width:100%;border-color:transparent;background:transparent;padding:5px 4px}.formation-form .track-heading[aria-pressed=true]{color:#f2e3c2;background:#263347}.track-heading span{color:#aab8ca}
.formation-track{display:flex;align-items:center;min-height:74px;overflow:auto;scrollbar-width:none;min-width:0;border:1px dashed #526177;border-radius:8px;padding:8px;background:#101722;box-sizing:border-box}
.formation-track::-webkit-scrollbar{display:none}.formation-track.track-active{border-color:#c5a56b}
.track-empty{flex:1;min-width:180px;display:grid;place-items:center;color:#aab8ca;font-size:12px;min-height:54px;border-radius:5px}
.track-group{display:flex;position:relative;align-items:center;flex:none;cursor:grab;min-height:52px;padding-top:18px;box-sizing:border-box;border-radius:0}.formation-form .remove-car{position:absolute;top:1px;left:50%;transform:translateX(-50%);width:18px;height:18px;padding:0;line-height:15px;font-size:13px;color:#aab8ca;border:0;background:transparent;border-radius:3px}.formation-form .remove-car:hover,.formation-form .remove-car:focus-visible{color:#fff;background:#794047;outline:0}
.track-group:active{cursor:grabbing}
.track-group.dragging{opacity:.4}
.drop-highlight{background:#d8b97e20;outline:1px solid #d8b97e;outline-offset:-1px}
.track-end{align-self:stretch;min-width:30px;display:grid;place-content:center;flex:none;margin-left:6px;border:1px dashed #39485c;border-radius:6px;color:#d8b97e;font-size:16px;text-align:center}

.track-group{cursor:grab;touch-action:none;user-select:none}
.cloud-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.formation-form .cloud-save{background:#304056;color:#f2e3c2;border-color:#c5a56b}.cloud-list{display:grid;gap:6px}.cloud-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border:1px solid #344154;border-radius:6px}.cloud-row>div{display:grid;gap:3px;min-width:0}.cloud-row strong{overflow-wrap:anywhere}.cloud-row small{font-size:11px;color:#aab8ca}
</style>
