<script setup>
import {ref,onMounted} from 'vue'
import {inspectData,resetPlay,DATA_VERSION} from '../data-engine.js'
defineEmits(['close'])
const keys=ref([]),busy=ref(false),status=ref('확인 중'),ready=ref(false)
async function refresh(){
 busy.value=true
 try{keys.value=await inspectData();ready.value=true;status.value='저장소 정상'}catch{ready.value=false;status.value='저장소 확인 실패'}finally{busy.value=false}
}
async function reset(){
 if(busy.value||!ready.value||!confirm('프로젝트 보드와 NPC를 포함한 플레이 데이터를 초기화할까요? 일반 일정과 시스템 설정은 유지됩니다.'))return
 busy.value=true
 try{await resetPlay();await refresh();if(ready.value)status.value='플레이 초기화 완료'}catch{status.value='초기화 실패'}finally{busy.value=false}
}
onMounted(refresh)
</script>
<template>
<section class="data-app">
<div class="data-toolbar"><button :disabled="busy" @click="$emit('close')">‹ 홈</button><strong>데이터</strong><button :disabled="busy" @click="refresh">새로고침</button></div>
<div class="body">
<article><strong>DATA ENGINE v{{DATA_VERSION}}.0</strong><p aria-live="polite">{{status}}</p><small>IndexedDB · 기기 내부 저장</small></article>
<article v-for="item in [{id:'system',name:'시스템 설정'},{id:'personal',name:'개인 데이터'},{id:'play',name:'플레이 데이터'}]" :key="item.id"><strong>{{item.name}}</strong><p>{{ready?keys.filter(k=>typeof k==='string'&&k.startsWith(item.id+':')).length+'개 저장 항목':'확인 불가'}}</p></article>
<article><strong>새로 시작</strong><p>플레이 데이터만 초기화합니다. 일반 일정과 시스템 설정은 유지됩니다.</p><button class="danger" :disabled="busy||!ready" @click="reset">플레이 초기화</button></article>
</div></section>
</template>
<style scoped>
.data-app{position:fixed;inset:0;background:#101722;color:#edf2f8;padding:max(16px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));overflow:auto}.data-toolbar{display:grid;grid-template-columns:minmax(76px,1fr) auto minmax(76px,1fr);align-items:center;gap:8px;max-width:600px;margin:0 auto}.data-toolbar strong{text-align:center;white-space:nowrap}.data-toolbar button:first-child{justify-self:start}.data-toolbar button:last-child{justify-self:end}.body{max-width:600px;margin:16px auto;display:grid;gap:10px}article{background:#192635;border:1px solid #304052;border-radius:12px;padding:14px;display:grid;gap:8px}p,small{font-size:13px;color:#a9bacb;margin:0}.data-app button{display:inline-flex;align-items:center;justify-content:center;width:auto;height:auto;min-width:0;min-height:44px;max-width:100%;background:#344b62;border:1px solid transparent;border-radius:10px;padding:8px 12px;font-size:13px;line-height:1.3;white-space:nowrap;word-break:keep-all}.data-app .danger{width:100%;background:#63363e}.danger{background:#63363e}button:disabled{opacity:.5}
</style>
