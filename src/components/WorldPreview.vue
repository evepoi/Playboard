<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const KEY='playboard-main-zero-v2', OLD='playboard-main-zero-v1'
const now=ref(Date.now()), world=ref(null), characters=ref([]), familyNpcs=ref([]), entered=ref(false)
const MINUTE=60_000, DAY_MINUTES=1440, EXTRA_COUNT=5
const surnames=['김','이','박','최','정','강','윤','한','오','서','신','임']
const givenFirst=['서','지','도','민','하','수','유','현','정','시','재','다']
const givenLast=['윤','우','현','아','준','은','진','연','훈','영','희','율']
const EXTRA_MIN_AGE=20, EXTRA_MAX_AGE=65
function mixExtra(n){
 n=Math.imul(n^(n>>>16),0x21f0aaad)
 n=Math.imul(n^(n>>>15),0x735a2d97)
 return (n^(n>>>15))>>>0
}
function extraIdentity(seed,id){
 const count=surnames.length*givenFirst.length*givenLast.length
 // A coprime step assigns each cast member a distinct name combination.
 const index=(mixExtra(seed)%count+id*101)%count
 const front=Math.floor(index/givenLast.length)%givenFirst.length
 const last=index%givenLast.length
 const surname=Math.floor(index/(givenFirst.length*givenLast.length))
 const age=EXTRA_MIN_AGE+mixExtra(seed^Math.imul(index+1,0x9e3779b1))%(EXTRA_MAX_AGE-EXTRA_MIN_AGE+1)
 return {name:surnames[surname]+givenFirst[front]+givenLast[last],age,id}
}
const normalExtraWindows=[[0,40],[55,145],[155,320],[300,610],[600,1120]]
function extraSchedule(worldStart,day){
 const seed=Math.floor(worldStart/1000)
 const daySeed=seed^Math.imul(day+1,0x9e3779b1)
 const busy=day>0&&mixExtra(daySeed)%5===0
 const gathering=180+mixExtra(daySeed^0x5e331651)%900
 return Array.from({length:EXTRA_COUNT},(_,id)=>{
  const key=daySeed^Math.imul(id+1,0x45d9f3b)
  const [low,high]=normalExtraWindows[id]
  const start=busy?gathering+id*8+mixExtra(key)%8:
   id===0&&day===0?0:low+mixExtra(key)%(high-low+1)
  const stay=60+mixExtra(key^0x2c97831b)%61
  return {...extraIdentity(seed,id),start,end:start+stay}
 })
}
const extraDay=computed(()=>world.value?Math.floor(Math.max(0,gameTime.value-world.value.startedAt)/MINUTE/DAY_MINUTES):0)
const extraRoster=computed(()=>world.value?extraSchedule(world.value.startedAt,extraDay.value):[])
const visibleExtras=computed(()=>{
 if(!entered.value||!world.value)return []
 const minute=Math.floor(Math.max(0,gameTime.value-world.value.startedAt)/MINUTE)%DAY_MINUTES
 return extraRoster.value.filter(person=>person.start<=minute&&minute<person.end)
})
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
// Family children are world NPCs, never managed player characters.
function registerChildFromRelationship(child){
 if(!entered.value||!world.value||!child?.relationshipId||!Array.isArray(child.parentIds)||child.parentIds.length!==2||new Set(child.parentIds).size!==2||!child.name||!child.gender)return false
 const npc={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),kind:'family-child',name:child.name,gender:child.gender,birth:kdate(gameTime.value),parentIds:[...child.parentIds],relationshipId:child.relationshipId}
 familyNpcs.value.push(npc)
 if(!save()){familyNpcs.value.pop();return false}
 return true
}
const born=c=>c.birth<=kdate(gameTime.value)
const visibleCharacters=computed(()=>characters.value.filter(born))
const canControl=c=>born(c)&&ageOf(c.birth)>=20
const characterStatus=c=>!born(c)?'미출생':canControl(c)?'대학생 · 조작 가능':'자동 성장 · 조작 불가'
const canCreate=computed(()=>world.value&&characters.value.length<10&&name.value.trim()&&gender.value&&birth.value&&birth.value<=kdate(now.value))
function save(){try{localStorage.setItem(KEY,JSON.stringify({world:world.value,characters:characters.value,familyNpcs:familyNpcs.value})) ;error.value='';return true}catch{error.value='저장에 실패했습니다. 저장 공간을 확인해주세요.';return false}}
function startWorld(){if(world.value||!startValid.value)return;const t=Date.now(),start=mode.value==='now'?t:chosen.value;if(start>t)return;world.value={startedAt:start,realStart:t};if(!save())world.value=null}
function addCharacter(){if(!canCreate.value)return;const c={id:crypto.randomUUID?.()||String(Date.now())+Math.random(),name:name.value.trim(),gender:gender.value,birth:birth.value};characters.value.push(c);if(!save())characters.value.pop();else{name.value='';gender.value='';birth.value=''}}
function removeCharacter(c){if(!confirm(c.name+' 캐릭터를 삭제할까요?'+(characters.value.length===1?' 마지막 캐릭터를 삭제하면 세계를 다시 시작할 수 있습니다.':'')))return;const old=[...characters.value],oldWorld=world.value,oldFamily=[...familyNpcs.value];characters.value=characters.value.filter(x=>x.id!==c.id);if(!characters.value.length){world.value=null;familyNpcs.value=[];entered.value=false}if(!save()){characters.value=old;world.value=oldWorld;familyNpcs.value=oldFamily}}
let timer
onMounted(()=>{try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved){world.value=saved.world||null;familyNpcs.value=Array.isArray(saved.familyNpcs)?saved.familyNpcs:[];characters.value=Array.isArray(saved.characters)?saved.characters.slice(0,10):[]}else{const legacy=JSON.parse(localStorage.getItem(OLD)||'null');if(legacy?.startedAt&&legacy?.realStart){world.value={startedAt:legacy.startedAt,realStart:legacy.realStart};if(legacy.name)characters.value=[{id:'legacy-1',name:legacy.name,gender:legacy.gender||'male',birth:legacy.birth||kdate(legacy.startedAt)}];save()}}}catch{error.value='기존 데이터를 불러오지 못했습니다.'}timer=setInterval(()=>{now.value=Date.now()},100)})
onUnmounted(()=>clearInterval(timer))
</script>

