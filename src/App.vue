<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue'
import WorldPreview from './components/WorldPreview.vue'
const showWorld=ref(true)
const KEY='playboard-schedule-only-v1'
const projects=ref([]),selected=ref(''),now=ref(Date.now()),editor=ref(null),importing=ref(false),paste=ref(''),preview=ref([]),base=ref(''),error=ref(''),updateStatus=ref('확인 전')
let timer
const day=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const dateFor=(start,offset)=>new Date(Date.parse(start+'T00:00:00+09:00')+(offset-1)*86400000+32400000).toISOString().slice(0,10)
const stamp=(d,t)=>Date.parse(d+'T'+t+':00+09:00')
const all=computed(()=>projects.value.flatMap(p=>p.events.map(e=>({...e,projectId:p.id,project:p.title}))).sort((a,b)=>stamp(a.date,a.start)-stamp(b.date,b.start)))
const shown=computed(()=>selected.value?all.value.filter(e=>e.projectId===selected.value):all.value)
const expanded=ref({})
const groups=computed(()=>projects.value.filter(p=>!selected.value||p.id===selected.value).map(p=>{const rows=all.value.filter(e=>e.projectId===p.id);const start=rows.length?stamp(rows[0].date,rows[0].start):0;const end=rows.length?Math.max(...rows.map(e=>stamp(e.endDate,e.end))):0;const done=rows.filter(e=>now.value>=stamp(e.endDate,e.end)).length;const percent=rows.length?Math.max(0,Math.min(100,(now.value-start)/(end-start)*100)):0;return {...p,rows,start,end,done,percent}}))
const projectDate=t=>new Date(t+32400000).toISOString().slice(0,10).replaceAll('-','.')
function projectDday(p){if(!p.rows.length)return '—';const target=now.value<p.start?p.start:p.end;const diff=Math.round((Date.parse(projectDate(target).replaceAll('.','-'))-Date.parse(day()))/86400000);return diff===0?'D-DAY':diff>0?'D-'+diff:'D+'+Math.abs(diff)}
function projectCount(p){if(!p.rows.length)return '일정 없음';if(now.value>=p.end)return '완료';const n=Math.max(0,Math.ceil(((now.value<p.start?p.start:p.end)-now.value)/1000));return (now.value<p.start?'시작까지 ':'종료까지 ')+formatCountdown(n)}
function persist(){localStorage.setItem(KEY,JSON.stringify(projects.value))}
function resetOld(){if(localStorage.getItem('playboard-clean-reset-v1'))return;try{indexedDB.deleteDatabase('playboard-data')}catch{};try{localStorage.removeItem('playboard-schedule-v1')}catch{};localStorage.setItem('playboard-clean-reset-v1','1')}
onMounted(()=>{try{const p=JSON.parse(localStorage.getItem(KEY)||'[]');projects.value=Array.isArray(p)?p:[]}catch{};base.value=day();timer=setInterval(()=>{now.value=Date.now();if(now.value%60000<1000)checkUpdate()},1000);checkUpdate()})
onUnmounted(()=>clearInterval(timer))
function newEvent(){error.value='';editor.value={id:crypto.randomUUID(),projectId:selected.value||'',name:'',description:'',date:day(),start:'09:00',endDate:day(),end:'10:00'}}
function saveEvent(){const e=editor.value;if(!e?.name.trim()||!e.projectId||!e.date||!e.endDate||stamp(e.endDate,e.end)<=stamp(e.date,e.start)){error.value='프로젝트와 일정 이름, 시작·종료 시간을 확인해 줘.';return}const p=projects.value.find(p=>p.id===e.projectId);if(!p){error.value='프로젝트를 선택해 줘.';return}for(const project of projects.value)project.events=project.events.filter(x=>x.id!==e.id);p.events.push({id:e.id,name:e.name.trim(),description:e.description||'',date:e.date,start:e.start,endDate:e.endDate,end:e.end});persist();editor.value=null;error.value=''}
function createProject(){const title=prompt('새 프로젝트 이름');if(!title?.trim())return;const p={id:crypto.randomUUID(),title:title.trim().slice(0,100),events:[]};projects.value.push(p);selected.value=p.id;persist()}
function removeProject(p){if(!confirm('프로젝트 "'+p.title+'" 및 포함된 일정 '+p.events.length+'개를 모두 삭제할까?'))return;projects.value=projects.value.filter(x=>x.id!==p.id);if(selected.value===p.id)selected.value='';delete expanded.value[p.id];persist()}
function removeEvent(e){if(!confirm('이 일정을 삭제할까?'))return;const p=projects.value.find(p=>p.id===e.projectId);p.events=p.events.filter(x=>x.id!==e.id);persist()}
function formatCountdown(n){const parts=[Math.floor(n/3600),Math.floor(n/60)%60];if(n<=7200)parts.push(n%60);return parts.map(v=>String(v).padStart(2,'0')).join(':')}
function status(e){const start=stamp(e.date,e.start),end=stamp(e.endDate,e.end);if(now.value>=end)return '종료';const seconds=Math.max(0,Math.ceil(((now.value<start?start:end)-now.value)/1000));return (now.value<start?'시작까지 ':'종료까지 ')+formatCountdown(seconds)}
function prepare(){try{const obj=JSON.parse(paste.value);if(obj.type!=='playboard_project'||obj.version!==1||typeof obj.title!=='string'||!obj.title.trim()||!Array.isArray(obj.events)||!obj.events.length||obj.events.length>200)throw Error('지원하는 프로젝트 JSON 형식이 아니야.');const rows=obj.events.map((e,i)=>{const endDay=e.endDay??e.day;if(!Number.isInteger(e.day)||e.day<1||e.day>3650||!Number.isInteger(endDay)||endDay<e.day||endDay>3650||typeof e.title!=='string'||!e.title.trim()||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.start)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.end))throw Error((i+1)+'번째 일정 형식을 확인해 줘.');const row={id:crypto.randomUUID(),name:e.title.trim().slice(0,100),description:String(e.story||'').slice(0,3000),date:dateFor(base.value,e.day),start:e.start,endDate:dateFor(base.value,endDay),end:e.end};if(stamp(row.endDate,row.end)<=stamp(row.date,row.start))throw Error((i+1)+'번째 종료 시간이 시작보다 빨라.');return row});preview.value=[{title:obj.title.trim().slice(0,100),rows}];error.value=''}catch(e){preview.value=[];error.value=e.message||'JSON을 확인해 줘.'}}
function commitImport(){const data=preview.value[0];if(!data)return;let p=projects.value.find(p=>p.title===data.title);if(!p){p={id:crypto.randomUUID(),title:data.title,events:[]};projects.value.push(p)}const signatures=new Set(p.events.map(e=>[e.name,e.date,e.start,e.endDate,e.end].join('|')));for(const e of data.rows){const sig=[e.name,e.date,e.start,e.endDate,e.end].join('|');if(!signatures.has(sig)){p.events.push(e);signatures.add(sig)}}selected.value=p.id;persist();importing.value=false;paste.value='';preview.value=[];error.value=''}
async function checkUpdate(){const current=document.querySelector('meta[name="playboard-revision"]')?.content||'';try{const r=await fetch(new URL('revision.txt?t='+Date.now(),document.baseURI),{cache:'no-store'});const latest=(await r.text()).trim();if(!r.ok||!/^[a-f0-9]{40}$/.test(latest))throw Error();if(current===latest){updateStatus.value='최신 상태';return}updateStatus.value='새 버전 발견 · 다시 불러오는 중';const next=new URL(location.href);next.searchParams.set('pb-update',latest);const html=await fetch(next,{cache:'no-store'});if(!html.ok||!(await html.text()).includes('content="'+latest+'"')){updateStatus.value='서버 반영 대기';return}location.replace(next.href)}catch{updateStatus.value='확인 실패 · 다시 시도 가능'}}
</script>
<template>
<WorldPreview/>
</template>