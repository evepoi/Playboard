<script setup>
import {ref} from 'vue'
import ScheduleApp from './components/ScheduleApp.vue'
const app=ref('')
</script>
<template>
<ScheduleApp v-if="app==='schedule'" @close="app=''"/>
<section v-if="!app" class="pb-launch"><h2>PLAYBOARD</h2><div class="pb-apps"><button @click="app='schedule'"><span>▦</span>일정</button></div></section>
</template>
<style scoped>
.pb-launch{position:fixed;inset:0;background:#101722;padding:32px 20px;color:#edf2f8}.pb-apps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.pb-apps button{display:grid;justify-items:center;gap:8px;padding:8px;background:transparent;font-size:13px}.pb-apps span{display:grid;place-items:center;width:54px;height:54px;background:#344b62;border-radius:16px;font-size:28px}
</style>