<template>
<section class="world-preview">
 <header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock"><small>{{ kdate(now).replaceAll('-','.') }}</small><strong>{{ ktime(now).slice(0,5) }}</strong></div></header>
 <main class="main-zero">
  <div v-if="entered||!world" class="intro"><h1>{{ entered?'게임 세계':'세계 시작' }}</h1></div>
  <template v-if="!world">
   
   <div class="field-row"><span>시작 시간</span><div class="segments"><button :class="{selected:mode==='now'}" @click="mode='now'">현재 시간</button><button :class="{selected:mode==='past'}" @click="mode='past'">과거 설정</button></div></div>
   <div v-if="mode==='past'" class="date-row"><input aria-label="시작 날짜" type="date" v-model="date" :max="kdate(now)"><input aria-label="시작 시각" type="time" v-model="time"></div>
   <div v-else class="current-start">{{ kdate(now).replaceAll('-','.') }} {{ ktime(now) }}</div>
   
   <button class="primary" :disabled="!startValid" @click="startWorld">세계 시작</button>
  </template>
  <template v-else>
   <div class="world-time"><small>세계 시간</small><strong>{{ kdate(gameTime).replaceAll('-','.') }} {{ ktime(gameTime).slice(0,5) }}</strong></div>
   <template v-if="!entered">
    <div class="section-title"><strong>캐릭터</strong><span>{{ characters.length }} / 10</span></div>
    <div v-for="c in characters" :key="c.id" class="character"><div><strong>{{ c.name }}</strong><small>{{ c.gender==='male'?'남성':'여성' }} · {{ c.birth }} · {{ born(c)?ageOf(c.birth)+'세':'미출생' }}</small></div><button class="delete" @click="removeCharacter(c)">삭제</button></div>
    <form v-if="characters.length<10" @submit.prevent="addCharacter">
     <label>이름<input v-model="name" maxlength="60" placeholder="캐릭터 이름" required></label>
     <div class="field-row"><span>성별</span><div class="segments"><button type="button" :class="{selected:gender==='male'}" @click="gender='male'">남성</button><button type="button" :class="{selected:gender==='female'}" @click="gender='female'">여성</button></div></div>
     <label>생년월일<input type="date" v-model="birth" :max="kdate(now)" required></label>
     <button class="secondary" type="submit" :disabled="!canCreate">+ 캐릭터 생성</button>
    </form>
    <button class="primary" :disabled="!characters.length" @click="entered=true">게임 입장</button>
   </template>
   <template v-else>
    <div class="passerby-slot" role="status">
     <TransitionGroup name="passerby"><div v-for="person in visibleExtras" :key="person.id" class="passerby"><strong>{{ person.name }} · {{ person.age }}세</strong></div></TransitionGroup>
    </div>
    <div v-for="c in visibleCharacters" :key="c.id" class="character"><div><strong>{{ c.name }}</strong><small>{{ ageOf(c.birth) }}세 · {{ characterStatus(c) }}</small></div></div><button class="primary" @click="entered=false">캐릭터 관리로 돌아가기</button></template>
  </template>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
 </main>
