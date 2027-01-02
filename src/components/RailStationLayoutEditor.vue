<script setup>
import {computed} from 'vue'
import {normalizeStationLayout,stationTrackPlatforms,STATION_TRACK_MAX,STATION_TRACK_ROLES,STATION_DIRECTIONS,TRACK_PLATFORM_TYPES,stationApproaches} from '../lib/rail-network.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},name:{type:String,required:true},passOnly:Boolean})
const emit=defineEmits(['update:modelValue'])
const layout=computed(()=>props.modelValue)
const approaches=computed(()=>stationApproaches(props.network,props.name))
function change(config){emit('update:modelValue',normalizeStationLayout(config))}
function resize(value){change({...layout.value,trackCount:Number(value)})}
function trackChange(id,key,value){change({...layout.value,tracks:layout.value.tracks.map(t=>t.id===id?{...t,[key]:value}:t)})}
function turnbackChange(direction,key,value){change({...layout.value,turnbacks:{...layout.value.turnbacks,[direction]:{...layout.value.turnbacks[direction],[key]:value}}})}
function toggleTrack(direction,id,enabled){const ids=layout.value.turnbacks[direction].trackIds;turnbackChange(direction,'trackIds',enabled?[...ids,id]:ids.filter(x=>x!==id))}
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌 '+TRACK_PLATFORM_TYPES[s.left]+' · 우 '+TRACK_PLATFORM_TYPES[s.right]}
</script>
<template>
 <section class="station-layout" aria-label="역 내부 선로 배치">
  <div class="layout-head"><strong>{{passOnly?'대피신호장 선로 배치':'역 내부 선로 배치'}}</strong><label>역내 선로 수<input type="number" :value="layout.trackCount" min="1" :max="STATION_TRACK_MAX" step="1" aria-label="역내 선로 수" @change="resize($event.target.value)" /></label></div>
  <p>역간 본선과 별개로 상행 진행 방향을 바라본 좌측부터 1번, 2번 순서로 설정하세요. 아래 순서가 실제 역 배치입니다.</p>
  <div v-for="t in layout.tracks" :key="t.id" class="station-track">
   <strong>{{t.id}}번 선로</strong>
   <div class="track-fields">
    <label>선로 구분<select :aria-label="'역내 '+t.id+'번 선로 구분'" :value="t.role" @change="trackChange(t.id,'role',$event.target.value)"><option v-for="(label,key) in STATION_TRACK_ROLES" :key="key" :value="key">{{label}}</option></select></label>
    <label>통행 방향<select :aria-label="'역내 '+t.id+'번 선로 통행 방향'" :value="t.direction" @change="trackChange(t.id,'direction',$event.target.value)"><option v-for="(label,key) in STATION_DIRECTIONS" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!passOnly">상행 기준 좌측<select :aria-label="'역내 '+t.id+'번 선로 좌측 승강장'" :value="t.left" @change="trackChange(t.id,'left',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!passOnly">상행 기준 우측<select :aria-label="'역내 '+t.id+'번 선로 우측 승강장'" :value="t.right" @change="trackChange(t.id,'right',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
   </div>
   <p v-if="!passOnly&&(t.direction==='up'||t.direction==='both')">상행 하차: {{sideText(t,'up')}}</p>
   <p v-if="!passOnly&&(t.direction==='down'||t.direction==='both')">하행 하차: {{sideText(t,'down')}}</p>
  </div>
  <template v-if="!passOnly"><strong class="turnback-title">역 앞 회차선</strong>
  <p>상행·하행 각각 회차선 수와 역 접근 위치를 정합니다. 0은 회차선 없음이며 실제 회차 운행은 열차 설정에서 사용합니다.</p>
  <div v-for="direction in ['up','down']" :key="direction" class="station-track">
   <strong>{{STATION_DIRECTIONS[direction]}} 방향 회차선</strong>
   <div class="turnback-fields">
    <label>회차선 수<input type="number" min="0" :max="STATION_TRACK_MAX" step="1" :aria-label="STATION_DIRECTIONS[direction]+' 회차선 수'" :value="layout.turnbacks[direction].count" @change="turnbackChange(direction,'count',Number($event.target.value))" /></label>
    <label v-if="layout.turnbacks[direction].count">역 앞 접근 구간<select :aria-label="STATION_DIRECTIONS[direction]+' 회차선 접근 구간'" :value="layout.turnbacks[direction].approach" @change="turnbackChange(direction,'approach',$event.target.value)"><option value="">미설정 / 노선 연장 예정</option><option v-for="a in approaches" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select></label>
   </div>
   <div v-if="layout.turnbacks[direction].count" class="connection-list"><span>연결 역내 선로</span><label v-for="t in layout.tracks" :key="t.id"><input type="checkbox" :aria-label="STATION_DIRECTIONS[direction]+' 회차선 '+t.id+'번 연결'" :checked="layout.turnbacks[direction].trackIds.includes(t.id)" @change="toggleTrack(direction,t.id,$event.target.checked)" />{{t.id}}번</label></div>
  </div></template>
 </section>
</template>
<style scoped>
.station-layout{display:grid;gap:9px;border-top:1px solid #344154;padding-top:12px;min-width:0}.layout-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.layout-head label{width:136px}.station-layout strong{font:600 13px system-ui;color:#e8edf5}.station-layout p,.connection-list>span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}
.station-track{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:6px;min-width:0}.track-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.turnback-fields{display:grid;grid-template-columns:minmax(90px,140px) minmax(0,1fr);gap:8px}
label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;max-width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}.connection-list{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.connection-list label{display:flex;align-items:center;gap:6px}.connection-list input{appearance:auto;width:16px;height:16px;min-height:0;margin:0;padding:0;accent-color:#d8b97e}.turnback-title{margin-top:6px}
@media(max-width:620px){.track-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:360px){.turnback-fields{grid-template-columns:minmax(0,1fr)}}
</style>
