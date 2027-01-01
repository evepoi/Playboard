<script setup>
import {computed,ref,watch,nextTick} from 'vue'
import DtsSprite from './DtsSprite.vue'
import RailRandomTraffic from './RailRandomTraffic.vue'
import {DEFAULT_RUN_SPEED_KMH,validRunSpeed,mergeFleetRecords} from '../lib/rail-run-preview.mjs'
import catalog from '../data/dts-graphics.json'
import published from '../data/rail-formations.json'
import {createDtsResolver} from '../lib/dts-resolver.mjs'
import {TRAIN_TYPES,STOCK_TYPES,isRollingStockType,trainTypeLabel,liveryKey,liveryRows,liveryFitsSides,resolveLiverySides} from '../lib/rail-livery.mjs'
import {formationDraftKey,formationsForMode,formationFile} from '../lib/dts-file-formations.mjs'
import {validSpriteCrop,bidirectionalFormationExport,spriteRole,reorderFormation} from '../lib/dts-formation.mjs'
const props=defineProps({repository:String,revision:String,sourcePath:String,mode:{type:String,default:'fixed'},active:{type:Boolean,default:true},signedIn:Boolean,cloudSave:Function,cloudList:Function,cloudDelete:Function,savedVersion:Number})

const emit=defineEmits(['select-source','manual-edit'])
const draftRevision=ref(props.revision)
const resolver=createDtsResolver(catalog)
const speedKmh=ref(DEFAULT_RUN_SPEED_KMH),couplingEnabled=ref(false)
const name=ref(''),formations=ref({7:[],3:[]}),notice=ref('')
const trainType=ref(''),baseLiveryName=ref(''),liveries=ref([]),liveryBusy=ref(false),liveryNotice=ref(''),previewLivery=ref(null)
const openingParent=ref(false),editingVariant=ref(false),variantBasePath=ref(''),variantBaseKey=ref(''),variantName=ref(''),variantType=ref('livery'),variantSpeed=ref(DEFAULT_RUN_SPEED_KMH),variantId=ref(''),variantFormations=ref({7:[],3:[]})
const workingFormations=computed(()=>editingVariant.value?variantFormations.value:formations.value)
const baseRows=computed(()=>[...formations.value[7],...formations.value[3]])
const validLiveries=computed(()=>liveries.value.every(l=>liveryFitsSides(formations.value[7],formations.value[3],l)))
const previewForward=computed(()=>editingVariant.value?variantFormations.value[7]:previewLivery.value?.forward??formations.value[7]),previewReverse=computed(()=>editingVariant.value?variantFormations.value[3]:previewLivery.value?.reverse??formations.value[3])
const previewFleet=computed(()=>[{id:'draft',name:name.value.trim()||'편성 미리보기',speedKmh:editingVariant.value?variantSpeed.value:previewLivery.value?.speedKmh??speedKmh.value,trainType:trainType.value,couplingEnabled:couplingEnabled.value,forward:previewForward.value,reverse:previewReverse.value}])
const activeDirection=ref(7)
const tracks=[{id:7,label:'← 순방향 편성 영역'},{id:3,label:'역방향 편성 영역 →'}]
const selectTrack=direction=>{activeDirection.value=direction}
const countDirection=direction=>workingFormations.value[direction].reduce((sum,row)=>sum+row.count,0)
const canExport=computed(()=>!editingVariant.value&&!!name.value.trim()&&validRunSpeed(speedKmh.value)&&formations.value[7].length>0&&formations.value[3].length>0&&validLiveries.value)
let uid=0
const movingId=ref(null),dropAt=ref(null),formRoot=ref(null)
const cloudBusy=ref(false),cloudNotice=ref(''),cloudRows=ref([]),cloudOpen=ref(false)
const fileRows=computed(()=>formationsForMode(cloudRows.value.filter(row=>!row.deleted),props.mode,props.sourcePath))
const stockRows=computed(()=>mergeFleetRecords(published,cloudRows.value).filter(row=>isRollingStockType(row.formation.trainType)).map(row=>({formationId:row.id,formation:row.formation})))
const stockOpen=ref(false)
const drafts=new Map(),touched=ref(false)
let fileSequence=0,cloudFetched=false,listPromise=null,listGeneration=0
const hasDraft=()=>touched.value||!!name.value.trim()||!!formations.value[7].length||!!formations.value[3].length
let rowPointer=null
const json=computed(()=>JSON.stringify(bidirectionalFormationExport(name.value,props.repository,draftRevision.value,formations.value,speedKmh.value,couplingEnabled.value&&!isRollingStockType(trainType.value),{formationMode:props.mode,trainType:trainType.value,baseLiveryName:baseLiveryName.value,liveries:liveries.value.map(l=>l.kind==='manual'?l:l.kind==='custom'?{...l,revision:draftRevision.value}:({...l,frames:Object.fromEntries(baseRows.value.filter(r=>Object.hasOwn(l.frames,r.spriteSet)).map(r=>[r.spriteSet,l.frames[r.spriteSet]]))}))}),null,2))