</section>
</template>

<style scoped>
.world-preview{position:fixed;inset:0;display:flex;flex-direction:column;background:#0b111b;color:#edf2f8;font:14px system-ui}
.game-head{display:flex;align-items:center;justify-content:space-between;padding:calc(12px + env(safe-area-inset-top)) 16px 12px;border-bottom:1px solid #2a394a}
.game-brand{display:flex;align-items:center;gap:9px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:17px}.game-brand small,.game-clock small{display:block;color:#91a5bb;font-size:10px}.game-clock{text-align:right;font-variant-numeric:tabular-nums}.game-clock strong{font-size:19px;color:#e8cf9b}
.main-zero{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;padding:20px 16px max(24px,env(safe-area-inset-bottom))}.main-zero::-webkit-scrollbar{display:none}.intro small{color:#d8b97e;font-size:11px;letter-spacing:1px}.intro h1{margin:5px 0 20px;font-size:25px}.hint{color:#91a5bb;line-height:1.7;font-size:13px}.field-row,.character,.section-title{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:1px solid #2a394a;padding:12px 0}.segments{display:flex;gap:18px}button{font:inherit;cursor:pointer}.segments button,.delete{border:0;background:none;color:#91a5bb;padding:8px 0}.segments .selected{color:#e8cf9b;font-weight:700}.delete{color:#d7a4a4}.date-row{display:flex;gap:10px;margin-top:12px}.date-row input{min-width:0;flex:1}.current-start,.world-time strong{font-variant-numeric:tabular-nums}.current-start{font-size:22px;margin:20px 0}.world-time{display:grid;gap:6px;margin-bottom:22px}.world-time strong{font-size:clamp(21px,5.8vw,29px);color:#e8cf9b;font-weight:650}.world-time small,.character small{color:#91a5bb}.section-title{margin-top:12px}.section-title span{color:#d8b97e}.character strong,.character small{display:block}.character small{margin-top:5px;font-size:12px}form{display:grid;gap:12px;margin-top:22px}form label{display:grid;gap:8px;color:#c5d0dd}input{box-sizing:border-box;width:100%;min-height:44px;background:transparent;color:#edf2f8;border:1px solid #34465b;border-radius:7px;padding:9px;font:inherit;color-scheme:dark}.primary,.secondary{width:100%;min-height:48px;border-radius:8px;margin-top:20px;font-weight:700}.primary{background:#e8cf9b;color:#17202c;border:0}.secondary{background:transparent;color:#e8cf9b;border:1px solid #a48a60;margin-top:4px}button:disabled{opacity:.4;cursor:not-allowed}.error{color:#eaa}

/* Flat onboarding: no nested panels, outlines or colored surfaces. */
.world-preview{background:#0b111b}
.world-preview .game-head,.world-preview .main-zero,.world-preview .intro,.world-preview .world-time,.world-preview .field-row,.world-preview .section-title,.world-preview .character,.world-preview form,.world-preview label,.world-preview .segments,.world-preview .date-row,.world-preview .current-start{background:transparent;border:0;box-shadow:none;border-radius:0}
.world-preview .main-zero{width:100%;max-width:none;box-sizing:border-box;margin:0}
.world-preview input,.world-preview button{background:transparent;border:0;box-shadow:none;border-radius:0}
.world-preview input{padding:9px 0}
.world-preview .primary,.world-preview .secondary{color:#e8cf9b;background:transparent;border:0}
.world-preview input:focus-visible,.world-preview button:focus-visible{outline:1px solid #e8cf9b;outline-offset:2px}

/* Keep the top navigation visually distinct; content remains flat. */
.world-preview .game-head{background:#171e29;border-bottom:1px solid #303946;flex-shrink:0}

/* Consistent mobile typography and vertical rhythm. */
.world-preview{line-height:1.5;letter-spacing:.01em}
.world-preview .main-zero{padding:24px 20px max(24px,env(safe-area-inset-bottom))}
.world-preview .intro h1{margin:6px 0 24px;line-height:1.3}
.world-preview .field-row,.world-preview .section-title,.world-preview .character{padding:14px 0;gap:16px}
.world-preview .segments{gap:24px}
.world-preview .world-time{gap:8px;margin-bottom:24px}
.world-preview form{gap:18px;margin-top:24px}
.world-preview form label{gap:6px}
.world-preview .character small{margin-top:6px}
.world-preview .current-start{margin:18px 0 24px}
.world-preview .primary,.world-preview .secondary{letter-spacing:.025em}
.world-preview .game-brand{gap:8px}
.world-preview .game-clock{line-height:1.3}

/* Compact content; preserve the distinct top bar and touch targets. */
.world-preview .main-zero{padding:12px 16px max(12px,env(safe-area-inset-bottom));line-height:1.35}
.world-preview .intro h1{font-size:21px;margin:3px 0 8px}
.world-preview .field-row,.world-preview .section-title,.world-preview .character{padding:3px 0;gap:10px}
.world-preview .segments{gap:16px}
.world-preview .segments button,.world-preview .delete{min-height:44px;padding:4px 0}
.world-preview .current-start{font-size:18px;margin:4px 0 6px}
.world-preview .world-time{gap:3px;margin-bottom:8px}
.world-preview .world-time strong{font-size:22px}
.world-preview .section-title{margin-top:4px}
.world-preview form{gap:4px;margin-top:8px}
.world-preview form label{gap:0}
.world-preview input{min-height:44px;padding:4px 0}
.world-preview .date-row{margin-top:2px}
.world-preview .primary,.world-preview .secondary{min-height:44px;margin-top:4px;padding:4px 0}
.world-preview .character small{margin-top:2px}

/* Delineate interactive controls only, without adding content panels. */
.world-preview input{background:#141d29;border:1px solid #354456;border-radius:6px;padding:6px 10px}
.world-preview .segments{gap:6px}
.world-preview .segments button{border:1px solid #354456;border-radius:6px;padding:4px 12px;min-height:36px}
.world-preview .segments .selected{border-color:#d8b97e;background:#24251f}
.world-preview .primary{background:#e8cf9b;color:#17202c;border-radius:6px}
.world-preview .secondary{border:1px solid #a48a60;border-radius:6px}
.world-preview form label{gap:4px}
.world-preview form{gap:8px}

/* Refined compact mobile UI: one canvas, distinct header, clear controls. */
.world-preview{background:#0d131d;color:#edf1f7;letter-spacing:0}
.world-preview .game-head{background:#192230;border-bottom:1px solid #303c4c;padding:calc(10px + env(safe-area-inset-top)) 16px 10px}
.world-preview .game-brand strong{font-size:15px;letter-spacing:.045em}
.world-preview .game-clock strong{font-size:19px}
.world-preview .main-zero{padding:14px 16px max(14px,env(safe-area-inset-bottom))}
.world-preview .intro h1{font-size:21px;font-weight:700;margin:0 0 12px}
.world-preview .world-time{gap:3px;margin-bottom:14px}
.world-preview .world-time small{font-size:11px}
.world-preview .world-time strong{font-size:23px;letter-spacing:-.025em}
.world-preview .section-title{padding:5px 0;font-size:13px}
.world-preview .section-title span{font-size:12px}
.world-preview .character{padding:5px 0}
.world-preview form{gap:9px;margin-top:10px}
.world-preview form label{font-size:12px;font-weight:500;gap:4px}
.world-preview input{font-size:14px;background:#151e2b;border:1px solid #344254;border-radius:7px;min-height:42px}
.world-preview input::placeholder{color:#8291a5}
.world-preview .field-row>span{font-size:12px;color:#c5d0dd}
.world-preview .segments button{min-height:40px;padding:4px 14px;border-radius:7px;color:#aab8ca}
.world-preview .segments .selected{color:#f1d8a5;background:#28261f;border-color:#c7a66e}
.world-preview .primary,.world-preview .secondary{min-height:44px;border-radius:7px;font-size:14px;margin-top:6px}
.world-preview .primary{background:#e8cf9b;color:#17202c}
.world-preview .secondary{border-color:#8e7955;color:#e8cf9b}
.world-preview .primary:disabled,.world-preview .secondary:disabled{opacity:.45}

.passerby-slot{min-height:26px;margin:10px 0 12px}
.passerby{display:grid;gap:3px}
.passerby strong{color:#edf2f8}
.passerby-enter-active,.passerby-leave-active{transition:opacity .22s ease,transform .22s ease}
.passerby-enter-from,.passerby-leave-to{opacity:0;transform:translateY(4px)}
@media(prefers-reduced-motion:reduce){.passerby-enter-active,.passerby-leave-active{transition:none}}
</style>