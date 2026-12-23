<script setup>
import {ref,computed,watch,onMounted} from 'vue'
import {loadEstate} from '../lib/estateStore.js'
import {market,conditionLabel,repairQuote,upgradeQuote,rentQuote,depositQuote,depositHeld,nextEstateEvent,canPay} from '../lib/realEstate.js'
import {won} from '../lib/funds.js'
const props=defineProps({worldId:{type:String,required:true},time:{type:Number,required:true}})
const lastSync=ref(0)
const state=ref(null),tab=ref('market'),busy=ref(false),message=ref(''),edit=ref(null),deposit=ref(''),monthly=ref(''),priceEdit=ref(null),priceInput=ref('')
let epoch=0
const listings=computed(()=>state.value?market(state.value,props.time):[])
const owned=computed(()=>state.value?.owned??[])
const valuation=computed(()=>owned.value.reduce((n,p)=>n+BigInt(p.value),0n))
const deposits=computed(()=>owned.value.reduce((n,p)=>n+depositHeld(p),0n))
const nextAt=computed(()=>state.value?nextEstateEvent(state.value,lastSync.value):0)
function remaining(at) {
 const m=Math.max(0,Math.ceil((at-props.time)/60000))
 return m>=1440?Math.floor(m/1440)+'일 '+Math.floor(m%1440/60)+'시간':m>=60?Math.floor(m/60)+'시간 '+m%60+'분':m+'분'
}
async function sync(action,id,terms){
 if(busy.value)return
 busy.value=true;message.value=''
 const token=epoch,worldId=props.worldId,at=props.time
 try{
  const result=await loadEstate(worldId,at,action,id,terms)
  if(token!==epoch)return
  state.value=result;lastSync.value=at
  if(action){message.value={buy:'매입 완료',repair:'수리 작업 시작',interior:'인테리어 시작',upgrade:'협력업체 업그레이드 완료',rent:'임대 모집 시작',adjustRent:'새 임대 조건 적용',stopRent:'새 계약 모집 종료',sell:'매각 등록 완료',acceptCounter:'매입 완료',rejectCounter:'협상 종료',cancelSale:'매각 취소',acceptBuyer:'매각 완료',rejectBuyer:'구매 제안 거절',counterBuyer:result.owned.some(p=>p.id===id)?'구매자가 협상을 종료했습니다.':'매각 완료',offer:result.owned.some(p=>p.id==='p'+id)?'매입 완료':result.negotiations[id]?'판매자가 역제안했습니다.':'판매자가 협상을 종료했습니다.'}[action]??'';edit.value=null;priceEdit.value=null}
 }catch(e){if(token===epoch){message.value=e.message||'저장 오류';try{state.value=await loadEstate(worldId,props.time)}catch{}}}
 finally{busy.value=false;if(token!==epoch)void sync()}
}
function act(action,p){
 if(action==='buy'&&!window.confirm(won(p.price)+'에 매입할까요?'))return
 if(['repair','interior'].includes(action)&&!window.confirm(won(repairQuote(p,state.value.contractor,action).cost)+'를 들여 작업할까요?'))return
 void sync(action,p?.id)
}
function openPrice(p,action){priceEdit.value={id:p.id,action};priceInput.value=String(action==='offer'?Math.floor(p.price*.92/10000)*10000:action==='counterBuyer'?p.ask:p.value)}
function submitPrice(p){void sync(priceEdit.value.action,p.id,{price:Number(priceInput.value)})}
function editRent(p){
 edit.value=p.id;deposit.value=String(p.terms?.deposit??depositQuote(p));monthly.value=String(p.terms?.monthly??rentQuote(p))
}
function saveRent(p){
 void sync(p.status==='rent'?'adjustRent':'rent',p.id,{deposit:Number(deposit.value),monthly:Number(monthly.value)})
}
watch(()=>props.worldId,()=>{epoch++;state.value=null;edit.value=null;tab.value='market';void sync()})
watch(()=>props.time,t=>{if(!state.value||t>=nextAt.value)void sync()})
onMounted(()=>sync())
const status=p=>({held:'보유 중',repair:'수리 중',rent:'임대 운영',rentStop:'계약 종료 대기',sale:'매각 등록'})[p.status]
</script>
<template>
<section class="estate">
 <div class="wallet">
  <div class="wallet-main"><small>보유 자금</small><strong>{{state?won(state.funds.balance):'불러오는 중'}}</strong></div>
  <div v-if="state" class="wallet-sub"><span>보유 부동산 <b>{{owned.length}}건</b></span><span>평가액 <b>{{won(valuation)}}</b></span></div>
  <div v-if="deposits>0n" class="wallet-sub">반환 예정 보증금 <b>{{won(deposits)}}</b> (별도 보관)</div>
 </div>
 <div class="estate-tabs" role="tablist" aria-label="부동산 메뉴">
  <button role="tab" :aria-selected="tab==='market'" :class="{active:tab==='market'}" @click="tab='market'">매물 시장</button>
  <button role="tab" :aria-selected="tab==='owned'" :class="{active:tab==='owned'}" @click="tab='owned'">내 부동산 {{owned.length}}</button>
 </div>
 <p v-if="message" class="notice" role="status">{{message}}</p>
 <template v-if="tab==='market'">
  <div class="market-heading"><b>거래 가능한 매물</b><small>새 매물 {{remaining((Math.floor(time/1800000)+1)*1800000)}} 후</small></div>
  <article v-for="p in listings" :key="p.id" class="property">
   <div class="row"><div><small>{{p.region}}</small><h3>{{p.type}}</h3></div><span class="badge">{{remaining(p.expiresAt)}} 남음</span></div>
   <div class="row price"><span>매입가</span><strong>{{won(p.price)}}</strong></div>
   <div class="row"><small>평가 가치</small><b>{{won(p.value)}}</b></div>
   <div class="row"><small>내구성 · 상태 {{conditionLabel(p.interior)}}</small><b>{{p.durability}}%</b></div>
   <div class="condition"><span :style="{width:p.durability+'%'}"></span></div>
   <div class="row"><small>{{p.floors}}층 · 임대 {{p.units}}칸</small><div class="market-actions"><button :disabled="busy" @click="openPrice(p,'offer')">협상</button><button class="primary" :disabled="busy||!state||!canPay(state.funds,p.price)" @click="act('buy',p)">{{state&&!canPay(state.funds,p.price)?'자금 부족':'매입'}}</button></div></div>
   <template v-if="state.negotiations[p.id]"><div class="detail">판매자 역제안 {{won(state.negotiations[p.id].price)}}</div><div class="actions"><button :disabled="busy" @click="act('rejectCounter',p)">거절</button><button class="primary" :disabled="busy||!canPay(state.funds,state.negotiations[p.id].price)" @click="act('acceptCounter',p)">수락</button></div></template>
   <div v-if="priceEdit?.id===p.id" class="terms"><label>제안 가격 (원)<input v-model="priceInput" type="number" min="10000" step="10000" inputmode="numeric"></label><div class="actions"><button @click="priceEdit=null">취소</button><button class="primary" :disabled="busy" @click="submitPrice(p)">가격 제안</button></div></div>
  </article>
  <p v-if="state&&!listings.length" class="empty">현재 매물 없음. 새로운 매물이 자동 등록됩니다.</p>
 </template>
 <template v-else>
  <div class="market-heading"><b>보유 부동산</b><small>매각 완료 {{state?.soldCount??0}}건</small></div>
  <div v-if="state" class="contractor"><div><b>수리·인테리어 업체 Lv.{{state.contractor.level}}</b><small> 누적 작업 {{state.contractor.completed}} / {{upgradeQuote(state.contractor).jobs}}</small></div><button :disabled="busy||upgradeQuote(state.contractor).max||state.contractor.completed<upgradeQuote(state.contractor).jobs||!canPay(state.funds,upgradeQuote(state.contractor).cost)" @click="sync('upgrade')">{{upgradeQuote(state.contractor).max?'최고 등급':'업그레이드 '+won(upgradeQuote(state.contractor).cost)}}</button></div>
  <article v-for="p in owned" :key="p.id" class="property">
   <div class="row"><div><small>{{p.region}}</small><h3>{{p.type}}</h3></div><span class="badge">{{status(p)}}</span></div>
   <div class="row"><small>매입가</small><b>{{won(p.price)}}</b></div>
   <div class="row price"><span>평가 가치</span><strong>{{won(p.value)}}</strong></div>
   <div class="row"><small>내구성 · 상태 {{conditionLabel(p.interior)}}</small><b>{{p.durability}}%</b></div>
   <div class="condition"><span :style="{width:p.durability+'%'}"></span></div>
   <div class="row"><small>{{p.floors}}층</small><b>임대 {{p.leases?.length??0}} / {{p.units}}칸</b></div>
   <template v-if="p.status==='held'">
    <div class="actions"><button :disabled="busy||p.durability===100||!canPay(state.funds,repairQuote(p,state.contractor).cost)" @click="act('repair',p)">수리</button><button :disabled="busy||p.interior===100||!canPay(state.funds,repairQuote(p,state.contractor,'interior').cost)" @click="act('interior',p)">인테리어</button><button :disabled="busy" @click="editRent(p)">임대</button><button :disabled="busy" @click="openPrice(p,'sell')">매각</button></div>
    <small v-if="p.durability<100">수리 {{won(repairQuote(p,state.contractor).cost)}} · {{repairQuote(p,state.contractor).duration/3600000}}시간</small>
   </template>
   <p v-if="p.status==='repair'" class="detail">{{p.repairKind==='interior'?'인테리어':'수리'}} 완료까지 {{remaining(p.endsAt)}} · {{p.repairKind==='interior'?'상태':'내구성'}} +{{p.repairPoints}}</p>
   <template v-if="p.status==='sale'"><div class="row"><small>희망 매각가</small><b>{{won(p.ask)}}</b></div><p class="detail">{{p.buyerOffer?'제안 응답 기한':'다음 구매자 확인'}}까지 {{remaining(p.endsAt)}}</p><div v-if="p.buyerOffer" class="terms"><b>구매자 제안 {{won(p.buyerOffer.price)}}</b><div class="actions"><button :disabled="busy" @click="act('rejectBuyer',p)">거절</button><button :disabled="busy" @click="openPrice(p,'counterBuyer')">역제안</button><button class="primary" :disabled="busy" @click="act('acceptBuyer',p)">수락</button></div></div><button :disabled="busy" @click="act('cancelSale',p)">매각 취소</button></template>
   <div v-if="priceEdit?.id===p.id" class="terms"><label>{{priceEdit.action==='sell'?'희망 매각 가격':'역제안 가격'}} (원)<input v-model="priceInput" type="number" min="10000" step="10000" inputmode="numeric"></label><small>가격이 높을수록 구매자가 나타나기까지 오래 걸릴 수 있어요.</small><div class="actions"><button @click="priceEdit=null">취소</button><button class="primary" :disabled="busy" @click="submitPrice(p)">확정</button></div></div>
   <template v-if="p.status==='rent'||p.status==='rentStop'">
    <div class="row"><small>월 임대료 합계</small><b>{{won((p.leases??[]).reduce((n,l)=>n+BigInt(l.monthly),0n))}}</b></div>
    <div v-if="p.status==='rent'" class="actions"><button :disabled="busy" @click="editRent(p)">임대 조건 변경</button><button :disabled="busy" @click="act('stopRent',p)">모집 종료</button></div>
    <small v-if="p.status==='rentStop'">기존 계약이 만료되면 수리 및 매각 가능</small>
   </template>
   <div v-if="edit===p.id" class="terms">
    <label>칸당 보증금 (원)<input v-model="deposit" type="number" min="0" step="10000" inputmode="numeric"></label>
    <label>칸당 월세 (원)<input v-model="monthly" type="number" min="0" step="10000" inputmode="numeric"></label>
    <small>조건 변경은 새 세입자부터 적용됩니다.</small>
    <div class="actions"><button @click="edit=null">취소</button><button class="primary" :disabled="busy" @click="saveRent(p)">확정</button></div>
   </div>
  </article>
  <p v-if="state&&!owned.length" class="empty">아직 보유한 부동산이 없어. 시장에서 첫 매물을 찾아봐.</p>
 </template>
