<script setup>
import {computed,ref,watch} from 'vue'
import DtsSprite from './DtsSprite.vue'
import {validSpriteCrop,bidirectionalFormationExport,spriteRole,reorderFormation} from '../lib/dts-formation.mjs'
const props=defineProps({sourcePath:String,sourceUrl:String,width:Number,height:Number,crop:{type:Object,required:true},repository:String,revision:String,direction:Number,spriteSet:String,directions:Object,chromaKey:{type:Boolean,default:true},signedIn:Boolean,cloudSave:Function,cloudList:Function})

const name=ref(''),vehicleName=ref(''),role=ref('lead'),count=ref(1),formations=ref({7:[],3:[]}),notice=ref('')
const vehicles=computed({get:()=>formations.value[props.direction]||formations.value[7],set:value=>{formations.value[props.direction]=value}})
const countDirection=direction=>formations.value[direction].reduce((sum,row)=>sum+row.count,0)
const canExport=computed(()=>!!name.value.trim()&&formations.value[7].length>0&&formations.value[3].length>0)
const roles=[{id:'lead',label:'선두차'},{id:'middle',label:'중간차'},{id:'tail',label:'후미차'},{id:'engine',label:'기관차'},{id:'wagon',label:'객차·화차'}]
const roleLabel=id=>roles.find(r=>r.id===id)?.label||id
let uid=0
const movingId=ref(null),dropAt=ref(null),formRoot=ref(null)
const cloudBusy=ref(false),cloudNotice=ref(''),cloudRows=ref([]),cloudOpen=ref(false)
let rowPointer=null
watch(()=>[props.sourcePath,props.spriteSet],([path,set])=>{vehicleName.value=set||path?.split('/').at(-1)?.replace(/\.png$/i,'')||''},{immediate:true})
const valid=computed(()=>!!props.sourcePath&&validSpriteCrop(props.crop,props.width,props.height)&&Number.isInteger(count.value)&&count.value>0&&count.value<=100&&vehicleName.value.trim().length>0)
const total=computed(()=>vehicles.value.reduce((sum,row)=>sum+row.count,0))
const json=computed(()=>JSON.stringify(bidirectionalFormationExport(name.value,props.repository,props.revision,formations.value),null,2))
const cropPreview=computed(()=>validSpriteCrop(props.crop,props.width,props.height))

