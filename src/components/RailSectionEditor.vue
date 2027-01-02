<script setup>
import {computed,ref,watch} from 'vue'
import {defaultTrackConfig,normalizeTrackConfig,TRAIN_TYPES,TRACK_LABELS} from '../lib/rail-network.mjs'
const props=defineProps({network:{type:Object,required:true},busy:Boolean,saveSection:{type:Function,required:true}})
const selected=ref(''),draft=ref(defaultTrackConfig()),notice=ref(''),error=ref('')
const section=computed(()=>props.network.sections.find(s=>s.id===selected.value))
watch(()=>props.network.sections,sections=>{if(!sections.some(s=>s.id===selected.value))selected.value=sections[0]?.id??''},{immediate:true})
watch(section,(value,previous)=>{draft.value=normalizeTrackConfig(value);if(value?.id!==previous?.id){notice.value='';error.value=''}},{immediate:true})
function setCount(value){draft.value=defaultTrackConfig(Number(value));notice.value=''}
function save(){if(!section.value||props.busy)return;try{props.saveSection(section.value.id,draft.value);notice.value='구간 설정을 저장했습니다.';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
const groupName=id=>id==='outer'?'외측 복선':id==='inner'?'내측 복선':'본선'
</script>
<template>
 <section v-if="network.sections.length" class="section-editor" aria-label="선로 구간 설정">
  <div class="seg-title"><strong>선로 구간 설정</strong><span>{{network.sections.length}}개 구간</span></div>
  <label>구간<select v-model="selected" aria-label="선로 구간"><option v-for="s in network.sections" :key="s.id" :value="s.id">{{s.a}} ↔ {{s.b}}{{s.routes.length>1?' · 공용':''}}</option></select></label>
  <template v-if="section">
   <p class="route-names">이용 노선: {{section.routes.join(' · ')}}</p>
   <label>선로 구성<select :value="draft.trackCount" aria-label="선로 구성" @change="setCount($event.target.value)"><option v-for="count in [1,2,4]" :key="count" :value="count">{{TRACK_LABELS[count]}}</option></select></label>
   <div v-for="group in draft.groups" :key="group.id" class="track-group">
    <strong>{{groupName(group.id)}} · 이용 가능 열차</strong>
    <div class="train-types"><label v-for="type in TRAIN_TYPES" :key="type"><input v-model="group.types" type="checkbox" :value="type" />{{type}}</label></div>
   </div>
   <div class="seg-footer"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" role="alert">{{error}}</span><button type="button" :disabled="busy" @click="save">구간 저장</button></div>
  </template>
 </section>
</template>
<style scoped>
.section-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}
.seg-title,.seg-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.seg-title strong{font-size:15px}.seg-title span,.route-names,.seg-footer span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.seg-footer button{margin-left:auto}
label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select{box-sizing:border-box;min-width:0;width:100%;min-height:38px;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}
.track-group{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:6px}.track-group>strong{font:600 13px system-ui;color:#e8edf5}.train-types{display:flex;gap:8px 14px;flex-wrap:wrap}.train-types label{display:flex;align-items:center;gap:6px;white-space:nowrap}.train-types input{appearance:auto;flex:none;width:16px;height:16px;min-height:0;min-width:0;margin:0;padding:0;accent-color:#d8b97e}
button{appearance:none;box-sizing:border-box;width:auto;min-width:0;min-height:36px;padding:7px 12px;border:1px solid #d8b97e;background:#d8b97e;color:#172131;border-radius:6px;font:600 12px system-ui;white-space:nowrap;box-shadow:none}button:disabled{opacity:.5}
</style>
