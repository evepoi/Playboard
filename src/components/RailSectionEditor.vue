<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {defaultTrackConfig,normalizeTrackConfig,resizeTrackConfig,trackGroup,TRAIN_TYPES,TRACK_LABELS,turnbackLayoutForSection} from '../lib/rail-network.mjs'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
const props=defineProps({network:{type:Object,required:true},busy:Boolean,saveSection:{type:Function,required:true}})
const selected=ref(''),draft=ref(defaultTrackConfig()),notice=ref(''),error=ref('')
const section=computed(()=>props.network.sections.find(s=>s.id===selected.value))
const original=ref(JSON.stringify(draft.value))
function withTurnbacks(value){const config=normalizeTrackConfig(value);const edge={...value,...config};const layouts=props.network.stations.filter(n=>n.name===edge.a||n.name===edge.b).map(n=>turnbackLayoutForSection(edge,n)).filter(Boolean);const {turnbackLayouts,...rest}=config;return {...rest,...(layouts.length?{turnbackLayouts:layouts}:{})}}
function turnbackDirs(layout){const node=props.network.stations.find(n=>n.name===layout.name);return ['up','down'].filter(d=>node?.stationLayout?.turnbacks?.[d]?.count&&node.stationLayout.turnbacks[d].approach===section.value?.id)}
function turnbackCount(layout,d){return layout.tracks.filter(t=>t.role==='turnback'&&t.direction===d).length}
function setTurnbackCount(layout,d,value){const count=Math.max(1,Math.min(8,Math.trunc(Number(value)||1)));const tracks=layout.tracks.filter(t=>t.role!=='turnback'||t.direction!==d||t.id<=count);while(tracks.filter(t=>t.role==='turnback'&&t.direction===d).length<count){const id=tracks.filter(t=>t.role==='turnback'&&t.direction===d).length+1;const last=tracks.findLastIndex(t=>t.role==='turnback'&&t.direction===d);tracks.splice(last<0?tracks.length:last+1,0,{role:'turnback',direction:d,id,end:'terminal'})}layout.tracks=tracks}
function moveSlot(layout,i,delta){const j=i+delta;if(j<0||j>=layout.tracks.length)return;const a=layout.tracks[i],b=layout.tracks[j];if(a.role==='main'&&b.role==='main')return;[layout.tracks[i],layout.tracks[j]]=[b,a]}
function slotName(t){return t.role==='main'?'본선 '+t.id+'번':(t.direction==='up'?'상행':'하행')+' 회차선 '+t.id+'번'}
let release
const dirtyForm=computed(()=>JSON.stringify(draft.value)!==original.value)
watch(dirtyForm,dirty=>{if(dirty&&!release)release=beginProtectedRequest();else if(!dirty&&release){release();release=null}})
onUnmounted(()=>release?.())
watch(()=>props.network.sections,sections=>{if(!sections.some(s=>s.id===selected.value))selected.value=sections[0]?.id??''},{immediate:true})
watch(section,(value,previous)=>{draft.value=withTurnbacks(value??{});original.value=JSON.stringify(draft.value);if(value?.id!==previous?.id){notice.value='';error.value=''}},{immediate:true})
function cancelEdit(){draft.value=withTurnbacks(section.value??{});original.value=JSON.stringify(draft.value);error.value='';notice.value=''}
function setCount(value){draft.value=resizeTrackConfig(draft.value,Number(value));notice.value=''}
async function save(){
 if(!section.value||props.busy)return
 try{
  if(draft.value.tracks.some(t=>t.speed!==null&&t.speed!==''&&(!Number.isInteger(Number(t.speed))||Number(t.speed)<1||Number(t.speed)>999)))throw Error('속도는 1~999 km/h의 정수로 입력해 주세요.')
  await props.saveSection(section.value.id,{...draft.value,endpoints:[section.value.a,section.value.b]});notice.value='구간 설정 임시저장 완료 · 자정 발행 대기';error.value=''
 }catch(e){error.value=e.message||'저장하지 못했습니다.'}
}
function groupName(i){const group=trackGroup(draft.value.trackCount,i);return group==='outer'?'외측':group==='inner'?'내측':'본선'}
</script>
<template>
 <section v-if="network.sections.length" class="section-editor" aria-label="선로 구간 설정">
  <div class="seg-title"><strong>역 사이 선로 설정</strong><span>{{network.sections.length}}개 구간</span></div>
  <label>역 사이 구간<select v-model="selected" aria-label="선로 구간"><option v-for="s in network.sections" :key="s.id" :value="s.id">{{s.a}} ↔ {{s.b}}{{s.routes.length>1?' · 공용':''}}</option></select></label>
  <template v-if="section">
   <p class="route-names">이용 구간: {{section.routes.join(' · ')}}</p>
   <label>본선 선로 수<select :value="draft.trackCount" aria-label="선로 구성" @change="setCount($event.target.value)"><option v-for="count in 4" :key="count" :value="count">{{count}}개 · {{TRACK_LABELS[count]}}</option></select></label>
   <p v-if="draft.trackCount===1&&draft.tracks[0].direction!=='both'" class="route-names">단선이 한 방향으로 설정되어 있습니다. 왕복 운행은 통행 방향을 양방향으로 지정하세요.</p>
   <p v-if="draft.trackCount>1&&(!draft.tracks.some(t=>t.direction!=='forward')||!draft.tracks.some(t=>t.direction!=='reverse'))" class="route-names">모든 선로가 같은 방향입니다. 반대 방향 운행이 필요하면 해당 선로의 통행 방향을 바꾸세요.</p>
   <div v-for="(track,i) in draft.tracks" :key="track.id" class="track-group">
    <strong>{{track.id}}번 선로 · {{groupName(i)}}</strong>
    <div class="track-fields">
     <label>통행 방향<select v-model="track.direction" :aria-label="track.id+'번 선로 통행 방향'"><option value="forward">{{section.a}} → {{section.b}}</option><option value="reverse">{{section.b}} → {{section.a}}</option><option value="both">양방향</option></select></label>
     <label>제한속도 (km/h)<input v-model.number="track.speed" type="number" min="1" max="999" step="1" :aria-label="track.id+'번 선로 제한속도'" placeholder="미설정" /></label>
    </div>
    <div class="train-types"><label v-for="type in TRAIN_TYPES" :key="type"><input v-model="track.types" type="checkbox" :value="type" />{{type}}</label></div>
   </div>
   <section v-for="layout in draft.turnbackLayouts??[]" :key="layout.name" class="turnback-layout">
    <div class="seg-title"><strong>{{layout.name}} 접근부 회차선 배치</strong><span>본선 포함 {{layout.tracks.length}}선</span></div>
    <p class="route-names">역 설정에서 회차선 사용을 지정한 구간입니다. 본선과 회차선을 좌측부터 순서대로 배치하세요.</p>
    <div class="track-fields"><label v-for="d in turnbackDirs(layout)" :key="d">{{d==='up'?'상행':'하행'}} 회차선 수<input type="number" min="1" max="8" :value="turnbackCount(layout,d)" @change="setTurnbackCount(layout,d,$event.target.value)" /></label></div>
    <div v-for="(t,i) in layout.tracks" :key="i" class="track-group">
     <div class="seg-title"><strong>{{i+1}}번째 · {{slotName(t)}}</strong><div class="slot-buttons"><button type="button" :disabled="i===0" @click="moveSlot(layout,i,-1)">↑</button><button type="button" :disabled="i===layout.tracks.length-1" @click="moveSlot(layout,i,1)">↓</button></div></div>
     <label v-if="t.role==='turnback'">회차선 끝<select v-model="t.end"><option value="terminal">종단선</option><option value="through">본선에 다시 연결</option></select></label>
    </div>
   </section>
   <div class="seg-footer"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" class="error" role="alert">{{error}}</span><button v-if="dirtyForm" type="button" :disabled="busy" @click="cancelEdit">편집 취소</button><button type="button" :disabled="busy" @click="save">구간 저장</button></div>
  </template>
 </section>
