<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const KEY='playboard-main-zero-v2', OLD='playboard-main-zero-v1'
const now=ref(Date.now()), world=ref(null), characters=ref([]), entered=ref(false)
const mode=ref('now'), date=ref(kdate(Date.now())), time=ref(ktime(Date.now()).slice(0,5))
const name=ref(''), gender=ref(''), birth=ref(''), error=ref('')
function kdate(ms){return new Date(ms).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})}
function ktime(ms){return new Date(ms).toLocaleTimeString('en-GB',{timeZone:'Asia/Seoul',hour12:false})}
const chosen=computed(()=>Date.parse(date.value+'T'+time.value+':00+09:00'))
const startValid=computed(()=>mode.value==='now'||(Number.isFinite(chosen.value)&&chosen.value<=now.value))
const gameTime=computed(()=>{
 if(!world.value)return now.value
 const w=world.value, t=now.value
 return w.startedAt===w.realStart ? t : Math.min(t,w.startedAt+Math.max(0,t-w.realStart)*24)
})
const synced=computed(()=>!world.value||gameTime.value>=now.value-1000)
const ageOf=b=>{const d=new Date(gameTime.value), year=Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric'}).format(d));const month=Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',month:'numeric'}).format(d));const day=Number(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',day:'numeric'}).format(d));const [y,m,dd]=b.split('-').map(Number);return Math.max(0,year-y-(month<m||month===m&&day<dd?1:0))}
const canCreate=computed(()=>world.value&&characters.value.length<10&&name.value.trim()&&gender.value&&birth.value&&birth.value<=kdate(gameTime.value))
function save(){try{localStorage.setItem(KEY,JSON.stringify({world:world.value,characters:characters.value})) ;error.value='';return true}catch{error.value='저장에 실패했습니다. 저장 공간을 확인해주세요.';return false}}
function startWorld(){if(world.value||!startValid.value)return;const t=Date.now(),start=mode.value==='now'?t:chosen.value;if(start>t)return;world.value={startedAt:start,realStart:t};if(!save())world.value=null}
function addCharacter(){if(!canCreate.value)return;const c={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),name:name.value.trim(),gender:gender.value,birth:birth.value};characters.value.push(c);if(!save())characters.value.pop();else{name.value='';gender.value='';birth.value=''}}
function removeCharacter(c){if(!confirm(c.name+' 캐릭터를 삭제할까요?'+(characters.value.length===1?' 마지막 캐릭터를 삭제하면 세계를 다시 시작할 수 있습니다.':'')))return;const old=[...characters.value],oldWorld=world.value;characters.value=characters.value.filter(x=>x.id!==c.id);if(!characters.value.length){world.value=null;entered.value=false}if(!save()){characters.value=old;world.value=oldWorld}}
let timer
onMounted(()=>{try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved){world.value=saved.world||null;characters.value=Array.isArray(saved.characters)?saved.characters.slice(0,10):[]}else{const legacy=JSON.parse(localStorage.getItem(OLD)||'null');if(legacy?.startedAt&&legacy?.realStart){world.value={startedAt:legacy.startedAt,realStart:legacy.realStart};if(legacy.name)characters.value=[{id:'legacy-1',name:legacy.name,gender:legacy.gender||'male',birth:legacy.birth||kdate(legacy.startedAt)}];save()}}}catch{error.value='기존 데이터를 불러오지 못했습니다.'}timer=setInterval(()=>{now.value=Date.now()},100)})
onUnmounted(()=>clearInterval(timer))
</script>

