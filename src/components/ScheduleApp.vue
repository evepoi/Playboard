<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import {loadSchedules,saveSchedules} from '../data-engine.js'
defineProps({fromBoard:Boolean})
defineEmits(['close'])
const saving=ref(false), rows=ref([]), now=ref(Date.now()), error=ref(''), form=ref(null), ready=ref(false)
let timer
function expired({detail:ids}){
 rows.value=rows.value.filter(r=>!ids.has(r.id))
 if(ids.has(form.value?.id))form.value=null
}
onMounted(()=>window.addEventListener('schedule-expired',expired))
onUnmounted(()=>window.removeEventListener('schedule-expired',expired))
const today=()=>new Date(now.value+32400000).toISOString().slice(0,10)
const stamp=(r,end=false)=>Date.parse((end?r.endDate:r.date)+'T'+(end?r.end:r.start)+':00+09:00')
const sorted=computed(()=>[...rows.value].sort((a,b)=>stamp(a)-stamp(b)))
onMounted(async()=>{timer=setInterval(()=>now.value=Date.now(),1000);try{const data=await loadSchedules();if(!Array.isArray(data))throw Error();rows.value=data;ready.value=true}catch{error.value='저장된 일정을 읽을 수 없습니다.'}})
onUnmounted(()=>clearInterval(timer))
async function persist(next){if(!ready.value||saving.value)return false;saving.value=true;try{rows.value=await saveSchedules(next.map(row=>({...row})));error.value='';return true}catch(e){error.value='일정을 저장하지 못했습니다. '+(e?.message||'저장소 오류');return false}finally{saving.value=false}}
function add(){form.value={id:crypto.randomUUID(),name:'',date:today(),start:'09:00',endDate:today(),end:'10:00'}}
async function save(){const r={...form.value,name:form.value.name.trim()};if(!r.name||!Number.isFinite(stamp(r))||!Number.isFinite(stamp(r,true))||stamp(r,true)<=Math.max(stamp(r),Date.now())){error.value='일정 이름과 시작·종료 시간을 확인하세요.';return}if(await persist([...rows.value.filter(x=>x.id!==r.id),r]))form.value=null}
function remove(r){if(confirm('일정을 삭제할까요?'))persist(rows.value.filter(x=>x.id!==r.id))}
function status(r){const s=stamp(r),e=stamp(r,true);if(now.value>=e)return '종료';const n=Math.ceil(((now.value<s?s:e)-now.value)/1000);return (now.value<s?'시작까지 ':'종료까지 ')+[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':')}
</script>
<template>
<section class="schedule-app"><div class="bar"><button :disabled="saving" @click="$emit('close')">‹ {{fromBoard?'보드':'홈'}}</button><strong>일정</strong><button :disabled="!ready||saving" @click="add">＋</button></div><p v-if="error" role="alert">{{error}}</p><div class="list"><article v-for="r in sorted" :key="r.id"><div class="info"><strong>{{r.name}}</strong><span>{{r.date}} {{r.start}} ~ {{r.endDate===r.date?'':r.endDate+' '}}{{r.end}}</span><b>{{status(r)}}</b></div><button :disabled="saving" @click="form={...r}">수정</button><button :disabled="saving" @click="remove(r)">삭제</button></article><p v-if="!rows.length">등록된 일정이 없습니다.</p></div><div v-if="form" class="sheet"><form @submit.prevent="save"><strong>일정 등록 / 수정</strong><label>이름<input v-model="form.name" required maxlength="100"/></label><label>시작 날짜<input v-model="form.date" type="date" required @change="form.endDate=form.date"/></label><label>시작 시간<input v-model="form.start" type="time" required/></label><label>종료 날짜<input v-model="form.endDate" type="date" required/></label><label>종료 시간<input v-model="form.end" type="time" required/></label><p v-if="error" role="alert">{{error}}</p><div class="bar"><button :disabled="saving" type="button" @click="form=null">취소</button><button :disabled="saving" type="submit">저장</button></div></form></div></section>
</template>
<style scoped>
.schedule-app{position:fixed;inset:0;background:#101722;color:#edf2f8;padding:16px;overflow:auto;scrollbar-width:none}.bar{display:flex;align-items:center;justify-content:space-between;gap:8px}.schedule-app button{min-height:36px;padding:8px 12px;border-radius:8px;font-size:13px;background:#344b62}.list{max-width:600px;margin:16px auto}article{display:flex;align-items:center;gap:6px;background:#192635;border:1px solid #304052;border-radius:10px;padding:12px;margin-bottom:8px}.info{display:grid;gap:5px;flex:1;min-width:0;overflow-wrap:anywhere}.info span{font-size:12px;color:#a9bacb}.info b{font-size:13px;color:#91d6cd}.sheet{position:fixed;inset:0;background:#0008;display:flex;align-items:flex-end;justify-content:center}.sheet form{width:min(100%,600px);max-height:90dvh;overflow:auto;background:#192635;border-radius:18px 18px 0 0;padding:20px;display:grid;gap:10px}.sheet label{display:grid;gap:4px;font-size:13px}.sheet input{width:100%;min-height:40px;padding:8px;border-radius:6px;color-scheme:dark}
</style>
