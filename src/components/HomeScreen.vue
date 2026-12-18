<script setup>
import { ref, computed, onUnmounted } from 'vue'
import Wallpaper from './Wallpaper.vue'
import AppIcon from './AppIcon.vue'
const props = defineProps({ saved: Boolean })
defineEmits(['resume', 'start'])
const apps = {
  store: '엔진 스토어',
  road: '개발 로드맵',
  settings: '설정',
  engine: '이야기 엔진',
}
const build = __BUILD_DATE__
const page = ref('')
const now = ref(new Date())
const online = ref(navigator.onLine)
const timer = setInterval(() => {
  now.value = new Date()
  online.value = navigator.onLine
}, 1000)
onUnmounted(() => clearInterval(timer))
function read(key, def) {
  try {
    return JSON.parse(localStorage.getItem('playboard.' + key)) ?? def
  } catch {
    return def
  }
}
function save(key, value) {
  try {
    localStorage.setItem('playboard.' + key, JSON.stringify(value))
  } catch {}
}
const installed = ref(props.saved || read('engine', false)),
  progress = ref(0),
  theme = ref(read('theme', 0)),
  hours = ref(read('24h', true))
const time = computed(() =>
  now.value.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !hours.value,
  }),
)
const date = computed(() =>
  now.value.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }),
)
let task
function install() {
  if (installed.value) {
    page.value = 'engine'
    return
  }
  if (progress.value) return
  progress.value = 1
  task = setInterval(() => {
    progress.value += 9
    if (progress.value >= 100) {
      clearInterval(task)
      installed.value = true
      save('engine', true)
      progress.value = 0
    }
  }, 120)
}
onUnmounted(() => clearInterval(task))
const phases = [
  ['완료', '모바일 화면과 자동 업데이트'],
  ['진행 중', '스마트폰 홈 화면'],
  ['예정', '엔진 스토어와 설치 관리'],
  ['예정', '엔진별 플레이와 설정'],
]
</script>
<template>
  <div class="phone">
    <Wallpaper :class="'tone' + theme" />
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
        }}<em v-if="!hours">{{ time.split(' ')[1] }}</em></time
      >
      <div>{{ date }}</div>
    </div>
    <button
      v-if="installed"
      class="shortcut installed"
      @click="page = 'engine'"
    >
      <AppIcon kind="engine" />이야기 엔진
    </button>
    <nav class="dock" aria-label="기본 앱">
      <button
        v-for="id in ['store', 'road', 'settings']"
        :key="id"
        class="shortcut"
        @click="page = id"
      >
        <AppIcon :kind="id" />{{ apps[id] }}
      </button>
    </nav>
    <Transition name="open">
      <section v-if="page" class="inside" :key="page">
        <div class="bar">
          <button aria-label="홈으로" @click="page = ''">
            <svg viewBox="0 0 24 24"><path d="M15 4L7 12L15 20" /></svg></button
          >{{ apps[page] }}
        </div>
        <div class="inner">
          <template v-if="page === 'store'">
            <div class="item">
              <AppIcon kind="engine" />
              <div>
                <strong>이야기 엔진</strong>
                <div class="sub">선택형 스토리</div>
              </div>
              <button class="install" @click="install" :disabled="!!progress">
                {{ installed ? '열기' : progress ? progress + '%' : '설치' }}
              </button>
            </div>
            <p>달빛 정거장에서 시작하는 이야기를 선택에 따라 이어가세요.</p>
            <p class="sub">
              {{
                installed
                  ? '홈 화면에 이야기 엔진이 추가됐어요.'
                  : '미리보기에서는 이 기기에 포함된 엔진을 홈 화면에 추가해요.'
              }}
            </p>
          </template>
          <template v-if="page === 'road'">
            <div v-for="[status, label] in phases" :key="label" class="phase">
              <span :class="{ active: status === '진행 중' }">{{ status }}</span
              >{{ label }}
            </div>
          </template>
          <template v-if="page === 'settings'">
            <button
              class="setting"
              @click="
                hours = !hours;
                save('24h', hours)
              "
            >
              24시간 표시<span
                :class="{ on: hours }"
                role="switch"
                :aria-checked="hours"
              ></span>
            </button>
            <h3>배경 색상</h3>
            <div class="themes">
              <button
                v-for="(label, i) in ['노을', '새벽', '밤']"
                :key="label"
                @click="
                  theme = i;
                  save('theme', i)
                "
                :aria-pressed="theme === i"
              >
                <i :class="'tone' + i"></i>{{ label }}
              </button>
            </div>
            <div class="setting">
              Playboard <span>{{ build }}</span>
            </div>
          </template>
          <template v-if="page === 'engine'">
            <div class="feature">
              <AppIcon kind="engine" />
              <h2>달빛 정거장</h2>
            </div>
            <button class="launch" @click="$emit(saved ? 'resume' : 'start')">
              {{ saved ? '이어하기' : '플레이' }}
            </button>
            <button v-if="saved" class="launch muted" @click="$emit('start')">
              새로 시작
            </button>
          </template>
        </div>
      </section></Transition
    >
    <button class="handle" aria-label="홈 화면" @click="page = ''"></button>
  </div>
</template>
