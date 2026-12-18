<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const now = ref(new Date())
const zone = 'Asia/Seoul'
const time = computed(() => new Intl.DateTimeFormat('en-GB', {timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now.value))
const date = computed(() => new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now.value).replaceAll('-','.'))
let timer
onMounted(() => {timer = setInterval(() => {now.value = new Date()},1000)})
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <main class="rion-screen">
    <header class="top">
      <div class="identity">
        <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 3 L36 12 L36 28 L20 37 L4 28 L4 12 Z" fill="#192b3c" stroke="#91c5e5" stroke-width="1.5"/>
          <path d="M20 3 L20 20 L36 28 M4 28 L20 20 L36 12" fill="none" stroke="#91c5e5" stroke-width="1.5"/>
        </svg>
        <strong>리온</strong>
      </div>
      <div class="standard-time"><time>{{ time }}</time><span>{{ date }}</span></div>
    </header>
  </main>
</template>
<style scoped>
.rion-screen{position:fixed;inset:0;overflow:auto;background:#0e151f;color:#edf2f8;font-family:system-ui,sans-serif}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px max(16px,env(safe-area-inset-right)) 16px max(16px,env(safe-area-inset-left));padding-top:max(16px,env(safe-area-inset-top));border-bottom:1px solid #273343;background:#0e151f}
.identity{display:flex;align-items:center;gap:12px}.identity svg{flex-shrink:0}.identity strong{font-size:20px;font-weight:700}
.standard-time{display:flex;flex-direction:column;align-items:flex-end;font-variant-numeric:tabular-nums;line-height:1.25}.standard-time time{font-size:24px;font-weight:600}.standard-time span{font-size:12px;color:#94a7ba}
</style>
