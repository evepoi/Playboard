<script setup>
import {computed,ref,watch} from 'vue'
import catalog from '../data/dts-graphics.json'
import DtsFormationForm from './DtsFormationForm.vue'
import RailFleetPreview from './RailFleetPreview.vue'
import RailOperationsEditor from './RailOperationsEditor.vue'
import DtsSprite from './DtsSprite.vue'
import {lampReferenceFrame} from '../lib/rail-coupling.mjs'
import {validSpriteCrop} from '../lib/dts-formation.mjs'
import {parseSideSpriteSets,relatedGraphicScripts} from '../lib/dts-side-sprites.mjs'
const props=defineProps({signedIn:Boolean,viewerKey:String,cloudSave:Function,cloudList:Function,cloudDelete:Function})
const categories=[{id:'locomotive',label:'기관차·일반열차'},{id:'metro',label:'도시철도'},{id:'wagon',label:'객차·화차'}]
const entries=catalog.entries.map(entry=>{const parts=entry.path.split('/');return {...entry,category:parts[1],family:parts[2],name:parts.at(-1)}})
const formationMode=ref('fixed'),manualVariantEditing=ref(false)
function selectGraphicPath(path){const entry=entries.find(e=>e.path===path);if(!entry)return;category.value=entry.category;family.value=entry.family;query.value='';selectedPath.value=path}
const category=ref('locomotive'),family=ref('KTX'),query=ref(''),savedVersion=ref(0)
const selectedPath=ref('src/locomotive/KTX/KTX_Eum/KTX_Eum.png')
const chromaKey=ref(true),formationForm=ref(null),dragGhost=ref(null)
let pointerDrag=null
const zoom=ref(2),width=ref(0),height=ref(0),imageError=ref(false),loading=ref(false),definitionError=ref(false)
const sets=ref([]),selectedSetId=ref('')
const families=computed(()=>[...new Set(entries.filter(e=>e.category===category.value).map(e=>e.family))].sort((a,b)=>a.localeCompare(b)))
const filtered=computed(()=>{const q=query.value.trim().toLowerCase();return entries.filter(e=>e.category===category.value&&(!family.value||e.family===family.value)&&(!q||e.path.toLowerCase().includes(q)))})
const selected=computed(()=>filtered.value.find(e=>e.path===selectedPath.value)||filtered.value[0]||null)
const rawRoot='https://raw.githubusercontent.com/'+catalog.repository+'/'+catalog.revision+'/'
const rawUrl=path=>rawRoot+path.split('/').map(encodeURIComponent).join('/')
const sourceUrl=computed(()=>selected.value?rawUrl(selected.value.path):'')
const githubUrl=computed(()=>selected.value?'https://github.com/'+catalog.repository+'/blob/'+catalog.revision+'/'+selected.value.path.split('/').map(encodeURIComponent).join('/'):'')
const visibleSets=computed(()=>sets.value.map(set=>({...set,directions:Object.fromEntries(Object.entries(set.directions).filter(([n,f])=>n==='7'&&validSpriteCrop(f,width.value,height.value)))})).filter(set=>Object.keys(set.directions).length))
const activeSet=computed(()=>visibleSets.value.find(set=>set.id===selectedSetId.value)||visibleSets.value[0]||null)
const scriptCache=new Map();let lookup=0
function chooseCategory(value){if(category.value!==value){category.value=value;family.value='';query.value=''}}
let listCache=null,listInFlight=null,listGeneration=0
function clearListCache(){listCache=null;listInFlight=null;listGeneration++}
function listSaved(force=false){
 if(!props.signedIn||!props.cloudList)return Promise.resolve({formations:[]})
 if(listInFlight)return listInFlight
 if(listCache&&!force)return Promise.resolve(listCache)
 const generation=listGeneration
 const promise=Promise.resolve().then(()=>props.cloudList()).then(data=>{if(generation===listGeneration)listCache=data;return data}).finally(()=>{if(listInFlight===promise)listInFlight=null})
 listInFlight=promise;return promise
}
async function saveSaved(payload){const receipt=await props.cloudSave(payload);clearListCache();savedVersion.value++;return receipt}
async function deleteSaved(id,savedAt){const receipt=await props.cloudDelete(id,savedAt);clearListCache();savedVersion.value++;return receipt}
watch(()=>[props.signedIn,props.viewerKey],clearListCache)
function onLoad(event){width.value=event.target.naturalWidth;height.value=event.target.naturalHeight;imageError.value=false}
function selectSide(set){selectedSetId.value=set.id}
function paletteData(set){
 const frame=set.directions[7];if(!selected.value||!frame)return null
 return {name:set.id,sourcePath:selected.value.path,sourceUrl:sourceUrl.value,sourceWidth:width.value,sourceHeight:height.value,crop:{...frame},direction:7,spriteSet:set.id,directions:{7:{...frame}},chromaKey:chromaKey.value,lampReferenceCrop:lampReferenceFrame(sets.value,set.id)}
}
function keyboardSelect(event,set){if(event.detail!==0)return;const data=paletteData(set);if(data){selectSide(set);formationForm.value?.addFromPalette(data)}}
function startVehicleDrag(event,set){
 const data=paletteData(set);if(!data||event.button!==0)return
 selectSide(set)
 pointerDrag={pointerId:event.pointerId,x:event.clientX,y:event.clientY,data}
 event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId)
}
function moveVehicleDrag(event){
 if(!pointerDrag||event.pointerId!==pointerDrag.pointerId)return
 if(!dragGhost.value&&Math.hypot(event.clientX-pointerDrag.x,event.clientY-pointerDrag.y)<5)return
 dragGhost.value={...pointerDrag.data,x:event.clientX,y:event.clientY}
 formationForm.value?.previewDrop(event.clientX,event.clientY)
}
function endVehicleDrag(event){
 if(!pointerDrag||event.pointerId!==pointerDrag.pointerId)return
 if(dragGhost.value||Math.hypot(event.clientX-pointerDrag.x,event.clientY-pointerDrag.y)>=5)formationForm.value?.dropFromPalette(pointerDrag.data,event.clientX,event.clientY)
 else formationForm.value?.addFromPalette(pointerDrag.data)
 cancelVehicleDrag()
}
function cancelVehicleDrag(){pointerDrag=null;dragGhost.value=null;formationForm.value?.clearDrop()}
async function fetchScript(path){
 if(!scriptCache.has(path)){
  const promise=fetch(rawUrl(path)).then(r=>{if(!r.ok)throw Error('PNML unavailable');return r.text()}).catch(error=>{scriptCache.delete(path);throw error})
  scriptCache.set(path,promise)
 }
 return scriptCache.get(path)
}
watch(selected,async entry=>{
 const request=++lookup;zoom.value=2;width.value=0;height.value=0;imageError.value=false;definitionError.value=false;sets.value=[];selectedSetId.value=''
 if(!entry){loading.value=false;return}
 loading.value=true
 try{
  const matches=[];let foundDepth=0,failed=false
  for(const path of relatedGraphicScripts(entry.path,catalog.graphicScripts)){
   if(request!==lookup)return
   const depth=path.split('/').length
   if(foundDepth&&depth<foundDepth)break
   try{const source=await fetchScript(path)
    for(const set of parseSideSpriteSets(source,entry.path,catalog.templateSource))if(!matches.some(s=>s.id===set.id)){matches.push(set);foundDepth=depth}
   }catch{failed=true}
  }
  if(request===lookup){sets.value=matches;definitionError.value=failed&&!matches.length}
 }catch{if(request===lookup)definitionError.value=true}
 finally{if(request===lookup)loading.value=false}
},{immediate:true})
</script>
<template>
 <section class="dts-library" aria-label="DTS 원본 그래픽 목록">
  <header class="dts-header">
   <div><strong>DTS World 그래픽</strong><p>원본 PNG {{entries.length}}개 · 도색 및 보조 그래픽 포함</p></div>
   <a href="https://github.com/DTS-NewGRF/DTS_World" target="_blank" rel="noopener noreferrer">DTS 원본</a>
  </header>
  <div class="dts-tabs" role="group" aria-label="차량 분류">
   <button v-for="item in categories" :key="item.id" type="button" :aria-pressed="category===item.id" @click="chooseCategory(item.id)">{{item.label}} <small>{{entries.filter(e=>e.category===item.id).length}}</small></button>
  </div>
  <RailFleetPreview :signed-in="props.signedIn" :viewer-key="props.viewerKey" :cloud-list="listSaved" :cloud-delete="props.cloudDelete?deleteSaved:undefined" :saved-version="savedVersion" />
  <div class="dts-mode" role="group" aria-label="개별 편성 방식"><button type="button" :disabled="manualVariantEditing" :aria-pressed="formationMode==='fixed'" @click="formationMode='fixed'">고정·단편성</button><button type="button" :disabled="manualVariantEditing" :aria-pressed="formationMode==='free'" @click="formationMode='free'">자유편성</button></div>
  <div class="dts-workspace">
   <div class="dts-picker">
    <label>차량 계열<select v-model="family"><option value="">전체 계열</option><option v-for="item in families" :key="item" :value="item">{{item}}</option></select></label>
    <label>그래픽 검색<input v-model="query" type="search" placeholder="파일명 또는 차량명" /></label>
    <p class="dts-count">{{filtered.length}}개 그래픽</p>
    <div class="dts-results" aria-label="차량 그래픽 선택">
     <button v-for="entry in filtered" :key="entry.path" type="button" :aria-pressed="selected?.path===entry.path" @click="selectedPath=entry.path">
      <strong :title="entry.path">{{entry.name}}</strong>
     </button>
     <p v-if="!filtered.length">검색 결과가 없습니다.</p>
    </div>
   </div>
   <div class="dts-detail">
    <template v-if="selected">
     <div class="dts-detail-head"><h2 :title="selected.path">{{selected.name}}</h2><a :href="githubUrl" target="_blank" rel="noopener noreferrer">원본 파일</a></div>
     <div class="dts-controls"><div><label class="chroma-toggle"><input v-model="chromaKey" type="checkbox" /> 파란 배경 제거</label><button v-for="factor in [1,2,3]" :key="factor" type="button" :aria-pressed="zoom===factor" @click="zoom=factor">{{factor}}×</button></div></div>
     <img class="source-probe" :key="selected.path" :src="sourceUrl" alt="" aria-hidden="true" @load="onLoad" @error="imageError=true" />
     <div class="dts-canvas" aria-label="원본 7번 차량 스프라이트">
      <p v-if="loading">원본 PNML 방향 정의 불러오는 중…</p>
      <p v-else-if="imageError||definitionError">원본 그래픽 또는 방향 정의를 불러오지 못했어요. <a :href="githubUrl" target="_blank" rel="noopener noreferrer">원본 확인</a></p>
      <p v-else-if="!width">원본 이미지 불러오는 중…</p>
      <p v-else-if="!visibleSets.length">선택 가능한 7번 그래픽 정의가 없습니다. 로고·마스크 등 보조 그래픽일 수 있습니다.</p>
      <div v-else class="side-list">
       <button v-for="set in visibleSets" :key="set.id" type="button" class="side-option" :title="set.id" :aria-label="set.id+' 7번 선택'" :aria-pressed="activeSet?.id===set.id" @pointerdown="startVehicleDrag($event,set)" @pointermove="moveVehicleDrag" @pointerup="endVehicleDrag" @pointercancel="cancelVehicleDrag" @lostpointercapture="cancelVehicleDrag" @click="keyboardSelect($event,set)">
        <DtsSprite :source-url="sourceUrl" :crop="set.directions[7]" :source-width="width" :source-height="height" :zoom="zoom" :chroma-key="chromaKey" />
       </button>
      </div>
     </div>
     <p class="dts-note">차량 이미지를 원하는 편성 영역에 드래그하세요. 클릭하면 선택한 편성에 연결됩니다.</p>
    </template>
    <p v-else>그래픽을 선택하세요.</p>
    <DtsFormationForm ref="formationForm" :mode="formationMode" @select-source="selectGraphicPath" @manual-edit="manualVariantEditing=$event" :signed-in="props.signedIn" :cloud-save="props.cloudSave?saveSaved:undefined" :cloud-list="props.cloudList?listSaved:undefined" :cloud-delete="props.cloudDelete?deleteSaved:undefined" :saved-version="savedVersion" :repository="catalog.repository" :revision="catalog.revision" :source-path="selected?.path" />
   </div>
  </div>
  <RailOperationsEditor :signed-in="props.signedIn" :viewer-key="props.viewerKey" :cloud-list="listSaved" :cloud-save="props.cloudSave?saveSaved:undefined" :saved-version="savedVersion" />
  <Teleport to="body"><div v-if="dragGhost" class="dts-drag-ghost" :style="{left:dragGhost.x+8+'px',top:dragGhost.y+8+'px'}"><DtsSprite :source-url="dragGhost.sourceUrl" :crop="dragGhost.crop" :source-width="dragGhost.sourceWidth" :source-height="dragGhost.sourceHeight" :zoom="2" :chroma-key="dragGhost.chromaKey" /></div></Teleport>
  <footer>DTS-NewGRF / DTS_World · <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 3.0</a> · 원본 리비전 {{catalog.revision.slice(0,7)}}</footer>
 </section>
