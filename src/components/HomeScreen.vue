<script setup>
import { ref, computed, onUnmounted, onMounted } from 'vue'
import Wallpaper from './Wallpaper.vue'
const now = ref(new Date())
const online = ref(navigator.onLine)
const timer = setInterval(() => {
  now.value = new Date()
  online.value = navigator.onLine
}, 1000)
onUnmounted(() => clearInterval(timer))
const wallpaperFilter = computed(() => {
  const hour = now.value.getHours()
  if (hour < 6) return 'hue-rotate(26deg) saturate(0.8) brightness(0.63)'
  if (hour < 12) return 'hue-rotate(-42deg) saturate(0.9) brightness(1.18)'
  if (hour < 18) return 'hue-rotate(-65deg) saturate(1.1) brightness(1.35)'
  return 'hue-rotate(0deg) saturate(1) brightness(1)'
})
const time = computed(() =>
  now.value.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }),
)
const date = computed(() =>
  now.value.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }),
)
const lines = [
  '안녕하세요. 저는 리온이라고 합니다.',
  '앞으로 당신과 함께 이 세계에서 새로운 이야기를 만들어 가게 될 거예요.',
  '그럼, 지금부터 우리의 새로운 여정을 시작해 볼까요?',
]
const stage = ref('home')
const index = ref(0)
const dialogue = ref('')
const typing = ref(false)
let introTimer, typeTimer, transitionTimer
function reveal() {
  clearInterval(typeTimer)
  dialogue.value = ''
  typing.value = true
  let n = 0
  typeTimer = setInterval(() => {
    dialogue.value = lines[index.value].slice(0, ++n)
    if (n >= lines[index.value].length) {
      clearInterval(typeTimer)
      typing.value = false
    }
  }, 34)
}
function advance() {
  if (typing.value) {
    clearInterval(typeTimer)
    dialogue.value = lines[index.value]
    typing.value = false
    return
  }
  if (index.value < lines.length - 1) {
    index.value++
    reveal()
  } else {
    stage.value = 'entering'
    transitionTimer = setTimeout(() => { stage.value = 'entered' }, 2800)
  }
}
onMounted(() => {
  introTimer = setTimeout(() => { stage.value = 'dialogue'; reveal() }, 1100)
})
onUnmounted(() => {
  clearTimeout(introTimer)
  clearInterval(typeTimer)
  clearTimeout(transitionTimer)
})
</script>
<template>
  <div class="phone">
    <Wallpaper :style="{ filter: wallpaperFilter, transition: 'filter 3s ease' }" />
    <div class="brand">
      <strong><i></i>Playboard</strong>
      <svg v-if="online" viewBox="0 0 24 24" aria-label="온라인">
        <path
          d="M2 8Q12 -1 22 8M5.5 12Q12 6 18.5 12M9 16Q12 13 15 16"
          stroke-width="2.5"
        />
        <circle cx="12" cy="20" r="1.3" fill="white" /></svg
      ><span v-else>오프라인</span>
    </div>
    <div class="clock">
      <time
        >{{ time.split(' ')[0]
        }}</time
      >
      <div>{{ date }}</div>
    </div>
    <Transition name="rion-veil">
      <div v-if="stage === 'dialogue'" class="rion-veil" aria-hidden="true"></div>
    </Transition>
    <Transition name="rion-sheet">
      <section v-if="stage === 'dialogue'" class="rion-panel" aria-label="리온과의 대화">
        <div class="rion-grip"></div>
        <div class="rion-header">
          <div class="rion-emblem"><svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 4 42 14v20L24 44 6 34V14Z" stroke="currentColor" stroke-width="1.4"/><path d="m24 12 10 12-10 12-10-12Z" fill="currentColor" fill-opacity=".25" stroke="currentColor"/><circle cx="24" cy="24" r="3" fill="currentColor"/></svg></div>
          <div><strong>RION</strong><small>리온 · 시스템 안내</small></div>
          <div class="rion-steps" aria-label="대화 진행"><i v-for="n in lines.length" :key="n" :class="{active:n <= index + 1}"></i></div>
        </div>
        <p class="rion-dialogue" aria-live="polite">{{ dialogue }}<span v-if="typing" class="rion-cursor"></span></p>
        <button class="rion-next" @click="advance"><span>{{ typing ? '대사 표시' : index === lines.length - 1 ? '여정 시작' : '계속' }}</span><span aria-hidden="true">›</span></button>
      </section>
    </Transition>
    <Transition name="rion-veil">
      <div v-if="stage === 'entering' || stage === 'entered'" class="rion-world" :class="{ready:stage === 'entered'}" role="status">
        <div class="rion-portal"><i></i><i></i><i></i><b></b></div>
        <strong>{{ stage === 'entered' ? 'PLAYBOARD' : 'WORLD CONNECTION' }}</strong>
        <small>{{ stage === 'entered' ? '새로운 여정의 시작' : '새로운 세계에 연결하고 있습니다' }}</small>
      </div>
    </Transition>
    <button class="handle" aria-label="홈 화면"></button>
  </div>
</template>

