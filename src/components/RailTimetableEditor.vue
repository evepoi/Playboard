<script setup>
import {computed,ref,watch,onUnmounted} from 'vue'
import {beginProtectedRequest} from '../lib/update-safety.mjs'
import {allowedTimetableTracks,resolveRailTimetable,railTimetableConflicts,formatRailTime,findRailTimetablePath,railTimetableCommonSections,defaultRailTravelMinutes,recommendRailFleet,railTimetablePlatformChoices,railTimetableStationChoices} from '../lib/rail-timetable.mjs'
import {railStationCanStop} from '../lib/rail-preview-geometry.mjs'
import {NODE_TYPES,stationApproaches,sectionKey,TRACK_PLATFORM_TYPES} from '../lib/rail-network.mjs'
const props=defineProps({routes:Array,network:Object,models:Array,timetables:Array,canEdit:Boolean,busy:Boolean,saveTimetable:Function,removeTimetable:Function,standardClock:{type:Function,default:()=>Date.now()}})
const blank=()=>({id:'',name:'',modelId:'',departure:'',headway:null,fleetSize:null,autoDispatch:true,lastDeparture:'',enabled:true,path:[],legs:[],dwell:[],stationTracks:[],turnIndex:0,turnMinutes:2,turnMode:'station',turnTrack:1,stationDwell:1,turnWaitOnly:true})
const draft=ref(blank()),dispatchMode=ref('auto'),from=ref(''),to=ref(''),original=ref(JSON.stringify(draft.value)),notice=ref(''),error=ref('')
const stationOptions=computed(()=>props.network.stations.filter(n=>n.type==='station'))
const pathError=computed(()=>from.value&&to.value&&from.value!==to.value&&!draft.value.path.length?'연결된 공용구간이 없습니다. 노선 연결을 확인해 주세요.':'')
const model=computed(()=>props.models.find(m=>m.id===draft.value.modelId))
const outbound=computed(()=>draft.value.path.slice(0,draft.value.turnIndex+1))
const basePath=computed(()=>draft.value.turnMode==='yard'?outbound.value.slice(0,-1):outbound.value)
const terminal=computed(()=>props.network.stations.find(n=>n.name===basePath.value.at(-1)))
const turnOptions=computed(()=>{
 const n=terminal.value;if(!n)return []
 const choices=n.type==='station'?[{id:'station',label:'종착역에서 회차'}]:[]
 for(const dir of ['up','down'])if(n.stationLayout?.turnbacks?.[dir]?.count&&n.stationLayout.turnbacks[dir].approach)choices.push({id:dir,label:(dir==='up'?'상행':'하행')+' 접근구간 회차선'})
 for(const a of stationApproaches(props.network,n.name))if(props.network.stations.find(x=>x.name===a.name)?.type==='turnback'&&!basePath.value.includes(a.name))choices.push({id:'yard:'+a.name,label:a.name+'에서 회차'})
 if(n.type==='turnback')choices.push({id:'yard:'+n.name,label:n.name+'에서 회차'})
 return choices
})
const yardTracks=computed(()=>{const n=props.network.stations.find(n=>n.name===outbound.value.at(-1));return (n?.stationLayout?.tracks??[]).filter(t=>t.role==='turnback'&&(!t.approach||stationApproaches(props.network,n.name).some(a=>a.id===t.approach&&a.name===outbound.value.at(-2))))})
const turnSelection=computed(()=>draft.value.turnMode==='yard'?'yard:'+outbound.value.at(-1):draft.value.turnMode)
const commonSections=computed(()=>railTimetableCommonSections(props.network,basePath.value))
const sectionFor=i=>props.network.sections.find(s=>s.id===sectionKey(draft.value.path[i],draft.value.path[i+1]))
const sectionDistance=i=>sectionFor(i)?.distanceKm
const defaultMinutes=(i,trackId=draft.value.legs[i]?.trackId)=>defaultRailTravelMinutes(sectionFor(i),trackId,model.value)
function refreshAutoLegs(){draft.value.legs=draft.value.legs.map((l,i)=>{const options=trackChoices(i),trackId=options.length===1&&!options.some(t=>t.id===l.trackId)?options[0].id:l.trackId;return {...l,trackId,...(l.autoMinutes?{minutes:defaultMinutes(i,trackId)}:{})}})}
function manualMinutes(i,value){draft.value.legs[i].minutes=value===''?'':Number(value);draft.value.legs[i].autoMinutes=false}
function resetMinutes(i){draft.value.legs[i].autoMinutes=true;draft.value.legs[i].minutes=defaultMinutes(i)}
const trackChoices=(i)=>allowedTimetableTracks(props.network,draft.value.path[i],draft.value.path[i+1],model.value)
function resetLegs(path,previous=null){const oldLegs=new Map(),oldStops=new Map(),oldPlatforms=new Map();if(previous)for(let i=0;i<previous.path.length-1;i++){oldLegs.set(JSON.stringify([previous.path[i],previous.path[i+1]]),previous.legs[i]);oldStops.set(JSON.stringify([previous.path[i],previous.path[i+1]]),previous.dwell[i+1]);oldPlatforms.set(JSON.stringify([previous.path[i],previous.path[i+1]]),previous.stationTracks?.[i+1]??0)}draft.value.path=path;draft.value.legs=path.slice(1).map((n,i)=>{const old=oldLegs.get(JSON.stringify([path[i],n])),choices=allowedTimetableTracks(props.network,path[i],n,model.value);const trackId=choices.find(t=>t.id===old?.trackId)?.id??choices[0]?.id??0,autoMinutes=old?old.autoMinutes===true:true;return {trackId,minutes:autoMinutes?defaultMinutes(i,trackId):old.minutes,...(autoMinutes?{autoMinutes:true}:{})}});draft.value.stationTracks=path.map((n,i)=>i===0?(previous?.path[0]===n?previous.stationTracks?.[0]??0:0):oldPlatforms.get(JSON.stringify([path[i-1],n]))??0);draft.value.dwell=path.map((n,i)=>i===0?(previous?.path[0]===n?previous.dwell[0]:0):i<path.length-1?(oldStops.get(JSON.stringify([path[i-1],n]))??defaultDwell(i)):0)}
function setOutbound(path,mode='station',yard='',preserve=false){const previous=preserve?JSON.parse(JSON.stringify(draft.value)):null;const out=mode==='yard'&&yard&&path.at(-1)!==yard?[...path,yard]:path;draft.value.turnIndex=out.length-1;draft.value.turnMode=mode;draft.value.turnTrack=1;resetLegs([...out,...out.slice(0,-1).reverse()],previous);if(mode==='yard')draft.value.turnTrack=yardTracks.value[0]?.id??1}
function selectEndpoint(key,value){if(key==='from')from.value=value;else to.value=value;const path=findRailTimetablePath(props.network,from.value,to.value);if(path.length>=2){const n=props.network.stations.find(n=>n.name===path.at(-1)),edge=props.network.sections.find(s=>s.id===sectionKey(path.at(-2),path.at(-1))),dir=edge?.b===n?.name?'down':'up',other=dir==='down'?'up':'down',mode=n?.stationLayout?.turnbacks?.[dir]?.count?dir:n?.stationLayout?.turnbacks?.[other]?.count?other:'station';setOutbound(path,mode)}else{draft.value.path=[];draft.value.legs=[];draft.value.dwell=[];draft.value.stationTracks=[];draft.value.turnIndex=0}}
function chooseTurn(value){const path=basePath.value;if(value.startsWith('yard:'))setOutbound(path,'yard',value.slice(5),true);else setOutbound(path,value,'',true)}
function chooseModel(id){draft.value.modelId=id;draft.value.legs=draft.value.legs.map((l,i)=>({...l,trackId:trackChoices(i).find(t=>t.id===l.trackId)?.id??trackChoices(i)[0]?.id??0}));refreshAutoLegs();draft.value.dwell=draft.value.dwell.map((n,i)=>i===0?n:canStop(i)?Math.max(defaultDwell(i),n):draft.value.stationTracks[i]?n:0)}
function stopInfo(i){if(!model.value||i<=0||i>=draft.value.path.length-1 )return null;const id=sectionKey(draft.value.path[i-1],draft.value.path[i]),edge=props.network.sections.find(e=>e.id===id),node=props.network.stations.find(n=>n.name===draft.value.path[i]);return edge?{node,leg:{sectionId:id,trackId:draft.value.legs[i-1]?.trackId,trackCount:edge.trackCount,direction:i<=draft.value.turnIndex?'forward':'reverse'}}:null}
const needsPlatform=i=>i===0?draft.value.dwell[i]>0&&model.value?.kind!=='freight'&&model.value?.platform!=='none':draft.value.dwell[i]>0
const platformChoices=i=>railTimetableStationChoices(draft.value,props.network,model.value,i,needsPlatform(i))
const stationTrackLabel=i=>i===0?(needsPlatform(i)?'출발 승강장':'출발 선로'):i===draft.value.path.length-1?'복귀 선로':needsPlatform(i)?'정차 승강장':i===draft.value.turnIndex?'회차 전 선로':'통과 선로'
const platformName=t=>t.id+'번 선로'+[['좌',t.left],['우',t.right]].filter(([,v])=>['high','low','mixed'].includes(v)).map(([side,v])=>' · '+side+' '+TRACK_PLATFORM_TYPES[v]).join('')
const showPlatform=i=>Boolean(draft.value.stationTracks[i])||platformChoices(i).length>1
function setPlatform(i,value){draft.value.stationTracks[i]=Number(value)}
function setStop(i,value){draft.value.dwell[i]=value==='stop'?(draft.value.stationDwell??1):0}
function canStop(i){const info=stopInfo(i);if(!info)return false;return info.node?.stationLayout?.tracks?.length?railTimetablePlatformChoices(draft.value,props.network,model.value,i).length>0:railStationCanStop(info.node,model.value,info.leg)}
function defaultDwell(){return 0}
function changeTrack(i,value){draft.value.legs[i].trackId=Number(value);if(draft.value.legs[i].autoMinutes)draft.value.legs[i].minutes=defaultMinutes(i);if(!canStop(i+1)&&!draft.value.stationTracks[i+1])draft.value.dwell[i+1]=0}
const plan=computed(()=>resolveRailTimetable({...draft.value,id:draft.value.id||'draft'},props.network,props.models))
const plans=computed(()=>props.timetables.map(t=>resolveRailTimetable(t,props.network,props.models)))
const conflict=computed(()=>draft.value.departure===''||draft.value.autoDispatch?(draft.value.headway||draft.value.fleetSize?railTimetableConflicts(plan.value,[]):null):railTimetableConflicts(plan.value,plans.value))
const dispatchValid=computed(()=>dispatchMode.value==='headway'?Number.isInteger(draft.value.headway)&&draft.value.headway>0:dispatchMode.value==='fleet'?Number.isInteger(draft.value.fleetSize)&&draft.value.fleetSize>0:true)
function changeDispatch(value){dispatchMode.value=value;draft.value.headway=value==='headway'?10:null;draft.value.fleetSize=value==='fleet'?2:null;draft.value.autoDispatch=value==='auto';delete draft.value.autoHeadway;delete draft.value.anchorAt;if(value==='once')draft.value.lastDeparture=''}
function applyBulkDwell(value){const minutes=Math.max(1,Math.min(120,Math.trunc(Number(value)||1)));draft.value.stationDwell=minutes;draft.value.dwell=draft.value.dwell.map((n,i)=>i===0?(n>0?minutes:0):n>0&&canStop(i)?minutes:n)}
const recommended=computed(()=>model.value&&outbound.value.length>=2?recommendRailFleet(draft.value,props.network,props.models,plans.value,props.standardClock()):null)
function useRecommended(){if(!recommended.value)return;const fleet=recommended.value.fleet;changeDispatch('fleet');draft.value.fleetSize=fleet}
watch(()=>props.network,refreshAutoLegs)
watch(()=>draft.value.departure,time=>{if(!time&&dispatchMode.value==='once')changeDispatch('auto')})
watch(()=>[draft.value.departure,dispatchMode.value],([time,mode])=>{if((!time||mode==='once')&&draft.value.lastDeparture)draft.value.lastDeparture=''})
const dirty=computed(()=>props.canEdit&&JSON.stringify(draft.value)!==original.value)
let release;watch(dirty,v=>{if(v&&!release)release=beginProtectedRequest();else if(!v&&release){release();release=null}});onUnmounted(()=>release?.())
function reset(){draft.value=blank();dispatchMode.value='auto';original.value=JSON.stringify(draft.value);notice.value='';error.value='';from.value='';to.value=''}
function edit(t){if(dirty.value&&!confirm('편집 내용을 취소할까요?'))return;draft.value=JSON.parse(JSON.stringify(t));draft.value.stationTracks??=Array(t.path.length).fill(0);draft.value.stationDwell??=t.dwell.find((n,i)=>i>0&&n>0)??t.dwell[0]??1;if(draft.value.stationDwell<1)draft.value.stationDwell=1;dispatchMode.value=t.headway?'headway':t.fleetSize?'fleet':t.autoDispatch||!t.departure?'auto':'once';from.value=basePath.value[0]??'';to.value=basePath.value.at(-1)??'';refreshAutoLegs();original.value=JSON.stringify(draft.value);notice.value='';error.value=''}
async function submit(){if(!props.canEdit||props.busy||plan.value.error||conflict.value||!dispatchValid.value)return;try{const saved=await props.saveTimetable({...draft.value,id:draft.value.id||crypto.randomUUID()});const auto=saved&&(saved.anchorAt||saved.autoDispatch)?resolveRailTimetable(saved,props.network,props.models):null;reset();notice.value=auto&&!auto.error?'자동 배차 '+auto.headway+'분 · 첫 출발 '+formatRailTime(auto.departures[0]%1440)+' · 임시저장 완료':'시간표 임시저장 완료 · 자정 발행 대기'}catch(e){error.value=e.message}}
async function remove(t){if(!props.canEdit||props.busy||!confirm(t.name+' 시간표를 삭제할까요?'))return;try{await props.removeTimetable(t.id);if(draft.value.id===t.id)reset();notice.value='시간표 삭제 발행 예약 완료'}catch(e){error.value=e.message}}
const routeLegs=(start,end)=>Array.from({length:Math.max(0,end-start)},(_,i)=>start+i)
const displayTime=(value,t)=>t.departure===''?(value+(t.dwell[0]??0))+'분':formatRailTime(value)
</script>
<template>
 <div class="timetable-editor">
  <form v-if="canEdit" class="time-panel" @submit.prevent="submit" aria-label="왕복 운행 시간표 등록">
   <div class="heading"><strong>{{draft.id?'왕복 운행 수정':'새 왕복 운행'}}</strong><button v-if="dirty||draft.id" type="button" @click="reset">편집 취소</button></div>
   <p v-if="!models.length||!routes.length">노선과 열차를 먼저 등록하세요.</p>
   <div class="fields"><label>출발역<select :value="from" aria-label="시간표 출발역" @change="selectEndpoint('from',$event.target.value)"><option value="">출발역 선택</option><option v-for="n in stationOptions" :key="n.name" :value="n.name" :disabled="n.name===to">{{n.name}}</option></select></label><label>종착역<select :value="to" aria-label="시간표 종착역" @change="selectEndpoint('to',$event.target.value)"><option value="">종착역 선택</option><option v-for="n in stationOptions" :key="n.name" :value="n.name" :disabled="n.name===from">{{n.name}}</option></select></label></div>
   <p v-if="pathError" class="error">{{pathError}}</p>
   <template v-if="outbound.length>=2">
    <div class="route-path"><strong>자동 연결 공용구간</strong><p>{{commonSections.join(' · ')}}</p><p>{{basePath.join(' → ')}}</p></div>
    <div class="fields"><label>등록 열차<select :value="draft.modelId" @change="chooseModel($event.target.value)"><option value="">열차 선택</option><option v-for="m in models" :key="m.id" :value="m.id">{{m.name}}</option></select></label><label>운행명<input v-model="draft.name" placeholder="예: 서울~수원 완행" required /></label></div>
    <template v-if="model">
    <section class="dispatch-panel">
     <div class="recommend-row"><div><strong>최적 운행 편성</strong><p v-if="recommended">추천 {{recommended.fleet}}편성 · 배차 {{recommended.headway}}분</p><p v-else>현재 선로·시간표에서 추천 가능한 편성이 없습니다.</p></div><button v-if="recommended" type="button" @click="useRecommended">추천 적용</button></div>
     <div class="fields">
      <label>운행 편성<select :value="dispatchMode" @change="changeDispatch($event.target.value)"><option value="auto">자동</option><option value="fleet">편성 수 직접 지정</option><option value="headway">배차간격 직접 지정</option><option v-if="draft.departure" value="once">하루 1회</option></select></label>
      <label v-if="dispatchMode==='fleet'">최대 편성 수<input v-model.number="draft.fleetSize" type="number" min="1" max="120" step="1" aria-label="운행 편성 수" /></label>
      <label v-if="dispatchMode==='headway'">배차간격 (분)<input v-model.number="draft.headway" type="number" min="1" max="1440" step="1" aria-label="배차간격" /></label>
      <label>역 기본 정차시간 (분)<input :value="draft.stationDwell??1" type="number" min="1" max="120" @change="applyBulkDwell($event.target.value)" aria-label="공통 정차시간" /></label>
      <label>회차선 대기시간 (분)<input v-model.number="draft.turnMinutes" type="number" min="1" max="120" @change="draft.turnWaitOnly=true" /></label>
     </div>
     <details class="time-options"><summary>출발시각 및 추가 설정</summary><div class="fields"><label>첫차 출발 시각 (선택)<input v-model="draft.departure" type="time" /></label><label v-if="draft.departure&&dispatchMode!=='once'">막차 출발 시각 (선택)<input v-model="draft.lastDeparture" type="time" /></label><label class="check"><input v-model="draft.enabled" type="checkbox" />운행 활성화</label></div><p>시각 미입력 시 기존 열차와 겹치지 않는 출발 슬롯을 자동 배정합니다.</p></details>
    </section>
    <section v-for="(group,index) in [{name:'순방향 운행',start:0,end:draft.turnIndex},{name:'역방향 운행',start:draft.turnIndex,end:draft.path.length-1}]" :key="index" class="direction-plan">
     <div class="direction-title"><strong>{{index===0?'↓':'↑'}} {{group.name}}</strong><small>{{draft.path[group.start]}} → {{draft.path[group.end]}}</small></div>
     <div class="station-row"><div><span class="step-tag">{{index===0?'출발역':'회차 후 출발'}}</span><strong>{{draft.path[group.start]}}</strong></div><label v-if="index===0">출발역 정차 시간 (분)<input aria-label="출발역 정차 시간" v-model.number="draft.dwell[0]" type="number" min="0" max="120" /></label><small v-else>회차가 끝나면 역방향으로 출발</small><template v-if="index===0"><label v-if="showPlatform(group.start)">{{stationTrackLabel(group.start)}}<select :value="draft.stationTracks[group.start]" @change="setPlatform(group.start,$event.target.value)" :aria-label="draft.path[group.start]+' 역내 선로'"><option :value="0">자동 · 빈 선로</option><option v-if="draft.stationTracks[group.start]&&!platformChoices(group.start).some(t=>t.id===draft.stationTracks[group.start])" :value="draft.stationTracks[group.start]" disabled>지정 선로 사용 불가</option><option v-for="t in platformChoices(group.start)" :key="t.id" :value="t.id">{{platformName(t)}}</option></select></label></template></div>
     <template v-for="i in routeLegs(group.start,group.end)" :key="i">
      <div class="leg-row">
       <span>↓ 이동구간 · {{draft.path[i]}} → {{draft.path[i+1]}}<template v-if="sectionDistance(i)"> · {{sectionDistance(i)}}km</template></span><label>선로<select :value="draft.legs[i].trackId" @change="changeTrack(i,$event.target.value)"><option v-if="!trackChoices(i).some(t=>t.id===draft.legs[i].trackId)" :value="draft.legs[i].trackId" disabled>{{trackChoices(i).length?'선로 다시 선택':'통행 불가'}}</option><option v-for="t in trackChoices(i)" :key="t.id" :value="t.id">{{t.id}}번 · {{t.speed||'미설정'}}km/h</option></select></label><label>이동 소요시간 (분)<input :value="draft.legs[i].minutes" @input="manualMinutes(i,$event.target.value)" type="number" min="1" max="720" /><small v-if="draft.legs[i].autoMinutes">{{sectionDistance(i)?'거리·속도 기준':'거리 미설정 · 기본 1분'}}</small><button v-else type="button" @click="resetMinutes(i)">자동 계산</button></label>
      </div>
      <div class="station-row">
       <div><span class="step-tag">{{i+1===draft.path.length-1?'최초 출발역 복귀':draft.path[i+1]===to&&index===0?'종착역':i+1===draft.turnIndex?'회차 위치':'다음 위치'}}</span><strong>{{draft.path[i+1]}}</strong></div>
       <label v-if="canStop(i+1)">정차 여부<select :value="draft.dwell[i+1]>0?'stop':'pass'" @change="setStop(i+1,$event.target.value)"><option value="pass">통과</option><option value="stop">정차</option></select></label>
       <label v-if="canStop(i+1)&&draft.dwell[i+1]>0">정차 시간 (분)<input v-model.number="draft.dwell[i+1]" type="number" min="1" max="120" /></label>
       <small v-if="!canStop(i+1)">{{i+1===draft.turnIndex?'회차 위치 도착':i+1===draft.path.length-1?'왕복 완료':'통과'}}</small><label v-if="showPlatform(i+1)">{{stationTrackLabel(i+1)}}<select :value="draft.stationTracks[i+1]" @change="setPlatform(i+1,$event.target.value)" :aria-label="draft.path[i+1]+' 역내 선로'"><option :value="0">자동 · 빈 선로</option><option v-if="draft.stationTracks[i+1]&&!platformChoices(i+1).some(t=>t.id===draft.stationTracks[i+1])" :value="draft.stationTracks[i+1]" disabled>지정 선로 사용 불가</option><option v-for="t in platformChoices(i+1)" :key="t.id" :value="t.id">{{platformName(t)}}</option></select></label>
      </div>
     </template>
     <div v-if="index===0" class="turn-row"><div class="direction-title"><strong>↶ 회차선 설정</strong></div><div class="fields"><label>종착 회차<select :value="turnSelection" @change="chooseTurn($event.target.value)"><option v-for="o in turnOptions" :key="o.id" :value="o.id">{{o.label}}</option></select></label>
    <label v-if="['up','down'].includes(draft.turnMode)">우선 회차선<select v-model.number="draft.turnTrack"><option v-for="n in terminal.stationLayout.turnbacks[draft.turnMode].count" :key="n" :value="n">{{n}}번</option></select><small>점유 중이면 다른 빈 회차선 자동 사용</small></label>
    <label v-if="draft.turnMode==='yard'">회차유치선 번호<select v-model.number="draft.turnTrack"><option v-for="t in yardTracks" :key="t.id" :value="t.id">{{t.id}}번</option></select></label>
    </div></div>
    </section>
    <p>정차를 직접 선택한 역만 정차합니다. 미설정은 통과입니다. 웨이포인트·폐역·회차유치선은 여객 정차하지 않습니다.</p>
    <p v-if="!plan.error">왕복 {{plan.cycle}}분 · {{dispatchMode==='auto'&&!draft.anchorAt&&!draft.autoHeadway?'자동 배차':plan.headway===null?'하루 1회':'배차 '+plan.headway+'분'}}<template v-if="dispatchMode!=='auto'||draft.anchorAt||draft.autoHeadway"> · {{plan.departures.length}}회/일</template><template v-if="plan.headway!==null&&(dispatchMode!=='auto'||draft.anchorAt||draft.autoHeadway)"> · 최대 {{Math.min(plan.departures.length,Math.ceil(plan.cycle/plan.headway))}}편성</template><template v-if="draft.departure||draft.anchorAt"> · 첫차 {{formatRailTime(plan.departures[0])}} / 막차 {{formatRailTime(plan.departures.at(-1))}}</template></p>
    <p v-if="plan.error" class="error">{{plan.error}}</p><p v-if="conflict" class="error">{{conflict}}</p>
    </template>
   </template>
   <button class="save" type="submit" :disabled="busy||!!plan.error||!!conflict||!dispatchValid">시간표 저장</button><p v-if="error" class="error">{{error}}</p><p v-if="notice" class="notice">{{notice}}</p>
  </form>
  <section class="time-panel" aria-label="등록 시간표"><div class="heading"><strong>등록 시간표</strong><span>{{timetables.length}}개</span></div>
   <p v-if="!timetables.length">등록한 시간표가 없습니다. 시간표가 없으면 자유 관람 운행이 유지됩니다.</p>
   <article v-for="(t,i) in timetables" :key="t.id" class="saved"><div class="heading"><strong>{{t.name}}</strong><span>{{t.enabled?'운행 허용':'운행 중지'}}</span></div><span>{{models.find(m=>m.id===t.modelId)?.name??'열차 없음'}} · {{t.departure||'자동 출발'}} · {{t.fleetSize?'최대 '+t.fleetSize+'편성 · ':t.autoDispatch?'자동 배차 · ':''}}{{plans[i].error?'배차 미확정':plans[i].headway===null?'하루 1회':'배차 '+plans[i].headway+'분'}} · {{t.path[0]}} ↔ {{t.path[t.turnIndex]}}</span><p v-if="plans[i].error" class="error">{{plans[i].error}}</p><p v-if="plans[i].trackChanges?.length" class="notice">구간 선로 변경 자동 적용: {{plans[i].trackChanges.map(t=>t.from+'→'+t.to+' '+t.oldTrackId+'번→'+t.trackId+'번').join(' · ')}}</p>
    <details v-if="!plans[i].error"><summary>순방향·역방향 운행표</summary><div v-for="(c,j) in plans[i].calls" :key="j" class="call-row"><span>{{c.station}}</span><span>{{j===0?'출발':c.turn?(c.stop?'정차·회차':'회차'):c.stop?'정차':j===plans[i].calls.length-1?'복귀':'통과'}}<template v-if="c.platformTrack"> · {{c.platformTrack}}번</template></span><span>{{displayTime(c.arrival,t)}}<template v-if="c.departure!==c.arrival"> → {{displayTime(c.departure,t)}}</template></span></div></details>
    <div v-if="canEdit" class="actions"><button type="button" @click="edit(t)">수정</button><button type="button" :disabled="busy" @click="remove(t)">삭제</button></div>
   </article>
  </section>
 </div>
