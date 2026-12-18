<script setup>
const name = defineModel({ type: String, required: true })
defineProps({ saved: Boolean })
defineEmits(['start'])
</script>
<template>
  <form @submit.prevent="$emit('start')">
    <h2><label for="name">어떤 이름으로 떠날까요?</label></h2>
    <b v-if="saved">시작하면 이전 기록을 덮어써요.</b>
    <input
      id="name"
      v-model="name"
      autocomplete="off"
      placeholder="이름 입력"
      maxlength="12"
      required
    />
    <button class="primary" :disabled="!name.trim()">이야기 시작</button>
  </form>
</template>