<style scoped>
.rion-veil{position:absolute;inset:0;background:linear-gradient(transparent 20%,rgba(4,12,25,.6));z-index:20;pointer-events:none}
.rion-panel{position:absolute;z-index:21;bottom:0;left:0;right:0;padding:12px 24px max(34px,env(safe-area-inset-bottom));border-radius:28px 28px 0 0;background:linear-gradient(145deg,rgba(31,48,66,.98),rgba(13,23,38,.99));border-top:1px solid #9ac8ed55;box-shadow:0 -12px 60px #0005;color:#f2f7ff;backdrop-filter:blur(24px);box-sizing:border-box}
.rion-grip{width:34px;height:4px;background:#a9c4dc55;border-radius:8px;margin:0 auto 20px}
.rion-header{display:flex;align-items:center;gap:12px}
.rion-emblem{width:46px;height:46px;padding:6px;box-sizing:border-box;border:1px solid #8cc8f04d;border-radius:14px;background:#8cc8f014;color:#a8ddff;filter:drop-shadow(0 0 8px #7bc8ff44)}
.rion-header strong{display:block;letter-spacing:.2em;font-size:15px;color:#d4eaff}
.rion-header small{display:block;font-size:11px;color:#a0b4c9;margin-top:4px}
.rion-steps{display:flex;gap:5px;margin-left:auto}.rion-steps i{width:6px;height:6px;border-radius:50%;background:#ffffff24}.rion-steps i.active{background:#a5dfff;box-shadow:0 0 7px #a5dfff77}
.rion-dialogue{min-height:100px;margin:20px 0 16px;font-size:16px;line-height:1.85;word-break:keep-all;white-space:pre-wrap}
.rion-cursor{display:inline-block;width:2px;height:1em;background:#a5dfff;margin-left:4px;vertical-align:middle;animation:rion-blink .7s infinite alternate}
.phone .rion-next{display:flex;justify-content:space-between;align-items:center;width:100%;padding:13px 17px;border:1px solid #c7e5ff88;border-radius:12px;background:linear-gradient(110deg,#d4eaff,#91bbdf);color:#12283b;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 4px 18px #8acaff22}
.phone .rion-next:active{transform:scale(.98)}.rion-next:focus-visible{outline:2px solid white;outline-offset:3px}
.rion-sheet-enter-active,.rion-sheet-leave-active{transition:transform .75s cubic-bezier(.2,.8,.2,1),opacity .6s}.rion-sheet-enter-from,.rion-sheet-leave-to{transform:translateY(105%);opacity:0}
.rion-veil-enter-active,.rion-veil-leave-active{transition:opacity 1s}.rion-veil-enter-from,.rion-veil-leave-to{opacity:0}
.rion-world{position:absolute;inset:0;z-index:22;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:radial-gradient(ellipse at center,#254765,#080f1d 68%);color:#d9efff;text-align:center}
.rion-world strong{font-size:16px;letter-spacing:.28em}.rion-world small{font-size:12px;color:#a8c4db}
.rion-portal{width:130px;height:130px;position:relative;margin-bottom:22px;display:grid;place-items:center}
.rion-portal i{position:absolute;inset:0;border:1px solid #a3dbff77;border-radius:50%;animation:rion-pulse 2s infinite}.rion-portal i:nth-child(2){inset:14px;animation-delay:.3s}.rion-portal i:nth-child(3){inset:28px;animation-delay:.6s}.rion-portal b{width:26px;height:26px;background:#c5eaff;transform:rotate(45deg);box-shadow:0 0 35px #7acbff}
.rion-world.ready .rion-portal i{animation:none;opacity:.45}
@keyframes rion-pulse{0%,100%{transform:scale(.9);opacity:.35}50%{transform:scale(1.1);opacity:1}}@keyframes rion-blink{to{opacity:0}}
@media(prefers-reduced-motion:reduce){.rion-sheet-enter-active,.rion-sheet-leave-active,.rion-veil-enter-active,.rion-veil-leave-active{transition:none}.rion-portal i,.rion-cursor{animation:none}}

/* Match the existing phone scale, not fixed desktop pixels. */
.rion-panel{--rion-u:clamp(1px,calc(var(--u) / 3.9),2.6px);display:flex;flex-direction:column;min-height: min(43%, calc(390 * var(--rion-u)));max-height:85%;overflow-y:auto;padding:calc(12 * var(--rion-u)) 6% calc(24 * var(--rion-u) + env(safe-area-inset-bottom));border-radius:calc(28 * var(--rion-u)) calc(28 * var(--rion-u)) 0 0}
.rion-grip{width:calc(36 * var(--rion-u));height:calc(4 * var(--rion-u));flex-shrink:0;margin-bottom:calc(18 * var(--rion-u))}
.rion-header{gap:calc(12 * var(--rion-u))}
.rion-emblem{width:calc(48 * var(--rion-u));height:calc(48 * var(--rion-u));flex-shrink:0;padding:calc(6 * var(--rion-u))}
.rion-emblem svg{width:100%;height:100%}
.rion-header strong{font-size:calc(18 * var(--rion-u))}
.rion-header small{font-size:calc(13 * var(--rion-u));letter-spacing:0}
.rion-steps i{width:calc(7 * var(--rion-u));height:calc(7 * var(--rion-u))}
.rion-dialogue{flex:1;min-height:calc(108 * var(--rion-u));font-size:calc(21 * var(--rion-u));line-height:1.65;margin:calc(20 * var(--rion-u)) 0 calc(16 * var(--rion-u));color:#f2f7ff;overflow-wrap:anywhere}
.phone .rion-next{flex-shrink:0;min-height:calc(58 * var(--rion-u));padding:calc(12 * var(--rion-u)) calc(17 * var(--rion-u));border-radius:calc(14 * var(--rion-u));font-size:calc(18 * var(--rion-u));font-weight:700;justify-content:space-between;background:linear-gradient(110deg,#d4eaff,#91bbdf);color:#12283b}
@media (orientation:landscape) and (max-height:540px){.rion-panel{--rion-u:1px;min-height:0;max-height:95%;padding-block:8px max(12px,env(safe-area-inset-bottom))}.rion-dialogue{min-height:0;margin:10px 0;font-size:18px}.rion-grip{margin-bottom:8px}.phone .rion-next{min-height:48px}}
</style>
