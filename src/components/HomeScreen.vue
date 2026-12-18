<script setup>
import { ref, computed, onUnmounted } from 'vue'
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
    <button class="handle" aria-label="홈 화면"></button>
  </div>
</template>
