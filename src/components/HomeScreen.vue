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
  hours = ref(read('24h', true))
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
const engines = [
  { name: '이야기 엔진', version: '2026.12.18', status: '개발 중', kind: 'engine', symbol: 'book' },
  { name: '경영 엔진', version: null, status: '개발 예정', symbol: 'chart' },
  { name: '시뮬레이션 엔진', version: null, status: '개발 예정', symbol: 'cube' },
  { name: '커스텀 엔진', version: null, status: '개발 예정', symbol: 'blocks' },
]
const sortedEngines = computed(() => [...engines].sort((a,b) =>
  Number(!a.version) - Number(!b.version) || a.name.localeCompare(b.name, 'ko')))
const phases = [
  [
    "엔진 상세 화면",
    "엔진 소개 및 상세 정보 화면 구성"
  ],
  [
    "엔진별 날짜 버전 관리",
    "엔진별 배포 날짜 및 버전 독립 관리"
  ],
  [
    "버전별 개발 이력",
    "버전별 추가 및 변경 기능 기록"
  ],
  [
    "엔진 설치 시스템",
    "상세 화면에서 설치 및 홈 화면 등록"
  ],
  [
    "엔진 업데이트 시스템",
    "기존 데이터를 유지하며 최신 버전 적용"
  ],
  [
    "엔진 실행 시스템",
    "설치된 엔진 실행 및 종료"
  ],
  [
    "엔진별 환경설정",
    "엔진별 옵션 관리"
  ],
  [
    "홈 화면 앱 관리",
    "앱 배치 및 바로가기 관리"
  ],
  [
    "로컬 데이터 저장",
    "기기 내부 플레이 데이터 저장"
  ],
  [
    "데이터 불러오기",
    "저장된 플레이 이어하기"
  ],
  [
    "데이터 내보내기",
    "로컬 데이터 백업 파일 생성"
  ],
  [
    "데이터 가져오기",
    "백업 파일 복원"
  ],
  [
    "이야기 엔진",
    "선택형 이야기 기본 기능 개발"
  ],
  [
    "세계관 설정",
    "이야기 배경 및 세계 설정"
  ],
  [
    "등장인물 관리",
    "등장인물 생성 및 정보 관리"
  ],
  [
    "선택형 스토리",
    "선택에 따른 이야기 분기"
  ],
  [
    "이야기 기록 관리",
    "진행 내역 및 기록 확인"
  ],
  [
    "경영 엔진",
    "자원 및 경영 시스템 개발"
  ],
  [
    "시뮬레이션 엔진",
    "시뮬레이션 기본 기능 개발"
  ],
  [
    "커스텀 엔진",
    "사용자 정의 엔진 기반 구축"
  ]
]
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
        <div class="inner" :class="{ 'road-inner': page === 'road' }">
          <template v-if="page === 'store'">
            <div v-for="(engine, index) in sortedEngines" :key="engine.name" class="store-card" :class="{ unreleased: !engine.version, boundary: index > 0 && !engine.version && sortedEngines[index-1].version }">
              <AppIcon v-if="engine.kind" :kind="engine.kind" />
              <div v-else class="store-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                  <path v-if="engine.symbol === 'chart'" d="M4 19V5M4 19H20M8 15V11M13 15V7M18 15V4"/>
                  <path v-else-if="engine.symbol === 'cube'" d="M12 3L21 8V16L12 21L3 16V8ZM3 8L12 13L21 8M12 13V21"/>
                  <path v-else d="M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z"/>
                </svg>
              </div>
              <div class="store-info"><strong>{{ engine.name }}</strong><small>{{ engine.status }}</small></div>
              <span class="store-version">{{ engine.version || '미출시' }}</span>
              <svg class="store-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5L16 12L9 19" fill="none" stroke="currentColor" stroke-width="2"/></svg>
            </div>
          </template>
          <template v-if="page === 'road'">
            <div class="road-count">{{ phases.length }}개 개발 항목</div>
            <article v-for="([label, description], index) in phases" :key="label" class="road-card" :class="{ next: index === 0 }">
              <div class="road-heading">
                <span class="road-number">{{ String(index + 1).padStart(2, '0') }}</span>
                <strong>{{ label }}</strong>
                <span class="road-status">{{ index === 0 ? '다음 개발' : '예정' }}</span>
              </div>
              <div class="road-description">{{ description }}</div>
            </article>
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

<style scoped>
.road-inner { flex: 1; min-height: 0; padding: .35em 3% 1em; overflow: hidden; overscroll-behavior: none; mask-image: linear-gradient(to bottom, #000 0%, #000 calc(100% - 2.5em), transparent 100%); }
.bar { flex-shrink: 0; }
.road-count { color: #c2bedc; font-size: .82em; margin: 0 0 .8em; }
.road-card { box-sizing: border-box; width: 100%; padding: .85em 1em; margin-bottom: .55em; border-radius: .85em; background: #ffffff0d; border: 1px solid #ffffff12; }
.road-card.next { background: #7772bc30; border-color: #aaa4ff55; }
.road-heading { display: flex; align-items: center; gap: .6em; }
.road-heading strong { flex: 1; min-width: 0; font-size: 1em; }
.road-number, .road-status { font-size: .75em; color: #b5b2cc; white-space: nowrap; }
.next .road-status { color: #c9c5ff; }
.road-description { color: #c2bedc; font-size: .85em; line-height: 1.5; margin-top: .45em; overflow-wrap: anywhere; }
.store-card { display:flex; align-items:center; gap:.65em; box-sizing:border-box; width:100%; padding:.8em; margin-bottom:.55em; border-radius:.85em; background:#ffffff0d; border:1px solid #ffffff12; }
.store-card.boundary { margin-top:1.25em; }
.store-card > :first-child { width:2.7em; height:2.7em; flex:none; }
.store-icon { display:grid; place-items:center; border-radius:.65em; background:#343548; color:#b5b2cc; }
.store-icon svg { width:60%; height:60%; }
.store-info { flex:1; min-width:0; display:flex; flex-direction:column; gap:.3em; }
.store-info strong { font-size:.95em; }
.store-info small, .store-version { color:#b5b2cc; font-size:.75em; }
.store-version { white-space:nowrap; }
.store-chevron { width:.8em; height:.8em; color:#9996af; flex:none; }
</style>