</template>
<style scoped>
.dts-mode{display:flex;gap:8px;flex-wrap:wrap}.dts-mode button{padding:7px 12px;color:#b9c7d8;background:#202c3d;border:1px solid #39485c;border-radius:6px;white-space:nowrap;cursor:pointer;font:inherit}.dts-mode button[aria-pressed=true]{color:#f2e3c2;border-color:#c5a56b;background:#304056}
.dts-library{display:grid;gap:14px;min-width:0;color:#e8edf5}
.dts-header,.dts-detail-head,.dts-controls{display:flex;justify-content:space-between;align-items:center;gap:12px;min-width:0}
.dts-header strong{font-size:17px;color:#f2e3c2}.dts-header p,.dts-detail-head p,.dts-note,.dts-count,.dts-library footer{margin:0;color:#aab8ca;font-size:12px;overflow-wrap:anywhere}
.dts-header a,.dts-detail a,.dts-library footer a{color:#d8b97e;text-decoration:none}
.dts-tabs{display:flex;flex-wrap:wrap;gap:8px}
.dts-library button,.dts-library select,.dts-library input{font:inherit;color:#e8edf5;background:#202c3d;border:1px solid #39485c;border-radius:7px;padding:8px 10px;min-width:0;box-sizing:border-box}
.dts-library button{cursor:pointer}.dts-library button[aria-pressed=true]{background:#304056;color:#f2e3c2;border-color:#c5a56b}
.dts-library button:focus-visible,.dts-library select:focus-visible,.dts-library input:focus-visible{outline:2px solid #d8b97e;outline-offset:2px}
.dts-tabs small{color:#b9c7d8;font-variant-numeric:tabular-nums}
.dts-workspace{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:14px;min-width:0;align-items:start}
.dts-picker,.dts-detail{display:grid;gap:10px;padding:14px;min-width:0;background:#172131;border:1px solid #344154;border-radius:10px}
.dts-picker label{display:grid;gap:5px;color:#b9c7d8;font-size:12px}
.dts-results{display:grid;gap:5px;max-height:55vh;overflow:auto;scrollbar-width:none}
.dts-results button{display:grid;gap:3px;width:100%;text-align:left;overflow-wrap:anywhere}
.dts-results strong{font-size:12px}.dts-results span{font-size:10px;color:#aab8ca}
.dts-detail-head h2{font-size:16px;margin:0;overflow-wrap:anywhere}
.dts-detail-head>div{min-width:0}.dts-detail-head a{white-space:nowrap;font-size:12px}
.dts-controls{font-size:12px;color:#b9c7d8;flex-wrap:wrap}
.dts-controls>div{display:flex;gap:4px}.dts-controls button{padding:5px 10px}
.dts-canvas{overflow:auto;min-width:0;min-height:250px;max-height:65vh;background:#b4b4b4;border-radius:8px;padding:14px;scrollbar-width:none}
.sprite-sheet{position:relative;display:inline-block;vertical-align:top;line-height:0;touch-action:none;cursor:crosshair;user-select:none}
.sprite-selection{position:absolute;box-sizing:border-box;border:2px solid #ffcb56;background:#ffd45d30;pointer-events:none}
.dts-canvas img{display:block;max-width:none;height:auto;image-rendering:pixelated}
.dts-canvas p{color:#273344}.dts-canvas a{color:#273344;text-decoration:underline}
.dts-results::-webkit-scrollbar,.dts-canvas::-webkit-scrollbar{display:none}
@media(max-width:1000px){.dts-workspace{grid-template-columns:minmax(0,1fr)}.dts-results{max-height:220px}}
.source-probe{position:absolute;width:1px;height:1px;visibility:hidden;pointer-events:none}
.dts-canvas{background:#101722;height:auto;min-height:0;padding:8px}
.dts-canvas p{color:#b9c7d8}.dts-canvas a{color:#d8b97e}
.side-list{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.side-option{display:grid;place-items:center;padding:8px;min-height:42px;flex:none}
.side-sprite{display:block;background-repeat:no-repeat;image-rendering:pixelated;max-width:none}

.chroma-toggle{display:flex;align-items:center;gap:5px;white-space:nowrap;font-size:12px}.chroma-toggle input{margin:0;width:14px;height:14px;accent-color:#d8b97e;padding:0}
.side-option{cursor:grab;touch-action:none;user-select:none}.side-option:active{cursor:grabbing}
.dts-drag-ghost{position:fixed;pointer-events:none;z-index:1000;opacity:.88;padding:3px;border:1px solid #d8b97e;background:#202c3dcc;border-radius:5px}
</style>
