<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import projectEntries from '../data/project-entries.json'
import {readBoardSave,writeBoardSave,exportBoardSave,isPristineBoardSave} from '../lib/board-save.mjs'
const props=defineProps({standardClock:{type:Function,required:true},clockMode:{type:String,default:'loading'},syncBusy:Boolean})
const now=ref(props.standardClock()),world=ref(null)
function exportSave(){return exportBoardSave(world.value,props.standardClock())}
function importSave(save){
 if(!save||typeof save!=='object'||Array.isArray(save))return
 world.value=exportBoardSave(save,props.standardClock());writeBoardSave(localStorage,world.value)
}
function isPristine(){return isPristineBoardSave(world.value)}
defineExpose({exportSave,importSave,isPristine})
const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const clockDate=computed(()=>dateFormat.format(now.value).replaceAll('-','.'))
const clockTime=computed(()=>timeFormat.format(now.value))
let timer
function updateClock(){now.value=props.standardClock()}
function onVisible(){if(!document.hidden)updateClock()}
onMounted(()=>{
 world.value=readBoardSave(localStorage)
 updateClock();timer=setInterval(updateClock,1000);document.addEventListener('visibilitychange',onVisible)
})
onUnmounted(()=>{clearInterval(timer);document.removeEventListener('visibilitychange',onVisible)})
</script>
<template>
 <div class="board">
  <header class="game-head"><div class="game-brand"><span class="game-logo" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor"/></svg></span><strong>PLAYBOARD</strong></div><div class="game-clock" :class="{'clock-offline':clockMode!=='server'}"><div class="clock-meta"><span class="clock-label">{{clockMode==='server'?'표준시간':clockMode==='loading'?'시간 확인 중':'기기시간'}}</span><span class="clock-date">{{clockDate}}</span></div><strong class="clock-time">{{clockTime}}</strong></div></header>
  <slot name="account"/>
  <main data-pb-scroll>
   <section class="project-home" aria-label="프로젝트 보드">
    <div class="project-heading"><h1>프로젝트</h1></div>
    <div v-if="!projectEntries.length" class="project-empty"><p>등록된 프로젝트가 없습니다.</p></div>
    <article v-for="project in projectEntries" :key="project.id" class="project-entry"><h2>{{project.title}}</h2><p v-if="project.description">{{project.description}}</p></article>
   </section>
  </main>
 </div>
</template>
<style scoped>
.board{position:fixed;inset:0;background:#101722;color:#e8edf5;display:flex;flex-direction:column;font:14px/1.45 system-ui,sans-serif}
.board header,.board main{border:0!important;box-shadow:none!important;border-radius:0!important;width:100%;box-sizing:border-box}
.board header.game-head{display:flex;align-items:center;justify-content:space-between;flex-shrink:0;background:#202c3d!important;border-bottom:1px solid #39485c!important}
.game-brand{display:flex;align-items:center;gap:8px}.game-logo{display:grid;place-items:center;width:30px;height:30px;color:#d8b97e;flex:none}.game-logo svg{width:27px;height:27px;display:block}.game-brand strong{font-size:15px;letter-spacing:.1em;color:#f2e3c2}
.game-clock{font-variant-numeric:tabular-nums}
.board main{flex:1;min-height:0;overflow:auto;scrollbar-width:none;background:transparent!important;position:relative!important;inset:auto!important}
.board header.game-head{padding:calc(7px + env(safe-area-inset-top)) 12px 7px;gap:8px}
.board .game-clock{display:flex;align-items:center;justify-content:flex-end;gap:10px;line-height:1.15;text-align:right;flex:none;padding:3px 0}
.clock-meta{display:grid;gap:4px;justify-items:end;white-space:nowrap}
.clock-label{font-size:10px;font-weight:650;letter-spacing:.045em;color:#d8b97e}
.clock-date{font-size:12px;font-weight:600;color:#b9c7d8}
.clock-time{font-size:24px;line-height:1;font-weight:750;letter-spacing:.015em;color:#f4f7fc;white-space:nowrap}
.clock-offline .clock-label{color:#aab8ca}
@media(max-width:400px){.board .game-brand{gap:4px}.board .game-brand strong{font-size:12px;letter-spacing:0}.board .game-logo{width:22px;height:22px}.board .game-logo svg{width:21px;height:21px}.board header.game-head{padding-left:8px;padding-right:8px;gap:6px}.board .game-clock{gap:7px}.clock-date{font-size:11px}.clock-time{font-size:21px}}
@media(max-width:340px){.board .game-brand strong{font-size:11px}.board .game-clock{gap:5px}.clock-time{font-size:19px}}

.board main{display:flex!important;flex-direction:column!important;align-items:stretch!important;justify-content:flex-start!important;padding:16px 14px;gap:12px;overflow:auto!important}

.project-home{width:100%;max-width:760px;margin:0 auto;display:grid;gap:14px}
.project-heading{display:flex;align-items:center;justify-content:space-between;padding:8px 0 10px;border-bottom:1px solid #344154}
.project-heading h1{font:650 18px/1.4 system-ui,sans-serif;margin:0;color:#e8edf5}
.project-empty{padding:34px 0;text-align:center;color:#8fa0b6;font-size:13px}
.project-empty p{margin:0}
.project-entry{padding:14px 0;border-bottom:1px solid #344154;display:grid;gap:5px}
.project-entry h2{margin:0;font-size:16px;font-weight:650;color:#e8edf5}
.project-entry p{margin:0;font-size:13px;color:#aab8ca;white-space:pre-wrap}
</style>
