<script setup>
import {ref,onMounted,onUnmounted} from 'vue'
import {listNPCs,createNPC,updateNPC,deleteNPC,NPC_VERSION} from '../npc-engine.js'
defineProps({fromBoard:Boolean})
defineEmits(['close'])
const rows=ref([]),form=ref(null),busy=ref(false),ready=ref(false),error=ref('')
async function run(fn){if(busy.value)return;busy.value=true;error.value='';try{await fn()}catch(e){error.value=e.message||'처리 실패'}finally{busy.value=false}}
async function refresh(){rows.value=await listNPCs();ready.value=true}
function onEnd(event){
 const dead=new Set(event.deaths?.values())
 if(!dead.size)return
 rows.value=rows.value.filter(n=>!dead.has(n.id))
 if(dead.has(form.value?.id))form.value=null
}
onMounted(()=>window.addEventListener('schedule-expired',onEnd))
onUnmounted(()=>window.removeEventListener('schedule-expired',onEnd))
onMounted(()=>run(refresh))
function add(){form.value={name:'',age:'',gender:''}}
function save(){return run(async()=>{const {id,name,age,gender}=form.value;const input={name,age,gender};if(id)await updateNPC(id,input);else await createNPC(input);form.value=null;await refresh()})}
function remove(n){if(confirm(n.name+' NPC를 삭제할까요?'))return run(async()=>{await deleteNPC(n.id);await refresh()})}
</script>
<template>
<section class="npc-app">
<div class="npc-toolbar"><button :disabled="busy" @click="$emit('close')">‹ {{fromBoard?'보드':'홈'}}</button><strong>NPC</strong><button :disabled="busy||!ready" @click="add">＋ 생성</button></div>
<div class="npc-body"><div class="npc-card"><strong>NPC ENGINE v{{NPC_VERSION}}.0</strong><p>등록된 NPC {{rows.length}}명</p></div>
<p v-if="error" role="alert">{{error}}</p>
<div v-for="n in rows" :key="n.id" class="npc-card npc-row"><div><strong>{{n.name}}</strong><p>{{n.age}}세 · {{n.gender}} · {{n.id.slice(0,8)}}</p></div><button :disabled="busy" @click="form={...n}">수정</button><button :disabled="busy" @click="remove(n)">삭제</button></div>
<p v-if="ready&&!rows.length">등록된 NPC가 없습니다.</p></div>
<div v-if="form" class="npc-sheet"><form @submit.prevent="save"><strong>NPC {{form.id?'수정':'생성'}}</strong><label>이름<input v-model="form.name" required maxlength="100"/></label><label>나이<input v-model="form.age" type="number" min="0" step="1" required/></label><label>성별<input v-model="form.gender" required maxlength="40"/></label><p v-if="error" role="alert">{{error}}</p><div class="npc-actions"><button type="button" :disabled="busy" @click="form=null">취소</button><button type="submit" :disabled="busy">저장</button></div></form></div>
</section>
</template>
<style scoped>
.npc-app{position:fixed;inset:0;background:#101722;color:#edf2f8;padding:max(16px,env(safe-area-inset-top)) 12px max(16px,env(safe-area-inset-bottom));overflow:auto}.npc-toolbar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;max-width:600px;margin:auto}.npc-toolbar button:first-child{justify-self:start}.npc-toolbar button:last-child{justify-self:end}.npc-body{max-width:600px;margin:16px auto;display:grid;gap:8px}.npc-card{background:#192635;border:1px solid #304052;border-radius:12px;padding:12px;min-width:0}.npc-row{display:flex;align-items:center;gap:6px}.npc-row>div{flex:1;min-width:0;overflow-wrap:anywhere}.npc-app p{font-size:13px;margin:5px 0;color:#a9bacb}.npc-app button{display:inline-flex;align-items:center;justify-content:center;width:auto;min-height:44px;padding:8px 12px;border-radius:10px;background:#344b62;font-size:13px;white-space:nowrap;flex-shrink:0}.npc-sheet{position:fixed;inset:0;background:#0008;display:flex;align-items:flex-end;justify-content:center}.npc-sheet form{width:min(100%,600px);max-height:90dvh;overflow:auto;background:#192635;border-radius:18px 18px 0 0;padding:20px;display:grid;gap:12px}.npc-sheet label{display:grid;gap:5px;font-size:13px}.npc-sheet input{width:100%;min-width:0;min-height:44px;padding:8px;border-radius:8px;font-size:16px}.npc-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
</style>