</template>
<style scoped>
.timetable-editor{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:14px;align-items:start}.time-panel{display:grid;gap:12px;padding:16px;background:#172131;border:1px solid #344154;border-radius:10px;min-width:0}.heading,.actions,.fields{display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:space-between}.heading strong{color:#f2e3c2;font-size:15px}.heading span,p,.saved>span,.call-row,small{font:12px/1.5 system-ui;color:#aab8ca;margin:0}.fields label{flex:1 1 125px}.time-panel label{display:grid;gap:5px;color:#b9c7d8;font:600 12px system-ui;min-width:0}.time-panel input,.time-panel select{min-height:36px;width:100%;box-sizing:border-box;color:#e8edf5;background:#101722;border:1px solid #45546a;border-radius:6px;padding:7px;font:13px system-ui}.time-panel .check{display:flex;align-items:center;gap:6px}.check input{width:16px;min-height:16px;height:16px;accent-color:#d8b97e}.time-panel button{width:auto;min-height:34px;white-space:nowrap;background:#253347;color:#e8edf5;border:1px solid #45546a;border-radius:6px;padding:6px 10px;font:600 12px system-ui}.time-panel button.save{background:#d8b97e;color:#172131}.time-panel button:disabled{opacity:.45}.direction-plan{display:grid;gap:8px}.dispatch-panel{display:grid;gap:10px;padding:12px;border-radius:8px;background:#101722;border:1px solid #45546a}.recommend-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.recommend-row strong{color:#d8b97e;font-size:13px}.recommend-row p{font-size:14px;color:#e8edf5}.time-options summary{color:#aab8ca;cursor:pointer;font-size:12px}.time-options[open] summary{margin-bottom:8px}.direction-title{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}.direction-title strong{font-size:13px;color:#d8b97e}.station-row,.turn-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px;background:#253347;border:1px solid #45546a;border-radius:7px}.station-row>div{flex:1 1 120px;display:grid;gap:4px;min-width:0}.station-row>div strong{font-size:14px;color:#e8edf5;overflow-wrap:anywhere}.station-row>label{flex:1 1 115px;max-width:180px}.step-tag{font-size:10px;color:#d8b97e}.turn-row{display:grid;gap:8px;border-color:#796b96}.leg-row{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;padding:9px 9px 9px 14px;margin-left:12px;border-left:2px solid #7593ac;background:#101722;border-radius:6px}.leg-row>span{grid-column:1/-1;font:12px system-ui;color:#e8edf5}.saved{display:grid;gap:8px;border-top:1px solid #344154;padding-top:10px}.call-row{display:grid;grid-template-columns:1fr auto auto;gap:8px;padding:4px 0}.saved summary{cursor:pointer;color:#d8b97e;font-size:12px}.error{color:#eda6a6}.notice{color:#a6ddbc}.route-path{overflow-wrap:anywhere}@media(max-width:900px){.timetable-editor{grid-template-columns:minmax(0,1fr)}}@media(max-width:420px){.leg-row{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
