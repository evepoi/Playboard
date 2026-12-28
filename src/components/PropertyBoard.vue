<script setup>
import {computed,ref,onMounted,onUnmounted,watch} from 'vue'
import {SKILLS,skillRank,personalLevel,skillPoints,ownedLimit,canBuyType,repairPrice,growthExperience,xpProgress,XP_PER_LEVEL} from '../../worker/src/property-skills.mjs'
import {jobCycle,jobSlots,activeJobs,jobQuote,visibleJobs} from '../../worker/src/property-jobs.mjs'
import {freshEstate,visibleListings,purchaseCost,sellAmount,rentPerPeriod,marketCycle,RENT_MS,MAX_PROPERTIES,saleWindow,saleNet,validSalePrice,gradeFor,upgradeQuote} from '../../worker/src/property-market.mjs'
const props=defineProps({state:Object,now:Number,readOnly:Boolean,accountMode:Boolean,message:String})
const emit=defineEmits(['action'])
const estate=computed(()=>props.state??freshEstate())
const market=ref(null),loading=ref(false),error=ref(false)
const listings=computed(()=>visibleListings(estate.value,market.value,props.now))
const playerLevel=computed(()=>personalLevel(estate.value)),points=computed(()=>skillPoints(estate.value)),capacity=computed(()=>ownedLimit(estate.value))
const growthNotice=ref('');let noticeTimer
watch(()=>[props.state,growthExperience(estate.value)],([state,xp],[previous,oldXP])=>{if(!state||!previous||xp<=oldXP)return;const earned=Math.floor(xp/XP_PER_LEVEL)-Math.floor(oldXP/XP_PER_LEVEL);growthNotice.value='경험치 +'+(xp-oldXP)+(earned>0?' · 성장 포인트 +'+earned+'P':'');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>growthNotice.value='',4000)})
const appraisalUnlocked=computed(()=>skillRank(estate.value,'appraisal')>0)
const tradableOnly=ref(true)
const tabKey='playboard.property.tab';let restoredTab=null;try{const saved=sessionStorage.getItem(tabKey);if(['owned','market','skills','jobs'].includes(saved))restoredTab=saved}catch{}
const tab=ref(restoredTab??'owned'),panel=ref(null),jobBoard=ref(null),jobLoading=ref(false),jobError=ref(false)
const ongoing=computed(()=>activeJobs(estate.value)),jobOffers=computed(()=>visibleJobs(estate.value,jobBoard.value,props.now))
function setTab(value){tab.value=value;try{sessionStorage.setItem(tabKey,value)}catch{}if(panel.value)panel.value.scrollTop=0;if(value==='market')loadMarket();if(value==='jobs')loadJobs()}
let selectedInitial=!!restoredTab
watch(()=>props.state,s=>{if(!selectedInitial&&s){selectedInitial=true;if(s.cash===0&&!s.owned.length&&!s.independent)setTab('jobs')}},{immediate:true})
const sort=ref('price'),sorted=computed(()=>listings.value.filter(p=>!tradableOnly.value||canBuyType(estate.value,p.type)).sort((a,b)=>sort.value==='value'&&appraisalUnlocked.value?(sellAmount(b)-purchaseCost(b))-(sellAmount(a)-purchaseCost(a)):purchaseCost(a)-purchaseCost(b)))
const money=n=>n.toLocaleString('ko-KR')+'원'
const conditions=['수리 필요','보통','양호']
const grades=['일반','개선','고급','프리미엄']
const ownListing=p=>estate.value.owned.some(x=>x.sale?.id===p.id)
const saleLabel=p=>{const window=saleWindow(p,p.sale.price);if(!window)return '높은 희망가 · 유저 매수 대기';const [a,b]=window;return b>=1440?a/1440+'~'+b/1440+'일':b<=120?a+'~'+b+'분':a/60+'~'+b/60+'시간'}
const countdown=ms=>{const s=Math.max(0,Math.ceil(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);return (d?d+'일 ':'')+(h?h+'시간 ':'')+(m?m+'분 ':'')+(s%60)+'초'}
async function loadMarket(){
 if(loading.value||tab.value!=='market')return
 loading.value=true
 try{
  const r=await fetch('https://playboard-api.evepoi.workers.dev/api/properties',{cache:'no-store'})
  if(!r.ok)throw Error('market')
  const data=await r.json()
  if(!Number.isInteger(data.cycle)||!Array.isArray(data.listings)||!Number.isFinite(data.nextAt))throw Error('format')
  if(!market.value||market.value.cycle!==data.cycle||JSON.stringify(market.value.listings)!==JSON.stringify(data.listings))market.value=data;error.value=false
 }catch{error.value=true}
 finally{loading.value=false}
}
async function loadJobs(){
 if(tab.value!=='jobs'||jobLoading.value)return
 jobLoading.value=true
 try{
  const response=await fetch('https://playboard-api.evepoi.workers.dev/api/property/jobs',{cache:'no-store'})
  if(!response.ok)throw Error('jobs')
  const data=await response.json();if(!Array.isArray(data.jobs)||!Number.isInteger(data.cycle))throw Error('jobs')
  if(!jobBoard.value||jobBoard.value.cycle!==data.cycle||JSON.stringify(jobBoard.value.jobs)!==JSON.stringify(data.jobs))jobBoard.value=data;jobError.value=false
 }catch{jobError.value=true}
 finally{jobLoading.value=false}
}
function act(action,p){
 if(props.readOnly)return
 if(action==='buy'&&!confirm(p.region+' '+p.type+' 매입\n총 비용 '+money(purchaseCost(p))+'\n매입할까요?'))return
 if(action==='list'){
  const input=prompt('희망 매각가를 입력하세요 (원)',String(p.appraisal));if(input===null)return
  const price=Number(input.replace(/,/g,''));if(!validSalePrice(p,price)){alert('감정가의 50~200% 사이로 입력하세요.');return}
  if(!confirm('희망가 '+money(price)+' · 실수령 '+money(saleNet(price))+'\n매물 등록 후 매수자를 기다릴까요?'))return
  emit('action',action,p.id,price);return
 }
 if(action==='cancel'&&!confirm('매각 매물 등록을 취소할까요?'))return
 if(action==='repair'&&!confirm('수리 외주 비용 '+money(repairPrice(p,estate.value))+' · '+p.renovationMinutes+'분\n수리를 시작할까요?'))return
 if(action==='upgrade'){const q=upgradeQuote(p,estate.value);if(!q||!confirm('리모델링 외주 '+money(q.cost)+' · '+q.minutes+'분\n완료 후 '+grades[q.grade]+' · 감정가 '+money(q.value)+'\n진행할까요?'))return}
 emit('action',action,p.id)
}
function progress(p){return Math.max(0,Math.min(100,(1-(p.renovationEnd-props.now)/((p.work?.minutes??p.renovationMinutes)*60000))*100))}
let timer
onMounted(()=>{timer=setInterval(()=>{loadMarket();loadJobs()},30000);if(tab.value==='jobs')loadJobs();if(tab.value==='market')loadMarket()})
onUnmounted(()=>{clearInterval(timer);clearTimeout(noticeTimer)})
watch(()=>marketCycle(props.now),loadMarket)
watch(()=>props.message,()=>{loadMarket();loadJobs()})
watch(()=>props.state,()=>{loadMarket();loadJobs()})
watch(()=>jobCycle(props.now),loadJobs)
</script>
<template>
<section class="estate-wrap" aria-label="부동산">
 <div class="estate-funds"><span>부동산 투자자금</span><strong>{{money(estate.cash)}}</strong></div>
 <nav class="estate-tabs" aria-label="부동산 메뉴">
  <button :class="{chosen:tab==='jobs'}" :aria-pressed="tab==='jobs'" @click="setTab('jobs')">외주 업무</button>
  <button :class="{chosen:tab==='owned'}" :aria-pressed="tab==='owned'" @click="setTab('owned')">보유 부동산 · {{estate.owned.length}}</button>
  <button :class="{chosen:tab==='market'}" :aria-pressed="tab==='market'" @click="setTab('market')">서버 매물</button>
  <button :class="{chosen:tab==='skills'}" :aria-pressed="tab==='skills'" @click="setTab('skills')">성장 · {{points}}P</button>
 </nav>
 <div v-if="message" class="estate-message" role="status">{{message}}</div>
 <div v-if="growthNotice" class="estate-message" role="status">{{growthNotice}}</div>
 <div ref="panel" class="estate-panel"><template v-if="tab==='owned'">
 <div v-if="estate.lastSale" class="estate-message">최근 매각 완료 · {{estate.lastSale.name}} +{{money(estate.lastSale.proceeds)}}</div>
 <div class="estate-title"><strong>보유 부동산</strong><span>{{estate.owned.length}} / {{capacity}}</span></div>
 <p v-if="!estate.owned.length" class="estate-empty">보유 매물 없음</p>
 <article v-for="p in estate.owned" :key="p.id" class="estate-card">
  <div class="estate-row"><strong>{{p.region}} · {{p.type}}</strong><span>{{p.area}}㎡ · {{conditions[p.condition]}} · {{grades[gradeFor(p)]}}</span></div>
  <div class="estate-row"><span>매입 총액 {{money(p.paid)}}</span><strong>예상 매각 {{money(sellAmount(p))}}</strong></div>
  <div v-if="p.sale" class="estate-job"><span>매각 등록 · 희망가 {{money(p.sale.price)}} · {{accountMode?'서버 매물':'NPC 매수 대기'}}</span><div>매수자 대기 · 예상 {{saleLabel(p)}}</div><div class="estate-actions"><button :disabled="readOnly" @click="act('cancel',p)">등록 취소</button></div></div>
  <div v-else-if="p.renovationEnd!==null" class="estate-job"><span>{{p.work?.type==='upgrade'?'리모델링':'수리'}} 외주 · {{countdown(p.renovationEnd-now)}} 남음</span><div class="estate-progress"><i :style="{width:progress(p)+'%'}"></i></div></div>
  <div v-else>
   <div v-if="p.rentSince!==null" class="estate-job">임대 중 · {{money(rentPerPeriod(p))}} / 30분 · 다음 {{countdown(p.rentSince+RENT_MS-now)}}</div>
   <div v-else class="estate-job">임대 예상 {{money(rentPerPeriod(p))}} / 30분</div>
   <div class="estate-actions">
    <button v-if="p.renovationCost>0" :disabled="readOnly||p.rentSince!==null||estate.cash<repairPrice(p,estate)" @click="act('repair',p)">수리 {{money(repairPrice(p,estate))}}</button>
    <button v-if="upgradeQuote(p,estate)" :disabled="readOnly||p.rentSince!==null||estate.cash<upgradeQuote(p,estate).cost" @click="act('upgrade',p)">리모델링 {{money(upgradeQuote(p,estate).cost)}}</button>
    <button :disabled="readOnly" @click="act(p.rentSince!==null?'rentStop':'rentStart',p)">{{p.rentSince!==null?'임대 종료':'임대 시작'}}</button>
    <button :disabled="readOnly" @click="act('list',p)">매각 등록</button>
   </div>
   <div v-if="p.renovationCost>0" class="estate-job">수리 {{p.renovationMinutes}}분 · 완료 시 매각가 {{money(Math.floor(p.improvedValue*.95))}}</div>
   <div v-if="upgradeQuote(p,estate)" class="estate-job">리모델링 {{upgradeQuote(p,estate).minutes}}분 · {{grades[upgradeQuote(p,estate).grade]}} 등급 · 감정가 {{money(upgradeQuote(p,estate).value)}}</div>
  </div>
 </article>
 </template><template v-else-if="tab==='market'">
 <div class="estate-title"><strong>서버 매물</strong><span v-if="market">신규 공급 {{countdown(market.nextAt-now)}}</span></div>
 <div class="estate-controls"><button :class="{chosen:sort==='price'}" @click="sort='price'">낮은 가격</button><button v-if="appraisalUnlocked" :class="{chosen:sort==='value'}" @click="sort='value'">예상 차익</button><button :class="{chosen:tradableOnly}" @click="tradableOnly=!tradableOnly">{{tradableOnly?'거래 가능':'전체 매물'}}</button><button @click="loadMarket">새로고침</button></div>
 <p v-if="error&&!market" class="estate-empty">서버 매물 연결 재시도 중 · 보유 부동산은 계속 진행돼요.</p>
 <p v-else-if="!sorted.length" class="estate-empty">{{!market?'서버 매물 불러오는 중':'현재 남은 매물 없음'}}</p>
 <article v-for="p in sorted" :key="p.id" class="estate-card">
  <div class="estate-row"><strong>{{p.region}} · {{p.type}}</strong><span>{{p.area}}㎡ · {{conditions[p.condition]}} · {{grades[gradeFor(p)]}}<span v-if="p.source==='player'"> · 유저 매물</span></span></div>
  <div class="estate-row"><span>매입 총액</span><strong class="estate-price">{{money(purchaseCost(p))}}</strong></div>
  <div class="estate-row"><span>입지 {{p.location??3}}/5 · 수요 {{p.demand??3}}/5</span><span v-if="p.listedAt">등록 {{Math.floor(Math.max(0,now-p.listedAt)/3600000)}}시간 전</span></div>
  <div v-if="appraisalUnlocked" class="estate-row"><span>예상 매각 {{money(sellAmount(p))}}</span><span :class="sellAmount(p)>=purchaseCost(p)?'positive':'negative'">{{sellAmount(p)>=purchaseCost(p)?'+':''}}{{money(sellAmount(p)-purchaseCost(p))}}</span></div>
  <div class="estate-actions"><span>임대 {{money(rentPerPeriod(p))}} / 30분</span><button :disabled="readOnly||estate.cash<purchaseCost(p)||estate.owned.length>=capacity||!canBuyType(estate,p.type)||ownListing(p)||(p.source==='player'&&!accountMode)" @click="act('buy',p)">{{ownListing(p)?'내 매물':!canBuyType(estate,p.type)?'자격 필요':p.source==='player'&&!accountMode?'로그인 필요':'매입'}}</button></div>
 </article>
 <p class="estate-empty">매입 1% · 매각 5% 비용 포함 / 게임 내 가상 매물</p>
 </template><template v-else-if="tab==='jobs'">
  <div class="estate-title"><strong>{{estate.independent?'부동산 외주':'부동산 실무 보조'}}</strong><span>작업 {{ongoing.length}} / {{jobSlots(estate)}}</span></div>
  <div class="estate-row"><span>성장 Lv.{{playerLevel}}</span><span>경험치 {{xpProgress(estate)}} / {{XP_PER_LEVEL}}</span></div>
  <article v-for="j in ongoing" :key="j.id" class="estate-card"><div class="estate-row"><strong>{{j.name}}</strong><span>{{money(j.pay)}}</span></div><div class="estate-job">{{countdown(j.end-now)}} 남음</div><div class="estate-progress"><i :style="{width:Math.max(0,Math.min(100,(now-j.start)/(j.end-j.start)*100))+'%'}"></i></div></article>
  <div class="estate-title"><strong>서버 외주 업무</strong><span v-if="jobBoard">신규 업무 {{countdown(jobBoard.nextAt-now)}}</span></div>
  <p v-if="jobError&&!jobBoard" class="estate-empty">업무 서버 연결 재시도 중</p><p v-else-if="!jobOffers.length" class="estate-empty">{{!jobBoard?'업무 불러오는 중':'새로운 업무를 기다리는 중'}}</p>
  <article v-for="j in jobOffers" :key="j.id" class="estate-card"><div class="estate-row"><strong>{{j.name}}</strong><span>{{countdown(jobQuote(estate,j).minutes*60000)}}</span></div><div class="estate-job">{{j.description}}</div><div class="estate-actions"><strong class="positive">{{money(jobQuote(estate,j).pay)}}</strong><button :disabled="readOnly||ongoing.length>=jobSlots(estate)" @click="emit('action','job',j.id)">수락</button></div></article>
  <p class="estate-empty">접속하지 않아도 진행 · 완료 시 보수 및 경험 획득</p>
 </template><template v-else>
  <div class="estate-title"><strong>개인 성장 Lv.{{playerLevel}}</strong><span>사용 가능 {{points}}P</span></div>
  <div class="estate-row"><span>다음 레벨 경험치</span><strong>{{xpProgress(estate)}} / {{XP_PER_LEVEL}}</strong></div><div class="estate-progress"><i :style="{width:(xpProgress(estate)/XP_PER_LEVEL*100)+'%'}"></i></div>
  <p class="estate-empty">외주 +2 XP · 매입·매각 +5 XP · 10 XP마다 1P</p>
  <article v-for="skill in SKILLS" :key="skill.id" class="estate-card">
   <div class="estate-row"><strong>{{skill.name}}</strong><span v-if="skill.max">{{skillRank(estate,skill.id)}} / {{skill.max}}</span><span v-else>준비 중</span></div>
   <div class="estate-actions"><span>{{skill.description}}</span><button v-if="skill.max" :disabled="readOnly||points<1||skillRank(estate,skill.id)>=skill.max" @click="emit('action','learn',skill.id)">{{skillRank(estate,skill.id)>=skill.max?'완료':skillRank(estate,skill.id)>0?'강화 1P':'습득 1P'}}</button></div>
  </article>
 </template></div>
</section>
</template>
<style scoped>
.estate-wrap{display:flex;flex-direction:column;min-height:0;flex:1;overflow:auto;scrollbar-width:none;gap:6px;color:#aab8ca;font-size:12px;padding-bottom:8px}.estate-wrap::-webkit-scrollbar{display:none}
.estate-funds,.estate-title,.estate-row,.estate-stats,.estate-actions{display:flex;align-items:center;justify-content:space-between;gap:7px;flex-wrap:wrap}.estate-funds{border-bottom:1px solid #36465a;padding:3px 0 8px}.estate-funds strong{color:#f2e3c2;font-size:20px}.estate-stats{font-size:11px}.estate-title{margin:5px 0 1px}.estate-title strong{color:#e8edf5;font-size:14px}.estate-card{padding:9px;background:#192332;border-radius:6px;display:flex;flex-direction:column;gap:5px;flex-shrink:0}.estate-row strong{color:#e8edf5}.estate-row .estate-price{color:#f2e3c2}.estate-job{font-size:11px;color:#aab8ca;margin:3px 0}.estate-progress{height:5px;background:#344358;border-radius:5px;overflow:hidden;margin-top:5px}.estate-progress i{display:block;height:100%;background:#d9bd83}.estate-actions button,.estate-controls button{padding:7px 10px;border:0;border-radius:4px;background:#d9bd83;color:#18202b;font-size:12px;cursor:pointer;white-space:nowrap}.estate-actions button:disabled,.estate-controls button:disabled{background:#293345;color:#8492a5;cursor:default}.estate-actions button{margin-left:auto}.estate-controls{display:flex;gap:5px}.estate-controls button{background:#293345;color:#aab8ca}.estate-controls .chosen{background:#d9bd83;color:#18202b}.estate-empty{margin:5px;text-align:center;color:#aab8ca;font-size:12px}.estate-message{background:#25453b;color:#a7dfb7;padding:7px;border-radius:5px}.positive{color:#83c9a2}.negative{color:#e2a0a0}
.estate-wrap{overflow:hidden}.estate-funds,.estate-tabs,.estate-message{flex-shrink:0}.estate-tabs{display:flex;gap:6px}.estate-tabs button{flex:1;min-height:38px;border:1px solid #36465a;border-radius:5px;background:#192332;color:#aab8ca;font:600 13px system-ui;cursor:pointer}.estate-tabs button.chosen{border-color:#d9bd83;background:#d9bd83;color:#18202b}.estate-panel{display:flex;flex-direction:column;flex:1;min-height:0;gap:6px;overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}.estate-panel::-webkit-scrollbar{display:none}
@media(max-width:420px){.estate-tabs{gap:4px}.estate-tabs button{font-size:11px;padding:4px 2px;min-width:0;white-space:nowrap}}
</style>
