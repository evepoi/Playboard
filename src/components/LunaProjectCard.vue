<script setup>
import {computed} from 'vue'
import lunaPlayer from '../data/luna-player.json'
import {scheduleProgress,projectCountdown} from '../lib/luna-project-schedule.mjs'
const props=defineProps({project:{type:Object,required:true},now:{type:Number,required:true},number:{type:Number,required:true}})
const state=computed(()=>scheduleProgress(props.project.schedule,props.now))
const story=computed(()=>String(props.project.story||'').replaceAll('{player}',lunaPlayer.name))
const countdown=computed(()=>projectCountdown(state.value,props.now))
const dateFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})
const timeFmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const fmtDate=t=>dateFmt.format(t).replaceAll('-','.')
const fmtTime=t=>timeFmt.format(t)
function range(a,b){return fmtDate(a)===fmtDate(b)?fmtDate(a)+' '+fmtTime(a)+'–'+fmtTime(b):fmtDate(a)+' '+fmtTime(a)+'–'+fmtDate(b)+' '+fmtTime(b)}
const label={upcoming:'예정',active:'진행 중',ended:'일정 종료',unscheduled:'일정 미정'}
</script>
<template>
 <article class="luna-project-card" :aria-label="project.title">
  <div class="project-top">
   <div class="project-name"><span class="fiction-tag">프로젝트 {{number}}<template v-if="project.fictional"> · 가상</template></span><h2>{{project.title}}</h2></div>
   <span class="project-status" :class="state.status">{{label[state.status]}}</span>
  </div>
  <p v-if="story" class="story">{{story}}</p>
  <div v-if="state.rows.length" class="progress-section">
   <div v-if="countdown" class="project-countdown" :class="state.status"><span>{{countdown.label}}</span><strong>{{countdown.text}}</strong></div>
   <div class="progress-top"><span>{{range(state.start,state.end)}}</span><strong>{{Math.floor(state.progress)}}%</strong></div>
   <div class="progress-track" role="progressbar" aria-label="프로젝트 일정 진행률" :aria-valuenow="Math.floor(state.progress)" aria-valuemin="0" aria-valuemax="100"><span :style="{width:state.progress+'%'}"></span></div>
  </div>
  <div v-if="state.rows.length" class="schedule-list" aria-label="세부 일정">
   <div v-for="row in state.rows.slice(0,state.rows.length>3?2:3)" :key="row.id" class="schedule-row">
    <div class="schedule-info"><strong>{{row.title}}</strong><span>{{range(row.start,row.end)}}</span></div>
    <span class="schedule-status" :class="row.status">{{label[row.status]}}</span>
   </div>
   <details v-if="state.rows.length>3" class="schedule-more">
    <summary><span class="more-closed">일정 더보기 (+{{state.rows.length-2}})</span><span class="more-open">일정 접기</span></summary>
    <div class="schedule-extra">
     <div v-for="row in state.rows.slice(2)" :key="row.id" class="schedule-row">
      <div class="schedule-info"><strong>{{row.title}}</strong><span>{{range(row.start,row.end)}}</span></div>
      <span class="schedule-status" :class="row.status">{{label[row.status]}}</span>
     </div>
    </div>
   </details>
  </div>
 </article>
</template>
<style scoped>
.luna-project-card{display:grid;gap:13px;width:100%;max-width:780px;padding:15px;border:1px solid #344154;border-radius:10px;background:#172131;color:#e8edf5}
.project-top{display:flex;gap:12px;justify-content:space-between;align-items:flex-start}
.project-name{min-width:0;display:grid;gap:4px}
.fiction-tag{font-size:10px;font-weight:650;color:#aab8ca}
.project-name h2{font:650 17px/1.4 system-ui,sans-serif;color:#e8edf5;margin:0}
.project-status,.schedule-status{font-size:11px;white-space:nowrap;font-weight:600;color:#bcc8d8;align-self:center}
.project-status{padding:5px 8px;background:#29384c;border-radius:6px}
.project-status.active,.schedule-status.active{color:#f2d69d}
.project-status.ended,.schedule-status.ended{color:#8dc7a6}
.story{margin:0;color:#b9c7d8;font:13px/1.55 system-ui,sans-serif;white-space:pre-wrap}
.progress-section{display:grid;gap:6px}
.project-countdown{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:7px;background:#202c3d;color:#b9c7d8;font-size:12px;font-weight:600}
.project-countdown strong{font-size:20px;line-height:1.2;color:#e8edf5;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}
.project-countdown.active strong{color:#f2d69d}
.progress-top{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:#aab8ca;font-variant-numeric:tabular-nums}
.progress-top strong{font-size:13px;color:#f2e3c2}
.progress-track{height:6px;background:#29384c;border-radius:4px;overflow:hidden}
.progress-track span{height:100%;display:block;background:#d8b97e;transition:width 1s linear}
.schedule-list{display:grid;border-top:1px solid #344154}
.schedule-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid #344154}
.schedule-row:last-child{border-bottom:0;padding-bottom:0}
.schedule-more{min-width:0;border-top:0;margin-top:0}
.schedule-more summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:center;gap:6px;padding:12px 0 2px;font-size:12px;font-weight:650;color:#d8b97e}
.schedule-more summary::-webkit-details-marker{display:none}
.schedule-more summary::after{content:'▾'}
.schedule-more[open] summary::after{content:'▴'}
.schedule-more .more-open,.schedule-more[open] .more-closed{display:none}
.schedule-more[open] .more-open{display:inline}
.schedule-more summary:focus-visible{outline:2px solid #d8b97e;outline-offset:2px}
.schedule-extra{display:grid;margin-top:4px}
.schedule-info{display:grid;min-width:0;gap:4px}
.schedule-info strong{font-size:13px;font-weight:650}
.schedule-info span{font-size:11px;color:#aab8ca;font-variant-numeric:tabular-nums}
@media(max-width:420px){.luna-project-card{padding:12px;gap:11px}.project-name h2{font-size:15px}.progress-top{font-size:11px}}
@media(min-width:768px) and (hover:hover) and (pointer:fine){.luna-project-card{max-width:none;box-sizing:border-box}}
@media(min-width:1024px) and (hover:hover) and (pointer:fine){.luna-project-card{align-content:start}.schedule-more summary{box-sizing:border-box;min-height:49px;padding:10px 0 0}}
</style>
