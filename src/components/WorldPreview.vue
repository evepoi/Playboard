<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const clock = ref(Date.now())
const name = ref(''), gender = ref(''), birth = ref(''), mode = ref('now')
const localDate = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const localTime = ms => new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour12: false })
const date = ref(localDate(clock.value)), time = ref(localTime(clock.value).slice(0,5))
const chosen = computed(() => Date.parse(date.value+'T'+time.value+':00+09:00'))
const valid = computed(() => !!name.value.trim() && !!gender.value && !!birth.value && birth.value <= localDate(clock.value) && (mode.value === 'now' || (Number.isFinite(chosen.value) && chosen.value <= clock.value && birth.value <= date.value)))
const key = 'playboard-main-zero-v1'
const session = ref(null)
const gameTime = ref(clock.value)
const error = ref('')
try { const saved = JSON.parse(localStorage.getItem(key) || 'null'); if (saved && Number.isFinite(saved.startedAt) && Number.isFinite(saved.realStart)) session.value = saved } catch {}
function tick() {
  const now = Date.now()
  clock.value = now
  const s = session.value
  if (!s) return
  const elapsed = Math.max(0, now - s.realStart)
  const projected = s.startedAt + elapsed * 24
  if (!s.synced && projected >= now) {
    s.synced = true
    try { localStorage.setItem(key, JSON.stringify(s)) } catch { error.value = '동기화 상태를 저장하지 못했습니다.' }
  }
  gameTime.value = s.synced ? now : Math.min(now, projected)
}
function start() {
  tick()
  if (!valid.value) return
  const now = Date.now(), startedAt = mode.value === 'now' ? now : chosen.value
  if (startedAt > now) return
  const s = { name: name.value.trim(), gender: gender.value, birth: birth.value, startedAt, realStart: now, synced: startedAt === now }
  try { localStorage.setItem(key, JSON.stringify(s)) } catch { error.value = '사용자 정보를 저장하지 못했습니다.'; return }
  session.value = s
  tick()
}
let timer
onMounted(() => { tick(); timer = setInterval(tick, 1000) })
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <section class="world-preview">
    
      <header class="game-head">
        <div class="game-brand">
          <span class="game-logo">P</span>
          <div><strong>PLAYBOARD</strong><small>PROJECT TIMELINE</small></div>
        </div>
        <div class="game-clock">
          <small>{{ new Date(clock).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).replaceAll('-', '.') }}</small>
          <strong>{{ new Date(clock).toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour12: false, hour: '2-digit', minute: '2-digit' }) }}</strong>
        </div>
      </header>
      <div class="main-zero">
        <div class="intro"><small>MAIN Lv.0</small><h1>{{ session ? session.name : '새로운 시작' }}</h1></div>
        <form v-if="!session" @submit.prevent="start">
          <label>이름<input v-model="name" required placeholder="이름 입력" maxlength="60"></label>
          <div class="field-row"><label>성별</label><div class="segments"><button type="button" :class="{selected:gender==='male'}" @click="gender='male'">남성</button><button type="button" :class="{selected:gender==='female'}" @click="gender='female'">여성</button></div></div>
          <label class="field-row">생년월일<input type="date" v-model="birth" :max="localDate(clock)" required></label>
          
          <div class="field-row"><label>시작 시간</label><div class="segments"><button type="button" :class="{selected:mode==='now'}" @click="mode='now'">표준시간</button><button type="button" :class="{selected:mode==='past'}" @click="mode='past'">직접 설정</button></div></div>
          <div v-if="mode==='past'" class="date-row"><input aria-label="시작 날짜" type="date" v-model="date" :max="localDate(clock)" required><input aria-label="시작 시각" type="time" v-model="time" required></div>
          <div v-if="mode==='now'" class="current-start">{{ localDate(clock).replaceAll('-', '.') }} {{ localTime(clock).slice(0,5) }}</div><div class="time-info"><strong>{{ mode==='now' ? '실시간 진행 · 1초 = 1틱' : '시간 동기화 진행 · 1초 = 24틱' }}</strong><small v-if="mode==='past'">동기화 후 1초 = 1틱 고정</small><small v-if="mode==='past' && chosen>clock">미래 시간은 설정할 수 없습니다.</small></div>
          <button class="start" :disabled="!valid" type="submit">시작</button>
        </form>
        <div v-else class="running"><p>시스템 시작 완료</p><small>게임 시간</small><strong>{{ localDate(gameTime).replaceAll('-', '.') }} {{ localTime(gameTime) }}</strong><p>{{ session.synced ? '실시간 진행 · 1초 = 1틱' : '시간 동기화 진행 · 1초 = 24틱' }}</p></div>
        <p v-if="error" role="alert">{{ error }}</p>
      </div>
  </section>