const countRows=rows=>rows.reduce((n,row)=>n+row.count,0)
const canRegisterVariant=computed(()=>editingVariant.value&&!!variantName.value.trim()&&validRunSpeed(variantSpeed.value)&&variantFormations.value[7].length>0&&variantFormations.value[3].length>0&&(variantType.value==='refit'||countRows(variantFormations.value[7])===countRows(formations.value[7])&&countRows(variantFormations.value[3])===countRows(formations.value[3])))
async function startVariant(existing=null){
 if(editingVariant.value||liveryBusy.value||!name.value.trim()||!formations.value[7].length||!formations.value[3].length||(!existing&&liveries.value.length>=12))return
 const sequence=fileSequence,base=props.sourcePath
 liveryBusy.value=true;liveryNotice.value=''
 try{
  const read=side=>Promise.all(existing.formations[side].vehicles.map(row=>resolver.resolve(row,existing.revision)))
  const resolved=existing?.kind==='manual'?{forward:await read('forward'),reverse:await read('reverse')}:existing?await resolveLiverySides(formations.value[7],formations.value[3],existing,(row,rev)=>resolver.resolve(row,rev)):null
  if(sequence!==fileSequence)return
  variantBasePath.value=base;variantBaseKey.value=formationDraftKey(props.mode,base);variantName.value=existing?.name??'';variantType.value=existing?.variantType??'livery';variantSpeed.value=existing?.speedKmh??speedKmh.value;variantId.value=existing?.kind==='manual'?existing.id:''
  variantFormations.value=resolved?{7:resolved.forward.map(row=>({...row,id:++uid})),3:resolved.reverse.map(row=>({...row,id:++uid}))}:{7:[],3:[]}
  previewLivery.value=null;cancelRowDrag();editingVariant.value=true;activeDirection.value=7;emit('manual-edit',true)
 }catch(error){liveryNotice.value=error.message||'도색·개조 편성을 불러오지 못했습니다.'}
 finally{liveryBusy.value=false}
}
async function leaveVariant(){
 const base=variantBasePath.value;cancelRowDrag();emit('select-source',base);await nextTick()
 editingVariant.value=false;variantBasePath.value='';variantBaseKey.value='';variantFormations.value={7:[],3:[]};emit('manual-edit',false);activeDirection.value=7
}
async function saveVariant(){
 if(!canRegisterVariant.value)return
 const id=variantId.value||'manual-'+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36))
 const variant={kind:'manual',id,name:variantName.value.trim(),variantType:variantType.value,revision:props.revision,speedKmh:variantSpeed.value,formations:bidirectionalFormationExport(variantName.value,props.repository,props.revision,variantFormations.value).formations}
 const value={name:variant.name,key:id,speedKmh:variant.speedKmh,forward:variantFormations.value[7],reverse:variantFormations.value[3]}
 const index=liveries.value.findIndex(l=>l.id===id)
 if(index>=0)liveries.value.splice(index,1,variant);else liveries.value.push(variant)
 touched.value=true;await leaveVariant();previewLivery.value=value;liveryNotice.value='같은 열차 이름 아래 도색·개조형을 등록했습니다. 클라우드 임시 저장을 누르세요.'
}
async function cancelVariant(){if(!editingVariant.value)return;await leaveVariant();liveryNotice.value='도색·개조 편성 작성을 취소했습니다.'}
async function showLivery(livery){
 if(liveryBusy.value)return
 const sequence=fileSequence;liveryBusy.value=true;liveryNotice.value=''
 try{if(livery.kind==='custom'){previewLivery.value={name:livery.name,key:liveryKey(livery),forward:liveryRows(formations.value[7],livery),reverse:liveryRows(formations.value[3],livery)};return}const preview=await resolveLiverySides(formations.value[7],formations.value[3],livery,async(r,rev)=>{try{return await resolver.resolve(r,rev)}catch{return resolver.resolve(r,rev,{latest:false})}});if(sequence===fileSequence)previewLivery.value={...preview,key:liveryKey(livery)}}
 catch(error){if(sequence===fileSequence)liveryNotice.value=error.message||'도색 미리보기를 불러오지 못했습니다.'}
 finally{liveryBusy.value=false}
}
function removeLivery(key){liveries.value=liveries.value.filter(l=>liveryKey(l)!==key);if(previewLivery.value?.key===key)previewLivery.value=null;touched.value=true}
watch(()=>baseRows.value.map(r=>[r.id,r.count,r.spriteSet]),()=>{previewLivery.value=null},{deep:true})
function insertVehicle(data,direction,index){
 if(!data?.sourcePath||data.sourcePath!==props.sourcePath||data.direction!==7||!validSpriteCrop(data.crop,data.sourceWidth,data.sourceHeight))return
 if(!editingVariant.value&&draftRevision.value!==props.revision){if(formations.value[7].length||formations.value[3].length){notice.value='이전 원본으로 복원한 편성입니다. 새 그래픽을 추가하려면 기존 차량을 모두 제거하세요.';return}draftRevision.value=props.revision}
 const row={...data,id:++uid,crop:{...data.crop},directions:Object.fromEntries(Object.entries(data.directions||{}).map(([n,frame])=>[n,{...frame}]))}
 workingFormations.value[direction].splice(index,0,row);touched.value=true;selectTrack(direction)
 notice.value='편성에 차량을 추가했습니다.'
}
function vehicleRole(data){return data.sourcePath.startsWith('src/wagon/')?'wagon':spriteRole(data.spriteSet)}
function addFromPalette(data){const direction=activeDirection.value;insertVehicle({...data,role:vehicleRole(data),count:1},direction,workingFormations.value[direction].length)}
function hitDrop(x,y){
 const root=formRoot.value,target=document.elementFromPoint(x,y),slot=target?.closest('[data-dts-drop-index]')
 if(!root||!slot||!root.contains(slot))return null
 const index=Number(slot.dataset.dtsDropIndex),direction=Number(slot.dataset.dtsDirection)
 return (direction===7||direction===3)&&Number.isInteger(index)&&index>=0&&index<=workingFormations.value[direction].length?{direction,index}:null
}
function isDrop(direction,index){return dropAt.value?.direction===direction&&dropAt.value?.index===index}
function previewDrop(x,y){dropAt.value=hitDrop(x,y)}
function clearDrop(){dropAt.value=null}
function dropFromPalette(data,x,y){
 const target=hitDrop(x,y)
 if(target)insertVehicle({...data,role:vehicleRole(data),count:1},target.direction,target.index)
 clearDrop()
}
defineExpose({previewDrop,clearDrop,dropFromPalette,addFromPalette,openSavedVariant})
async function openSavedVariant(row,variant=null){
 if(!props.signedIn||cloudBusy.value||editingVariant.value||openingParent.value||liveryBusy.value)return
 const stored=row?.formation,path=formationFile(row)
 if(!stored||stored.formationMode==='free'||!path){cloudNotice.value='고정편성으로 저장된 열차를 선택하세요.';return}
 openingParent.value=true
 try{
  if(props.sourcePath!==path){emit('select-source',path);await nextTick()}
  if(props.sourcePath!==path){cloudNotice.value='기본형 원본을 찾을 수 없습니다.';return}
  if(!await restoreCloud(row,false,fileSequence))return
  await startVariant(variant)
 }finally{openingParent.value=false}
}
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
  const target=hitDrop(event.clientX,event.clientY),direction=rowPointer.direction,rows=workingFormations.value[direction],from=rows.findIndex(r=>r.id===rowPointer.id)
  if(target?.direction===direction&&from>=0){workingFormations.value[direction]=reorderFormation(rows,from,target.index);touched.value=true;notice.value='편성 순서를 변경했습니다.'}
 }
 cancelRowDrag()
}
function cancelRowDrag(){rowPointer=null;movingId.value=null;clearDrop()}
function move(direction,index,delta){const rows=workingFormations.value[direction],target=index+delta;if(target<0||target>=rows.length)return;[rows[index],rows[target]]=[rows[target],rows[index]];touched.value=true}
function remove(direction,index){workingFormations.value[direction].splice(index,1);touched.value=true;selectTrack(direction)}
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
 if(listPromise&&!force)return listPromise
 if(cloudFetched&&!force)return
 const generation=++listGeneration
 const promise=(async()=>{const data=await props.cloudList(force);if(props.signedIn&&generation===listGeneration){cloudRows.value=Array.isArray(data.formations)?data.formations:[];cloudFetched=true}})()
 listPromise=promise
 try{await promise}finally{if(listPromise===promise)listPromise=null}
}
async function autoRestore(sequence){
 if(!props.sourcePath||!props.signedIn||!props.cloudList||hasDraft()||openingParent.value)return
 try{await refreshCloudRows();if(sequence===fileSequence&&!hasDraft()&&!openingParent.value&&fileRows.value[0])await restoreCloud(fileRows.value[0],true,sequence)}catch{if(sequence===fileSequence)cloudNotice.value='저장 편성 목록을 불러오지 못했습니다.'}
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
 name.value=draft?.name??'';formations.value=draft?.formations??{7:[],3:[]};draftRevision.value=draft?.revision??props.revision;speedKmh.value=draft?.speed??DEFAULT_RUN_SPEED_KMH;couplingEnabled.value=draft?.couplingEnabled===true;trainType.value=draft?.trainType??'';baseLiveryName.value=draft?.baseLiveryName??'';liveries.value=draft?.liveries??[];liveryNotice.value='';previewLivery.value=null;activeDirection.value=draft?.active??7;touched.value=draft?.touched??false
 if(!draft)void autoRestore(fileSequence)
}
async function openCloud(){
 if(!props.signedIn||!props.cloudList||cloudBusy.value)return
 if(cloudOpen.value){cloudOpen.value=false;return}
 cloudBusy.value=true;cloudNotice.value=''
 try{await refreshCloudRows(true);cloudOpen.value=true}catch(error){cloudNotice.value=error.message||'목록을 불러오지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function deleteCloud(row){
 if(cloudBusy.value||!props.signedIn||!props.cloudDelete)return
 if(!confirm('“'+row.formation.name+'” 편성을 삭제할까요? 임시 저장 및 관람 목록에서 사라지고, 발행 자료는 다음 자정에 반영됩니다.'))return
 cloudBusy.value=true;cloudNotice.value=''
 try{await props.cloudDelete(row.formationId,row.savedAt);cloudRows.value=cloudRows.value.filter(r=>r.formationId!==row.formationId);await refreshCloudRows(true);cloudNotice.value='삭제 완료 · 자정 발행 반영 예정'}
 catch(error){cloudNotice.value=error.message||'삭제를 확인하지 못했습니다.'}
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
  return true
 }catch(error){if(sequence===fileSequence)cloudNotice.value=error.message||'편성을 불러오지 못했습니다.'}
 finally{if(!automatic)cloudBusy.value=false}
}
async function copyJson(){try{await navigator.clipboard.writeText(json.value);notice.value='편성 JSON을 복사했습니다.'}catch{notice.value='아래 JSON을 직접 선택해서 복사해 주세요.'}}
function downloadJson(){const blob=new Blob([json.value+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(name.value.trim()||'formation').replace(/[^\p{L}\p{N}_-]+/gu,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
watch(()=>editingVariant.value?variantBaseKey.value:formationDraftKey(props.mode,props.sourcePath),switchFile,{immediate:true})
watch(()=>props.savedVersion,()=>{cloudFetched=false;if(props.signedIn)void refreshCloudRows(true).catch(()=>{})})
watch(()=>props.signedIn,signed=>{if(!signed){listGeneration++;listPromise=null;cloudRows.value=[];cloudFetched=false;stockOpen.value=false;fileSequence++}else void autoRestore(fileSequence)})
</script>
<template>
 <section ref="formRoot" class="formation-form" aria-label="편성 세팅">
  <div class="form-heading"><h2>{{editingVariant?'도색·개조 편성 세팅':mode==='free'?'자유편성 세팅':'편성 세팅'}}</h2><span>← {{countDirection(7)}}량 · {{countDirection(3)}}량 →</span></div>
  <div v-if="mode==='free'&&!editingVariant" class="free-header"><p class="selection-note">원본 파일을 바꿔도 현재 편성은 유지됩니다. 기관차·객차·화차를 순서대로 연결하세요.</p><button type="button" @click="newFreeFormation">새 편성</button></div>
  <div v-if="mode==='free'&&!editingVariant" class="stock-picker"><button type="button" :disabled="!signedIn||cloudBusy" @click="toggleStock">{{stockOpen?'등록 차량 접기':'등록 차량 추가'}}</button><div v-if="stockOpen" class="cloud-list"><p v-if="!stockRows.length" class="selection-note">등록된 기관차·객차·화차가 없습니다.</p><div v-for="record in stockRows" :key="record.formationId" class="cloud-row"><div><strong>{{record.formation.name}}</strong><small>{{trainTypeLabel(record.formation.trainType)}}</small></div><button type="button" :disabled="cloudBusy" @click="addRegisteredStock(record,7)">← 추가</button><button type="button" :disabled="cloudBusy" @click="addRegisteredStock(record,3)">추가 →</button></div></div></div>
  <div v-if="editingVariant" class="variant-form"><p class="selection-note">{{name}} → 도색·개조형 · 원본 파일을 바꿔도 기본형은 유지됩니다.</p><div class="formation-basics"><label>도색·개조명<input v-model="variantName" maxlength="80" placeholder="예: 후기형, 신도색" /></label><label>구분<select v-model="variantType"><option value="livery">도색변경</option><option value="refit">개조형</option></select></label></div><label>최고속도 (km/h)<input v-model.number="variantSpeed" type="number" min="10" max="600" step="1" /></label><p v-if="variantType==='livery'" class="selection-note">도색변경은 기본 편성과 같은 차량 수로 구성하세요. 다른 차량 수는 개조형으로 등록할 수 있습니다.</p></div>
  <template v-else>
  <div class="formation-basics"><label class="form-name">기관차·열차 이름<input v-model="name" @input="touched=true" placeholder="예: KTX-이음" /></label><label class="speed-field">최고속도 (km/h)<input v-model.number="speedKmh" @input="touched=true" type="number" min="10" max="600" step="1" /></label></div>
  <label>열차·차량 종류<select v-model="trainType" @change="touched=true;if(isRollingStockType(trainType))couplingEnabled=false"><option value="">미분류</option><optgroup label="운행 열차"><option v-for="kind in TRAIN_TYPES" :key="kind.id" :value="kind.id">{{kind.label}}</option></optgroup><optgroup label="차량 단품"><option v-for="kind in STOCK_TYPES" :key="kind.id" :value="kind.id">{{kind.label}}</option></optgroup></select></label>
  <p v-if="!trainType" class="selection-note">미분류 편성은 저장할 수 있지만 랜덤 운행 관람에는 등장하지 않습니다.</p>
  <p v-if="isRollingStockType(trainType)" class="selection-note">차량 단품으로 저장되며 관람 대상에서는 제외됩니다.</p>
  <label v-else class="coupling-field"><input v-model="couplingEnabled" @change="touched=true" type="checkbox" /> 복합열차 허용 (단독·중련)</label>
  </template>
  <div v-for="track in tracks" :key="track.id" class="track-block">
   <button type="button" class="track-heading" :aria-pressed="activeDirection===track.id" @click="selectTrack(track.id)"><strong>{{track.label}}</strong><span>{{countDirection(track.id)}}량</span></button>
   <div class="formation-track" :class="{'track-active':activeDirection===track.id}" role="list" :aria-label="track.label" :data-dts-direction="track.id" :data-dts-drop-index="workingFormations[track.id].length" @click.self="selectTrack(track.id)">
    <div v-if="!workingFormations[track.id].length" class="track-empty" :class="{'drop-highlight':isDrop(track.id,0)}" @click="selectTrack(track.id)">차량 그래픽을 끌어놓으세요.</div>
    <div v-for="(row,index) in workingFormations[track.id]" :key="row.id" class="track-group" :class="{'drop-highlight':isDrop(track.id,index),'dragging':movingId===row.id}" role="listitem" tabindex="0" :aria-label="(index+1)+'번 차량 · '+row.count+'량'" :data-dts-direction="track.id" :data-dts-drop-index="index" @pointerdown="startRowDrag($event,row,track.id)" @pointermove="moveRowDrag" @pointerup="endRowDrag" @pointercancel="cancelRowDrag" @lostpointercapture="cancelRowDrag" @keydown.alt.left.prevent="move(track.id,index,-1)" @keydown.alt.right.prevent="move(track.id,index,1)">
     <button type="button" class="remove-car" :aria-label="track.label+' '+(index+1)+'번 차량 삭제'" title="차량 삭제" @click.stop="remove(track.id,index)">×</button>
     <DtsSprite v-for="n in row.count" :key="n" :source-url="row.sourceUrl" :crop="row.crop" :source-width="row.sourceWidth" :source-height="row.sourceHeight" :zoom="2" :chroma-key="row.chromaKey" :trim-horizontal="true" />
    </div>
    <div v-if="workingFormations[track.id].length" class="track-end" :class="{'drop-highlight':isDrop(track.id,workingFormations[track.id].length)}" :data-dts-direction="track.id" :data-dts-drop-index="workingFormations[track.id].length" @click="selectTrack(track.id)">＋</div>
   </div>
  </div>
  <div v-if="editingVariant" class="cloud-actions"><button type="button" class="cloud-save" :disabled="!canRegisterVariant" @click="saveVariant">도색·개조 등록</button><button type="button" @click="cancelVariant">취소</button></div>
  <div v-else class="livery-section">
   <div class="form-heading"><h2>{{name.trim()||'기관차·열차'}}</h2><span>기본형 + 도색·개조 {{liveries.length}}개</span></div>
   <label>└ 기본형 이름<input v-model="baseLiveryName" @input="touched=true" maxlength="80" placeholder="기본형" /></label>
   <button type="button" :disabled="liveryBusy||!name.trim()||!formations[7].length||!formations[3].length||liveries.length>=12" @click="startVariant()">도색·개조 추가</button>
   <div v-for="livery in liveries" :key="liveryKey(livery)" class="livery-row"><span>└ {{livery.name}}<small> · {{livery.kind==='custom'?'이전 색상 변경':livery.variantType==='refit'?'개조형':'도색변경'}}</small><small v-if="!liveryFitsSides(formations[7],formations[3],livery)"> · 차량 불일치</small></span><button type="button" :disabled="liveryBusy||!liveryFitsSides(formations[7],formations[3],livery)" @click="showLivery(livery)">미리보기</button><button v-if="livery.kind==='manual'" type="button" :disabled="liveryBusy" @click="startVariant(livery)">편집</button><button type="button" :aria-label="livery.name+' 삭제'" @click="removeLivery(liveryKey(livery))">×</button></div>
   <p v-if="liveryNotice" class="selection-note" role="status">{{liveryNotice}}</p>
   <p v-if="previewLivery" class="selection-note">{{previewLivery.name}} 미리보기 <button type="button" @click="previewLivery=null">기본형</button></p>
   <p v-if="!validLiveries" class="selection-note">편성 구성이 변경되었습니다. 일치하지 않는 도색을 수정하거나 제거하세요.</p>
  </div>
  <RailRandomTraffic v-if="active" :fleet="previewFleet" layout="preview" title="운행 미리보기" />
  <div v-if="!editingVariant" class="cloud-actions"><button type="button" class="cloud-save" :disabled="!canExport||!signedIn||cloudBusy" @click="saveCloud">{{cloudBusy?'처리 중…':'클라우드 임시 저장'}}</button><button type="button" :disabled="!signedIn||cloudBusy" @click="openCloud">{{cloudOpen?'저장 목록 접기':'클라우드 저장 목록'}}</button></div>
  <p class="selection-note" v-if="!signedIn">구글 로그인 후 클라우드 임시 저장을 이용할 수 있어요.</p>
  <p class="selection-note">저장한 편성은 매일 한국시간 자정에 공개 GitHub 자료로 발행됩니다.</p>
  <p v-if="cloudNotice" role="status" class="selection-note">{{cloudNotice}}</p>
  <div v-if="cloudOpen&&!editingVariant" class="cloud-list"><p v-if="!fileRows.length" class="selection-note">{{mode==='free'?'저장된 자유편성이 없습니다.':'이 파일에 저장된 편성이 없습니다.'}}</p><div v-for="row in fileRows" :key="row.formationId" class="cloud-row"><div><strong>{{row.formation.name}}</strong><small>{{dateLabel(row.savedAt)}} · {{row.publishedAt?'발행 완료':'자정 발행 예정'}}</small></div><button type="button" :disabled="cloudBusy" @click="restoreCloud(row)">불러오기</button><button v-if="cloudDelete" type="button" class="delete-saved" :disabled="cloudBusy" @click="deleteCloud(row)">삭제</button></div></div>
  <div v-if="!editingVariant" class="export-buttons"><button type="button" :disabled="!canExport" @click="copyJson">양방향 JSON 복사</button><button type="button" :disabled="!canExport" @click="downloadJson">양방향 JSON 저장</button></div>
  <p v-if="!editingVariant&&!validRunSpeed(speedKmh)" class="selection-note">최고속도는 10~600km/h 사이로 입력하세요.</p>
  <p v-else-if="!editingVariant&&!canExport" class="selection-note">편성명과 순방향·역방향 편성을 모두 설정하면 저장할 수 있습니다.</p>
  <details v-if="!editingVariant&&(formations[7].length||formations[3].length)"><summary>편성 데이터 보기</summary><textarea readonly :value="json" aria-label="편성 JSON"></textarea></details>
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
.variant-form{display:grid;gap:8px;border:1px solid #c5a56b;border-radius:7px;padding:10px}.livery-section{display:grid;gap:8px;padding:10px;border:1px solid #344154;border-radius:8px}.livery-add{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;align-items:end;gap:8px}.livery-row{display:flex;align-items:center;gap:6px}.livery-row span{flex:1;min-width:0;overflow-wrap:anywhere}.livery-row small{color:#d8b97e}.formation-form button{cursor:pointer;white-space:nowrap}.formation-form button:disabled{opacity:.45;cursor:default}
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
.formation-form .delete-saved{color:#f0a4a4;border-color:#794047}
</style>
