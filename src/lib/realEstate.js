import {createFunds,canPay,debit,credit} from './funds.js'
const HOUR=3600000, DAY=24*HOUR
export const MARKET_INTERVAL=30*60000, MARKET_WINDOW=6, RENT_PERIOD=30*DAY
const REGIONS=[['수원 팔달구',1],['수원 영통구',1.25],['화성시',.93],['평택시',.83],['용인시',1.15],['서울시',1.9],['인천시',.95],['부산시',1.15]]
const TYPES=[
 ['빌라',55000000,155000000,18],['아파트',130000000,450000000,19],
 ['단독주택',100000000,380000000,12],['상가',70000000,400000000,17],
 ['원룸 건물',180000000,650000000,13],['다세대 주택',220000000,900000000,13],
 ['상가 건물',450000000,1800000000,6],['빌딩',2000000000,10000000000,2]
]
const round=n=>Math.max(10000,Math.round(n/10000)*10000)
function hash(str){let h=2166136261;for(const c of String(str)){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0}
function random(seed){let a=hash(seed);return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296}}
const int=(r,min,max)=>min+Math.floor(r()*(max-min+1))
export const conditionLabel=d=>d>=90?'매우 양호':d>=70?'양호':d>=50?'보통':d>=30?'노후':'수리 필요'
export function createEstate(seed,now,initial) {
 return {schema:1,seed:String(seed),createdAt:now,funds:createFunds(initial),owned:[],purchased:[],negotiations:{},soldCount:0,contractor:{level:1,completed:0}}
}
function listing(seed,slot){
 const r=random(seed+':'+slot)
 const [region,multiplier]=REGIONS[int(r,0,REGIONS.length-1)]
 let roll=int(r,1,100),[type,min,max]=TYPES.find(t=>(roll-=t[3])<=0)
 const durability=int(r,25,98),interior=int(r,25,98)
 const value=round((min+(max-min)*r())*multiplier*(.6+.2*durability/100+.2*interior/100))
 const price=round(value*(.82+r()*.31))
 const whole=['원룸 건물','다세대 주택','상가 건물','빌딩'].includes(type)
 const floors=whole?int(r,type==='빌딩'?8:2,type==='빌딩'?22:6):1
 const units=whole?floors*int(r,2,type==='빌딩'?5:4):1
 return {id:'m'+slot,region,type,durability,interior,value,price,floors,units,listedAt:slot*MARKET_INTERVAL,expiresAt:(slot+MARKET_WINDOW)*MARKET_INTERVAL}
}
export function market(state,now){
 const current=Math.floor(now/MARKET_INTERVAL)
 return Array.from({length:MARKET_WINDOW},(_,i)=>listing(state.seed,current-i)).filter(x=>!state.purchased.includes(x.id))
}
export const repairQuote=(p,c={level:1},kind='repair')=>{
 const level=c?.level??1
 const points=Math.min(100-(kind==='interior'?p.interior:p.durability),20+level*5)
 return {points,cost:round(p.value*points*.0018*(1-(level-1)*.07)),duration:Math.max(2,Math.ceil(points/(3+(level-1)*.5)))*HOUR}
}
export function upgradeQuote(c){return {jobs:c.level*2,cost:5000000*c.level,max:c.level>=5}}
export const rentQuote=p=>round(p.value*(.0035+p.durability*.000025)/(p.units||1))
export const depositQuote=p=>round(p.value*.04/(p.units||1))
export const depositHeld=p=>(p.leases??[]).reduce((n,l)=>n+BigInt(l.deposit),0n)
const rentTerms=(p,terms)=>{
 const deposit=Number(terms?.deposit??depositQuote(p))
 const monthly=Number(terms?.monthly??rentQuote(p))
 if(!Number.isSafeInteger(deposit)||deposit<0||deposit>p.value||!Number.isSafeInteger(monthly)||monthly<0||monthly>p.value)throw Error('보증금·월세 금액을 확인하세요.')
 return {deposit,monthly}
}
function settleRent(s,p,now){
 let changed=false
 while(p.nextRentalCheck<=now){
  const at=p.nextRentalCheck
  const active=[]
  for(const l of p.leases){
   const due=Math.min(at,l.endAt)
   if(l.nextRentAt<=due){
    const count=Math.floor((due-l.nextRentAt)/RENT_PERIOD)+1
    credit(s.funds,BigInt(l.monthly)*BigInt(count))
    l.nextRentAt+=count*RENT_PERIOD
   }
   if(l.endAt>at)active.push(l)
  }
  p.leases=active
  if(p.status==='rent'&&active.length<(p.units||1)){
   const r=random(s.seed+':tenant:'+p.id+':'+at)
   const ratio=(p.terms.monthly+p.terms.deposit/240)/(rentQuote(p)+depositQuote(p)/240)
   const chance=Math.max(.04,Math.min(.95,.7+(p.durability-60)*.004+(p.interior-60)*.005-(ratio-1)*.65))
   if(r()<chance){
    const count=Math.min(p.units-active.length,Math.max(1,Math.ceil(p.units/8)))
    for(let i=0;i<count;i++)p.leases.push({...p.terms,nextRentAt:at+RENT_PERIOD,endAt:at+int(r,3,12)*RENT_PERIOD})
   }
  }
  p.nextRentalCheck+=DAY
  changed=true
  if(p.status==='rentStop'&&!p.leases.length){p.status='held';delete p.nextRentalCheck;delete p.terms;break}
 }
 return changed
}
export function settleEstate(s,now){
 let changed=false
 const activeIds=new Set(market({...s,purchased:[]},now).map(x=>x.id))
 for(const id of Object.keys(s.negotiations))if(!activeIds.has(id)){delete s.negotiations[id];changed=true}
 const bought=s.purchased.filter(id=>activeIds.has(id))
 if(bought.length!==s.purchased.length){s.purchased=bought;changed=true}
 for(const p of s.owned){
  if(p.status==='repair'&&p.endsAt<=now){
   const points=p.repairPoints
   const field=p.repairKind==='interior'?'interior':'durability'
   p[field]=Math.min(100,p[field]+points)
   p.value=round(p.value*(1+points*(field==='interior'?.005:.004)))
   s.contractor.completed++
   p.status='held';delete p.endsAt;delete p.repairPoints;delete p.repairKind;changed=true
  }
  if(['rent','rentStop'].includes(p.status)&&settleRent(s,p,now))changed=true
  if(p.status==='sale'&&p.endsAt<=now){
   while(p.endsAt<=now&&p.status==='sale'){
    const at=p.endsAt
    if(p.buyerOffer){delete p.buyerOffer}
    const r=random(s.seed+':buyer:'+p.id+':'+at)
    const ratio=p.ask/p.value
    // A high asking price reduces demand; it never hard-locks a sale.
    const chance=Math.max(.003,Math.min(.97,.76*Math.exp(-4*Math.max(0,ratio-1))+.22*Math.max(0,1-ratio)))
    if(r()<chance){finishSale(s,p,p.ask);break}
    if(r()<.63&&ratio<2.5){
     const bid=Math.min(p.ask-10000,round(p.value*(.86+r()*.22)))
     if(bid>0)p.buyerOffer={price:bid,expiresAt:at+DAY}
    }
    p.endsAt=at+DAY
    changed=true
   }
   changed=true
  }
 }
 if(changed)s.owned=s.owned.filter(p=>p.status!=='sold')
 return changed
}
function finishSale(s,p,amount){
 credit(s.funds,amount);p.status='sold';s.soldCount++
}
function priceInput(input){
 const amount=Number(input)
 if(!Number.isSafeInteger(amount)||amount<10000||amount>1000000000000000)throw Error('거래 가격을 확인하세요.')
 return amount
}
function purchase(s,m,price,now){
 debit(s.funds,price);s.purchased.push(m.id);delete s.negotiations[m.id]
 s.owned.push({...m,price,id:'p'+m.id,acquiredAt:now,status:'held'})
}
export function estateAction(s,now,action,id,terms){
 const advanced=settleEstate(s,now)
 if(!action)return advanced
 if(action==='upgrade'){
  const c=s.contractor,q=upgradeQuote(c)
  if(q.max||c.completed<q.jobs)throw Error('협력업체 작업 경험이 부족합니다.')
  debit(s.funds,q.cost);c.completed-=q.jobs;c.level++;return true
 }
 if(['buy','offer','acceptCounter','rejectCounter'].includes(action)){
  const m=market(s,now).find(p=>p.id===id)
  if(!m)throw Error('이미 다른 사람이 매입했거나 판매가 종료된 매물입니다.')
  const counter=s.negotiations[id]
  if(action==='buy'){purchase(s,m,m.price,now);return true}
  if(action==='rejectCounter'){s.purchased.push(id);delete s.negotiations[id];return true}
  if(action==='acceptCounter'){
   if(!counter)throw Error('유효한 역제안이 없습니다.')
   purchase(s,m,counter.price,now);return true
  }
  if(counter)throw Error('기존 역제안에 먼저 응답하세요.')
  const proposed=priceInput(terms?.price)
  if(!canPay(s.funds,proposed))throw Error('보유 자금이 부족합니다.')
  const r=random(s.seed+':seller:'+m.id)
  const minimum=round(m.price*(.83+r()*.15))
  if(proposed>=minimum){purchase(s,m,Math.min(proposed,m.price),now);return true}
  if(proposed<m.price*.55){s.purchased.push(id);return true}
  s.negotiations[id]={price:minimum};return true
 }
 const p=s.owned.find(x=>x.id===id)
 if(!p)throw Error('보유 매물을 찾을 수 없습니다.')
 if(action==='stopRent'&&p.status==='rent'){
  p.status=p.leases.length?'rentStop':'held'
  if(p.status==='held'){delete p.nextRentalCheck;delete p.terms}
  return true
 }
 if(action==='adjustRent'&&p.status==='rent'){p.terms=rentTerms(p,terms);return true}
  if(action==='cancelSale'&&p.status==='sale'){
  p.status='held';delete p.ask;delete p.endsAt;delete p.buyerOffer;return true
 }
 if(action==='acceptBuyer'&&p.status==='sale'&&p.buyerOffer){
  finishSale(s,p,p.buyerOffer.price);s.owned=s.owned.filter(x=>x.id!==p.id);return true
 }
 if(action==='rejectBuyer'&&p.status==='sale'&&p.buyerOffer){delete p.buyerOffer;return true}
 if(action==='counterBuyer'&&p.status==='sale'&&p.buyerOffer){
  const amount=priceInput(terms?.price)
  const r=random(s.seed+':counter:'+p.id+':'+p.buyerOffer.expiresAt)
  const limit=p.buyerOffer.price*(1.02+r()*.12)
  if(amount<=limit){finishSale(s,p,amount);s.owned=s.owned.filter(x=>x.id!==p.id);return true}
  delete p.buyerOffer;return true
 }
 if(p.status!=='held')throw Error('현재 작업이 끝난 후 선택할 수 있습니다.')
 if(action==='repair'||action==='interior'){
  const q=repairQuote(p,s.contractor,action)
  if(q.points===0)throw Error('이미 최상의 상태입니다.')
  debit(s.funds,q.cost);p.status='repair';p.repairPoints=q.points;p.repairKind=action;p.endsAt=now+q.duration
 }else if(action==='rent'){
  p.status='rent';p.terms=rentTerms(p,terms);p.leases=[];p.nextRentalCheck=now+DAY
 }else if(action==='sell'){
  const r=random(s.seed+':sale:'+p.id+':'+Math.floor(now/HOUR))
  p.status='sale';p.ask=priceInput(terms?.price??p.value);p.endsAt=now+int(r,12,48)*HOUR
 }else throw Error('잘못된 작업입니다.')
 return true
}
export function nextEstateEvent(s,now){
 let at=(Math.floor(now/MARKET_INTERVAL)+1)*MARKET_INTERVAL
 for(const p of s.owned)if(['rent','rentStop'].includes(p.status))at=Math.min(at,p.nextRentalCheck);else if(p.endsAt)at=Math.min(at,p.endsAt)
 return at
}
export {canPay}
