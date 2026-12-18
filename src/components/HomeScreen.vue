<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
const now = ref(new Date())
const zone = 'Asia/Seoul'
const time = computed(() => new Intl.DateTimeFormat('en-GB', {timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now.value))
const date = computed(() => new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now.value).replaceAll('-','.'))
// System RION Lv.0: one real second = one tick.
const catalog = [
  {
    "tag": "전력",
    "name": "전력 공급 상태 점검",
    "duration": 30
  },
  {
    "tag": "전력",
    "name": "끊어진 전력 복구",
    "duration": 300
  },
  {
    "tag": "전력",
    "name": "변압기 교체",
    "duration": 1800
  },
  {
    "tag": "수도",
    "name": "수압 이상 점검",
    "duration": 60
  },
  {
    "tag": "수도",
    "name": "상수도 누수 복구",
    "duration": 1200
  },
  {
    "tag": "수도",
    "name": "정수시설 정비",
    "duration": 3600
  },
  {
    "tag": "가스",
    "name": "가스 공급 상태 점검",
    "duration": 120
  },
  {
    "tag": "가스",
    "name": "가스 배관 누출 점검",
    "duration": 600
  },
  {
    "tag": "가스",
    "name": "노후 배관 교체",
    "duration": 7200
  },
  {
    "tag": "통신",
    "name": "통신망 연결 점검",
    "duration": 30
  },
  {
    "tag": "통신",
    "name": "통신 장애 복구",
    "duration": 300
  },
  {
    "tag": "통신",
    "name": "통신 중계기 교체",
    "duration": 2400
  },
  {
    "tag": "하수",
    "name": "배수 상태 점검",
    "duration": 120
  },
  {
    "tag": "하수",
    "name": "막힌 배수로 정비",
    "duration": 900
  },
  {
    "tag": "하수",
    "name": "하수처리시설 정비",
    "duration": 3600
  },
  {
    "tag": "교통",
    "name": "교통량 확인",
    "duration": 30
  },
  {
    "tag": "교통",
    "name": "교통 신호 정상화",
    "duration": 180
  },
  {
    "tag": "교통",
    "name": "교통 정체 해소",
    "duration": 900
  },
  {
    "tag": "도로",
    "name": "도로 파손 조사",
    "duration": 180
  },
  {
    "tag": "도로",
    "name": "도로 포트홀 보수",
    "duration": 1200
  },
  {
    "tag": "도로",
    "name": "노후 도로 포장",
    "duration": 7200
  },
  {
    "tag": "버스",
    "name": "버스 운행 상태 확인",
    "duration": 60
  },
  {
    "tag": "버스",
    "name": "정류장 시설 정비",
    "duration": 900
  },
  {
    "tag": "버스",
    "name": "운행 차량 정비",
    "duration": 2400
  },
  {
    "tag": "철도",
    "name": "철도 신호 점검",
    "duration": 120
  },
  {
    "tag": "철도",
    "name": "선로 이상 복구",
    "duration": 1800
  },
  {
    "tag": "철도",
    "name": "철도 차량 정비",
    "duration": 3600
  },
  {
    "tag": "항공",
    "name": "활주로 상태 확인",
    "duration": 180
  },
  {
    "tag": "항공",
    "name": "항공 관제시설 점검",
    "duration": 600
  },
  {
    "tag": "항공",
    "name": "항공기 정비",
    "duration": 7200
  },
  {
    "tag": "항만",
    "name": "선박 입출항 확인",
    "duration": 120
  },
  {
    "tag": "항만",
    "name": "하역시설 점검",
    "duration": 900
  },
  {
    "tag": "항만",
    "name": "부두 시설 보수",
    "duration": 7200
  },
  {
    "tag": "물류",
    "name": "배송 물품 분류",
    "duration": 120
  },
  {
    "tag": "물류",
    "name": "지연된 물품 배송",
    "duration": 1200
  },
  {
    "tag": "물류",
    "name": "물류창고 재정비",
    "duration": 3600
  },
  {
    "tag": "치안",
    "name": "신고 내용 확인",
    "duration": 30
  },
  {
    "tag": "치안",
    "name": "도시 순찰",
    "duration": 600
  },
  {
    "tag": "치안",
    "name": "방범시설 정비",
    "duration": 1800
  },
  {
    "tag": "소방",
    "name": "소화전 상태 확인",
    "duration": 120
  },
  {
    "tag": "소방",
    "name": "소방시설 점검",
    "duration": 600
  },
  {
    "tag": "소방",
    "name": "화재 현장 수습",
    "duration": 2400
  },
  {
    "tag": "의료",
    "name": "의료 물품 확인",
    "duration": 60
  },
  {
    "tag": "의료",
    "name": "응급환자 이송 지원",
    "duration": 600
  },
  {
    "tag": "의료",
    "name": "의료시설 정비",
    "duration": 3600
  },
  {
    "tag": "재난",
    "name": "재난 경보 확인",
    "duration": 30
  },
  {
    "tag": "재난",
    "name": "침수 지역 배수",
    "duration": 1800
  },
  {
    "tag": "재난",
    "name": "피해 지역 복구",
    "duration": 10800
  },
  {
    "tag": "행정",
    "name": "민원 접수 처리",
    "duration": 30
  },
  {
    "tag": "행정",
    "name": "행정 자료 검토",
    "duration": 180
  },
  {
    "tag": "행정",
    "name": "도시 운영 자료 정리",
    "duration": 1200
  },
  {
    "tag": "교육",
    "name": "교육 물품 확인",
    "duration": 60
  },
  {
    "tag": "교육",
    "name": "교육시설 점검",
    "duration": 900
  },
  {
    "tag": "교육",
    "name": "노후 교육시설 보수",
    "duration": 7200
  },
  {
    "tag": "제조",
    "name": "생산설비 상태 확인",
    "duration": 60
  },
  {
    "tag": "제조",
    "name": "생산라인 오류 복구",
    "duration": 900
  },
  {
    "tag": "제조",
    "name": "생산설비 정비",
    "duration": 3600
  },
  {
    "tag": "기술",
    "name": "기기 작동 상태 확인",
    "duration": 30
  },
  {
    "tag": "기술",
    "name": "고장 난 기기 수리",
    "duration": 600
  },
  {
    "tag": "기술",
    "name": "제어장치 교체",
    "duration": 1800
  },
  {
    "tag": "건설",
    "name": "건설현장 안전 점검",
    "duration": 300
  },
  {
    "tag": "건설",
    "name": "노후 구조물 보수",
    "duration": 3600
  },
  {
    "tag": "건설",
    "name": "공공시설 증축",
    "duration": 14400
  },
  {
    "tag": "농업",
    "name": "농작물 생육 상태 확인",
    "duration": 120
  },
  {
    "tag": "농업",
    "name": "농업용수 공급",
    "duration": 1200
  },
  {
    "tag": "농업",
    "name": "농업시설 정비",
    "duration": 3600
  },
  {
    "tag": "축산",
    "name": "가축 건강 상태 확인",
    "duration": 180
  },
  {
    "tag": "축산",
    "name": "사료 공급",
    "duration": 600
  },
  {
    "tag": "축산",
    "name": "축사 시설 정비",
    "duration": 3600
  },
  {
    "tag": "수산",
    "name": "양식장 수질 점검",
    "duration": 180
  },
  {
    "tag": "수산",
    "name": "수산물 분류",
    "duration": 900
  },
  {
    "tag": "수산",
    "name": "양식시설 정비",
    "duration": 3600
  },
  {
    "tag": "환경",
    "name": "대기질 상태 확인",
    "duration": 60
  },
  {
    "tag": "환경",
    "name": "생활 폐기물 수거",
    "duration": 900
  },
  {
    "tag": "환경",
    "name": "오염 지역 정화",
    "duration": 7200
  },
  {
    "tag": "시설",
    "name": "공공시설 작동 확인",
    "duration": 120
  },
  {
    "tag": "시설",
    "name": "고장 난 가로등 수리",
    "duration": 600
  },
  {
    "tag": "시설",
    "name": "공공시설 안전 정비",
    "duration": 2400
  },
  {
    "tag": "상업",
    "name": "상품 재고 확인",
    "duration": 60
  },
  {
    "tag": "상업",
    "name": "부족한 상품 보충",
    "duration": 900
  },
  {
    "tag": "상업",
    "name": "상품 공급망 정상화",
    "duration": 3600
  },
  {
    "tag": "주거",
    "name": "주거시설 상태 확인",
    "duration": 180
  },
  {
    "tag": "주거",
    "name": "공동주택 설비 수리",
    "duration": 1200
  },
  {
    "tag": "주거",
    "name": "노후 주거시설 보수",
    "duration": 7200
  },
  {
    "tag": "공원",
    "name": "공원 환경 점검",
    "duration": 180
  },
  {
    "tag": "공원",
    "name": "녹지 및 수목 관리",
    "duration": 1200
  },
  {
    "tag": "공원",
    "name": "공원 시설물 보수",
    "duration": 3600
  },
  {
    "tag": "문화",
    "name": "문화시설 운영 점검",
    "duration": 120
  },
  {
    "tag": "문화",
    "name": "전시시설 정비",
    "duration": 1200
  },
  {
    "tag": "문화",
    "name": "문화행사 시설 준비",
    "duration": 7200
  },
  {
    "tag": "복지",
    "name": "복지 지원 대상 확인",
    "duration": 120
  },
  {
    "tag": "복지",
    "name": "생활 지원 물품 전달",
    "duration": 900
  },
  {
    "tag": "복지",
    "name": "복지시설 정비",
    "duration": 3600
  }
]
const upgradeSeconds = [300,900,1800,3600,7200,10800,14400,21600,40200]
const fields = [...new Set(catalog.map(m=>m.tag))]
const initial = ()=>({level:0,system:0,analysis:false,selection:false,selected:[...fields],counts:{},next:600,tick:0,serial:0,missions:[]})
const state = ref(initial())
const upgradeNames = {frequency:'임무 발생 주기 10초 단축',system:'시스템 1 업그레이드',analysis:'임무 분석 기능 해금',selection:'임무 발생 분야 선택 기능 해금'}
const kind = m=>m.kind || 'frequency'
const ranking = computed(()=>{
 const counts=state.value.counts
 const total=Object.values(counts).reduce((a,b)=>a+b,0)
 const sorted=fields.map(tag=>({tag,count:counts[tag]||0})).sort((a,b)=>b.count-a.count)
 const max=sorted[0].count
 return sorted.slice(0,5).map(f=>({...f,ratio:total?f.count/total*100:0,width:max?f.count/max*100:0}))
})
function toggleField(tag){
 sync()
 const s=state.value
 if(s.selected.includes(tag)){if(s.selected.length>1)s.selected=s.selected.filter(t=>t!==tag)}
 else s.selected.push(tag)
 save()
}
const missions = computed(()=>[...state.value.missions].sort((a,b)=>a.end-b.end || a.id-b.id))
let timer, db, last, ready=false
const interval = ()=>600-state.value.level*10
function save(){
 if(!db || !ready) return
 const tx=db.transaction('state','readwrite')
 tx.objectStore('state').put(JSON.parse(JSON.stringify({...state.value,savedAt:last})),'city')
}
function spawn(){
 const s=state.value
 const available=[]
 const free=k=>!s.missions.some(m=>m.upgrade && kind(m)===k)
 if(s.level<54 && free('frequency'))available.push('frequency')
 if(s.system===0 && free('system'))available.push('system')
 if(s.system>=1){
   if(!s.analysis && free('analysis'))available.push('analysis')
   if(!s.selection && free('selection'))available.push('selection')
 }
 if(available.length && Math.random()<0.25){
   const k=available[Math.floor(Math.random()*available.length)]
   s.missions.push({id:++s.serial,upgrade:true,kind:k,system:s.system,waiting:true,end:s.tick+60})
 }else{
   const pool=catalog.map((m,index)=>({m,index})).filter(({m})=>!s.selection || s.selected.includes(m.tag))
   const {m,index}=pool[Math.floor(Math.random()*pool.length)]
   s.missions.push({id:++s.serial,index,system:s.system,end:s.tick+m.duration})
 }
}
function advance(seconds){
 const s=state.value
 const target=s.tick+seconds
 while(s.tick<target){
   const deadline=s.missions.reduce((min,m)=>Math.min(min,m.end),Infinity)
   s.tick=Math.min(target,s.next,deadline)
   const done=s.missions.filter(m=>m.end<=s.tick)
   for(const m of done){
     if(!m.upgrade || m.waiting)continue
     switch(kind(m)){
       case 'frequency':s.level=Math.min(54,s.level+1);s.next=Math.min(s.next,s.tick+interval());break
       case 'system':s.system=1;break
       case 'analysis':s.analysis=true;break
       case 'selection':s.selection=true;break
     }
   }
   if(s.analysis)for(const m of done){
     if(!m.upgrade){const tag=catalog[m.index].tag;s.counts[tag]=(s.counts[tag]||0)+1}
   }
   s.missions=s.missions.filter(m=>m.end>s.tick)
   if(s.tick>=s.next){spawn();s.next=s.tick+interval()}
 }
}
function sync(){
 const elapsed=Math.max(0,Math.floor((Date.now()-last)/1000))
 if(elapsed>0){last+=elapsed*1000;advance(elapsed)}
}
function accept(m){
 sync()
 if(!state.value.missions.some(item=>item.id===m.id) || !m.waiting || m.end<=state.value.tick){save();return}
 m.waiting=false
 m.end=state.value.tick+(kind(m)==='frequency'?upgradeSeconds[Math.floor(state.value.level/6)]:kind(m)==='system'?86400:3600)
 save()
}
function countdown(m){
 const n=Math.max(0,m.end-state.value.tick)
 return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(v=>String(v).padStart(2,'0')).join(':')
}
function start(){
 ready=true;last=Number.isFinite(state.value.savedAt)?Math.min(Date.now(),state.value.savedAt):Date.now()
 sync();save()
 timer=setInterval(()=>{
   now.value=new Date()
   sync();save()
 },1000)
}
onMounted(()=>{
 const req=indexedDB.open('playboard-city',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('state')
 req.onerror=start
 req.onsuccess=()=>{
   db=req.result
   const get=db.transaction('state','readonly').objectStore('state').get('city')
   get.onsuccess=()=>{if(get.result)state.value={...initial(),...get.result,missions:get.result.missions.map(m=>({system:0,...m}))};start()}
   get.onerror=start
 }
})
onUnmounted(()=>{clearInterval(timer);if(ready){sync();save()}db?.close()})
</script>
<template>
  <main class="rion-screen">
    <header class="top">
      <div class="identity">
        <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 3 L36 12 L36 28 L20 37 L4 28 L4 12 Z" fill="#192b3c" stroke="#91c5e5" stroke-width="1.5"/>
          <path d="M20 3 L20 20 L36 28 M4 28 L20 20 L36 12" fill="none" stroke="#91c5e5" stroke-width="1.5"/>
        </svg>
        <strong>리온</strong>
      </div>
      <div class="standard-time"><time>{{ time }}</time><span>{{ date }}</span></div>
    </header>
    <section v-if="state.analysis" class="feature">
      <div class="mission-heading"><strong>임무 분석</strong><span>상위 5개 분야</span></div>
      <div v-for="f in ranking" :key="f.tag" class="analysis-row">
        <span>{{ f.tag }}</span><div class="track"><div :style="{width:f.width+'%'}"></div></div><span>{{ f.ratio.toFixed(1) }}%</span>
      </div>
    </section>
    <section v-if="state.selection" class="feature">
      <div class="mission-heading"><strong>임무 발생 분야</strong><span>{{ state.selected.length }}개 선택</span></div>
      <div class="field-grid"><button v-for="tag in fields" :key="tag" :class="{selected:state.selected.includes(tag)}" :aria-pressed="state.selected.includes(tag)" @click="toggleField(tag)">{{ tag }}</button></div>
    </section>
    <section class="missions">
      <div class="mission-heading"><strong>진행 임무 <span>{{ missions.length }}건</span></strong><span class="next-mission">다음 임무 <b>{{ countdown({end:state.next}) }}</b></span></div>
      <div v-for="m in missions" :key="m.id" class="mission">
        <span class="tag" :class="{upgrade:m.upgrade}">{{ m.upgrade ? '업그레이드' : catalog[m.index].tag }}</span>
        <div class="mission-name">{{ m.upgrade ? upgradeNames[kind(m)] : catalog[m.index].name }}
          <small v-if="m.waiting">수락 가능 시간 {{ countdown(m) }}</small>
        </div>
        <button v-if="m.waiting" @click="accept(m)">수락</button>
        <time v-else>{{ countdown(m) }}</time>
      </div>
      <p v-if="!missions.length" class="empty">현재 발생한 임무가 없습니다.</p>
    </section>
  </main>
</template>
<style scoped>
.rion-screen{position:fixed;inset:0;overflow:auto;background:#0e151f;color:#edf2f8;font-family:system-ui,sans-serif}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px max(16px,env(safe-area-inset-right)) 16px max(16px,env(safe-area-inset-left));padding-top:max(16px,env(safe-area-inset-top));border-bottom:1px solid #273343;background:#0e151f}
.identity{display:flex;align-items:center;gap:12px}.identity svg{flex-shrink:0}.identity strong{font-size:20px;font-weight:700}
.standard-time{display:flex;flex-direction:column;align-items:flex-end;font-variant-numeric:tabular-nums;line-height:1.25}.standard-time time{font-size:24px;font-weight:600}.standard-time span{font-size:12px;color:#94a7ba}
.missions{padding:16px;max-width:900px;margin:auto}.mission-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.mission-heading span,.empty{color:#94a7ba;font-size:13px}.mission{display:flex;align-items:center;gap:10px;background:#172230;border:1px solid #2b394a;border-radius:9px;padding:14px 12px;margin-bottom:8px;min-height:54px;box-sizing:border-box}.tag{background:#26384a;color:#b5d1e7;font-size:11px;padding:4px 7px;border-radius:5px;font-weight:500;flex-shrink:0}.tag.upgrade{background:#3a324c;color:#d3b9f1}.mission-name{flex:1;font-size:14px;font-weight:500;min-width:0}.mission-name small{display:block;color:#e4ad78;font-size:11px;margin-top:4px}.mission time{font-size:16px;font-weight:600;color:#d0e2f0;font-variant-numeric:tabular-nums;white-space:nowrap}.mission button{background:#344b62;color:#edf2f8;border:0;border-radius:6px;padding:8px 12px;cursor:pointer;flex-shrink:0}
.next-mission{display:flex;align-items:center;gap:7px}.next-mission b{font-size:15px;color:#d0e2f0;font-variant-numeric:tabular-nums;font-weight:600}
.rion-screen{scrollbar-width:none;-ms-overflow-style:none}.rion-screen::-webkit-scrollbar{display:none}
.feature{padding:16px;max-width:900px;margin:auto;border-bottom:1px solid #273343;box-sizing:content-box}
.analysis-row{display:grid;grid-template-columns:36px minmax(0,1fr) 52px;gap:10px;align-items:center;font-size:13px;margin:10px 0}.analysis-row>span:last-child{text-align:right;font-variant-numeric:tabular-nums}.track{height:7px;background:#263343;border-radius:9px;overflow:hidden}.track>div{height:100%;background:#91b8d4;border-radius:9px}
.field-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(46px,1fr));gap:5px}.field-grid button{background:#172230;border:1px solid #2b394a;border-radius:5px;color:#94a7ba;padding:8px 2px;font-size:12px;cursor:pointer}.field-grid button.selected{background:#344b62;border-color:#91c5e5;color:#d0eaff}
</style>
