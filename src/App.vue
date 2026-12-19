<script setup>
import {ref, onMounted, onUnmounted} from 'vue'
import {pendingWrites,checkExpiration} from './data-engine.js'
import {watchUpdates} from './updates.js'
import NPCApp from './components/NPCApp.vue'
import ProjectBoard from './components/ProjectBoard.vue'
import DataApp from './components/DataApp.vue'
import ScheduleApp from './components/ScheduleApp.vue'
const app=ref('')
const editing=ref(false)
const update=ref({current:'',latest:'',status:'확인 중',checked:''})
let watcher
onMounted(()=>{
 checkExpiration()
 window.addEventListener('pageshow',checkExpiration)
 document.addEventListener('visibilitychange',checkExpiration)
})
onUnmounted(()=>{
 window.removeEventListener('pageshow',checkExpiration)
 document.removeEventListener('visibilitychange',checkExpiration)
})
onMounted(()=>{watcher=watchUpdates({onStatus:value=>update.value=value,canReload:()=>pendingWrites===0 && !editing.value && !document.querySelector('.schedule-app .sheet, .npc-sheet'),getPage:()=>app.value,restorePage:page=>{if(['schedule','data','npc','project'].includes(page))app.value=page}})})
onUnmounted(()=>watcher?.stop())
</script>
<template>
<ProjectBoard v-if="app==='project'" @close="app=''" @editing="editing=$event"/>
<NPCApp v-if="app==='npc'" @close="app=''"/>
<DataApp v-if="app==='data'" @close="app=''"/>
<ScheduleApp v-if="app==='schedule'" @close="app=''"/>
<section v-if="!app" class="pb-launch"><h2>PLAYBOARD</h2><div class="pb-apps"><button @click="app='schedule'"><span>▦</span>일정</button><button @click="app='data'"><span>▤</span>데이터</button><button @click="app='npc'"><span>♙</span>NPC</button><button @click="app='project'"><span>▥</span>프로젝트 보드</button></div><div class="pb-update" aria-live="polite"><strong>시스템 업데이트 · {{update.status}}</strong><span>현재 {{update.current.slice(0,7)||"—"}} / 서버 {{update.latest.slice(0,7)||"—"}}</span><span>자동 확인 60초 · {{update.checked||"확인 전"}}</span><button @click="watcher?.check(true)">업데이트 확인</button></div></section>
</template>
<style scoped>
.pb-launch{position:fixed;inset:0;overflow:auto;background:#101722;padding:32px 20px;color:#edf2f8}.pb-apps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.pb-apps button{display:grid;justify-items:center;gap:8px;padding:8px;background:transparent;font-size:13px;word-break:keep-all;padding:4px 0}.pb-apps span{display:grid;place-items:center;width:54px;height:54px;background:#344b62;border-radius:16px;font-size:28px}
.pb-update{position:absolute;left:20px;right:20px;bottom:max(16px,env(safe-area-inset-bottom));display:grid;gap:8px;padding:14px;background:#192635;border-radius:12px;font-size:13px}.pb-update span{color:#a9bacb}.pb-update button{min-height:36px;padding:8px;font-size:13px}
@media(max-height:420px){.pb-update{position:static;margin-top:24px}}
</style>
