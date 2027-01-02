<script setup>
import {computed} from 'vue'
import {normalizeStationLayout,stationTrackPlatforms,STATION_TRACK_MAX,STATION_PLATFORM_SEQUENCES,STATION_TRACK_ROLES,STATION_DIRECTIONS,TRACK_PLATFORM_TYPES,stationApproaches,directionalStationApproaches,railStationDirectionLabel,resolveTurnbackApproach,terminalTurnbackApproach,normalizeApproachTracks,defaultApproachTracks,turnbackLayoutForSection} from '../lib/rail-network.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},models:{type:Array,default:()=>[]},name:{type:String,required:true},passOnly:Boolean,turnbackOnly:Boolean,hideTurnbacks:Boolean,turnbacksOnly:Boolean,compact:Boolean,focusedTrack:Number,focusedTurnback:String,showGeneral:Boolean,nodeType:{type:String,default:'station'}})
const emit=defineEmits(['update:modelValue'])
const layout=computed(()=>props.modelValue)
const displayedTracks=computed(()=>props.compact?layout.value.tracks.filter(t=>t.id===props.focusedTrack):layout.value.tracks)
const displayedTurnbacks=computed(()=>props.compact&&props.focusedTurnback?[props.focusedTurnback]:['up','down'])
const roles=computed(()=>Object.fromEntries(Object.entries(STATION_TRACK_ROLES).filter(([key])=>props.turnbackOnly?['main','secondary','turnback'].includes(key):key!=='turnback')))
const approaches=computed(()=>stationApproaches(props.network,props.name))
function change(config){const tracks=props.turnbackOnly||props.turnbacksOnly?config.tracks:config.tracks.map(t=>t.role==='siding'?t:{...t,role:'main'});emit('update:modelValue',normalizeStationLayout({...config,tracks},props.nodeType))}
function trackChange(id,key,value){change({...layout.value,tracks:layout.value.tracks.map(t=>t.id===id?{...t,[key]:value,...(key==='role'&&['turnback','siding'].includes(value)?{end:'terminal',approach:''}:{}),...(key==='role'&&value==='passing'?{hasPlatform:false,left:'none',right:'none'}:{})}:t)})}
const directionLabel=d=>railStationDirectionLabel(props.network,props.name,d)
const directionChoices=d=>directionalStationApproaches(props.network,props.name,d)
const approachId=d=>resolveTurnbackApproach(props.network,props.name,d,layout.value.turnbacks[d].approach)
const approachEdge=d=>props.network.sections.find(e=>e.id===approachId(d))
function mainCount(d){const edge=approachEdge(d);return edge?edge.trackCount:layout.value.turnbacks[d].approachTracks?.filter(t=>t.role==='main').length??0}
function approachRows(d){
 const cfg=layout.value.turnbacks[d],edge=approachEdge(d),base=mainCount(d)
 let tracks=normalizeApproachTracks(cfg.approachTracks)
 if(!tracks.length&&edge){const legacy=turnbackLayoutForSection(edge,{name:props.name,stationLayout:{...layout.value,turnbacks:{...layout.value.turnbacks,[d]:{...cfg,approach:edge.id}}}});tracks=normalizeApproachTracks(legacy?.tracks.filter(t=>t.role==='main'||t.direction===d))}
 if(!tracks.length)tracks=defaultApproachTracks(base,Math.max(1,cfg.count))
 let mains=0;tracks=tracks.filter(t=>t.role!=='main'||++mains<=base)
 while(tracks.filter(t=>t.role==='main').length<base)tracks.push({role:'main'})
 if(!tracks.some(t=>t.role==='turnback'))tracks.push({role:'turnback',end:'terminal'})
 return normalizeApproachTracks(tracks)
}
function saveApproach(d,tracks,overrides={}){
 const rows=normalizeApproachTracks(tracks),count=rows.filter(t=>t.role==='turnback').length,prior=layout.value.turnbacks[d]
 const ids=prior.trackIds.length?prior.trackIds:layout.value.tracks.filter(t=>!['siding','turnback'].includes(t.role)).map(t=>t.id).slice(0,1)
 const next={...prior,...overrides,count,approach:overrides.approach??approachId(d),approachTracks:rows,trackIds:overrides.trackIds??ids}
 change({...layout.value,turnbacks:{...layout.value.turnbacks,[d]:next}})
}
function setTurnbackEnabled(d,enabled){if(!enabled){change({...layout.value,turnbacks:{...layout.value.turnbacks,[d]:{count:0,approach:'',trackIds:[]}}});return}saveApproach(d,defaultApproachTracks(mainCount(d),1))}
function setApproach(d,id){const edge=props.network.sections.find(e=>e.id===id);saveApproach(d,defaultApproachTracks(edge?.trackCount??0,Math.max(1,layout.value.turnbacks[d].count)),{approach:id})}
function setTotal(d,value){const base=mainCount(d),n=Math.max(1,Math.min(8,Math.trunc(Number(value)||base+1)-base));let rows=approachRows(d);let i=0;rows=rows.filter(t=>t.role!=='turnback'||++i<=n);while(rows.filter(t=>t.role==='turnback').length<n){const at=rows.findLastIndex(t=>t.role==='turnback');rows.splice(at<0?Math.ceil(base/2):at+1,0,{role:'turnback',end:'terminal'})}saveApproach(d,rows)}
function setTerminalMain(d,value){const count=Math.max(0,Math.min(4,Math.trunc(Number(value)||0)));saveApproach(d,defaultApproachTracks(count,Math.max(1,layout.value.turnbacks[d].count)))}
function setRole(d,index,role){const rows=approachRows(d);if(rows[index].role===role)return;let j=rows.map((t,i)=>({t,i})).filter(x=>x.t.role===role).sort((a,b)=>Math.abs(a.i-index)-Math.abs(b.i-index))[0]?.i;if(j===undefined)return;[rows[index],rows[j]]=[rows[j],rows[index]];saveApproach(d,rows)}
function setEnd(d,index,end){const rows=approachRows(d);rows[index]={...rows[index],end};saveApproach(d,rows)}
function setConnection(d,connection){const prior=layout.value.turnbacks[d],ids=prior.trackIds.length>=2?prior.trackIds:layout.value.tracks.filter(t=>!['siding','turnback'].includes(t.role)).map(t=>t.id).slice(0,2);saveApproach(d,approachRows(d),{connection,trackIds:ids})}
function toggleTrack(d,id,enabled){const ids=layout.value.turnbacks[d].trackIds;saveApproach(d,approachRows(d),{trackIds:enabled?[...ids,id]:ids.filter(x=>x!==id)})}
const ruleMode=(t,key)=>t[key]?.mode??'all'
function changeRule(id,key,mode){const t=layout.value.tracks.find(t=>t.id===id);trackChange(id,key,mode==='all'?null:{mode,trainIds:mode==='selected'?t?.[key]?.trainIds??[]:[]})}
function toggleRuleTrain(id,key,trainId,enabled){const t=layout.value.tracks.find(t=>t.id===id),ids=t?.[key]?.trainIds??[];trackChange(id,key,{mode:'selected',trainIds:enabled?[...ids,trainId]:ids.filter(x=>x!==trainId)})}
const ruleFields=[{key:'stopRule',label:'정차 허용 열차'},{key:'passRule',label:'통과 허용 열차'}]
const hasPlatform=t=>t.hasPlatform||['high','low','mixed'].includes(t.left)||['high','low','mixed'].includes(t.right)
function sideText(t,direction){const s=stationTrackPlatforms(t,direction);return '좌 '+TRACK_PLATFORM_TYPES[s.left]+' · 우 '+TRACK_PLATFORM_TYPES[s.right]}
</script>
<template>
 <section class="station-layout" :aria-label="turnbacksOnly?'회차선 설정':'역 내부 선로 배치'">
  <template v-if="!turnbacksOnly"><template v-if="!compact"><div class="layout-head"><strong>{{turnbackOnly?'회차유치선 선로 배치':passOnly?'대피신호장 선로 배치':'역 내부 선로 배치'}}</strong><span>{{layout.trackCount}}선 · 위에서 설정한 선로 수 적용</span></div>
  <p>선로 번호는 {{directionLabel('up')}} 쪽 가장 바깥부터 1번, 2번 순서입니다. 번호와 통행 방향은 별개입니다. {{turnbackOnly?'회차선 위치와 종단/연결을 지정합니다.':'승강장과 통행 방향으로 정차를 결정합니다. 실제 선로 연결과 회차선은 분기선로 메뉴에서 설정합니다.'}}</p></template>
  <label v-if="!passOnly&&!turnbackOnly&&(!compact||showGeneral)">역 전체 고상·저상홈 배치<select aria-label="역 전체 승강장 배치 순서" :value="layout.platformSequence??'parallel'" @change="change({...layout,platformSequence:$event.target.value})"><option v-for="(label,key) in STATION_PLATFORM_SEQUENCES" :key="key" :value="key">{{label}}</option></select></label>
  <p v-if="!passOnly&&!turnbackOnly&&!compact">순차 배치는 철도망 위에서 아래로 보이는 순서입니다. 열차는 자신에게 맞는 승강장 위치에 정차합니다.</p>
  <div v-for="t in displayedTracks" :key="t.id" class="station-track">
   <strong>{{directionLabel(t.direction)}} · {{t.id}}번 선로</strong>
   <div class="track-fields">
    <label v-if="turnbackOnly">선로 구분<select :aria-label="'역내 '+t.id+'번 선로 구분'" :value="t.role" @change="trackChange(t.id,'role',$event.target.value)"><option v-for="(label,key) in roles" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!turnbackOnly&&!compact">유치선 여부<select :value="t.role==='siding'?'yes':'no'" :aria-label="'역내 '+t.id+'번 유치선 여부'" @change="trackChange(t.id,'role',$event.target.value==='yes'?'siding':'main')"><option value="no">일반 운행선</option><option value="yes">유치선</option></select></label>
    <label>통행 방향<select :aria-label="'역내 '+t.id+'번 선로 통행 방향'" :value="t.direction" @change="trackChange(t.id,'direction',$event.target.value)"><option v-for="(label,key) in STATION_DIRECTIONS" :key="key" :value="key">{{directionLabel(key)}}</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&t.role!=='siding'">상행 기준 좌측<select :aria-label="'역내 '+t.id+'번 선로 좌측 승강장'" :value="t.left" @change="trackChange(t.id,'left',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&t.role!=='siding'">상행 기준 우측<select :aria-label="'역내 '+t.id+'번 선로 우측 승강장'" :value="t.right" @change="trackChange(t.id,'right',$event.target.value)"><option v-for="(label,key) in TRACK_PLATFORM_TYPES" :key="key" :value="key">{{label}}</option></select></label>
    <label v-for="side in (!passOnly&&!turnbackOnly&&(!layout.platformSequence||layout.platformSequence==='parallel')?['left','right'].filter(side=>t[side]==='mixed'):[])" :key="side">{{side==='left'?'좌측':'우측'}} 혼용홈 배치<select :value="t[side+'Order']??'high-low'" @change="trackChange(t.id,side+'Order',$event.target.value)"><option value="high-low">고상홈 → 저상홈</option><option value="low-high">저상홈 → 고상홈</option></select></label>
    <label v-if="!passOnly&&!turnbackOnly&&t.role!=='siding'&&t.direction==='both'&&(t.hasPlatform||['high','low','mixed'].includes(t.left)||['high','low','mixed'].includes(t.right))">양방향 선로 정차 방면<select :value="t.platformDirection??'both'" :aria-label="'역내 '+t.id+'번 정차 가능 방향'" @change="trackChange(t.id,'platformDirection',$event.target.value)"><option value="both">양방향</option><option value="up">{{directionLabel('up')}}</option><option value="down">{{directionLabel('down')}}</option></select></label>
    <label v-if="!turnbackOnly&&!compact&&t.role==='siding'">유치선 연결<select :value="t.end??'terminal'" @change="trackChange(t.id,'end',$event.target.value)"><option value="terminal">한쪽 진입 · 종단선</option><option value="through" :disabled="approaches.length<2">양쪽 본선 연결</option></select></label>
    <label v-if="!turnbackOnly&&!compact&&t.role==='siding'&&(t.end??'terminal')==='terminal'">유치선 진입 방향<select :value="t.approach??''" @change="trackChange(t.id,'approach',$event.target.value)"><option value="">기본 연결 구간</option><option v-for="a in approaches" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select></label>
    <label v-if="turnbackOnly&&t.role==='turnback'">회차선 이후<select :value="t.end" :aria-label="t.id+'번 회차선 이후'" @change="trackChange(t.id,'end',$event.target.value)"><option value="terminal">종단선</option><option value="through">계속 연결</option></select></label>
    <label v-if="turnbackOnly&&t.role==='turnback'&&t.end==='terminal'">회차선 진입 위치<select :value="t.approach" :aria-label="t.id+'번 회차선 진입 위치'" @change="trackChange(t.id,'approach',$event.target.value)"><option value="">기본 진입 구간</option><option v-for="a in approaches" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select></label>
   </div>
   <div v-if="!turnbackOnly&&t.role!=='siding'" class="station-rules">
    <template v-for="rule in ruleFields" :key="rule.key"><div v-if="rule.key==='passRule'||(!passOnly&&hasPlatform(t))" class="station-rule">
     <label>{{rule.label}}<select :value="ruleMode(t,rule.key)" @change="changeRule(t.id,rule.key,$event.target.value)"><option value="all">호환 열차 전체</option><option value="selected">선택한 열차만</option><option value="none">허용 안 함</option></select></label>
     <div v-if="ruleMode(t,rule.key)==='selected'" class="rule-models"><span v-if="!models.length">열차 메뉴에서 먼저 등록하세요.</span><label v-for="m in models" :key="m.id"><input type="checkbox" :checked="t[rule.key]?.trainIds?.includes(m.id)" @change="toggleRuleTrain(t.id,rule.key,m.id,$event.target.checked)" />{{m.name}}</label></div>
    </div></template>
    <small v-if="passOnly||!hasPlatform(t)">승강장 없음 · 정차 불가</small>
   </div>
   <p v-if="!passOnly&&!turnbackOnly&&t.role!=='siding'&&(t.direction==='up'||t.direction==='both')">{{directionLabel('up')}} 하차: {{sideText(t,'up')}}</p>
   <p v-if="!passOnly&&!turnbackOnly&&t.role!=='siding'&&(t.direction==='down'||t.direction==='both')">{{directionLabel('down')}} 하차: {{sideText(t,'down')}}</p>
  </div>
  </template>
  <template v-if="!passOnly&&!turnbackOnly&&!hideTurnbacks"><strong class="turnback-title">회차선 설정 여부</strong>
  <p v-if="!compact">회차선은 다음 역 방면에 맞춰 구간을 자동 지정합니다. 회차선 설정을 켜면 바로 전체 선로를 배치할 수 있습니다.</p>
  <div v-for="direction in displayedTurnbacks" :key="direction" class="station-track">
   <strong>{{directionLabel(direction)}} 회차선</strong>
   <label>회차선 사용<select :value="layout.turnbacks[direction].count?'yes':'no'" @change="setTurnbackEnabled(direction,$event.target.value==='yes')"><option value="no">없음</option><option value="yes">있음</option></select></label>
   <template v-if="layout.turnbacks[direction].count">
    <div class="turnback-fields">
     <label>접근 구간<select v-if="directionChoices(direction).length>1" :value="approachId(direction)" @change="setApproach(direction,$event.target.value)"><option v-for="a in directionChoices(direction)" :key="a.id" :value="a.id">{{a.name}} ↔ {{name}}</option></select><span v-else>{{approachEdge(direction)?approachEdge(direction).a+' ↔ '+approachEdge(direction).b:'역 끝 연장부'}}</span></label>
     <label v-if="!approachEdge(direction)">연장부 본선 수<select :value="mainCount(direction)" @change="setTerminalMain(direction,$event.target.value)"><option v-for="n in [0,1,2,3,4]" :key="n" :value="n">{{n}}선</option></select></label>
     <label v-else>기존 본선 수<span>{{mainCount(direction)}}선</span></label>
     <label>회차구간 전체 선로수<input type="number" :min="mainCount(direction)+1" :max="mainCount(direction)+8" :value="approachRows(direction).length" @change="setTotal(direction,$event.target.value)" /></label>
    </div>
    <p>좌측부터 순서대로 본선·회차선을 배치하세요. 본선 수는 기존 연결 구간을 유지합니다.</p>
    <div v-for="(t,i) in approachRows(direction)" :key="i" class="approach-track">
     <strong>{{i+1}}번째 선로</strong>
     <label>선로 구분<select :value="t.role" :disabled="mainCount(direction)===0" @change="setRole(direction,i,$event.target.value)"><option value="main">본선</option><option value="turnback">회차선</option></select></label>
     <label v-if="t.role==='turnback'">회차선 이후<select :value="t.end" @change="setEnd(direction,i,$event.target.value)"><option value="terminal">종단선</option><option value="through" :disabled="mainCount(direction)===0">본선 재연결</option></select></label>
    </div>
    <label>회차구간 연결 방식<select :aria-label="STATION_DIRECTIONS[direction]+' 회차구간 연결 방식'" :value="layout.turnbacks[direction].connection??'branch'" @change="setConnection(direction,$event.target.value)"><option value="branch">일반 분기</option><option value="crossover" :disabled="layout.trackCount<2||approachRows(direction).length<2">X자 건넘선</option></select></label>
    <p v-if="layout.turnbacks[direction].connection==='crossover'">역내 연결 선로 중 양쪽 선로를 X자로 교차 연결합니다.</p>
    <div class="connection-list"><span>연결 역내 선로</span><label v-for="t in layout.tracks" :key="t.id"><input type="checkbox" :aria-label="STATION_DIRECTIONS[direction]+' 회차선 '+t.id+'번 연결'" :checked="layout.turnbacks[direction].trackIds.includes(t.id)" @change="toggleTrack(direction,t.id,$event.target.checked)" />{{t.id}}번</label></div>
   </template>
  </div></template>
 </section>
</template>
<style scoped>
.station-layout{display:grid;gap:9px;border-top:1px solid #344154;padding-top:12px;min-width:0}.layout-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.layout-head span{font:12px system-ui;color:#aab8ca}.station-layout strong{font:600 13px system-ui;color:#e8edf5}.station-layout p,.connection-list>span{font:12px/1.5 system-ui;color:#aab8ca;margin:0}
.station-rules{display:grid;gap:8px;border-top:1px solid #344154;padding-top:8px}.station-rule{display:grid;gap:6px}.rule-models{display:flex;flex-wrap:wrap;gap:6px 12px}.rule-models label{display:flex;gap:5px;align-items:center;font-size:12px}.rule-models input{width:15px;min-height:15px;height:15px;accent-color:#d8b97e}.rule-models span,.station-rules small{color:#aab8ca;font-size:11px}.station-track{display:grid;gap:8px;padding:10px;background:#101722;border:1px solid #344154;border-radius:6px;min-width:0}.track-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.turnback-fields{display:grid;grid-template-columns:minmax(90px,140px) repeat(2,minmax(0,1fr));gap:8px}
label{display:grid;gap:5px;font:600 12px/1.45 system-ui;color:#b9c7d8;min-width:0}select,input{min-width:0;width:100%;max-width:100%;min-height:38px;box-sizing:border-box;padding:7px 10px;background:#101722;color:#e8edf5;border:1px solid #45546a;border-radius:6px;font:14px system-ui}.connection-list{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.connection-list label{display:flex;align-items:center;gap:6px}.connection-list input{appearance:auto;width:16px;height:16px;min-height:0;margin:0;padding:0;accent-color:#d8b97e}.turnback-title{margin-top:6px}
@media(max-width:620px){.track-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.turnback-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:360px){.turnback-fields{grid-template-columns:minmax(0,1fr)}}
.approach-track{display:grid;grid-template-columns:minmax(80px,1fr) repeat(2,minmax(0,1fr));gap:8px;align-items:center;border:1px solid #35465b;border-radius:6px;padding:7px}.turnback-fields label>span{font:13px system-ui;color:#e8edf5;padding:9px 0}@media(max-width:450px){.approach-track{grid-template-columns:repeat(2,minmax(0,1fr))}.approach-track>strong{grid-column:1/-1}}
</style>
