<script setup>
import { computed } from 'vue'
import { story } from '../story.js'
const props = defineProps({
  save: { type: Object, required: true },
  persist: Boolean,
})
defineEmits(['advance'])
const scene = computed(() => story[props.save.step])
</script>
<template>
  <b>달빛 정거장 · {{ save.name }}</b>
  <p aria-live="polite">{{ scene[0] }}</p>
  <button
    v-for="[label, next] in scene.slice(1)"
    :key="label"
    @click="$emit('advance', next)"
  >
    {{ label }}
  </button>
  <button
    v-if="scene.length === 1"
    class="primary"
    @click="$emit('advance', 0)"
  >
    다른 길 가보기
  </button>
  <p v-if="!persist">이 화면을 닫으면 기록이 사라져요.</p>
</template>
