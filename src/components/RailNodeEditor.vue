<script setup>
import {computed,ref,watch} from 'vue'
import {normalizeNodeConfig,NODE_TYPES,PLATFORM_TYPES} from '../lib/rail-network.mjs'
const props=defineProps({nodes:{type:Array,required:true},busy:Boolean,saveNode:{type:Function,required:true}})
const selected=ref(''),type=ref('station'),platform=ref('unspecified'),platformCount=ref(null),notice=ref(''),error=ref('')
const node=computed(()=>props.nodes.find(n=>n.name===selected.value))
watch(()=>props.nodes,nodes=>{if(!nodes.some(n=>n.name===selected.value))selected.value=nodes[0]?.name??''},{immediate:true})
watch(node,(value,previous)=>{const data=normalizeNodeConfig(value);type.value=data.type;platform.value=data.platform;platformCount.value=data.platformCount;if(value?.name!==previous?.name){notice.value='';error.value=''}},{immediate:true})
function save(){if(!node.value||props.busy)return;try{if(type.value!=='junction'&&platformCount.value!==null&&platformCount.value!==''&&(!Number.isSafeInteger(Number(platformCount.value))||Number(platformCount.value)<(type.value==='closed'?0:1)))throw Error('승강장 수는 올바른 정수로 입력해 주세요.');props.saveNode(node.value.name,{type:type.value,platform:platform.value,platformCount:platformCount.value});notice.value='위치 설정을 저장했습니다.';error.value=''}catch(e){error.value=e.message||'저장하지 못했습니다.'}}
</script>
<template>
 <section v-if="nodes.length" class="node-editor" aria-label="역과 웨이포인트 설정">
  <div class="node-header"><strong>역·폐역·웨이포인트 설정</strong><span>{{nodes.length}}개 위치</span></div>
  <label>위치<select v-model="selected" aria-label="역 또는 웨이포인트 선택"><option v-for="n in nodes" :key="n.name" :value="n.name">{{n.name}}{{n.routes.length>1?' · 공용':''}}</option></select></label>
  <template v-if="node">
   <div class="node-fields">
    <label>유형<select v-model="type" aria-label="위치 유형"><option v-for="(label,key) in NODE_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="type!=='junction'">승강장<select v-model="platform" aria-label="승강장 유형"><option v-for="(label,key) in PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="type!=='junction'">승강장 수<input type="number" v-model.number="platformCount" :min="type==='closed'?0:1" step="1" aria-label="승강장 수" placeholder="미설정" /></label>
   </div>
   <p v-if="type==='junction'">다른 공용구간에 같은 이름을 작성하면 이 위치에서 연결됩니다.</p>
   <div class="node-footer"><span v-if="notice" role="status">{{notice}}</span><span v-if="error" class="error" role="alert">{{error}}</span><button type="button" :disabled="busy" @click="save">위치 저장</button></div>
  </template>
 </section>
</template>
<style scoped>
.node-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;padding:16px;border:1px solid #344154;background:#172131;border-radius:10px;min-width:0}.node-header,.node-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.node-header strong{font-size:15px}.node-header span,.node-footer span,p{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.node-footer button{margin-left:auto}
.node-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}
button{appearance:none;width:auto;min-width:0;min-height:36px;padding:7px 12px;border:1px solid #d8b97e;background:#d8b97e;color:#172131;border-radius:6px;font:600 12px system-ui;white-space:nowrap;box-shadow:none}button:disabled{opacity:.5}.node-footer .error{color:#eda6a6}
</style>
