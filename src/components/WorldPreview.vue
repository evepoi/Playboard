<script setup>
import {ref,onMounted,onUnmounted} from 'vue'
import {initial,advance,accept,fields} from '../world/loop.js'
const KEY='playboard-world-loop-v1'
const state=ref(initial()),error=ref('')
let timer
function save(n){try{localStorage.setItem(KEY,JSON.stringify(n));state.value=n;error.value=''}catch{error.value='저장 실패 · 다시 시도합니다'}}
function sync(){try{const raw=localStorage.getItem(KEY);const s=raw?JSON.parse(raw):state.value;save(advance(s.version===1?s:initial()))}catch{error.value='저장 데이터를 읽지 못했습니다'}}
function take(id){try{const raw=localStorage.getItem(KEY);save(accept(raw?JSON.parse(raw):state.value,id))}catch{error.value='임무 수락 실패'}}
onMounted(()=>{sync();timer=setInterval(sync,1000)})
onUnmounted(()=>clearInterval(timer))
const won=n=>n.toLocaleString('ko-KR')+'원'
</script>
<template>
<section class="world-preview">
<header><strong>WORLD · 2.0</strong><small>{{state.tick.toLocaleString()}} TICK</small></header>
<div class="stats"><div><small>지역</small><b>서울</b></div><div><small>보유 자금</small><b>{{won(state.cash)}}</b></div><div><small>완료</small><b>{{state.completed}}건</b></div></div>
<article v-for="f in fields" :key="f.id"><small>분야 · {{f.name}}</small><strong>{{state.levels[f.id]?'회사 Lv.'+state.levels[f.id]:'회사 미설립'}}</strong><span v-if="f.levels[state.levels[f.id]+1]">다음 단계 비용 {{won(f.levels[state.levels[f.id]+1].cost)}}</span></article>
<article v-if="state.active"><small>진행 중 · {{Math.max(0,state.active.end-state.tick)}}초</small><strong>{{state.active.title}}</strong><progress :value="state.active.duration-Math.max(0,state.active.end-state.tick)" :max="state.active.duration"/></article>
<template v-else>
<p class="muted">임무 목록 · 갱신까지 {{Math.max(0,state.next-state.tick)}}초</p>
<article v-for="m in state.offers" :key="m.id"><small>{{m.kind==='work'?'반복 임무':'단독 성장 임무'}}</small><strong>{{m.title}}</strong><span>{{m.duration}}초 · {{m.cost?'비용 '+won(m.cost):'보상 '+won(m.reward)}}</span><button @click="take(m.id)">수락</button></article>
</template>
<p v-if="error" role="alert">{{error}}</p>
<p class="muted">1초 = 1틱 · 수동 수락 · 자동 정산 · 기기 내 저장</p>
</section>
</template>
<style scoped>
.world-preview{display:grid;gap:12px;padding:14px;border:1px solid #34485d;border-radius:14px;background:#192635;margin-bottom:18px}.world-preview header{display:flex;justify-content:space-between;align-items:center;color:#e8cf9b}.world-preview small,.muted{font-size:12px;color:#a6b8ca}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.stats div{background:#101722;padding:9px;border-radius:8px;display:grid;gap:5px}.stats b{font-size:13px;overflow-wrap:anywhere}.world-preview label{display:grid;gap:3px;font-size:12px}.world-preview input{width:100%;accent-color:#d8b97e;box-sizing:border-box}.world-preview article{display:grid;gap:5px;padding:12px;background:#101722;border:1px solid #34485d;border-radius:10px}.world-preview article small{color:#91d6cd}.world-preview article span{font-size:12px;color:#a6b8ca}.muted{margin:0}
</style>
