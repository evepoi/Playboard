<script setup>
import {ref,watch} from 'vue'
import {SUR_NAMES,GENDER_OPTIONS,generateNpcNames} from '../lib/npc-name-generator.mjs'
const KEY='playboard.npc-name-draft.v1'
function readDraft(){try{return JSON.parse(sessionStorage.getItem(KEY)||'null')||{}}catch{return {}}}
const draft=readDraft()
const gender=ref(GENDER_OPTIONS.includes(draft.gender)?draft.gender:'female')
const surname=ref(SUR_NAMES.includes(draft.surname)?draft.surname:'')
const candidates=ref(Array.isArray(draft.candidates)?draft.candidates.filter(n=>typeof n==='string').slice(0,6):[])
const selected=ref(candidates.value.includes(draft.selected)?draft.selected:'')
const genders=[{id:'female',label:'여성'},{id:'male',label:'남성'},{id:'any',label:'무관'}]
function changeGender(id){if(gender.value===id)return;gender.value=id;clear()}
function changeSurname(){clear()}
function clear(){candidates.value=[];selected.value=''}
function generate(){const previous=candidates.value;candidates.value=generateNpcNames({gender:gender.value,surname:surname.value,count:6,exclude:previous});selected.value=''}
watch([gender,surname,candidates,selected],()=>{try{sessionStorage.setItem(KEY,JSON.stringify({gender:gender.value,surname:surname.value,candidates:candidates.value,selected:selected.value}))}catch{}},{flush:'sync'})
</script>
<template>
 <section class="name-generator" aria-label="NPC 이름 생성기">
  <h2>NPC 이름 생성기</h2>
  <div class="name-controls">
   <div class="gender-field">
    <span class="field-label">성별</span>
    <div class="gender-buttons" role="group" aria-label="이름 성별">
     <button v-for="option in genders" :key="option.id" type="button" :aria-pressed="gender===option.id" @click="changeGender(option.id)">{{option.label}}</button>
    </div>
   </div>
   <label class="surname-field"><span class="field-label">성씨</span>
    <select v-model="surname" @change="changeSurname"><option value="">랜덤</option><option v-for="family in SUR_NAMES" :key="family" :value="family">{{family}}</option></select>
   </label>
  </div>
  <button class="generate-button" type="button" @click="generate">{{candidates.length?'다시 생성':'이름 생성'}}</button>
  <div v-if="candidates.length" class="name-results" role="group" aria-label="이름 후보">
   <button v-for="name in candidates" :key="name" type="button" :aria-pressed="selected===name" @click="selected=name">{{name}}</button>
  </div>
  <p v-if="selected" class="name-selection" aria-live="polite">선택한 이름 <strong>{{selected}}</strong></p>
  <p v-else-if="candidates.length" class="name-hint">마음에 드는 이름을 선택하세요.</p>
 </section>
</template>
<style scoped>
.name-generator{width:100%;max-width:620px;display:grid;gap:13px;border:1px solid #344154;border-radius:10px;background:#172131;padding:16px}
.name-generator h2{font:650 16px/1.35 system-ui,sans-serif;margin:0;color:#e8edf5}
.name-controls{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:10px}
.gender-field,.surname-field{min-width:0;display:grid;gap:6px}
.field-label{font-size:12px;font-weight:600;color:#aab8ca}
.gender-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
.name-generator button,.name-generator select{font:600 13px system-ui,sans-serif;min-height:42px;min-width:0;border:1px solid #435268;border-radius:7px;background:#202c3d;color:#d9e3f1;padding:8px 6px;text-align:center}
.name-generator button[aria-pressed="true"]{background:#303a48;border-color:#d8b97e;color:#f2e3c2;box-shadow:inset 0 -2px #d8b97e}
.name-generator select{width:100%;padding:8px;font-size:16px;color-scheme:dark}
.name-generator .generate-button{font-weight:750;background:#d8b97e;border-color:#d8b97e;color:#172131;width:100%}
.name-results{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.name-generator .name-results button{min-height:48px;font-size:15px;font-weight:650}
.name-selection,.name-hint{margin:0!important;font:13px/1.4 system-ui,sans-serif;color:#aab8ca}
.name-selection{display:flex;justify-content:space-between;align-items:center;padding:10px 0 0;border-top:1px solid #344154}
.name-selection strong{font-size:17px;color:#f2e3c2}
@media(max-width:360px){.name-generator{padding:12px}.name-controls{grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:6px}.gender-buttons{gap:3px}}
</style>
