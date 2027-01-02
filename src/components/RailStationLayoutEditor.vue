<script setup>
import {computed} from 'vue'
import {normalizeStationLayout,stationTrackPlatforms,STATION_TRACK_MAX,STATION_PLATFORM_SEQUENCES,STATION_TRACK_ROLES,STATION_DIRECTIONS,TRACK_PLATFORM_TYPES,stationApproaches} from '../lib/rail-network.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},name:{type:String,required:true},passOnly:Boolean,turnbackOnly:Boolean,nodeType:{type:String,default:'station'}})
const emit=defineEmits(['update:modelValue'])
const layout=computed(()=>props.modelValue)
const roles=computed(()=>Object.fromEntries(Object.entries(STATION_TRACK_ROLES).filter(([key])=>props.turnbackOnly?['main','secondary','turnback'].includes(key):key!=='turnback')))
const approaches=computed(()=>stationApproaches(props.network,props.name))
function change(config){emit('update:modelValue',normalizeStationLayout(config,props.nodeType))}
function trackChange(id,key,value){change({...layout.value,tracks:layout.value.tracks.map(t=>t.id===id?{...t,[key]:value,...(key==='role'&&value==='turnback'?{end:'terminal',approach:''}:{}),...(key==='role'&&value==='passing'?{hasPlatform:false,left:'none',right:'none'}:{})}:t)})}
function turnbackChange(direction,key,value){const next={...layout.value.turnbacks[direction],[key]:value};change({...layout.value,turnbacks:{...layout.value.turnbacks,[direction]:next}})}
function toggleTrack(direction,id,enabled){const ids=layout.value.turnbacks[direction].trackIds;turnbackChange(direction,'trackIds',enabled?[...ids,id]:ids.filter(x=>x!==id))}
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌 '+TRACK_PLATFORM_TYPES[s.left]+' · 우 '+TRACK_PLATFORM_TYPES[s.right]}
</script>
<template>
 <section class="station-layout" aria-label="역 내부 선로 배치">
  <div class="layout-head"><strong>{{turnbackOnly?'회차유치선 선로 배치':passOnly?'대피신호장 선로 배치':'역 내부 선로 배치'}}</strong><span>{{layout.trackCount}}선 · 위에서 설정한 선로 수 적용</span></div>
  <p>상행 진행 방향 기준 좌측부터 1번, 2번 순서입니다. {{turnbackOnly?'회차선 위치와 종단/연결을 지정합니다.':'각 선로의 역할과 승강장을 지정합니다.'}}</p>
  <label v-if="!passOnly&&!turnbackOnly">역 전체 고상·저상홈 배치<select aria-label="역 전체 승강장 배치 순서" :value="layout.platformSequence??'parallel'" @change="change({...layout,platformSequence:$event.target.value})"><option v-for="(label,key) in STATION_PLATFORM_SEQUENCES" :key="key" :value="key">{{label}}</option></select></label>
  <p v-if="!passOnly&&!turnbackOnly">순차 배치는 철도망 위에서 아래로 보이는 순서입니다. 열차는 자신에게 맞는 승강장 위치에 정차합니다.</p>
  <div v-for="t in layout.tracks" :key="t.id" class="station-track">
   <strong>{{t.id}}번 선로</strong>
   <div class="track-fields">
    <label>선로 구분<select :aria-label="'역내 '+t.id+'번 선로 구분'" :value="t.role" @change="trackChange(t.id,'role',$event.target.value)"><option v-for="(label,key) in roles" :key="key" :value="key">{{label}}</option></select></label>
    <label>통행 방향<select :aria-label="'역내 '+t.id+'번 선로 통행 방향'" :value="t.direction" @change="trackChange(t.id,'direction',$event.target.value)"><option v-for="(label,key) in STATION_DIRECTIONS" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&(t.role!=='passing'||t.hasPlatform)&&t.role!=='siding'">상행 기준 좌측<select :aria-label="'역내 '+t.id+'번 선로 좌측 승강장'" :value="t.left" @change="trackChange(t.id,'left',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&(t.role!=='passing'||t.hasPlatform)&&t.role!=='siding'">상행 기준 우측<select :aria-label="'역내 '+t.id+'번 선로 우측 승강장'" :value="t.right" @change="trackChange(t.id,'right',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-for="side in (!passOnly&&!turnbackOnly&&(!layout.platformSequence||layout.platformSequence==='parallel')?['left','right'].filter(side=>t[side]==='mixed'):[])" :key="side">{{side==='left'?'좌측':'우측'}} 혼용홈 배치<select :value="t[side+'Order']??'high-low'" @change="trackChange(t.id,side+'Order',$event.target.value)"><option value="high-low">고상홈 → 저상홈</option><option value="low-high">저상홈 → 고상홈</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&t.role==='passing'&&t.hasPlatform">정차 가능 방향<select :value="t.platformDirection" :aria-label="'역내 '+t.id+'번 통과선 정차 가능 방향'" @change="trackChange(t.id,'platformDirection',$event.target.value)"><option value="both">양방향</option><option value="up">상행</option><option value="down">하행</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&t.role==='passing'">승강장 유무<select :value="t.hasPlatform?'yes':'no'" :aria-label="'역내 '+t.id+'번 통과선 승강장 유무'" @change="trackChange(t.id,'hasPlatform',$event.target.value==='yes')"><option value="no">없음</option><option value="yes">있음</option></select></label>
    <label v-if="turnbackOnly&&t.role==='turnback'">회차선 이후<select :value="t.end" :aria-label="t.id+'번 회차선 이후'" @change="trackChange(t.id,'end',$event.target.value)"><option value="terminal">종단선</option><option value="through">계속 연결</option></select></label>
    <label v-if="turnbackOnly&&t.role==='turnback'&&t.end==='terminal'">회차선 진입 위치<select :value="t.approach" :aria-label="t.id+'번 회차선 진입 위치'" @change="trackChange(t.id,'approach',$event.target.value)"><option value="">기본 진입 구간</option><option v-for="a in approaches" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select></label>
   </div>
   <p v-if="!passOnly&&!turnbackOnly&&!['passing','siding'].includes(t.role)&&(t.direction==='up'||t.direction==='both')">상행 하차: {{sideText(t,'up')}}</p>
   <p v-if="!passOnly&&!turnbackOnly&&!['passing','siding'].includes(t.role)&&(t.direction==='down'||t.direction==='both')">하행 하차: {{sideText(t,'down')}}</p>
  </div>
  <template v-if="!passOnly&&!turnbackOnly"><strong class="turnback-title">회차선 설정 여부</strong>
  <p>역은 유지하고 회차선이 필요한 방향과 접근 구간을 선택하세요. 선로 수·배치 순서·종단 여부는 아래 역 사이 선로 설정에서 정합니다.</p>
  <div v-for="direction in ['up','down']" :key="direction" class="station-track">
   <strong>{{STATION_DIRECTIONS[direction]}} 방향 회차선</strong>
   <div class="turnback-fields">
    <label>회차선 사용<select :value="layout.turnbacks[direction].count?'yes':'no'" @change="turnbackChange(direction,'count',$event.target.value==='yes'?Math.max(1,layout.turnbacks[direction].count):0)"><option value="no">없음</option><option value="yes">있음</option></select></label>
    <label v-if="layout.turnbacks[direction].count">역 앞 접근 구간<select :aria-label="STATION_DIRECTIONS[direction]+' 회차선 접근 구간'" :value="layout.turnbacks[direction].approach" @change="turnbackChange(direction,'approach',$event.target.value)"><option value="">미설정 / 노선 연장 예정</option><option v-for="a in approaches" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select></label>
   </div>
   <div v-if="layout.turnbacks[direction].count" class="connection-list"><span>연결 역내 선로</span><label v-for="t in layout.tracks" :key="t.id"><input type="checkbox" :aria-label="STATION_DIRECTIONS[direction]+' 회차선 '+t.id+'번 연결'" :checked="layout.turnbacks[direction].trackIds.includes(t.id)" @change="toggleTrack(direction,t.id,$event.target.checked)" />{{t.id}}번</label></div>
  </div></template>
 </section>
</template>
<style scoped>
.station-layout{display:grid;gap:9px;border-top:1px solid #344154;padding-top:12px;min-width:0}.layout-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.layout-head span{font:12px system-ui;color:#aab8ca}.station-layout strong{font:600 13px system-ui;color:#e8edf5}.station-layout p,.connection-list>span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}
.station-track{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:6px;min-width:0}.track-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.turnback-fields{display:grid;grid-template-columns:minmax(90px,140px) repeat(2,minmax(0,1fr));gap:8px}
label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;max-width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}.connection-list{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.connection-list label{display:flex;align-items:center;gap:6px}.connection-list input{appearance:auto;width:16px;height:16px;min-height:0;margin:0;padding:0;accent-color:#d8b97e}.turnback-title{margin-top:6px}
@media(max-width:620px){.track-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.turnback-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:360px){.turnback-fields{grid-template-columns:minmax(0,1fr)}}
</style>