</template>
<style scoped>
.section-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}
.seg-title,.seg-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.seg-title strong{font-size:15px}.seg-title span,.route-names,.seg-footer span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.seg-footer button{margin-left:auto}
label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,.track-fields input{box-sizing:border-box;min-width:0;width:100%;min-height:38px;max-width:100%;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}
.track-group{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:6px;min-width:0}.track-group>strong{font:600 13px system-ui;color:#e8edf5}.track-fields{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px}.train-types{display:flex;gap:8px 14px;flex-wrap:wrap}.train-types label{display:flex;align-items:center;gap:6px;white-space:nowrap}.train-types input{appearance:auto;flex:none;width:16px;height:16px;min-height:0;min-width:0;margin:0;padding:0;accent-color:#d8b97e}
button{appearance:none;box-sizing:border-box;width:auto;min-width:0;min-height:36px;padding:7px 12px;border:1px solid #d8b97e;background:#d8b97e;color:#172131;border-radius:6px;font:600 12px system-ui;white-space:nowrap;box-shadow:none}button:disabled{opacity:.5}.seg-footer .error{color:#eda6a6}
@media(max-width:450px){.track-fields{grid-template-columns:minmax(0,1fr)}}
.turnback-layout{display:grid;gap:9px;border-top:1px solid #344154;padding-top:12px}.slot-buttons{display:flex;gap:6px}.slot-buttons button{min-height:30px;padding:4px 9px}
</style>
