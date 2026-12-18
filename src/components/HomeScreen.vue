<script setup>
defineProps({ saved: Boolean })
defineEmits(['start', 'resume'])
const date = __BUILD_DATE__
const glyphs = [
  '11110 10001 10001 11110 10000 10000 10000',
  '11100 00100 00100 00100 00100 00100 01110',
  '00000 00000 01110 00001 01111 10001 01111',
  '00000 00000 10001 10001 10001 10001 01111 00001 01110',
  '10000 10000 11110 10001 10001 10001 11110',
  '00000 00000 01110 10001 10001 10001 01110',
  2,
  '00000 00000 10110 11001 10000 10000 10000',
  '00001 00001 01111 10001 10001 10001 01111',
]
let logo = ''
glyphs.forEach((g, i) =>
  (g === 2 ? glyphs[2] : g).split(' ').forEach((row, y) =>
    [...row].forEach((p, x) => {
      if (p === '1') logo += 'M' + (i * 6 + x + 1) + ' ' + y + 'h1v1h-1z'
    }),
  ),
)
</script>
<template>
  <h1 aria-label="Playboard">
    <svg viewBox="0 0 55 10" preserveAspectRatio="none"><path :d="logo" /></svg
    ><span>플레이보드</span>
  </h1>
  <footer>
    <button class="primary" @click="$emit(saved ? 'resume' : 'start')">
      <i class="triangle"></i>{{ saved ? '이어하기' : '시작하기' }}
    </button>
    <button v-if="saved" class="plain" @click="$emit('start')">
      새로 시작
    </button>
    <small data-version>{{ date }}</small>
  </footer>
</template>
