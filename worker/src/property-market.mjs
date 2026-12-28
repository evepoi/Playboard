// All prices and dates below are fictional gameplay data.
export const MARKET_MS=15*60*1000;
export const RENT_MS=30*60*1000;
export const START_CAPITAL=30000000;
export const MAX_PROPERTIES=50;
const MINUTE=60000;
const REGIONS=['중앙 허브','세라 물류단지','노바 항만','루멘 농업지구','아르카 산업도시','오르비스 기술지구','벨라 주거지구','카이론 자원기지'];
const TYPES=[['원룸',9000000,22],['빌라',16000000,48],['아파트',28000000,78],['상가',24000000,55],['소형 창고',19000000,100],['업무시설',42000000,125]];
const round=n=>Math.max(0,Math.round(n/1000)*1000);
const rng=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
export const marketCycle=at=>Math.floor(at/MARKET_MS);
export function propertyMarket(at){
 const cycle=marketCycle(at), start=cycle*MARKET_MS, random=rng(cycle>>>0);
 const listings=Array.from({length:12},(_,i)=>{
  const [type,base,area]=TYPES[i<3?i:Math.floor(random()*TYPES.length)];
  const region=REGIONS[Math.floor(random()*REGIONS.length)];
  const condition=Math.floor(random()*3); // 0 needs renovation, 1 average, 2 good
  const appraisal=round(base*(0.85+random()*.30)*(condition===0?.8:condition===1?.94:1.12));
  const asking=round(appraisal*(.86+random()*.22));
  const renovationCost=condition===0?round(appraisal*.12):condition===1?round(appraisal*.08):0;
  const improvedValue=appraisal+round(renovationCost*1.5);
  const npcAt=start+(i<3?15:6+Math.floor(random()*9))*MINUTE;
  return {id:cycle+'-'+i,region,type,area,condition,grade:0,appraisal,asking,renovationCost,improvedValue,renovationMinutes:condition===0?30:15,npcAt};
 });
 return {cycle,serverTime:at,nextAt:start+MARKET_MS,listings:listings.filter(p=>at<p.npcAt)};
}
export function freshEstate(){return {cash:START_CAPITAL,owned:[],claimedCycle:null,claimed:[],rentTotal:0,saleTotal:0,renovated:0,transactions:0}}
export const purchaseCost=p=>Math.ceil(p.asking*1.01);
export const saleNet=price=>Math.floor(price*.95);
export const sellAmount=p=>saleNet(p.appraisal);
export function saleWindow(p,price){const r=price/p.appraisal;return r<=.9?[5,15]:r<=1.05?[30,90]:r<=1.2?[120,360]:r<=1.5?[720,1440]:[2880,4320]}
export function validSalePrice(p,price){return Number.isSafeInteger(price)&&price>=Math.ceil(p.appraisal*.5)&&price<=Math.floor(p.appraisal*2)}
export const MAX_GRADE=3;
export const gradeFor=p=>Number.isSafeInteger(p?.grade)?Math.max(0,Math.min(MAX_GRADE,p.grade)):0;
export const rentPerPeriod=p=>Math.max(1000,round(p.appraisal*(p.condition===0?.00022:p.condition===1?.0003:.0004)*(1+gradeFor(p)*.1)));
export function upgradeQuote(p){
 const grade=gradeFor(p);
 if(grade>=MAX_GRADE)return null;
 const cost=round(p.appraisal*(.18+grade*.06))+Math.max(0,p.renovationCost||0);
 return {cost,value:p.appraisal+round(cost*1.35),minutes:60*(grade+1),grade:grade+1};
}
export function visibleListings(state,market,at){
 if(!market||market.cycle!==marketCycle(at))return [];
 const claimed=state.claimedCycle===market.cycle?state.claimed:[];
 return market.listings.filter(p=>p.npcAt>at&&!claimed.includes(p.id));
}
export function buyProperty(s,id,at){
 const market=propertyMarket(at),p=visibleListings(s,market,at).find(p=>p.id===id);
 if(!p||s.owned.length>=MAX_PROPERTIES||s.cash<purchaseCost(p))return false;
 if(s.claimedCycle!==market.cycle){s.claimedCycle=market.cycle;s.claimed=[]}
 s.claimed.push(id);const price=purchaseCost(p);
 s.cash-=price;
 s.owned.push({...p,paid:price,renovationEnd:null,rentSince:null,sale:null});
 s.transactions++;
 return true;
}
export function settleEstate(s,at){
 if(!s)return false;
 let changed=false;const sold=[];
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
   s.cash+=proceeds;s.saleTotal+=proceeds;s.transactions++;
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
 if(!p||p.renovationEnd!==null||p.rentSince!==null||p.sale||p.renovationCost<=0||s.cash<p.renovationCost)return false;
 s.cash-=p.renovationCost;p.renovationEnd=at+p.renovationMinutes*MINUTE;p.work={type:'repair',value:p.improvedValue,grade:gradeFor(p),minutes:p.renovationMinutes};return true;
}
export function upgradeProperty(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p||p.renovationEnd!==null||p.rentSince!==null||p.sale)return false;
 const q=upgradeQuote(p);if(!q||s.cash<q.cost)return false;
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
 const [min,max]=saleWindow(p,price);
 let hash=0;for(const c of String(p.id))hash=(Math.imul(hash,31)+c.charCodeAt(0))>>>0;
 const delay=min+hash%(max-min+1);
 p.sale={id:saleId??'local-'+p.id,price,listedAt:at,closeAt:at+delay*MINUTE};
 return true;
}
export function cancelSale(s,id,at){
 settleEstate(s,at);const p=s.owned.find(x=>x.id===id);
 if(!p?.sale)return false;
 p.sale=null;return true;
}
export function purchasePlayerListing(s,listing,at){
 if(!listing||listing.npcAt<=at||s.owned.length>=MAX_PROPERTIES||s.cash<purchaseCost(listing))return false;
 const id='asset-'+listing.id;
 if(s.owned.some(p=>p.id===id))return false;
 const paid=purchaseCost(listing);
 s.cash-=paid;s.transactions++;
 const {source,asking,npcAt,...p}=listing;
 s.owned.push({...p,id,paid,renovationEnd:null,rentSince:null,sale:null});return true;
}