</template>

<style scoped>
.world-preview{position:fixed;inset:0;background:#0b111b;color:#edf2f8;overflow:hidden;font:14px system-ui}
.game-head{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #2a394a;margin-bottom:12px;padding:calc(12px + env(safe-area-inset-top)) 0 14px}
.game-brand{display:flex;align-items:center;gap:9px;min-width:0}
.game-logo{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:#d8b97e;color:#18202b;font-weight:900;font-size:22px}
.game-head strong{display:block}
.game-brand strong{font-size:clamp(13px,4vw,19px);letter-spacing:.5px}
.game-head small{display:block;margin:0;color:#91a5bb;line-height:1.4}
.game-brand small{font-size:9px;letter-spacing:1px;margin-top:3px}
.game-clock{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.game-clock small{font-size:11px;letter-spacing:0}
.game-clock strong{font-size:20px;color:#e8cf9b}

.game-head{flex:none}
.main-zero{flex:1;overflow-y:auto;scrollbar-width:none;padding:16px 0 max(20px,env(safe-area-inset-bottom))}
.main-zero::-webkit-scrollbar{display:none}
.intro{text-align:center;margin:10px 0 24px}
.intro small{color:#d8b97e;letter-spacing:1px;margin:0;font-size:11px}
.intro h1{font-size:26px;margin:6px 0;color:#edf2f8}
.main-zero form{display:flex;flex-direction:column;gap:10px}
.main-zero label{display:flex;flex-direction:column;gap:7px;color:#c5d0dd;font-size:13px}
.main-zero input,.main-zero button{box-sizing:border-box;min-width:0;font:inherit;color:#edf2f8;border:1px solid #34465b;border-radius:8px;background:#152131;padding:12px;color-scheme:dark}
.main-zero input{width:100%;font-size:16px}
.segments,.date-row{display:flex;gap:8px}
.segments button,.date-row input{flex:1}
.segments button.selected{border-color:#d8b97e;color:#e8cf9b;background:#29303a}
.main-zero hr{width:100%;border:0;border-top:1px solid #2a394a;margin:10px 0}
.time-info{background:#152131;border-radius:8px;padding:12px;display:grid;gap:6px;color:#e8cf9b}
.time-info small{color:#91a5bb;margin:0;font-size:12px;letter-spacing:0}
.main-zero button.start{margin-top:12px;background:#e8cf9b;color:#17202c;font-size:17px;font-weight:700;border:0}
.main-zero button:disabled{opacity:.4}
.running{text-align:center;display:grid;gap:10px;color:#e8cf9b}
.running p{margin:0}

/* Flat, single-surface onboarding */
.main-zero{width:100%;min-height:0;max-width:none;height:auto;margin:0;padding-top:12px;background:none;border:0;box-shadow:none}
.intro{text-align:left;margin:8px 0 20px}
.intro h1{font-size:24px;margin:5px 0}
.main-zero form{background:transparent!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0;gap:0;border-radius:0}
.main-zero form>label,.field-row,.date-row{border-bottom:1px solid #2a394a;padding:12px 0}
.main-zero form>label:first-child{gap:4px}
.main-zero input,.main-zero button:not(.start){background:transparent;border:0;border-radius:0;box-shadow:none;padding:8px 0}
.main-zero input:focus-visible,.main-zero button:focus-visible{outline:1px solid #d8b97e;outline-offset:2px}
.field-row{display:flex!important;flex-direction:row!important;align-items:center;justify-content:space-between;gap:12px}
.field-row>input{width:auto;max-width:65%;text-align:right}
.field-row .segments{flex:0 1 auto;gap:20px}
.segments button{white-space:nowrap;color:#91a5bb}
.segments button.selected{background:transparent;border:0;color:#e8cf9b;font-weight:700}
.date-row input{width:0}
.current-start{font-size:21px;font-variant-numeric:tabular-nums;margin-top:16px}
.time-info{background:transparent;border:0;padding:8px 0;color:#91a5bb;font-size:12px;gap:3px}
.time-info strong{font-weight:500}
.main-zero button.start{margin-top:26px;padding:13px;border-radius:8px;width:100%}

.world-preview{display:flex;flex-direction:column;width:100%;height:100dvh;padding:0;background:#0b111b}
.game-head{width:100%;margin:0;padding:calc(12px + env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 12px max(16px,env(safe-area-inset-left))}
.main-zero{flex:1 1 0;width:100%;min-height:0;margin:0;padding:20px max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));background:none;overflow-x:hidden;overflow-y:auto}
.main-zero form>label,.field-row,.date-row{padding:8px 0}
.main-zero input,.main-zero button{min-height:44px}
.intro{margin:0 0 14px}
.main-zero button.start{margin-top:18px}
</style>