</section>
</template>
<style scoped>
.estate{display:grid;gap:12px;font:inherit;min-width:0;color:#e8edf5}
.estate .wallet{background:#192332;border:1px solid #36465a;border-radius:10px;padding:15px;display:grid;gap:10px}
.wallet-main{display:grid;gap:3px}.wallet-main strong{font-size:25px;color:#e8cf9b;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.wallet-sub{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#aab8ca;font-size:12px}.wallet-sub b{color:#e8edf5}
.estate button{position:static;min-height:44px;border:1px solid #46556a;border-radius:7px;padding:8px 12px;background:#202c3d;color:#e8edf5;font:inherit;cursor:pointer;min-width:0;white-space:normal}
.estate button:disabled{opacity:.45;cursor:default}
.estate .primary{background:#d9bd83;color:#18202b;font-weight:700;border-color:#d9bd83}
.market-actions{display:flex;gap:6px}.estate-tabs,.actions{display:flex;gap:7px;flex-wrap:wrap}.contractor{display:grid;gap:8px;padding:12px;background:#192332;border-radius:8px;border:1px solid #36465a}.contractor>div{display:grid;gap:4px}.actions button{flex-basis:40%}.estate-tabs button,.actions button{flex:1}.estate-tabs button.active{background:#d9bd83;color:#18202b;font-weight:700;border-color:#d9bd83}
.market-heading,.row{display:flex;justify-content:space-between;align-items:center;gap:8px;min-width:0}
.property{background:#192332;border:1px solid #36465a;border-radius:9px;padding:13px;display:grid;gap:9px;min-width:0}
.estate small{color:#aab8ca;font-size:12px}.property h3{margin:2px 0 0;font-size:19px;color:#f1e5cc}
.badge{color:#d7c69d;background:#30394a;border-radius:4px;font-size:11px;padding:5px 7px;text-align:right}
.price strong{font-size:19px;color:#e8cf9b;overflow-wrap:anywhere}.price span{font-size:12px;color:#aab8ca}
.condition{height:5px;background:#303d50;overflow:hidden;border-radius:3px}.condition span{display:block;height:100%;background:#79a9ad;border-radius:inherit}
.property .row b{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.estate .notice,.estate .detail,.estate .empty{margin:0;color:#c4d5df;font-size:13px}.estate .empty{padding:20px 0;text-align:center}
.terms{display:grid;gap:9px;border-top:1px solid #36465a;padding-top:10px}
.terms label{display:grid;gap:4px;color:#aab8ca;font-size:12px}.terms input{position:static;min-width:0;width:100%;box-sizing:border-box;background:#111a26;border:1px solid #46556a;border-radius:6px;padding:10px;color:#e8edf5;font:inherit;font-size:16px}
</style>