<template>
<section class="world-preview">
 <header class="game-head"><div class="game-brand"><span class="game-logo">P</span><div><strong>PLAYBOARD</strong><small>PROJECT TIMELINE</small></div></div><div class="game-clock"><small>{{ kdate(now).replaceAll('-','.') }}</small><strong>{{ ktime(now).slice(0,5) }}</strong></div></header>
 <main class="main-zero">
  <div class="intro"><small>MAIN Lv.0</small><h1>{{ entered?'게임 세계':world?'캐릭터 관리':'세계 시작' }}</h1></div>
  <template v-if="!world">
   <p class="hint">세계의 시작 시간을 설정하세요. 캐릭터가 존재하는 동안 시간은 되돌릴 수 없습니다.</p>
   <div class="field-row"><span>시작 시간</span><div class="segments"><button :class="{selected:mode==='now'}" @click="mode='now'">현재 시간</button><button :class="{selected:mode==='past'}" @click="mode='past'">과거 설정</button></div></div>
   <div v-if="mode==='past'" class="date-row"><input aria-label="시작 날짜" type="date" v-model="date" :max="kdate(now)"><input aria-label="시작 시각" type="time" v-model="time"></div>
   <div v-else class="current-start">{{ kdate(now).replaceAll('-','.') }} {{ ktime(now) }}</div>
   <p class="hint">{{ mode==='past'?'현실 시간까지 1초 = 24틱 · 이후 1초 = 1틱':'실시간 · 1초 = 1틱' }}</p>
   <button class="primary" :disabled="!startValid" @click="startWorld">세계 시작</button>
  </template>
  <template v-else>
   <div class="world-time"><small>세계 시간 · {{ synced?'실시간':'가속 진행' }}</small><strong>{{ kdate(gameTime).replaceAll('-','.') }} {{ ktime(gameTime) }}</strong><small>{{ synced?'1초 = 1틱':'1초 = 24틱 · 현실 시간 도달 시 자동 전환' }}</small></div>
   <template v-if="!entered">
    <div class="section-title"><strong>캐릭터</strong><span>{{ characters.length }} / 10</span></div>
    <div v-for="c in characters" :key="c.id" class="character"><div><strong>{{ c.name }}</strong><small>{{ c.gender==='male'?'남성':'여성' }} · {{ c.birth }} · {{ ageOf(c.birth) }}세</small></div><button class="delete" @click="removeCharacter(c)">삭제</button></div>
    <form v-if="characters.length<10" @submit.prevent="addCharacter">
     <label>이름<input v-model="name" maxlength="60" placeholder="캐릭터 이름" required></label>
     <div class="field-row"><span>성별</span><div class="segments"><button type="button" :class="{selected:gender==='male'}" @click="gender='male'">남성</button><button type="button" :class="{selected:gender==='female'}" @click="gender='female'">여성</button></div></div>
     <label>생년월일<input type="date" v-model="birth" :max="kdate(gameTime)" required></label>
     <button class="secondary" type="submit" :disabled="!canCreate">+ 캐릭터 생성</button>
    </form>
    <button class="primary" :disabled="!characters.length" @click="entered=true">게임 입장</button>
   </template>
   <template v-else><p class="hint">세계에 입장했습니다. 캐릭터별 임무·성장·직업·관계 기능은 다음 단계에서 연결됩니다.</p><div v-for="c in characters" :key="c.id" class="character"><div><strong>{{ c.name }}</strong><small>{{ ageOf(c.birth) }}세 · 임무 준비 중</small></div></div><button class="primary" @click="entered=false">캐릭터 관리로 돌아가기</button></template>
  </template>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
 </main>
</section>
</template>

<style scoped>
.world-preview{position:fixed;inset:0;display:flex;flex-direction:column;background:#0b111b;color:#edf2f8;font:14px system-ui}
.game-head{display:flex;align-items:center;justify-content:space-between;padding:calc(12px + env(safe-area-inset-top)) 16px 12px;border-bottom:1px solid #2a394a}
.game-brand{display:flex;align-items:center;gap:9px}.game-logo{display:grid;place-items:center;width:34px;height:34px;border-radius:9px;background:#d8b97e;color:#18202b;font-size:22px;font-weight:900}.game-brand strong{font-size:17px}.game-brand small,.game-clock small{display:block;color:#91a5bb;font-size:10px}.game-clock{text-align:right;font-variant-numeric:tabular-nums}.game-clock strong{font-size:19px;color:#e8cf9b}
.main-zero{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;padding:20px 16px max(24px,env(safe-area-inset-bottom))}.main-zero::-webkit-scrollbar{display:none}.intro small{color:#d8b97e;font-size:11px;letter-spacing:1px}.intro h1{margin:5px 0 20px;font-size:25px}.hint{color:#91a5bb;line-height:1.7;font-size:13px}.field-row,.character,.section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid #2a394a;padding:12px 0}.segments{display:flex;gap:18px}button{font:inherit;cursor:pointer}.segments button,.delete{border:0;background:none;color:#91a5bb;padding:8px 0}.segments .selected{color:#e8cf9b;font-weight:700}.delete{color:#d7a4a4}.date-row{display:flex;gap:10px;margin-top:12px}.date-row input{min-width:0;flex:1}.current-start,.world-time strong{font-variant-numeric:tabular-nums}.current-start{font-size:22px;margin:20px 0}.world-time{display:grid;gap:6px;margin-bottom:22px}.world-time strong{font-size:clamp(21px,5.8vw,29px);color:#e8cf9b;font-weight:650}.world-time small,.character small{color:#91a5bb}.section-title{margin-top:12px}.section-title span{color:#d8b97e}.character strong,.character small{display:block}.character small{margin-top:5px;font-size:12px}form{display:grid;gap:12px;margin-top:22px}form label{display:grid;gap:8px;color:#c5d0dd}input{box-sizing:border-box;width:100%;min-height:44px;background:#152131;color:#edf2f8;border:1px solid #34465b;border-radius:7px;padding:9px;font:inherit;color-scheme:dark}.primary,.secondary{width:100%;min-height:48px;border-radius:8px;margin-top:20px;font-weight:700}.primary{background:#e8cf9b;color:#17202c;border:0}.secondary{background:transparent;color:#e8cf9b;border:1px solid #a48a60;margin-top:4px}button:disabled{opacity:.4;cursor:not-allowed}.error{color:#eaa}
</style>