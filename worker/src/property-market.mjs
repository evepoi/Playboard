// All prices and dates below are fictional gameplay data.
import {canBuyType,ownedLimit,skillRank,repairPrice,normalizeGrowth,addExperience,TRADE_XP} from './property-skills.mjs';
import {settleJobs} from './property-jobs.mjs';
export const MARKET_MS=6*60*60*1000;
export const RENT_MS=30*60*1000;
export const START_CAPITAL=0;
export const MAX_PROPERTIES=50;
const MINUTE=60000;
const REGIONS=['중앙 허브','세라 물류단지','노바 항만','루멘 농업지구','아르카 산업도시','오르비스 기술지구','벨라 주거지구','카이론 자원기지'];
const TYPES=[['원룸',9000000,22],['소규모 토지',6500000,60],['빌라',16000000,48],['아파트',28000000,78],['상가',24000000,55],['상가 건물',95000000,220],['소형 창고',19000000,100],['공장',135000000,420],['업무시설',42000000,125],['빌딩',260000000,900],['개발용지',62000000,500]];
const round=n=>Math.max(0,Math.round(n/1000)*1000);
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const marketCycle=at=>Math.floor(at/MARKET_MS);
const isLand=p=>p.type==='소규모 토지'||p.type==='개발용지';
export function propertyMarket(at){
 const cycle=marketCycle(at),listings=[];
 for(let cohort=cycle;cohort>=cycle-28;cohort--){
  const start=cohort*MARKET_MS,random=rng(cohort>>>0);
  for(let i=0;i<4;i++){
   const [type,base,area]=TYPES[i<2?i:2+Math.floor(random()*(TYPES.length-2))];
   const region=REGIONS[Math.floor(random()*REGIONS.length)];
   const rare=random()<.035,location=rare?5:1+Math.floor(random()*5),demand=rare?5:1+Math.floor(random()*5);
   const condition=isLand({type})?2:Math.floor(random()*3);
   const appraisal=round(base*(.85+location*.07)*(condition===0?.8:condition===1?.94:1.12)*(0.9+demand*.04));
   const asking=round(appraisal*(rare?.79+random()*.1:.86+random()*.22));
   const renovationCost=isLand({type})?0:condition===0?round(appraisal*.12):condition===1?round(appraisal*.08):0;
   const improvedValue=appraisal+round(renovationCost*1.5);
   const npcAt=start+(rare?1:4+Math.floor(random()*25))*MARKET_MS;
   if(at<npcAt)listings.push({id:'npc-v2-'+cohort+'-'+i,region,type,area,condition,grade:0,location,demand,appraisal,asking,renovationCost,improvedValue,renovationMinutes:condition===0?30:15,listedAt:start,npcAt});
  }
 }
 return {cycle,serverTime:at,nextAt:(cycle+1)*MARKET_MS,listings};
}
export function freshEstate(){return {cash:START_CAPITAL,skills:{},experience:0,independent:false,jobsActive:[],jobCycle:null,jobClaims:[],owned:[],claimedCycle:null,claimed:[],rentTotal:0,saleTotal:0,renovated:0}}
export const purchaseCost=p=>Math.ceil(p.asking*1.01);
export const saleNet=price=>Math.floor(price*.95);
export const sellAmount=p=>saleNet(p.appraisal);
export const NO_NPC_AT=Date.UTC(9999,0,1);
export function saleWindow(p,price){const r=price/p.appraisal;const limit=1.12+gradeFor(p)*.045+Math.max(0,(p.location??3)+(p.demand??3)-6)*.025;return r<=.9?[30,120]:r<=1.05?[180,720]:r<=1.12?[1440,4320]:r<=limit?[4320,10080]:null}
export function validSalePrice(p,price){return Number.isSafeInteger(price)&&price>=Math.ceil(p.appraisal*.5)&&price<=Math.floor(p.appraisal*2)}
export const MAX_GRADE=3;
export const gradeFor=p=>Number.isSafeInteger(p?.grade)?Math.max(0,Math.min(MAX_GRADE,p.grade)):0;
export const rentPerPeriod=p=>Math.max(1000,round(p.appraisal*(p.condition===0?.00022:p.condition===1?.0003:.0004)*(1+gradeFor(p)*.1)));
export function upgradeQuote(p,s){
 const grade=gradeFor(p);
 if(grade>=MAX_GRADE||isLand(p))return null;
 const baseCost=round(p.appraisal*(.18+grade*.06))+Math.max(0,p.renovationCost||0);
 const cost=Math.ceil(baseCost*(1-skillRank(s,'remodel')*.05));
 return {cost,value:p.appraisal+round(baseCost*1.35),minutes:60*(grade+1),grade:grade+1};
}
export function visibleListings(state,market,at){
 if(!market||market.cycle!==marketCycle(at))return [];
 const claimed=Array.isArray(state.claimed)?state.claimed:[];
 return market.listings.filter(p=>p.npcAt>at&&!claimed.includes(p.id));
}
export function buyProperty(s,id,at){
 const market=propertyMarket(at),p=visibleListings(s,market,at).find(p=>p.id===id);
 if(!p||!canBuyType(s,p.type)||s.owned.length>=ownedLimit(s)||s.cash<purchaseCost(p))return false;
 const active=new Set(market.listings.map(x=>x.id));s.claimed=(s.claimed??[]).filter(x=>active.has(x));s.claimedCycle=market.cycle;
 s.claimed.push(id);const price=purchaseCost(p);
 s.cash-=price;
 s.owned.push({...p,paid:price,renovationEnd:null,rentSince:null,sale:null});
 s.independent=true;addExperience(s,TRADE_XP);
 return true;
}
export function settleEstate(s,at){
 if(!s)return false;
 const migrated=normalizeGrowth(s);let changed=settleJobs(s,at)||migrated;const sold=[];
 for(const p of s.owned){
  const end=p.sale?Math.min(at,p.sale.closeAt):at;
  if(Number.isFinite(p.renovationEnd)&&p.renovationEnd<=at){
   p.appraisal=p.work?.value??p.improvedValue;p.grade=p.work?.grade??gradeFor(p);p.improvedValue=p.appraisal;p.condition=2;p.renovationCost=0;p.renovationEnd=null;delete p.work;s.renovated++;changed=true;
  }
  if(Number.isFinite(p.rentSince)){
   const periods=Math.max(0,Math.floor((end-p.rentSince)/RENT_MS));
   if(periods){
    const paid=periods*rentPerPeriod(p);
    s.cash+=paid;s.rentTotal+=paid;p.rentSince+=periods*RENT_MS;changed=true;
   }
  }
  if(p.sale&&p.sale.closeAt<=at){
   const proceeds=saleNet(p.sale.price);
   s.cash+=proceeds;s.saleTotal+=proceeds;addExperience(s,TRADE_XP);
   const sale={name:p.region+' '+p.type,proceeds,at:p.sale.closeAt};
   if(!s.lastSale||s.lastSale.at<=sale.at)s.lastSale=sale;
   sold.push(p.id);changed=true;
  }
 }
 if(sold.length)s.owned=s.owned.filter(p=>!sold.includes(p.id));
 return changed;
}
export function renovate(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p||p.renovationEnd!==null||p.rentSince!==null||p.sale||p.renovationCost<=0||s.cash<repairPrice(p,s))return false;
 s.cash-=repairPrice(p,s);p.renovationEnd=at+p.renovationMinutes*MINUTE;p.work={type:'repair',value:p.improvedValue,grade:gradeFor(p),minutes:p.renovationMinutes};return true;
}
export function upgradeProperty(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p||p.renovationEnd!==null||p.rentSince!==null||p.sale)return false;
 const q=upgradeQuote(p,s);if(!q||s.cash<q.cost)return false;
 s.cash-=q.cost;p.renovationEnd=at+q.minutes*MINUTE;
 p.work={type:'upgrade',value:q.value,grade:q.grade,minutes:q.minutes};return true;
}
export function toggleRent(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p||p.renovationEnd!==null)return false;
 p.rentSince=p.rentSince===null?at:null;return true;
}
export function listProperty(s,id,price,at,saleId=null){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p||p.sale||p.renovationEnd!==null||!validSalePrice(p,price))return false;
 const window=saleWindow(p,price);
 let hash=0;for(const c of String(p.id))hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
 const delay=window?window[0]+hash%(window[1]-window[0]+1):null;
 p.sale={id:saleId??'local-'+p.id,price,listedAt:at,closeAt:delay===null?NO_NPC_AT:at+delay*MINUTE};
 return true;
}
export function cancelSale(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p?.sale)return false;
 p.sale=null;return true;
}
export function purchasePlayerListing(s,listing,at){
 if(!listing||listing.npcAt<=at||!canBuyType(s,listing.type)||s.owned.length>=ownedLimit(s)||s.cash<purchaseCost(listing))return false;
 const id='asset-'+listing.id;
 if(s.owned.some(p=>p.id===id))return false;
 const paid=purchaseCost(listing);
 s.cash-=paid;s.independent=true;addExperience(s,TRADE_XP);
 const {source,asking,npcAt,...p}=listing;
 s.owned.push({...p,id,paid,renovationEnd:null,rentSince:null,sale:null});return true;
}
