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
const emit=defineEmits(['close'])
const tab=ref('missions')
</script>
<template>
<section class="world-preview">
<div class="game-shell">
<header class="game-head"><div><small>PLAYBOARD / WORLD</small><strong>나의 세계</strong></div><button class="exit" @click="emit('close')">일정으로 ↗</button></header>
<div class="hero"><div class="hero-top"><span>● 서울 · 대한민국</span><small>{{state.tick.toLocaleString()}} TICK</small></div><small>사용 가능 자금</small><div class="balance">{{won(state.cash)}}</div><div class="hero-bottom"><span>개인 / 사업 성장</span><span>완료 {{state.completed}}건</span></div></div>
<main>
<div v-if="state.active" class="mission active"><div class="line"><small>● 진행 중</small><b>{{Math.max(0,state.active.end-state.tick)}}초</b></div><strong>{{state.active.title}}</strong><div class="track"><i :style="{width:Math.max(0,Math.min(100,100*(state.active.duration-state.active.end+state.tick)/state.active.duration))+'%'}"/></div><small>{{state.active.cost?'투입 '+won(state.active.cost):'완료 보상 '+won(state.active.reward)}}</small></div>
<template v-if="tab==='missions'">
<div class="section-head"><b>임무 게시판</b><small v-if="!state.active">갱신 {{Math.max(0,state.next-state.tick)}}초</small></div>
<p v-if="state.active" class="empty-note">진행 중인 임무가 끝나면 새로운 임무가 등장합니다.</p>
<template v-else><article v-for="m in state.offers" :key="m.id" class="mission"><div class="line"><small :class="{gold:m.kind==='upgrade'}">{{m.kind==='work'?'반복 업무':'성장 임무'}}</small><small>{{m.duration}}초</small></div><strong>{{m.title}}</strong><div class="line"><div><small>{{m.cost?'필요 자금':'완료 보상'}}</small><b class="reward">{{won(m.cost||m.reward)}}</b></div><button class="accept" @click="take(m.id)">수락 →</button></div></article><p v-if="!state.offers.length" class="empty-note">새로운 임무를 기다리는 중</p></template>
</template>
<template v-else-if="tab==='business'"><div class="section-head"><b>사업 관리</b><small>{{fields.length}}개 분야</small></div><article v-for="f in fields" :key="f.id" class="mission"><div class="line"><strong>{{f.name}}</strong><b class="gold">Lv.{{state.levels[f.id]||0}}</b></div><small>{{state.levels[f.id]?'회사 운영 중':'회사 미설립'}}</small><template v-if="f.levels[(state.levels[f.id]||0)+1]"><small>다음 단계 필요 자금</small><b>{{won(f.levels[(state.levels[f.id]||0)+1].cost)}}</b><div class="track"><i :style="{width:Math.min(100,state.cash/f.levels[(state.levels[f.id]||0)+1].cost*100)+'%'}"/></div></template><small v-else>현재 최고 단계</small></article></template>
<template v-else><div class="section-head"><b>내 정보</b></div><article class="mission"><small>현재 지역</small><strong>서울</strong><small>누적 완료</small><strong>{{state.completed}}건</strong><small>게임 경과</small><strong>{{state.tick.toLocaleString()}}초</strong></article></template>
<p v-if="error" role="alert">{{error}}</p>
</main>
<nav><button :class="{selected:tab==='missions'}" @click="tab='missions'"><span>▤</span>임무</button><button :class="{selected:tab==='business'}" @click="tab='business'"><span>▥</span>경영</button><button :class="{selected:tab==='profile'}" @click="tab='profile'"><span>◎</span>정보</button></nav>
</div>
</section>
</template>
<style scoped>
.world-preview{position:fixed;inset:0;z-index:30;background:#0b111b;color:#edf2f8;overflow:auto;scrollbar-width:none;font:14px system-ui;box-sizing:border-box}.game-shell{max-width:600px;margin:auto;min-height:100dvh;padding:0 16px calc(90px + env(safe-area-inset-bottom));box-sizing:border-box}.game-head{display:flex;align-items:center;justify-content:space-between;padding:calc(14px + env(safe-area-inset-top)) 0 16px}.game-head strong{display:block;font-size:23px;letter-spacing:-1px}.world-preview small{font-size:11px;color:#91a5bb}.world-preview button{font:inherit;cursor:pointer;border:0;border-radius:10px;min-height:44px}.exit{background:#1a2635;color:#b7c7d8;padding:8px 12px}.hero{background:linear-gradient(130deg,#263b50,#152132 70%);border:1px solid #3b5064;border-radius:18px;padding:18px;display:grid;gap:12px}.hero-top,.hero-bottom,.line,.section-head{display:flex;justify-content:space-between;align-items:center;gap:8px}.hero-top span{color:#a9dfd2;font-size:12px}.balance{font-size:clamp(24px,7vw,36px);font-weight:800;color:#f1d49a;letter-spacing:-1px;overflow-wrap:anywhere}.hero-bottom{border-top:1px solid #3b5064;padding-top:10px;color:#b5c5d5;font-size:12px}.section-head{margin:22px 0 10px}.mission{background:#152131;border:1px solid #2c3e51;border-radius:14px;padding:14px;display:grid;gap:10px;margin:10px 0}.mission strong{font-size:16px}.mission .reward{display:block;color:#e8cf9b;font-size:18px;margin-top:3px}.mission .gold{color:#e8cf9b}.mission .accept{background:#e8cf9b;color:#17202c;padding:8px 20px;font-weight:800}.active{border-color:#487d79}.active .line small{color:#91d6cd}.track{height:6px;background:#0b111b;border-radius:6px;overflow:hidden}.track i{display:block;height:100%;background:#82cfc2;transition:width .4s linear}.empty-note{color:#91a5bb;font-size:13px}.world-preview nav{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,600px);display:grid;grid-template-columns:repeat(3,1fr);background:#111b29;border-top:1px solid #2c3e51;padding:6px 10px calc(8px + env(safe-area-inset-bottom));box-sizing:border-box}.world-preview nav button{display:grid;justify-items:center;gap:3px;background:transparent;color:#91a5bb;font-size:12px}.world-preview nav span{font-size:22px}.world-preview nav .selected{color:#e8cf9b;background:#233042}
</style>
