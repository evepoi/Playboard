<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {normalizeStationLayout,initialRailStationLayout,railExplicitApproach,NODE_TYPES,STATION_TRACK_MAX,railStationDirectionLabel} from '../lib/rail-network.mjs'
import {defaultRailApproachLinks} from '../lib/rail-preview-geometry.mjs'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import RailStationLayoutEditor from './RailStationLayoutEditor.vue'
const props=defineProps({network:Object,initialName:String,busy:Boolean,saveNode:Function})
const emit=defineEmits(['select-position'])
const positions=computed(()=>props.network.stations.filter(n=>['station','construction','closed','passing','junction'].includes(n.type)))
const selected=ref(''),selectedEdge=ref(''),draft=ref(null),original=ref(''),armed=ref(null),notice=ref(''),error=ref('')
const node=computed(()=>positions.value.find(n=>n.name===selected.value))
const approaches=computed(()=>props.network.sections.filter(e=>e.a===selected.value||e.b===selected.value))
const edge=computed(()=>approaches.value.find(e=>e.id===selectedEdge.value))
const other=e=>e.a===selected.value?e.b:e.a
const manualFor=e=>railExplicitApproach(draft.value,e.id)!==null
const tracks=computed(()=>draft.value?.tracks?.filter(t=>!['siding','turnback'].includes(t.role)&&t.end!=='terminal')??[])
const manual=computed(()=>edge.value&&manualFor(edge.value))
const links=computed(()=>!edge.value||!draft.value?[]:railExplicitApproach(draft.value,edge.value.id)??defaultRailApproachLinks({...node.value,stationLayout:draft.value},edge.value,props.network.sections))
const height=computed(()=>Math.max(176,Math.max(tracks.value.length,edge.value?.trackCount??0)*32+48))
const laneY=i=>24+i*32
const sectionY=i=>24+i*(height.value-48)/Math.max(1,(edge.value?.trackCount??1)-1)+(edge.value?.trackCount===1?(height.value-48)/2:0)
const leftY=id=>laneY(tracks.value.findIndex(t=>t.id===id))
const rightY=id=>sectionY(edge.value.tracks.findIndex(t=>t.id===id))
function linkPath(l){const a=leftY(l.stationTrackId),b=rightY(l.trackId);return 'M 170 '+a+' C 270 '+a+' 350 '+b+' 450 '+b}
function directionText(track){if(track.direction==='both')return '양방향';return '→ '+(track.direction==='forward'?edge.value.b:edge.value.a)}
function load(n){if(!n){draft.value=null;original.value='';return}
 let d=n.stationLayout??initialRailStationLayout(props.network,n.name,n.type)
 if(!n.stationLayout&&['station','construction','closed'].includes(n.type)&&['high','low','mixed'].includes(n.platform))d=normalizeStationLayout({...d,tracks:d.tracks.map(t=>({...t,left:n.platform}))},n.type)
 draft.value=normalizeStationLayout(d,n.type);original.value=JSON.stringify(draft.value);armed.value=null
 if(!approaches.value.some(e=>e.id===selectedEdge.value))selectedEdge.value=approaches.value[0]?.id??''
}
watch(positions,rows=>{if(!rows.some(n=>n.name===selected.value))selected.value=rows.find(n=>n.name===props.initialName)?.name??rows[0]?.name??''},{immediate:true})
watch(node,(n,old)=>{load(n);if(n?.name!==old?.name){notice.value='';error.value=''}},{immediate:true})
watch(selectedEdge,()=>armed.value=null)
watch(selected,name=>emit('select-position',name),{immediate:true})
const dirty=computed(()=>!!draft.value&&JSON.stringify(draft.value)!==original.value)
let release
watch(dirty,v=>{if(v&&!release)release=beginProtectedRequest();else if(!v&&release){release();release=null}})
onUnmounted(()=>release?.())
function switchNode(value){if(dirty.value&&!confirm('편집 중인 배선을 취소할까요?'))return;selected.value=value;selectedEdge.value=''}
function changeLinks(lanes){if(!draft.value||!edge.value||props.busy)return
 const approachLinks=[...(draft.value.approachLinks??[]).filter(r=>r.sectionId!==edge.value.id),{sectionId:edge.value.id,lanes}]
 draft.value=normalizeStationLayout({...draft.value,approachLinks},node.value.type)
}
function connect(id){if(armed.value===null||props.busy)return
 const prior=links.value.find(l=>l.stationTrackId===armed.value),next=links.value.filter(l=>l.stationTrackId!==armed.value)
 if(prior?.trackId!==id)next.push({stationTrackId:armed.value,trackId:id})
 changeLinks(next);armed.value=null
}
function disconnect(){if(armed.value===null)return;changeLinks(links.value.filter(l=>l.stationTrackId!==armed.value));armed.value=null}
function resetApproach(){if(!edge.value||!draft.value||props.busy)return;draft.value=normalizeStationLayout({...draft.value,approachLinks:(draft.value.approachLinks??[]).filter(l=>l.sectionId!==edge.value.id)},node.value.type);armed.value=null}
function resize(value){const count=Math.max(1,Math.min(STATION_TRACK_MAX,Math.trunc(Number(value)||1)));draft.value=normalizeStationLayout({...draft.value,trackCount:count},node.value.type);armed.value=null}
async function save(){if(!draft.value||props.busy||!dirty.value)return;try{await props.saveNode(node.value.name,{type:node.value.type,stationLayout:draft.value},{layoutOnly:true});original.value=JSON.stringify(draft.value);notice.value='선로 연결 임시저장 완료 · 자정 발행 대기';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
defineExpose({hasUnsavedChanges:()=>dirty.value})
</script>
<template>
 <section class="connection-editor" aria-label="분기선로 편집">
  <div class="connection-head"><strong>분기선로</strong><span>본선 연결 · 회차선</span></div>
  <p>역 또는 웨이포인트를 선택하고, 역내 선로와 다음 구간의 선로를 차례로 눌러 연결하세요. 자동 배선은 그대로 유지되며, 그린 배선만 실제 열차 경로에 반영됩니다.</p>
  <label>위치<select :value="selected" :disabled="busy" aria-label="분기선로 위치" @change="switchNode($event.target.value);$event.target.value=selected"><option v-for="n in positions" :key="n.name" :value="n.name">{{n.name}} · {{NODE_TYPES[n.type]}}</option></select></label>
  <template v-if="node&&draft">
   <label v-if="node.type==='junction'">분기점 내부 선로 수<input type="number" :min="1" :max="STATION_TRACK_MAX" :value="draft.trackCount" :disabled="busy" @change="resize($event.target.value)"/></label>
   <p v-else>역내 {{draft.trackCount}}선 · 선로 수와 승강장은 역 메뉴에서 설정합니다.</p>
   <div v-if="approaches.length" class="approach-tabs" aria-label="본선 연결 구간">
    <button v-for="e in approaches" :key="e.id" :disabled="busy" :class="{active:e.id===selectedEdge}" :aria-pressed="e.id===selectedEdge" @click="selectedEdge=e.id">{{other(e)}} 방면 · {{e.trackCount}}선 <small>{{manualFor(e)?'직접 연결':'자동'}}</small></button>
   </div>
   <template v-if="edge">
    <div class="connection-head"><strong>{{node.name}} ↔ {{other(edge)}}</strong><span>{{manual?'직접 연결':'자동 연결 참고도'}}</span></div>
    <div class="wiring-scroll">
     <svg :viewBox="'0 0 620 '+height" class="wiring" :style="{height:height+'px'}" role="group" :aria-label="node.name+' '+other(edge)+' 배선도'">
      <g aria-hidden="true"><path v-for="l in links.filter(l=>tracks.some(t=>t.id===l.stationTrackId)&&edge.tracks.some(t=>t.id===l.trackId))" :key="l.stationTrackId" :d="linkPath(l)" :class="manual?'manual-wire':'auto-wire'"/></g>
      <g v-for="(t,i) in tracks" :key="t.id" class="endpoint" :class="{armed:armed===t.id}" :transform="'translate(0 '+laneY(i)+')'" role="button" tabindex="0" :aria-label="'내부 '+t.id+'번 선로'" :aria-pressed="armed===t.id" @click="!busy&&(armed=t.id)" @keydown.enter.prevent="!busy&&(armed=t.id)" @keydown.space.prevent="!busy&&(armed=t.id)">
       <rect x="4" y="-14" width="169" height="28" rx="5"/><text x="13" y="4">{{t.id}}번 · {{t.direction==='both'?'양방향':t.direction==='up'?'상행':t.direction==='down'?'하행':'자동'}}</text><circle cx="170" r="5"/>
      </g>
      <g v-for="(t,i) in edge.tracks" :key="t.id" class="endpoint external" :class="{ready:armed!==null}" :transform="'translate(0 '+sectionY(i)+')'" role="button" tabindex="0" :aria-label="other(edge)+' '+t.id+'번 본선'" @click="connect(t.id)" @keydown.enter.prevent="connect(t.id)" @keydown.space.prevent="connect(t.id)">
       <rect x="447" y="-14" width="169" height="28" rx="5"/><circle cx="450" r="5"/><text x="462" y="4">{{t.id}}번 · {{directionText(t)}}</text>
      </g>
     </svg>
    </div>
    <div class="connection-head"><span>{{armed!==null?armed+'번 선로 선택됨 · 오른쪽 본선을 누르세요':'왼쪽 내부 선로부터 선택하세요.'}}</span><button :disabled="armed===null||busy" @click="disconnect">선택 연결 해제</button><button :disabled="!manual||busy" @click="resetApproach">이 구간 자동 연결</button></div>
   </template>
   <p v-else>연결된 공용구간이 없습니다.</p>
   <RailStationLayoutEditor v-if="['station','construction','closed'].includes(node.type)" v-model="draft" :network="network" :name="node.name" :node-type="node.type" turnbacks-only />
   <div class="connection-head"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" class="error" role="alert">{{error}}</span><button v-if="dirty" :disabled="busy" @click="load(node)">편집 취소</button><button class="save" :disabled="!dirty||busy" @click="save">분기선로 저장</button></div>
  </template>
  <p v-else>철도망에서 구간과 위치를 먼저 등록하세요.</p>
 </section>
</template>
<style scoped>
.connection-editor{display:grid;gap:12px;padding:16px;background:#172131;border:1px solid #344154;border-radius:10px;min-width:0}.connection-head,.approach-tabs{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.connection-head strong{color:#f2e3c2;font-size:15px}.connection-head span,.connection-editor p,small{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.connection-editor label{display:grid;gap:4px;font:600 12px system-ui;color:#b9c7d8}.connection-editor select,.connection-editor input{min-height:36px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;padding:7px;min-width:0}.connection-editor input{max-width:160px}.connection-editor button{width:auto;min-height:34px;padding:6px 10px;background:#253347;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:600 12px system-ui}.connection-editor button:disabled{opacity:.45}.connection-editor button.active,.connection-editor button.save{background:#d8b97e;color:#172131}.connection-editor button.active small{color:#35465b}.connection-editor .save{margin-left:auto}.wiring-scroll{overflow:auto;background:#101722;border:1px solid #344154;border-radius:8px;padding:8px}.wiring{display:block;width:100%;min-width:480px;max-width:800px}.wiring path{fill:none;stroke-width:2.5;stroke-linecap:round}.manual-wire{stroke:#d8b97e}.auto-wire{stroke:#7a93aa;stroke-dasharray:5 4}.endpoint{cursor:pointer;outline:none}.endpoint rect{fill:#253347;stroke:#45546a}.endpoint circle{fill:#7f9bb5;stroke:#172131;stroke-width:1.5}.endpoint text{fill:#e8edf5;font:12px system-ui;pointer-events:none}.endpoint.armed rect,.endpoint:focus rect{stroke:#d8b97e;stroke-width:2}.endpoint.armed circle,.endpoint.ready circle{fill:#d8b97e}.error{color:#eda6a6!important}
</style>