function insertVehicle(data,index){
 if(!data?.sourcePath||data.direction!==7||!validSpriteCrop(data.crop,data.sourceWidth,data.sourceHeight))return
 const row={...data,id:++uid,crop:{...data.crop},directions:Object.fromEntries(Object.entries(data.directions||{}).map(([n,frame])=>[n,{...frame}]))}
 vehicles.value.splice(index,0,row)
 notice.value='편성에 차량을 추가했습니다.'
}
function addVehicle(){
 if(!valid.value)return
 insertVehicle({name:vehicleName.value.trim(),role:role.value,count:count.value,sourcePath:props.sourcePath,sourceUrl:props.sourceUrl,sourceWidth:props.width,sourceHeight:props.height,crop:props.crop,chromaKey:props.chromaKey,direction:7,spriteSet:props.spriteSet,directions:props.directions},vehicles.value.length)
}
function hitDrop(x,y){
 const root=formRoot.value,target=document.elementFromPoint(x,y),slot=target?.closest('[data-dts-drop-index]')
 if(!root||!slot||!root.contains(slot))return null
 const index=Number(slot.dataset.dtsDropIndex)
 return Number.isInteger(index)&&index>=0&&index<=vehicles.value.length?index:null
}
function previewDrop(x,y){dropAt.value=hitDrop(x,y)}
function clearDrop(){dropAt.value=null}
function dropFromPalette(data,x,y){
 const index=hitDrop(x,y)
 if(index!==null)insertVehicle({...data,role:spriteRole(data.spriteSet),count:1},index)
 clearDrop()
}
defineExpose({previewDrop,clearDrop,dropFromPalette})
function startRowDrag(event,row){
 if(event.button!==0||event.target.closest('button,input,select,textarea'))return
 rowPointer={id:row.id,pointerId:event.pointerId,x:event.clientX,y:event.clientY}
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
  const index=hitDrop(event.clientX,event.clientY),from=vehicles.value.findIndex(r=>r.id===rowPointer.id)
  if(index!==null&&from>=0){vehicles.value=reorderFormation(vehicles.value,from,index);notice.value='편성 순서를 변경했습니다.'}
 }
 cancelRowDrag()
}
function cancelRowDrag(){rowPointer=null;movingId.value=null;clearDrop()}
function move(index,direction){const target=index+direction;if(target<0||target>=vehicles.value.length)return;const rows=vehicles.value;[rows[index],rows[target]]=[rows[target],rows[index]]}
function remove(index){vehicles.value.splice(index,1)}
const dateLabel=value=>new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
async function saveCloud(){
 if(!canExport.value||!props.signedIn||!props.cloudSave||cloudBusy.value)return
 cloudBusy.value=true;cloudNotice.value=''
 try{
  const receipt=await props.cloudSave(JSON.parse(json.value))
  cloudNotice.value=receipt.publishedAt?'동일한 편성이 이미 발행되어 있습니다.':'클라우드 임시 저장 완료 · 다음 한국시간 자정 발행 예정'
  if(cloudOpen.value)await refreshCloudRows()
 }catch(error){cloudNotice.value=error.message||'저장을 확인하지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function refreshCloudRows(){
 const data=await props.cloudList();cloudRows.value=Array.isArray(data.formations)?data.formations:[]
}
async function openCloud(){
 if(!props.signedIn||!props.cloudList||cloudBusy.value)return
 if(cloudOpen.value){cloudOpen.value=false;return}
 cloudBusy.value=true;cloudNotice.value=''
 try{await refreshCloudRows();cloudOpen.value=true}catch(error){cloudNotice.value=error.message||'목록을 불러오지 못했습니다.'}
 finally{cloudBusy.value=false}
}
function sheetInfo(path){
 const url='https://raw.githubusercontent.com/'+props.repository+'/'+props.revision+'/'+path.split('/').map(encodeURIComponent).join('/')
 return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve({url,width:image.naturalWidth,height:image.naturalHeight});image.onerror=()=>reject(Error('원본 그래픽을 불러오지 못했습니다.'));image.src=url})
}
async function restoreCloud(row){
 if(cloudBusy.value)return
 const stored=row?.formation
 if(stored?.source?.repository!==props.repository||stored.source.revision!==props.revision){cloudNotice.value='원본 그래픽 리비전이 달라 지금은 불러올 수 없어요.';return}
 if((formations.value[7].length||formations.value[3].length)&&!confirm('현재 편성 초안을 저장된 편성으로 바꿀까요?'))return
 cloudBusy.value=true;cloudNotice.value=''
 try{
  const sources=new Map()
  const read=async(side)=>Promise.all(side.vehicles.map(async row=>{
   if(!sources.has(row.sourcePath))sources.set(row.sourcePath,sheetInfo(row.sourcePath))
   const image=await sources.get(row.sourcePath)
   if(!validSpriteCrop(row.crop,image.width,image.height))throw Error('원본 그래픽 좌표가 올바르지 않습니다.')
   return {...row,id:++uid,sourceUrl:image.url,sourceWidth:image.width,sourceHeight:image.height}
  }))
  const [forward,reverse]=await Promise.all([read(stored.formations.forward),read(stored.formations.reverse)])
  formations.value={7:forward,3:reverse};name.value=stored.name;cloudNotice.value='클라우드 편성을 불러왔습니다.'
 }catch(error){cloudNotice.value=error.message||'편성을 불러오지 못했습니다.'}
 finally{cloudBusy.value=false}
}
async function copyJson(){try{await navigator.clipboard.writeText(json.value);notice.value='편성 JSON을 복사했습니다.'}catch{notice.value='아래 JSON을 직접 선택해서 복사해 주세요.'}}
function downloadJson(){const blob=new Blob([json.value+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(name.value.trim()||'formation').replace(/[^\p{L}\p{N}_-]+/gu,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
</script>
<template>
 <section ref="formRoot" class="formation-form" aria-label="편성 세팅">
  <div class="form-heading"><h2>편성 세팅</h2><span>← {{countDirection(7)}}량 · {{countDirection(3)}}량 →</span></div>
  <label class="form-name">편성명<input v-model="name" placeholder="예: KTX-이음 6량" /></label>
  <div class="track-heading"><strong>{{direction===7?'← 순방향':'역방향 →'}}</strong><span>{{total}}량 편성</span></div>
  <div class="formation-track" role="list" aria-label="차량을 끌어서 연결하는 편성 영역"  :data-dts-drop-index="vehicles.length">
   <div v-if="!vehicles.length" class="track-empty" :class="{'drop-highlight':dropAt===0}">여기에 차량 그래픽을 끌어놓으세요.</div>
   <div v-for="(row,index) in vehicles" :key="row.id" class="track-group" :class="{'drop-highlight':dropAt===index,'dragging':movingId===row.id}" role="listitem" :title="row.name+' · '+row.count+'량'" :aria-label="row.name+' '+row.count+'량 편성 순서 '+(index+1)" :data-dts-drop-index="index" @pointerdown="startRowDrag($event,row)" @pointermove="moveRowDrag" @pointerup="endRowDrag" @pointercancel="cancelRowDrag" @lostpointercapture="cancelRowDrag">
    <DtsSprite v-for="n in row.count" :key="n" :source-url="row.sourceUrl" :crop="row.crop" :source-width="row.sourceWidth" :source-height="row.sourceHeight" :zoom="2" :chroma-key="row.chromaKey" />
   </div>
   <div v-if="vehicles.length" class="track-end" :class="{'drop-highlight':dropAt===vehicles.length}" :data-dts-drop-index="vehicles.length">＋<span>뒤에 연결</span></div>
  </div>
  <div class="vehicle-form">
   <p class="selection-note">원본 7번 차량을 원하는 순서로 선택하거나 드래그하세요. 편성에 필요한 그래픽 정보는 자동으로 적용됩니다.</p>
   <div class="vehicle-fields">
    <label>차량명<input v-model="vehicleName" placeholder="차량명" /></label>
    <label>차량 구분<select v-model="role"><option v-for="r in roles" :key="r.id" :value="r.id">{{r.label}}</option></select></label>
    <label>수량<input v-model.number="count" type="number" min="1" max="100" /></label>
   </div>
   <div class="vehicle-add">
    <div class="sprite-preview" aria-label="선택 그래픽 미리보기"><DtsSprite v-if="cropPreview" :source-url="sourceUrl" :crop="crop" :source-width="width" :source-height="height" :zoom="2" :chroma-key="chromaKey" /><span v-else>차량 영역 미선택</span></div>
    <button type="button" :disabled="!valid" @click="addVehicle">차량 추가</button>
   </div>
  </div>
  <div class="formation-list" aria-label="편성 순서">
   <p v-if="!vehicles.length" class="selection-note">편성에 추가한 차량이 없습니다.</p>
   <div v-for="(row,index) in vehicles" :key="row.id" class="formation-row" :data-dts-drop-index="index" @pointerdown="startRowDrag($event,row)" @pointermove="moveRowDrag" @pointerup="endRowDrag" @pointercancel="cancelRowDrag" @lostpointercapture="cancelRowDrag">
    <strong>{{index+1}}. {{row.name}}</strong><span>{{roleLabel(row.role)}} × {{row.count}}량</span>
    <div><button type="button" :disabled="index===0" aria-label="위로 이동" @click="move(index,-1)">↑</button><button type="button" :disabled="index===vehicles.length-1" aria-label="아래로 이동" @click="move(index,1)">↓</button><button type="button" @click="remove(index)">삭제</button></div>
   </div>
  </div>
  <div class="cloud-actions"><button type="button" class="cloud-save" :disabled="!canExport||!signedIn||cloudBusy" @click="saveCloud">{{cloudBusy?'처리 중…':'클라우드 임시 저장'}}</button><button type="button" :disabled="!signedIn||cloudBusy" @click="openCloud">{{cloudOpen?'저장 목록 접기':'클라우드 저장 목록'}}</button></div>
  <p class="selection-note" v-if="!signedIn">구글 로그인 후 클라우드 임시 저장을 이용할 수 있어요.</p>
  <p class="selection-note">저장한 편성은 매일 한국시간 자정에 공개 GitHub 자료로 발행됩니다.</p>
  <p v-if="cloudNotice" role="status" class="selection-note">{{cloudNotice}}</p>
  <div v-if="cloudOpen" class="cloud-list"><p v-if="!cloudRows.length" class="selection-note">저장된 편성이 없습니다.</p><div v-for="row in cloudRows" :key="row.formationId" class="cloud-row"><div><strong>{{row.formation.name}}</strong><small>{{dateLabel(row.savedAt)}} · {{row.publishedAt?'발행 완료':'자정 발행 예정'}}</small></div><button type="button" :disabled="cloudBusy" @click="restoreCloud(row)">불러오기</button></div></div>
  <div class="export-buttons"><button type="button" :disabled="!canExport" @click="copyJson">양방향 JSON 복사</button><button type="button" :disabled="!canExport" @click="downloadJson">양방향 JSON 저장</button></div>
  <p v-if="!canExport" class="selection-note">순방향과 역방향 편성을 각각 만들면 저장할 수 있습니다.</p>
  <details v-if="formations[7].length||formations[3].length"><summary>편성 데이터 보기</summary><textarea readonly :value="json" aria-label="편성 JSON"></textarea></details>
  <p v-if="notice" role="status" class="selection-note">{{notice}}</p>
  <p class="selection-note">편성에 사용되는 그래픽 정보는 자동으로 기록합니다. 저장소 자동 수정은 하지 않습니다.</p>
 </section>
</template>
<style scoped>
.formation-form{display:grid;gap:12px;min-width:0;padding-top:16px;border-top:1px solid #344154}
.form-heading,.vehicle-add,.export-buttons{display:flex;justify-content:space-between;align-items:center;gap:10px}
.form-heading h2{margin:0;font-size:17px;color:#e8edf5}.form-heading span{font-size:13px;color:#d8b97e}
.formation-form label{display:grid;gap:5px;min-width:0;color:#b9c7d8;font-size:12px}
.formation-form :is(input,select,button,textarea){font:inherit;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:6px;padding:8px;min-width:0;box-sizing:border-box}
.formation-form input,.formation-form select{width:100%}
.formation-form button{cursor:pointer;white-space:nowrap}.formation-form button:disabled{opacity:.45;cursor:default}
.vehicle-form{display:grid;gap:10px;padding:12px;border:1px solid #344154;border-radius:8px;background:#101722}
.vehicle-fields{display:grid;gap:8px;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,.7fr)}
.selection-note{margin:0;color:#aab8ca;font-size:12px;line-height:1.5}
.sprite-preview{display:flex;align-items:center;justify-content:center;min-height:42px;min-width:96px;max-width:100%;overflow:auto;background:#b4b4b4;color:#263444;padding:5px;border-radius:5px;scrollbar-width:none}
.sprite-cell{flex:none;background-repeat:no-repeat;image-rendering:pixelated}
.sprite-preview span{font-size:11px}.sprite-preview::-webkit-scrollbar{display:none}
.formation-list{display:grid;gap:6px}.formation-row{display:flex;align-items:center;gap:10px;padding:8px;border:1px solid #344154;border-radius:6px}
.formation-row strong{font-size:13px;overflow-wrap:anywhere}.formation-row span{color:#b9c7d8;font-size:12px}.formation-row>div{display:flex;gap:4px;margin-left:auto}.formation-row button{font-size:11px;padding:5px}
.export-buttons{justify-content:flex-end}.formation-form summary{cursor:pointer;color:#d8b97e;font-size:12px}
.formation-form textarea{display:block;width:100%;min-height:150px;margin-top:6px;resize:vertical;scrollbar-width:none;white-space:pre}
@media(max-width:1000px){.vehicle-fields{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.vehicle-fields label:first-child{grid-column:1/-1}.formation-row{flex-wrap:wrap}}
.track-heading{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#d8b97e}.track-heading span{color:#aab8ca}
.formation-track{display:flex;align-items:center;min-height:74px;overflow:auto;scrollbar-width:none;min-width:0;border:1px dashed #526177;border-radius:8px;padding:8px;background:#101722;box-sizing:border-box}
.formation-track::-webkit-scrollbar{display:none}
.track-empty{flex:1;min-width:180px;display:grid;place-items:center;color:#aab8ca;font-size:12px;min-height:54px;border-radius:5px}
.track-group{display:flex;align-items:center;flex:none;cursor:grab;min-height:52px;box-sizing:border-box;border-left:2px solid transparent;border-radius:5px}
.track-group:active,.formation-row:active{cursor:grabbing}
.track-group.dragging{opacity:.4}
.drop-highlight{background:#d8b97e20;border-left-color:#d8b97e;outline:1px solid #d8b97e;outline-offset:-1px}
.track-end{align-self:stretch;min-width:64px;display:grid;place-content:center;flex:none;margin-left:6px;border:1px dashed #39485c;border-radius:6px;color:#d8b97e;font-size:16px;text-align:center}
.track-end span{font-size:10px;color:#b9c7d8}
.formation-row,.track-group{cursor:grab;touch-action:none;user-select:none}
.cloud-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.formation-form .cloud-save{background:#304056;color:#f2e3c2;border-color:#c5a56b}.cloud-list{display:grid;gap:6px}.cloud-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border:1px solid #344154;border-radius:6px}.cloud-row>div{display:grid;gap:3px;min-width:0}.cloud-row strong{overflow-wrap:anywhere}.cloud-row small{font-size:11px;color:#aab8ca}
</style>
