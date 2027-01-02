<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import {findRailTimetablePath,railTimetableCommonSections,automaticRailTurnback,automaticRailStationOptions,automaticRailStopTrackChoices,buildAutomaticRailLegs,resolveRailTimetable,formatRailTime,railOperationFormationList,railOperationStopChoice,railOperationGroup,groupedRailOperations} from '../lib/rail-timetable.mjs'
const props=defineProps({routes:Array,network:Object,models:Array,timetables:Array,canEdit:Boolean,busy:Boolean,saveTimetable:Function,removeTimetable:Function,rebalanceTimetables:Function,saveGroup:Function,standardClock:{type:Function,default:()=>Date.now()}})
const blank=()=>({id:'',from:'',to:'',modelId:'',group:'',enabled:true,stops:{},stopTracks:{},formationCars:[6]})
const GROUP_VIEW_KEY='playboard-rail-operation-group-v1'
function loadGroup(){try{return sessionStorage.getItem(GROUP_VIEW_KEY)??''}catch{return ''}}
const recalculating=ref(false),selectedGroup=ref(loadGroup())
const draft=ref(blank()),original=ref(JSON.stringify(draft.value)),notice=ref(''),error=ref('')
const stations=computed(()=>props.network.stations.filter(n=>n.type==='station'))
const model=computed(()=>props.models.find(m=>m.id===draft.value.modelId))
const sortedModels=computed(()=>[...props.models].sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true})))
function chooseModel(event){draft.value.modelId=event.target.value;draft.value.stopTracks={};draft.value.formationCars=[props.models.find(m=>m.id===event.target.value)?.cars??6]}
function addFormation(){if(draft.value.formationCars.length<120)draft.value.formationCars.push(6)}
function removeFormation(i){if(draft.value.formationCars.length>1)draft.value.formationCars.splice(i,1)}
const outbound=computed(()=>findRailTimetablePath(props.network,draft.value.from,draft.value.to,model.value))
const path=computed(()=>outbound.value.length>=2?[...outbound.value,...outbound.value.slice(0,-1).reverse()]:[])
const common=computed(()=>railTimetableCommonSections(props.network,outbound.value))
const keyFor=(names,turnIndex,i)=>(i<=turnIndex?'out:':'back:')+names[i]
const base=computed(()=>{
 if(!model.value||path.value.length<3)return null
 return {id:draft.value.id||'draft',name:draft.value.from+' ↔ '+draft.value.to,modelId:model.value.id,...(draft.value.group.trim()?{group:draft.value.group.trim()}:{}),formationCars:[...draft.value.formationCars],departure:'',enabled:draft.value.enabled,path:path.value,legs:path.value.slice(1).map(()=>({trackId:1,minutes:1,autoMinutes:true})),dwell:path.value.map(()=>0),turnIndex:outbound.value.length-1,...automaticRailTurnback(props.network,outbound.value,model.value),autoRoute:true,autoFleet:true,autoDispatch:true}
})
const options=computed(()=>base.value?path.value.map((n,i)=>automaticRailStationOptions(base.value,props.network,model.value,i)):[])
function selected(i){if(i===0||i===path.value.length-1)return false;const opt=options.value[i];return railOperationStopChoice(opt,draft.value.stops[keyFor(path.value,outbound.value.length-1,i)],model.value?.kind)}
function toggleStop(i,value){draft.value.stops={...draft.value.stops,[keyFor(path.value,outbound.value.length-1,i)]:value==='stop'}}
function terminalVisit(i){return i===base.value?.turnIndex||i===path.value.length-1}
function canChooseStopTrack(i){return selected(i)||terminalVisit(i)}
const stopChoices=computed(()=>base.value?path.value.map((_,i)=>canChooseStopTrack(i)?automaticRailStopTrackChoices(base.value,props.network,model.value,i):[]):[])
function pickedTrack(i){return draft.value.stopTracks[keyFor(path.value,outbound.value.length-1,i)]??0}
function pickTrack(i,value){draft.value.stopTracks={...draft.value.stopTracks,[keyFor(path.value,outbound.value.length-1,i)]:Number(value)}}
const operation=computed(()=>{
 if(!base.value)return null
 if(!draft.value.formationCars.length||draft.value.formationCars.some(n=>!Number.isInteger(n)||n<1||n>200))return {error:'편성 량수는 1~200량으로 지정하세요.'}
 const row={...base.value,dwell:path.value.map((name,i)=>selected(i)?props.network.stations.find(n=>n.name===name)?.stopMinutes??1:0),stopTracks:path.value.map((_,i)=>canChooseStopTrack(i)?pickedTrack(i):0)}
 const result=buildAutomaticRailLegs(row,props.network,model.value)
 if(result.error)return result
 return {...row,legs:result.legs}
})
const plan=computed(()=>operation.value&&!operation.value.error?resolveRailTimetable(operation.value,props.network,props.models):{error:operation.value?.error??'운행 정보를 선택하세요.'})
const operationGroups=computed(()=>groupedRailOperations(props.timetables,props.models))
watch(selectedGroup,value=>{try{sessionStorage.setItem(GROUP_VIEW_KEY,value)}catch{}})
watch(operationGroups,groups=>{if(!groups.some(g=>g.name===selectedGroup.value))selectedGroup.value=groups[0]?.name??''},{immediate:true})
const visibleOperations=computed(()=>(operationGroups.value.find(g=>g.name===selectedGroup.value)?.items??[]).map(t=>({t,plan:resolveRailTimetable(t,props.network,props.models)})))
const dirty=computed(()=>props.canEdit&&JSON.stringify(draft.value)!==original.value)
let release;watch(dirty,v=>{if(v&&!release)release=beginProtectedRequest();else if(!v&&release){release();release=null}});onUnmounted(()=>release?.())
function reset(){draft.value=blank();original.value=JSON.stringify(draft.value);error.value=''}
function edit(t){
 if(dirty.value&&!confirm('편집 중인 내용을 취소할까요?'))return
 const stops={},stopTracks={};t.path.forEach((name,i)=>{if(i>0&&name){const key=keyFor(t.path,t.turnIndex,i);if(i<t.path.length-1)stops[key]=t.dwell[i]>0;if(t.stopTracks?.[i])stopTracks[key]=t.stopTracks[i]}})
 draft.value={id:t.id,from:t.path[0],to:t.path[t.turnMode==='yard'?t.turnIndex-1:t.turnIndex],modelId:t.modelId,group:t.group??'',enabled:t.enabled,stops,stopTracks,formationCars:railOperationFormationList(t,props.models.find(m=>m.id===t.modelId))};original.value=JSON.stringify(draft.value);selectedGroup.value=railOperationGroup(t,props.models);notice.value='';error.value=''
}
function onlyGroupChanged(){
 if(!draft.value.id)return false
 const initial=JSON.parse(original.value),{group:before,...base}=initial,{group:after,...current}=draft.value
 return before!==after&&JSON.stringify(base)===JSON.stringify(current)
}
async function submit(){
 if(!props.canEdit||props.busy)return
 if(onlyGroupChanged()){
  try{const next=draft.value.group.trim();await props.saveGroup(draft.value.id,next);selectedGroup.value=railOperationGroup({group:next,modelId:draft.value.modelId},props.models);reset();notice.value='운행 그룹 변경 완료 · 기존 운행 유지'}catch(e){error.value=e.message||'그룹 변경 실패'}return
 }
 if(plan.value.error)return
 try{const saved=await props.saveTimetable({...operation.value,id:draft.value.id||crypto.randomUUID()});const p=saved?resolveRailTimetable(saved,props.network,props.models):null;const target=railOperationGroup(saved??operation.value,props.models);reset();selectedGroup.value=target;notice.value=p&&!p.error?'운행 등록 · 자동 배차 '+p.headway+'분 · '+Math.ceil(p.cycle/p.headway)+'편성':'운행 임시저장 완료 · 자정 발행 대기'}catch(e){error.value=e.message||'운행 등록 실패';notice.value=''}
}
async function recalculate(){if(props.busy||recalculating.value||!props.canEdit)return;recalculating.value=true;notice.value='';error.value='';try{const skipped=await props.rebalanceTimetables();notice.value='자동 배차 재계산 완료 · 기존 운행은 마친 뒤 새 배차 적용'+(skipped?.length?' · 연결 규칙 확인 필요 '+skipped.length+'건':'')}catch(e){error.value=e.message||'자동 배차 재계산 실패'}finally{recalculating.value=false}}
async function remove(t){if(!props.canEdit||props.busy||!confirm(t.name+' 운행을 삭제할까요?'))return;try{await props.removeTimetable(t.id);if(draft.value.id===t.id)reset();notice.value='운행 삭제 발행 예약 완료'}catch(e){error.value=e.message}}
const groups=computed(()=>base.value?[{title:draft.value.to+'행',indices:Array.from({length:base.value.turnIndex+1},(_,i)=>i)},{title:draft.value.from+'행',indices:Array.from({length:base.value.turnIndex},(_,i)=>base.value.turnIndex+1+i)}]:[])
defineExpose({hasUnsavedChanges:()=>dirty.value})
</script>
<template>
 <div class="operation-editor">
  <form v-if="canEdit" class="operation-panel" @submit.prevent="submit" aria-label="열차운행 등록">
   <div class="heading"><strong>{{draft.id?'운행 수정':'새 열차운행'}}</strong><button v-if="dirty||draft.id" type="button" @click="reset">편집 취소</button></div>
   <p v-if="!models.length||!routes.length">철도망과 열차를 먼저 등록하세요.</p>
   <label class="group-field">운행 그룹<input v-model="draft.group" list="rail-op-group-names" maxlength="60" aria-label="운행 그룹 이름" placeholder="미입력 시 열차 종류별 자동 분류"/><datalist id="rail-op-group-names"><option v-for="g in operationGroups" :key="g.name" :value="g.name"/></datalist></label>
   <div class="fields">
    <label>출발역<select v-model="draft.from" aria-label="운행 출발역"><option value="">출발역 선택</option><option v-for="n in stations" :key="n.name" :value="n.name" :disabled="n.name===draft.to">{{n.name}}</option></select></label>
    <label>종착역<select v-model="draft.to" aria-label="운행 종착역"><option value="">종착역 선택</option><option v-for="n in stations" :key="n.name" :value="n.name" :disabled="n.name===draft.from">{{n.name}}</option></select></label>
    <label>운행할 열차 종류<select :value="draft.modelId" @change="chooseModel" aria-label="운행 열차"><option value="">열차 선택</option><option v-for="m in sortedModels" :key="m.id" :value="m.id">{{m.name}}</option></select></label>
   </div>
   <section v-if="model" class="formation-options"><div class="heading"><strong>운행 편성 량수</strong><button type="button" :disabled="busy||draft.formationCars.length>=120" @click="addFormation">+ 편성 후보</button></div><div class="formation-list"><label v-for="(cars,i) in draft.formationCars" :key="i"><input v-model.number="draft.formationCars[i]" type="number" min="1" max="200" :aria-label="(i+1)+'번 편성 량수'"/>량<button type="button" :disabled="busy||draft.formationCars.length===1" :aria-label="(i+1)+'번 편성 제거'" @click="removeFormation(i)">×</button></label></div><p>등록한 량수 후보를 자동 배차에 순서대로 반복 배정합니다.</p></section>
   <p v-if="draft.from&&draft.to&&!outbound.length" class="error">연결 가능한 운행 구간이 없습니다. 철도망 통행 방향과 열차 허용을 확인하세요.</p>
   <template v-if="base">
    <div class="route-path"><strong>자동 연결 공용구간</strong><p>{{common.join(' · ')}}</p><p>{{outbound.join(' → ')}}</p></div>
    <section v-for="group in groups" :key="group.title" class="direction">
     <strong>{{group.title}}</strong>
     <div v-for="i in group.indices" :key="i" class="station-row">
      <span>{{path[i]}}</span><span v-if="i===0" class="muted">출발역</span><span v-else-if="i===path.length-1" class="muted">복귀 · 반복</span>
      <select v-else-if="options[i]?.stop||options[i]?.pass" :value="selected(i)?'stop':'pass'" :aria-label="path[i]+' 정차 여부'" @change="toggleStop(i,$event.target.value)">
       <option value="pass" :disabled="!options[i]?.pass">{{i===base.turnIndex?"회차 대기":"통과"}}</option><option value="stop" :disabled="!options[i]?.stop">정차</option>
      </select><span v-else class="error">허용 선로 없음</span>
      <select v-if="canChooseStopTrack(i)&&(stopChoices[i]?.length>1||pickedTrack(i))" class="stop-track-select" :value="pickedTrack(i)" :aria-label="path[i]+' '+group.title+' 정차선'" @change="pickTrack(i,$event.target.value)"><option :value="0">정차선 자동</option><option v-if="pickedTrack(i)&&!stopChoices[i]?.some(t=>t.id===pickedTrack(i))" :value="pickedTrack(i)" disabled>{{pickedTrack(i)}}번 (사용 불가)</option><option v-for="t in stopChoices[i]" :key="t.id" :value="t.id">{{t.id}}번 선로</option></select>
      <small v-else-if="terminalVisit(i)&&stopChoices[i]?.length===1">{{stopChoices[i][0].id}}번 선로 (자동)</small>
      <small v-if="i===base.turnIndex">회차 자동</small>
     </div>
    </section>
    <p>정차 가능한 선로가 여러 개면 자동 배정 또는 특정 정차선을 선택할 수 있습니다. 구간 선로·소요시간·배차·회차는 자동 적용됩니다.</p>
    <p v-if="!plan.error">예상 왕복 {{plan.cycle}}분 · 편성 자동 배정</p><p v-else class="error">{{plan.error}}</p>
   </template>
   <button type="submit" class="save" :disabled="busy||!!plan.error&&!onlyGroupChanged()">{{onlyGroupChanged()?'그룹 변경':draft.id?'운행 수정':'운행 등록'}}</button><p v-if="notice" class="notice">{{notice}}</p><p v-if="error" class="error">{{error}}</p>
  </form>
  <section class="operation-panel"><div class="heading"><strong>등록 운행</strong><span>{{timetables.length}}개</span><button v-if="canEdit&&timetables.some(t=>t.autoFleet&&t.enabled)" type="button" :disabled="busy||recalculating" @click="recalculate">{{recalculating?'배차 계산 중…':'자동 배차 재계산'}}</button></div><p v-if="notice" class="notice">{{notice}}</p><p v-if="error" class="error">{{error}}</p><p v-if="!timetables.length">등록 운행이 없으면 시범 운행을 표시합니다.</p>
   <label v-if="operationGroups.length" class="group-field">운행 그룹 선택<select v-model="selectedGroup" aria-label="운행 그룹 선택"><option v-for="g in operationGroups" :key="g.name" :value="g.name">{{g.name}} ({{g.items.length}})</option></select></label>
   <article v-for="{t,plan:p} in visibleOperations" :key="t.id" class="saved"><div class="heading"><strong>{{t.path[0]}} ↔ {{t.path[t.turnMode==='yard'?t.turnIndex-1:t.turnIndex]}}</strong><span>{{t.enabled?'운행 허용':'중지'}}</span></div><p>{{models.find(m=>m.id===t.modelId)?.name??'열차 없음'}} · {{railOperationFormationList(t,models.find(m=>m.id===t.modelId)).join('·')}}량<template v-if="!p.error"> · {{p.headway===null?'하루 1회':'배차 '+p.headway+'분'}} · {{p.headway===null?1:Math.ceil(p.cycle/p.headway)}}편성</template></p>
    <p v-if="p.error" class="error">{{p.error}}</p><details v-else><summary>정차·통과 목록</summary><div v-for="(c,j) in p.calls" :key="j" class="call-row"><span>{{c.station}}</span><span>{{j===0?'출발':j===p.calls.length-1?'복귀':c.turn?'회차':c.stop?'정차':'통과'}}<template v-if="p.row.stopTracks?.[j]&&(c.stop||c.turn||j===p.calls.length-1)"> · {{p.row.stopTracks[j]}}번 선로</template></span></div></details>
    <div v-if="canEdit" class="heading"><button type="button" @click="edit(t)">수정</button><button type="button" :disabled="busy" @click="remove(t)">삭제</button></div>
   </article>
  </section>
 </div>
