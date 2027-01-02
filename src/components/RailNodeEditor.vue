<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {normalizeNodeConfig,NODE_TYPES,isSidingType,sidingAccessRows,normalizeStationLayout,isTrackLayoutType,STATION_TRACK_MAX,directionalStationApproaches,initialRailStationLayout} from '../lib/rail-network.mjs'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import RailStationLayoutEditor from './RailStationLayoutEditor.vue'
import RailStationTileBoard from './RailStationTileBoard.vue'
const props=defineProps({nodes:{type:Array,required:true},network:{type:Object,required:true},models:{type:Array,default:()=>[]},initialName:String,fixedPosition:Boolean,busy:Boolean,saveNode:{type:Function,required:true}})
const emit=defineEmits(['select-position'])
const selected=ref(''),type=ref('station'),transfer=ref('auto'),transferGroup=ref(''),stopMinutes=ref(1),turnMinutes=ref(2),formationAllowed=ref(false),platform=ref('unspecified'),platformCount=ref(null),platformTracks=ref([]),stationLayout=ref(normalizeStationLayout({trackCount:2})),sidingCount=ref(1),sidingConnections=ref([]),notice=ref(''),error=ref('')
const tileBoard=ref(null),showBasics=ref(false),focusedTrack=ref(null),focusedTurnback=ref(null)
function selectTrack(id){focusedTrack.value=id;focusedTurnback.value=null}
function selectTurnback(direction){focusedTrack.value=null;focusedTurnback.value=direction}
watch(()=>stationLayout.value.trackCount,count=>{if(focusedTrack.value>count)focusedTrack.value=null})
const isPassing=computed(()=>type.value==='passing')
const nodeTypes=computed(()=>Object.fromEntries(Object.entries(NODE_TYPES).filter(([key])=>key!=='turnback'||type.value==='turnback')))
const layoutType=computed(()=>isTrackLayoutType(type.value))
const approachSummary=computed(()=>['up','down'].map(direction=>({direction,sections:directionalStationApproaches(props.network,selected.value,direction)})))
const turnbackType=computed(()=>type.value==='turnback')
function resizeLayout(value){const count=Math.max(1,Math.min(STATION_TRACK_MAX,Math.trunc(Number(value)||1)));stationLayout.value=normalizeStationLayout({...stationLayout.value,trackCount:count},type.value)}
function changeType(value){if(value===type.value)return;type.value=value;if(layoutType.value)stationLayout.value=normalizeStationLayout({...stationLayout.value},value)}
const sidingType=computed(()=>isSidingType(type.value))
const sidingRows=computed(()=>sidingAccessRows(props.network,selected.value,sidingConnections.value))
function toggleSiding(row,enabled){
 sidingConnections.value=sidingConnections.value.filter(c=>!(c.sectionId===row.sectionId&&c.trackId===row.trackId&&c.direction===row.direction))
 if(enabled)sidingConnections.value.push({sectionId:row.sectionId,trackId:row.trackId,direction:row.direction})
}
const node=computed(()=>props.nodes.find(n=>n.name===selected.value))
const original=ref('')
const transferGroupNames=computed(()=>[...new Set(props.nodes.map(n=>n.transferGroup).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')))
const currentData=()=>JSON.stringify({type:type.value,transfer:transfer.value,transferGroup:transferGroup.value,stopMinutes:stopMinutes.value,turnMinutes:turnMinutes.value,formationAllowed:formationAllowed.value,platform:platform.value,platformCount:platformCount.value,platformTracks:platformTracks.value,stationLayout:stationLayout.value,sidingCount:sidingCount.value,sidingConnections:sidingConnections.value})
function nonTransferData(value){const data=JSON.parse(value);delete data.transfer;delete data.transferGroup;return JSON.stringify(data)}
let release
const dirtyForm=computed(()=>original.value!==''&&currentData()!==original.value)
watch(dirtyForm,dirty=>{if(dirty&&!release)release=beginProtectedRequest();else if(!dirty&&release){release();release=null}})
onUnmounted(()=>release?.())
watch(()=>props.nodes,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=nodes.find(n=>n.name===props.initialName)?.name??nodes[0]?.name??''},{immediate:true})
function loadNode(value){const data=normalizeNodeConfig(value);type.value=data.type;transfer.value=data.transfer===true?'yes':data.transfer===false?'no':'auto';transferGroup.value=data.transferGroup??'';stopMinutes.value=data.stopMinutes??1;turnMinutes.value=data.turnMinutes??2;formationAllowed.value=data.formationAllowed??data.type==='depot';platform.value=data.platform;platformCount.value=data.platformCount;platformTracks.value=data.platformTracks??[];stationLayout.value=data.stationLayout??initialRailStationLayout(props.network,value?.name,data.type);sidingCount.value=data.sidingCount??1;sidingConnections.value=data.sidingConnections??[];original.value=currentData();}
watch(node,(value,previous)=>{loadNode(value);if(value?.name!==previous?.name){notice.value='';error.value=''}},{immediate:true})
watch(selected,name=>emit('select-position',name),{immediate:true})
function changeSelected(name){if(dirtyForm.value&&!confirm('편집 중인 내용을 취소할까요?'))return;selected.value=name}
function cancelEdit(){loadNode(node.value);error.value='';notice.value=''}
async function save(){if(!node.value||props.busy)return;try{if(['station','construction'].includes(type.value)&&(!Number.isInteger(stopMinutes.value)||stopMinutes.value<1||stopMinutes.value>120||!Number.isInteger(turnMinutes.value)||turnMinutes.value<1||turnMinutes.value>120))throw Error('정차·회차시간은 1~120분으로 입력해 주세요.');if(sidingType.value&&!turnbackType.value&&(!Number.isSafeInteger(Number(sidingCount.value))||Number(sidingCount.value)<1))throw Error('유치선 수를 1 이상의 정수로 입력해 주세요.');const transferOnly=original.value!==''&&currentData()!==original.value&&nonTransferData(currentData())===nonTransferData(original.value);if(tileBoard.value&&!transferOnly)stationLayout.value=tileBoard.value.prepareLayout();await props.saveNode(node.value.name,{type:type.value,...(transfer.value==='auto'?{}:{transfer:transfer.value==='yes'}),...(['station','construction'].includes(type.value)&&transfer.value!=='no'&&transferGroup.value.trim()?{transferGroup:transferGroup.value.trim()}:{}),...(['station','construction'].includes(type.value)?{stopMinutes:stopMinutes.value,turnMinutes:turnMinutes.value}:{}),...(['station','construction','depot'].includes(type.value)?{formationAllowed:formationAllowed.value}:{}),platform:platform.value,platformCount:platformCount.value,platformTracks:platformTracks.value,stationLayout:stationLayout.value,sidingCount:turnbackType.value?stationLayout.value.trackCount:sidingCount.value,sidingConnections:sidingConnections.value},{transferOnly});notice.value='위치 설정 임시저장 완료 · 자정 발행 대기';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
defineExpose({hasUnsavedChanges:()=>dirtyForm.value})
</script>
<template>
 <section v-if="nodes.length" class="node-editor" aria-label="역·차고지·유치선·웨이포인트 설정">
  <div v-if="!fixedPosition" class="node-header"><strong>역·폐역·차고지·유치선·웨이포인트 설정</strong><span>{{nodes.length}}개 위치</span></div>
  <label v-if="!fixedPosition">위치<select :value="selected" aria-label="역·차고지·유치선·웨이포인트 선택" @change="changeSelected($event.target.value);$event.target.value=selected"><option v-for="n in nodes" :key="n.name" :value="n.name">{{n.name}}{{n.routes.length>1?' · 공용':''}}</option></select></label>
  <template v-if="node">
   <RailStationTileBoard ref="tileBoard" v-if="fixedPosition&&layoutType" v-model="stationLayout" :node="node" :node-type="type" :network="network" :selected-track="focusedTrack" :busy="busy" :notice="notice" :error="error" @apply="save" @select-track="selectTrack" @select-turnback="selectTurnback" @select-station="showBasics=true" />
   <div v-if="fixedPosition" class="station-quick-actions"><button type="button" :aria-expanded="showBasics" @click="showBasics=!showBasics">{{showBasics?'기본 설정 접기':'역 기본 설정'}}</button><button v-if="layoutType" type="button" @click="selectTurnback('up')">{{approachSummary[0].sections.map(s=>s.name).join(' · ')||'상행'}} 회차선</button><button v-if="layoutType" type="button" @click="selectTurnback('down')">{{approachSummary[1].sections.map(s=>s.name).join(' · ')||'하행'}} 회차선</button></div>
   <div class="station-basic-fields" v-show="!fixedPosition||showBasics||!layoutType">
   <div class="node-fields">
    <label>유형<select :value="type" aria-label="위치 유형" @change="changeType($event.target.value)"><option v-for="(label,key) in nodeTypes" :key="key" :value="key" :disabled="key==='turnback'">{{key==='turnback'?'기존 회차유치선':label}}</option></select></label>
    <label v-if="type==='station'">환승역<select v-model="transfer" aria-label="환승역 설정"><option value="auto">자동 (공용구간 연결)</option><option value="yes">환승역</option><option value="no">일반역</option></select></label>
    <label v-if="type==='station'&&transfer!=='no'">환승 그룹<input v-model="transferGroup" list="rail-transfer-group-names" maxlength="60" placeholder="예: 대곡" aria-label="환승 그룹"/><datalist id="rail-transfer-group-names"><option v-for="name in transferGroupNames" :key="name" :value="name"/></datalist></label>
    <label v-if="type==='station'||type==='depot'">편성 작업 허용<select v-model="formationAllowed"><option :value="false">허용 안 함</option><option :value="true">편성 작업 가능</option></select></label><label v-if="type==='station'||type==='construction'">기본 정차시간 (분)<input v-model.number="stopMinutes" type="number" min="1" max="120" /></label><label v-if="type==='station'||type==='construction'">기본 회차 대기시간 (분)<input v-model.number="turnMinutes" type="number" min="1" max="120" /></label>
    <label v-if="layoutType">역내 선로 수<input type="number" :value="stationLayout.trackCount" min="1" :max="STATION_TRACK_MAX" step="1" aria-label="위치 선로 수" @change="resizeLayout($event.target.value)" /></label>
   </div>
   <div v-if="layoutType" class="approach-summary"><span v-for="side in approachSummary" :key="side.direction">{{side.direction==='up'?'상행':'하행'}} 연결 본선: {{side.sections.length?side.sections.map(s=>s.name+' '+s.trackCount+'선').join(' · '):'없음'}}</span><small>역내 선로 수는 앞뒤 본선 수와 별도로 설정됩니다. 단선만 통과하는 역이면 역내 1선, 대피·유치선이 있으면 필요한 선로 수를 추가하세요.</small></div>
   <p v-if="type==='station'&&transfer!=='no'">선로가 독립된 역은 각각 다른 이름으로 등록하고 같은 환승 그룹을 지정하세요. 도식화에서 가까이 배치되며 열차 경로는 연결되지 않습니다.</p>
   <p v-if="type==='station'&&node.routes.length>1">공용 선로 연결: {{node.routes.join(' · ')}}.</p>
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
   </div>
   <RailStationLayoutEditor v-if="layoutType&&(!fixedPosition||showBasics||focusedTrack!==null)" v-model="stationLayout" :network="network" :models="models" :name="node.name" :node-type="type" :pass-only="isPassing" :turnback-only="turnbackType" hide-turnbacks :compact="fixedPosition" :focused-track="focusedTrack" :show-general="showBasics" />
   <RailStationLayoutEditor v-if="fixedPosition&&layoutType&&focusedTurnback" v-model="stationLayout" :network="network" :models="models" :name="node.name" :node-type="type" turnbacks-only compact :focused-turnback="focusedTurnback" />
   <div class="node-footer"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" class="error" role="alert">{{error}}</span><button v-if="dirtyForm" type="button" :disabled="busy" @click="cancelEdit">편집 취소</button><button type="button" :disabled="busy" @click="save">위치 저장</button></div>
  </template>
 </section>
</template>
<style scoped>
.station-basic-fields{display:grid;gap:10px}.station-quick-actions{display:flex;flex-wrap:wrap;gap:6px}.station-quick-actions button{background:#253347;color:#e8edf5;border:1px solid #45546a}

.node-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}.node-header,.node-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.node-header strong{font-size:15px}.node-header span,.node-footer span,p{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.node-footer button{margin-left:auto}
.approach-summary{display:flex;flex-wrap:wrap;gap:6px 12px;padding:8px;background:#101722;border-radius:6px;color:#b9c7d8;font-size:12px}.approach-summary small{flex:1 0 100%;color:#aab8ca;font:11px/1.4 system-ui}.node-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}
button{appearance:none;width:auto;min-width:0;min-height:36px;padding:7px 12px;border:1px solid #d8b97e;background:#d8b97e;color:#172131;border-radius:6px;font:600 12px system-ui;white-space:nowrap;box-shadow:none}button:disabled{opacity:.5}.node-footer .error{color:#eda6a6}
.platform-tracks{display:grid;gap:8px;border-top:1px solid #344154;padding-top:12px;min-width:0}.platform-tracks>strong{font:600 13px system-ui;color:#e8edf5}.platform-row{display:grid;grid-template-columns:minmax(0,1fr) repeat(2,minmax(90px,150px));gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid #344154}.platform-row>span{font:12px/1.45 system-ui;color:#b9c7d8;overflow-wrap:anywhere}
@media(max-width:450px){.platform-row{grid-template-columns:repeat(2,minmax(0,1fr))}.platform-row>span{grid-column:1/-1}}
.siding-settings>label:not(.siding-option){max-width:180px}.siding-option{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid #344154}.siding-option input{appearance:auto;width:16px;height:16px;min-height:0;flex:none;margin:0;padding:0;accent-color:#d8b97e}.siding-option span{overflow-wrap:anywhere}
.legacy-platforms summary{cursor:pointer;color:#aab8ca;font:600 12px system-ui}.legacy-platforms[open] summary{margin-bottom:9px}
</style>
