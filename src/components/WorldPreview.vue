<script setup>
import {ref,computed} from 'vue'
import {loadWorld} from '../world/world-loader.js'
const cash=ref(100000),level=ref(1)
const world=computed(()=>loadWorld({player:{regionId:'seoul',cash:cash.value},company:{level:level.value}}))
</script>
<template>
<section class="world-preview">
<header><strong>WORLD · 2.0</strong><small>규칙 테스트</small></header>
<div class="stats"><div><small>현재 지역</small><b>{{world.region?.name}}</b></div><div><small>보유 자금</small><b>{{cash.toLocaleString()}}원</b></div><div><small>회사</small><b>Lv.{{level}}</b></div></div>
<label>테스트 자금 <input v-model.number="cash" type="range" min="0" max="5000000" step="100000"/></label>
<label>회사 레벨 <input v-model.number="level" type="range" min="1" max="3"/></label>
<p class="muted">등장 가능한 임무 · {{world.missions.length}}개</p>
<article v-for="m in world.missions" :key="m.id"><small>발동 가능</small><strong>{{m.title}}</strong><span>{{world.npcs.find(n=>n.id===m.npcTemplateId)?.name}}</span></article>
<p class="muted">테스트 값은 실제 일정이나 저장 기록을 변경하지 않습니다. 자동 등장 및 수락은 아직 미구현입니다.</p>
</section>
</template>
<style scoped>
.world-preview{display:grid;gap:12px;padding:14px;border:1px solid #34485d;border-radius:14px;background:#192635;margin-bottom:18px}.world-preview header{display:flex;justify-content:space-between;align-items:center;color:#e8cf9b}.world-preview small,.muted{font-size:12px;color:#a6b8ca}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.stats div{background:#101722;padding:9px;border-radius:8px;display:grid;gap:5px}.stats b{font-size:13px;overflow-wrap:anywhere}.world-preview label{display:grid;gap:3px;font-size:12px}.world-preview input{width:100%;accent-color:#d8b97e;box-sizing:border-box}.world-preview article{display:grid;gap:5px;padding:12px;background:#101722;border:1px solid #34485d;border-radius:10px}.world-preview article small{color:#91d6cd}.world-preview article span{font-size:12px;color:#a6b8ca}.muted{margin:0}
</style>
