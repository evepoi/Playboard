<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {normalizeNodeConfig,NODE_TYPES,PLATFORM_TYPES,TRACK_PLATFORM_TYPES,isStationType,nodePlatformRows,isSidingType,sidingAccessRows,normalizeStationLayout,isTrackLayoutType,STATION_TRACK_MAX} from '../lib/rail-network.mjs'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import RailStationLayoutEditor from './RailStationLayoutEditor.vue'
const props=defineProps({nodes:{type:Array,required:true},network:{type:Object,required:true},busy:Boolean,saveNode:{type:Function,required:true}})
const selected=ref(''),type=ref('station'),platform=ref('unspecified'),platformCount=ref(null),platformTracks=ref([]),stationLayout=ref(normalizeStationLayout({trackCount:2})),sidingCount=ref(1),sidingConnections=ref([]),notice=ref(''),error=ref('')
const rows=computed(()=>nodePlatformRows(props.network,selected.value,platformTracks.value))
const stationType=computed(()=>isStationType(type.value))
const isPassing=computed(()=>type.value==='passing')
const layoutType=computed(()=>isTrackLayoutType(type.value))
const turnbackType=computed(()=>type.value==='turnback')
function resizeLayout(value){const count=Math.max(1,Math.min(STATION_TRACK_MAX,Math.trunc(Number(value)||1)));stationLayout.value=normalizeStationLayout({...stationLayout.value,trackCount:count},type.value)}
function changeType(value){if(value===type.value)return;type.value=value;if(layoutType.value)stationLayout.value=normalizeStationLayout({...stationLayout.value},value)}
const sidingType=computed(()=>isSidingType(type.value))
const sidingRows=computed(()=>sidingAccessRows(props.network,selected.value,sidingConnections.value))
function toggleSiding(row,enabled){
 sidingConnections.value=sidingConnections.value.filter(c=>!(c.sectionId===row.sectionId&&c.trackId===row.trackId&&c.direction===row.direction))
 if(enabled)sidingConnections.value.push({sectionId:row.sectionId,trackId:row.trackId,direction:row.direction})
}
function setPlatform(row,side,value){
 platformTracks.value=platformTracks.value.filter(p=>!(p.sectionId===row.sectionId&&p.trackId===row.trackId&&p.direction===row.direction))
 const entry={sectionId:row.sectionId,trackId:row.trackId,direction:row.direction,left:row.left,right:row.right,[side]:value}
 if(entry.left!=='unspecified'||entry.right!=='unspecified')platformTracks.value.push(entry)
}
const node=computed(()=>props.nodes.find(n=>n.name===selected.value))
const original=ref('')
const currentData=()=>JSON.stringify({type:type.value,platform:platform.value,platformCount:platformCount.value,platformTracks:platformTracks.value,stationLayout:stationLayout.value,sidingCount:sidingCount.value,sidingConnections:sidingConnections.value})
let release
const dirtyForm=computed(()=>original.value!==''&&currentData()!==original.value)
watch(dirtyForm,dirty=>{if(dirty&&!release)release=beginProtectedRequest();else if(!dirty&&release){release();release=null}})
onUnmounted(()=>release?.())
watch(()=>props.nodes,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=nodes[0]?.name??''},{immediate:true})
function loadNode(value){const data=normalizeNodeConfig(value);type.value=data.type;platform.value=data.platform;platformCount.value=data.platformCount;platformTracks.value=data.platformTracks??[];stationLayout.value=data.stationLayout??normalizeStationLayout({trackCount:Math.max(1,...props.network.sections.filter(s=>s.a===value?.name||s.b===value?.name).map(s=>s.trackCount))},data.type);sidingCount.value=data.sidingCount??1;sidingConnections.value=data.sidingConnections??[];original.value=currentData();}
watch(node,(value,previous)=>{loadNode(value);if(value?.name!==previous?.name){notice.value='';error.value=''}},{immediate:true})
function cancelEdit(){loadNode(node.value);error.value='';notice.value=''}
async function save(){if(!node.value||props.busy)return;try{if(stationType.value&&platformCount.value!==null&&platformCount.value!==''&&(!Number.isSafeInteger(Number(platformCount.value))||Number(platformCount.value)<(type.value==='closed'?0:1)))throw Error('승강장 수는 올바른 정수로 입력해 주세요.');if(sidingType.value&&!turnbackType.value&&(!Number.isSafeInteger(Number(sidingCount.value))||Number(sidingCount.value)<1))throw Error('유치선 수를 1 이상의 정수로 입력해 주세요.');await props.saveNode(node.value.name,{type:type.value,platform:platform.value,platformCount:platformCount.value,platformTracks:platformTracks.value,stationLayout:stationLayout.value,sidingCount:turnbackType.value?stationLayout.value.trackCount:sidingCount.value,sidingConnections:sidingConnections.value});notice.value='위치 설정 임시저장 완료 · 자정 발행 대기';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
</script>
<template>
 <section v-if="nodes.length" class="node-editor" aria-label="역·차고지·유치선·웨이포인트 설정">
  <div class="node-header"><strong>역·폐역·차고지·유치선·웨이포인트 설정</strong><span>{{nodes.length}}개 위치</span></div>
  <label>위치<select v-model="selected" aria-label="역·차고지·유치선·웨이포인트 선택"><option v-for="n in nodes" :key="n.name" :value="n.name">{{n.name}}{{n.routes.length>1?' · 공용':''}}</option></select></label>
  <template v-if="node">
   <div class="node-fields">
    <label>유형<select :value="type" aria-label="위치 유형" @change="changeType($event.target.value)"><option v-for="(label,key) in NODE_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="layoutType">선로 수<input type="number" :value="stationLayout.trackCount" min="1" :max="STATION_TRACK_MAX" step="1" aria-label="위치 선로 수" @change="resizeLayout($event.target.value)" /></label>
    <label v-if="stationType">승강장<select v-model="platform" aria-label="승강장 유형"><option v-for="(label,key) in PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="stationType">승강장 수<input type="number" v-model.number="platformCount" :min="type==='closed'?0:1" step="1" aria-label="승강장 수" placeholder="미설정" /></label>
   </div>
   <p v-if="type==='junction'">다른 공용구간에 같은 이름을 작성하면 이 위치에서 연결됩니다.</p>
   <p v-if="isPassing">승객용 승강장 없는 교행·통과 지점입니다. 역내 선로에서 본선·대피선 구분을 지정하세요.</p>
   <p v-if="type==='depot'">차고지는 공용구간의 연결 지점으로 표시됩니다. 차량 배치와 출입은 열차 설정에서 구성합니다.</p>
   <div v-if="sidingType" class="platform-tracks siding-settings">
    <strong>{{NODE_TYPES[type]}} 설정</strong>
    <p>{{type==='turnback'?'종착역 뒤 또는 분기 위치에 연결해 회차할 열차를 대기시키는 시설입니다.':'역이나 웨이포인트에 연결하여 열차를 대기시키는 시설입니다.'}}</p>
    <label v-if="!turnbackType">유치선 수<input type="number" v-model.number="sidingCount" min="1" step="1" aria-label="유치선 수" /></label>
    <strong>입·출고 연결 선로</strong>
    <p>실제 연결된 인접 구간의 선로와 진입·출고 방향을 선택하세요. 본선 최대 4선과는 별도입니다.</p>
    <label v-for="row in sidingRows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="siding-option"><input type="checkbox" :checked="row.enabled" @change="toggleSiding(row,$event.target.checked)" /><span>{{row.direction==='toward'?'진입':'출고'}} · {{row.trackId}}번 선로 · {{row.label}}</span></label>
   </div>
   <RailStationLayoutEditor v-if="layoutType" v-model="stationLayout" :network="network" :name="node.name" :node-type="type" :pass-only="isPassing" :turnback-only="turnbackType" />
   <details v-if="stationType && rows.length && platformTracks.length" class="platform-tracks legacy-platforms"><summary>기존 구간별 승강장 정보</summary>
    <strong>선로·방향별 승강장</strong>
    <p>인접 구간의 선로 번호와 열차 진행 방향 기준으로 좌·우 하차 승강장을 설정하세요.</p>
    <div v-for="row in rows" :key="row.sectionId+':'+row.trackId+':'+row.direction" class="platform-row">
     <span>{{row.trackId}}번 선로 · {{row.label}}</span>
     <label v-for="side in ['left','right']" :key="side">{{side==='left'?'좌측':'우측'}}<select :aria-label="row.trackId+'번 선로 '+row.label+' '+(side==='left'?'좌측':'우측')+' 승강장'" :value="row[side]" @change="setPlatform(row,side,$event.target.value)">
      <option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option>
     </select></label>
    </div>
   </details>
   <div class="node-footer"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" class="error" role="alert">{{error}}</span><button v-if="dirtyForm" type="button" :disabled="busy" @click="cancelEdit">편집 취소</button><button type="button" :disabled="busy" @click="save">위치 저장</button></div>
  </template>
 </section>
</template>
<style scoped>
.node-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}.node-header,.node-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.node-header strong{font-size:15px}.node-header span,.node-footer span,p{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.node-footer button{margin-left:auto}
.node-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}
button{appearance:none;width:auto;min-width:0;min-height:36px;padding:7px 12px;border:1px solid #d8b97e;background:#d8b97e;color:#172131;border-radius:6px;font:600 12px system-ui;white-space:nowrap;box-shadow:none}button:disabled{opacity:.5}.node-footer .error{color:#eda6a6}
.platform-tracks{display:grid;gap:8px;border-top:1px solid #344154;padding-top:12px;min-width:0}.platform-tracks>strong{font:600 13px system-ui;color:#e8edf5}.platform-row{display:grid;grid-template-columns:minmax(0,1fr) repeat(2,minmax(90px,150px));gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #344154}.platform-row>span{font:12px/1.45 system-ui;color:#b9c7d8;overflow-wrap:anywhere}
@media(max-width:450px){.platform-row{grid-template-columns:repeat(2,minmax(0,1fr))}.platform-row>span{grid-column:1/-1}}
.siding-settings>label:not(.siding-option){max-width:180px}.siding-option{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #344154}.siding-option input{appearance:auto;width:16px;height:16px;min-height:0;flex:none;margin:0;padding:0;accent-color:#d8b97e}.siding-option span{overflow-wrap:anywhere}
.legacy-platforms summary{cursor:pointer;color:#aab8ca;font:600 12px system-ui}.legacy-platforms[open] summary{margin-bottom:9px}
</style>
