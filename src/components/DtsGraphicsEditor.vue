<script setup>
import {computed,ref,watch} from 'vue'
import catalog from '../data/dts-graphics.json'
import DtsFormationForm from './DtsFormationForm.vue'
import {cropFromPoints,validSpriteCrop} from '../lib/dts-formation.mjs'
const categories=[{id:'locomotive',label:'기관차·일반열차'},{id:'metro',label:'도시철도'},{id:'wagon',label:'객차·화차'}]
const entries=catalog.entries.map(entry=>{const parts=entry.path.split('/');return {...entry,category:parts[1],family:parts[2],name:parts.at(-1)}})
const category=ref('locomotive'),family=ref('KTX'),query=ref('')
const selectedPath=ref('src/locomotive/KTX/KTX_Eum/KTX_Eum.png')
const zoom=ref(1),width=ref(0),height=ref(0),imageError=ref(false)
const crop=ref({x:0,y:0,w:0,h:0});let dragStart=null
const visibleCrop=computed(()=>validSpriteCrop(crop.value,width.value,height.value))
const cropStyle=computed(()=>({left:crop.value.x*zoom.value+'px',top:crop.value.y*zoom.value+'px',width:crop.value.w*zoom.value+'px',height:crop.value.h*zoom.value+'px'}))
const families=computed(()=>[...new Set(entries.filter(e=>e.category===category.value).map(e=>e.family))].sort((a,b)=>a.localeCompare(b)))
const filtered=computed(()=>{const q=query.value.trim().toLowerCase();return entries.filter(e=>e.category===category.value&&(!family.value||e.family===family.value)&&(!q||e.path.toLowerCase().includes(q)))})
const selected=computed(()=>filtered.value.find(e=>e.path===selectedPath.value)||filtered.value[0]||null)
const rawRoot='https://raw.githubusercontent.com/'+catalog.repository+'/'+catalog.revision+'/'
const sourceUrl=computed(()=>selected.value?rawRoot+selected.value.path.split('/').map(encodeURIComponent).join('/'):'')
const githubUrl=computed(()=>selected.value?'https://github.com/'+catalog.repository+'/blob/'+catalog.revision+'/'+selected.value.path.split('/').map(encodeURIComponent).join('/'):'')
function chooseCategory(value){category.value=value;family.value='';query.value=''}
function onLoad(event){width.value=event.target.naturalWidth;height.value=event.target.naturalHeight;imageError.value=false}
watch(selected,()=>{zoom.value=1;width.value=0;height.value=0;imageError.value=false;crop.value={x:0,y:0,w:0,h:0};dragStart=null})
function point(event){const rect=event.currentTarget.getBoundingClientRect();return {x:(event.clientX-rect.left)/zoom.value,y:(event.clientY-rect.top)/zoom.value}}
function startCrop(event){if(!width.value||!height.value||event.button!==0)return;dragStart=point(event);event.currentTarget.setPointerCapture(event.pointerId)}
function moveCrop(event){if(dragStart)crop.value=cropFromPoints(dragStart,point(event),width.value,height.value)}
function endCrop(event){if(dragStart){moveCrop(event);dragStart=null}}
function cancelCrop(){dragStart=null}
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
  <div class="dts-workspace">
   <div class="dts-picker">
    <label>차량 계열<select v-model="family"><option value="">전체 계열</option><option v-for="item in families" :key="item" :value="item">{{item}}</option></select></label>
    <label>그래픽 검색<input v-model="query" type="search" placeholder="파일명 또는 차량명" /></label>
    <p class="dts-count">{{filtered.length}}개 그래픽</p>
    <div class="dts-results" aria-label="차량 그래픽 선택">
     <button v-for="entry in filtered" :key="entry.path" type="button" :aria-pressed="selected?.path===entry.path" @click="selectedPath=entry.path">
      <strong>{{entry.name}}</strong><span>{{entry.path.split('/').slice(2,-1).join(' / ')}}</span>
     </button>
     <p v-if="!filtered.length">검색 결과가 없습니다.</p>
    </div>
   </div>
   <div class="dts-detail">
    <template v-if="selected">
     <div class="dts-detail-head"><div><h2>{{selected.name}}</h2><p>{{selected.path}}</p></div><a :href="githubUrl" target="_blank" rel="noopener noreferrer">원본 파일</a></div>
     <div class="dts-controls"><span>{{width?width+' × '+height+' px':'원본 불러오는 중'}} · {{Math.ceil(selected.bytes/1024)}} KB</span><div><button v-for="factor in [1,2,3]" :key="factor" type="button" :aria-pressed="zoom===factor" @click="zoom=factor">{{factor}}×</button></div></div>
     <div class="dts-canvas" aria-label="원본 차량 스프라이트 미리보기">
      <div v-if="!imageError" class="sprite-sheet" @pointerdown="startCrop" @pointermove="moveCrop" @pointerup="endCrop" @pointercancel="cancelCrop" @lostpointercapture="cancelCrop">
       <img :key="selected.path" :src="sourceUrl" :alt="selected.name+' 원본 스프라이트'" :style="width?{width:(width*zoom)+'px'}:undefined" draggable="false" @load="onLoad" @error="imageError=true" />
       <span v-if="visibleCrop" class="sprite-selection" :style="cropStyle"></span>
      </div>
      <p v-else>원본 그래픽을 불러오지 못했어요. <a :href="sourceUrl" target="_blank" rel="noopener noreferrer">직접 열기</a></p>
     </div>
     <p class="dts-note">이미지에서 원하는 차량을 드래그하여 편성에 추가할 수 있습니다.</p>
    </template>
    <p v-else>그래픽을 선택하세요.</p>
    <DtsFormationForm v-model:crop="crop" :source-path="selected?.path" :source-url="sourceUrl" :width="width" :height="height" :repository="catalog.repository" :revision="catalog.revision" />
   </div>
  </div>
  <footer>DTS-NewGRF / DTS_World · <a href="https://creativecommons.org/licenses/by-nc-sa/3.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 3.0</a> · 원본 리비전 {{catalog.revision.slice(0,7)}}</footer>
 </section>
</template>
<style scoped>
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
</style>