</template>
<style scoped>
.operation-editor{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px;align-items:start}.operation-panel{display:grid;gap:12px;padding:16px;background:#172131;border:1px solid #344154;border-radius:10px;min-width:0}.heading,.fields{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between}.heading strong{color:#f2e3c2;font-size:15px}.heading span,p,.muted,.call-row,small{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.fields label{flex:1 1 125px;display:grid;gap:4px;font:600 12px system-ui;color:#b9c7d8;min-width:0}.operation-panel select{min-height:36px;min-width:0;color:#e8edf5;background:#101722;border:1px solid #45546a;border-radius:6px;padding:7px;font:13px system-ui}.fields select{width:100%}.operation-panel button{width:auto;min-height:34px;white-space:nowrap;background:#253347;color:#e8edf5;border:1px solid #45546a;border-radius:6px;padding:6px 10px;font:600 12px system-ui}.operation-panel button.save{background:#d8b97e;color:#172131}.operation-panel button:disabled{opacity:.45}.direction{display:grid;gap:6px}.direction>strong,.saved summary{font-size:13px;color:#d8b97e}.station-row,.call-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;background:#101722;border-radius:6px;font-size:13px;color:#e8edf5}.station-row>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}.station-row select{width:94px;min-height:32px}.station-row .stop-track-select{width:112px}.station-row{flex-wrap:wrap}.route-path{overflow-wrap:anywhere}.saved{display:grid;gap:8px;border-top:1px solid #344154;padding-top:10px}.saved summary{cursor:pointer}.error{color:#eda6a6}.notice{color:#a6ddbc}@media(max-width:900px){.operation-editor{grid-template-columns:minmax(0,1fr)}}
.formation-options{display:grid;gap:7px}.formation-list{display:flex;gap:7px;flex-wrap:wrap}.formation-list label{display:flex;gap:4px;align-items:center;color:#b9c7d8;font:12px system-ui}.formation-list input{width:58px;min-height:34px;box-sizing:border-box;color:#e8edf5;background:#101722;border:1px solid #45546a;border-radius:6px;padding:5px}.formation-list button{padding:4px 7px}
.group-field{display:grid;gap:5px;color:#b9c7d8;font:600 12px system-ui}.group-field input{width:100%;min-width:0;min-height:36px;box-sizing:border-box;color:#e8edf5;background:#101722;border:1px solid #45546a;border-radius:6px;padding:7px;font:13px system-ui}.group-field select{width:100%}
</style>