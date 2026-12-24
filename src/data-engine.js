// All persistent engine state uses this shared IndexedDB store.
export const DATA_VERSION=1
const DB='playboard-data', STORE='records'
let opening
export let pendingWrites=0
function open(){
 if(!opening)opening=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,DATA_VERSION)
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)}
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=null};resolve(db)}
  req.onerror=()=>reject(req.error)
 }).catch(e=>{opening=null;throw e})
 return opening
}
export function recordKey(scope,engine,key){
 if(!['system','personal','play'].includes(scope)||![engine,key].every(x=>typeof x==='string'&&x.length>0&&!x.includes(':')))throw Error('Invalid data key')
 return scope+':'+engine+':'+key
}
async function transaction(mode,work){
 if(mode==='readwrite')pendingWrites++
 try{
 const db=await open()
 return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE)
  let result, failure
  const guard=fn=>()=>{try{fn()}catch(e){failure=e;tx.abort()}}
  tx.oncomplete=()=>resolve(result)
  tx.onabort=()=>reject(failure||tx.error||Error('Transaction aborted'))
  try{work(store,v=>{result=v},guard)}catch(e){tx.abort();reject(e)}
 })
 }finally{if(mode==='readwrite')pendingWrites--}
}
export function read(scope,engine,key){
 const id=recordKey(scope,engine,key)
 return transaction('readonly',(s,done)=>{const q=s.get(id);q.onsuccess=()=>done(q.result)})
}
export function write(scope,engine,key,value){
 const id=recordKey(scope,engine,key)
 return transaction('readwrite',s=>s.put(value,id))
}
export function remove(scope,engine,key){
 const id=recordKey(scope,engine,key)
 return transaction('readwrite',s=>s.delete(id))
}
export function resetPlay(){
 return transaction('readwrite',s=>s.delete(IDBKeyRange.bound('play:','play; ',false,true)))
}
const legacyKey='playboard-schedule-v1'
const endTime=r=>Date.parse(r.endDate+'T'+r.end+':00+09:00')
let expirationTimer
let channel
function announce(payload){
 const {expired,deaths}=payload instanceof Set?{expired:payload,deaths:new Map()}:payload
 const event=new CustomEvent('schedule-expired',{detail:expired})
 event.deaths=deaths
 window.dispatchEvent(event)
}
function connect(){
 if(channel||!('BroadcastChannel' in window))return
 try{
  channel=new BroadcastChannel('playboard-expirations')
  channel.onmessage=event=>announce(event.data)
 }catch{}
}
async function schedules(next){
 connect()
 const result=await transaction('readwrite',(store,done,guard)=>{
  const key=recordKey('personal','schedule','rows')
  const request=store.get(key)
  request.onsuccess=guard(()=>{
   let legacy=[]
   if(request.result===undefined){
    try{legacy=JSON.parse(localStorage.getItem(legacyKey)||'[]')}catch{legacy=[]}
   }
   const current=request.result??legacy
   if(!Array.isArray(current))throw Error('Invalid schedules')
   const now=Date.now()
   const submitted=next??current
   const rows=submitted.filter(r=>Number.isFinite(endTime(r))&&endTime(r)>now)
   const expired=new Set([...current,...(next??[])].filter(r=>endTime(r)<=now).map(r=>r.id))
   for(const row of rows)expired.delete(row.id)
   if(next||expired.size||request.result===undefined&&rows.length){
    if(rows.length)store.put(rows,key)
    else store.delete(key)
   }
   const deaths=new Map()
   done({rows,expired,deaths})
   if(!expired.size)return
   // Only a persisted event on a naturally expired schedule can remove an NPC.
   const ended=new Set(current.filter(r=>expired.has(r.id)&&endTime(r)<=now).map(r=>r.id))
   const query=store.getAll(IDBKeyRange.bound('play:project:','play:project;',false,true))
   query.onsuccess=guard(()=>{
    const projects=query.result
    for(const project of projects){
     for(const link of project.links??[]){
      if(link.action==='schedule.read'&&ended.has(link.id)&&link.deathNpcId){
       deaths.set(project.id+':'+link.id,link.deathNpcId)
      }
     }
    }
    const dead=new Set(deaths.values())
    for(const id of dead)store.delete(recordKey('play','npc',id))
    for(const project of projects){
     if(Array.isArray(project.links)&&pruneLinks(project,expired,dead))store.put(project,recordKey('play','project',project.id))
    }
   })
  })
 })
 // Remove the old copy only after the migration transaction commits.
 try{localStorage.removeItem(legacyKey)}catch{}
 clearTimeout(expirationTimer)
 let nearest=Infinity
 for(const row of result.rows){
  const end=endTime(row)
  if(Number.isFinite(end))nearest=Math.min(nearest,end)
 }
 if(nearest!==Infinity)expirationTimer=setTimeout(checkExpiration,Math.min(2147483647,Math.max(0,nearest-Date.now())))
 if(result.expired.size){
  const payload={expired:result.expired,deaths:result.deaths}
  announce(payload)
  channel?.postMessage(payload)
 }
 return result.rows
}
export function checkExpiration(){
 schedules().catch(()=>{clearTimeout(expirationTimer);expirationTimer=setTimeout(checkExpiration,30000)})
}
export function loadSchedules(){return schedules()}
export async function saveSchedules(rows){return schedules(JSON.parse(JSON.stringify(rows)))}
export function inspectData(){
 return transaction('readonly',(s,done)=>{const q=s.getAllKeys();q.onsuccess=()=>done(q.result)})
}

export function listRecords(scope,engine){
 const prefix=recordKey(scope,engine,'_').slice(0,-1)
 return transaction('readonly',(s,done)=>{const q=s.getAll(IDBKeyRange.bound(prefix,prefix.slice(0,-1)+';',false,true));q.onsuccess=()=>done(q.result)})
}

export function pruneLinks(project,expired,dead){
 const links=project.links.filter(l=>!(l.action==='schedule.read'&&expired.has(l.id))&&
   !(l.action==='npc.read'&&dead.has(l.id)))
 let changed=links.length!==project.links.length
 for(const link of links){
  if(dead.has(link.deathNpcId)){
   delete link.deathNpcId
   changed=true
  }
 }
 if(changed)project.links=links
 return changed
}

// A pending edit must never recreate a deleted NPC or reattach its ID.
export function replaceNPC(npc){
 const key=recordKey('play','npc',npc.id)
 return transaction('readwrite',(store,done)=>{
  const q=store.get(key)
  q.onsuccess=()=>{
   if(!q.result){done(false);return}
   store.put(npc,key)
   done(true)
  }
 })
}
export function saveProject(project){
 return transaction('readwrite',(store,done)=>{
  const q=store.get(recordKey('personal','schedule','rows'))
  q.onsuccess=()=>{
   const active=new Set((q.result??[]).filter(r=>endTime(r)>Date.now()).map(r=>r.id))
   const npc=store.getAllKeys(IDBKeyRange.bound('play:npc:','play:npc;',false,true))
   npc.onsuccess=()=>{
    const keys=new Set(npc.result)
    const exists=id=>keys.has(recordKey('play','npc',id))
    project.links=project.links.filter(l=>l.action!=='npc.read'||exists(l.id))
    for(const l of project.links){
     if(l.action==='schedule.read'&&(!active.has(l.id)||l.deathNpcId&&!exists(l.deathNpcId))){
      done(false)
      return
     }
    }
    store.put(project,recordKey('play','project',project.id))
    done(true)
   }
  }
 })
}

// [name,minCost,maxCost,minProfitOrPercent,maxProfitOrPercent,minMinutes,maxMinutes,rarity]
const incomeCatalog={1:[
["길에서 현금 발견",0,0,1000,50000,1,5,0],
["분실물 반환",0,0,10000,100000,5,15,0],
["온라인 설문 참여",0,0,5000,30000,5,20,0],
["온라인 자료 정리",0,0,20000,100000,10,30,0],
["물품 운반",0,0,30000,150000,15,30,0],
["단기 업무 대행",0,0,50000,300000,30,60,0],
["무료 물품 확보 및 판매",0,0,30000,500000,20,60,1],
["가치 있는 정보 제공",0,0,100000,3000000,30,90,2],
["희귀 물품 발견",0,0,500000,10000000,10,120,3],
["특별한 수익 기회",0,0,1000000,100000000,30,180,4],
["생활용품 재판매",10000,100000,10,50,5,20,0],
["할인 상품 재판매",10000,300000,20,80,10,30,0],
["중고 의류 거래",30000,500000,20,100,10,40,0],
["중고 전자기기 거래",50000,3000000,10,80,15,60,1],
["한정판 상품 거래",100000,5000000,30,200,20,90,1],
["재고 상품 매입",300000,10000000,20,100,30,120,1],
["수집품 매입 및 판매",500000,30000000,30,300,30,120,2],
["단기 유통 계약",1000000,50000000,10,50,60,180,2],
["희귀 물품 매입",1000000,100000000,50,500,30,180,3],
["특별 거래 기회",1000000,500000000,100,1000,60,240,4]
],2:[
["시장 조사 대행",0,0,30000,200000,10,30,0],
["거래처 소개",0,0,50000,500000,10,40,0],
["상품 홍보 대행",0,0,100000,1000000,20,60,0],
["판매 중개",0,0,100000,1500000,20,60,0],
["기업 자료 분석",0,0,200000,2000000,30,90,1],
["계약 성사 지원",0,0,300000,5000000,30,120,1],
["전문 정보 제공",0,0,500000,10000000,30,120,2],
["고가 물품 거래 중개",0,0,1000000,30000000,60,180,2],
["공개 사업 정보 발굴",0,0,5000000,100000000,60,180,3],
["특별 사업 기회 발견",0,0,10000000,500000000,60,240,4],
["도매 상품 거래",100000,5000000,10,60,10,40,0],
["폐업 재고 매입",300000,10000000,30,150,20,60,0],
["해외 상품 유통",500000,30000000,20,100,30,90,1],
["소규모 공동구매",1000000,50000000,10,80,30,120,1],
["고급 전자제품 유통",1000000,100000000,20,100,30,120,1],
["경매 물품 거래",3000000,200000000,30,200,30,180,2],
["명품 거래",5000000,300000000,20,200,60,180,2],
["사업 물량 선점",10000000,500000000,30,150,60,240,3],
["희귀 예술품 거래",10000000,1000000000,50,500,60,240,3],
["특별 사업 계약",50000000,3000000000,100,1000,120,360,4]
]}
const incomeWeights=[60,25,10,4,1]
const randomInt=(min,max)=>min+Math.floor(Math.random()*(max-min+1))
function discoverIncome(level,balance){
 const eligible=Object.entries(incomeCatalog).filter(([unlock])=>Number(unlock)<=level).flatMap(([unlock,rows])=>rows.map(row=>({unlock:Number(unlock),row}))).filter(({row})=>BigInt(row[1])<=balance)
 const tiers=incomeWeights.map((weight,i)=>({weight,items:eligible.filter(({row})=>row[7]===i)})).filter(t=>t.items.length)
 let roll=randomInt(1,tiers.reduce((sum,t)=>sum+t.weight,0));const tier=tiers.find(t=>(roll-=t.weight)<=0)
 const {unlock,row}=tier.items[randomInt(0,tier.items.length-1)]
 const [name,minCost,maxCost,minProfit,maxProfit,minMinutes,maxMinutes,rarity]=row
 const cap=balance<BigInt(maxCost)?Number(balance):maxCost
 const cost=BigInt(randomInt(minCost,cap))
 const profit=cost===0n?BigInt(randomInt(minProfit,maxProfit)):cost*BigInt(randomInt(minProfit,maxProfit))/100n
 return {name,cost:cost.toString(),profit:profit.toString(),minutes:incomeMinutes(profit),unlock,rarity}
}

function incomeMinutes(profit){
 const bands=[[10000n,1,5],[100000n,5,15],[1000000n,15,60],[10000000n,60,180],[100000000n,180,360],[1000000000n,360,720],[10000000000n,720,1440],[100000000000n,1440,4320],[1000000000000n,4320,10080]]
 const band=bands.find(([limit])=>profit<limit)
 return band?randomInt(band[1],band[2]):randomInt(10080,20160)
}
function paymentPlan(m,start){
 const count=m.minutes>=180?randomInt(3,5):m.minutes>=60?2:1
 const total=BigInt(m.profit),base=total/BigInt(count)
 return Array.from({length:count},(_,i)=>({at:start+Math.round(m.minutes*60000*(i+1)/count),amount:(i===count-1?total-base*BigInt(count-1):base).toString(),paid:false}))
}
const ordinaryCatalog=[["폐품 수집",0,0,1000,3000,10,60,1],["무료 물품 판매",0,0,3000,15000,10,180,1],["온라인 설문",0,0,1000,3000,5,30,0],["자료 입력",0,0,1000,4000,10,120,1],["물품 운반",0,0,3000,10000,10,120,1],["청소 업무",0,0,3000,10000,10,120,1],["상품 포장",0,0,1000,3000,10,60,1],["전단지 배포",0,0,1000,3000,10,60,1],["음료 판매",1000,500,700,1500,10,180,1],["간식 판매",3000,1500,1800,3000,10,240,1],["과일 판매",3000,2000,2400,4000,10,240,1],["문구류 판매",5000,2500,3000,5000,10,360,1],["생활용품 판매",5000,2500,3000,5000,10,360,1],["중고 도서 판매",5000,2500,3000,6000,10,720,1],["중고 의류 판매",10000,5000,6000,12000,10,720,1],["중고 가구 거래",30000,15000,18000,35000,30,720,1],["중고 전자기기 거래",30000,15000,18000,40000,10,720,1],["수공예품 제작",5000,2500,3500,7000,30,360,1],["음식 판매",5000,2500,3500,6000,30,360,1],["재고 상품 판매",100000,50000,60000,120000,60,1440,1]]
const routeData=[
["무료 고서 발견","헌책방",0,0,30000,300000,10,40],
["무료 수집품 발견","나눔 장터",0,0,100000,1000000,20,60],
["조선 백자","골동품점",35000,150000,12500000,85000000,60,180],
["희귀 동전","수집품 장터",10000,80000,500000,5000000,20,90],
["회화 작품","폐업 화랑",100000,1000000,5000000,80000000,60,240],
["한정판 시계","중고 상점",500000,5000000,8000000,50000000,30,180],
["기업 기술자산","자산 매각센터",1200000000,1200000000,3800000000,3800000000,60,180]
]
const routeVariants=[
["정보","기업 거래 정보",["온라인 자료실","사업 정보센터"],0,0,50000,3500000,10,60,["발견","중개"]],
["골동품","오래된 도자기",["중고 장터","골동품점"],10000,500000,1000000,300000000,30,720,["발견","매입","경매"]],
["미술품","미확인 회화",["폐업 화랑","경매장"],100000,5000000,6000000,150000000,60,720,["발견","매입","경매"]],
["유통","전자기기 재고",["물류 창고","도매센터"],100000,30000000,31000000,90000000,60,1440,["매입","계약"]],
["부동산","저평가 토지",["부동산 중개소","경매장"],10000000,500000000,510000000,900000000,720,4320,["매입","경매"]],
["기술","기술 사업권",["기업 매각센터","기술 거래소"],100000000,1200000000,1300000000,3800000000,180,5760,["계약","인수"]],
["기업","기업 지분",["기업 매각센터","투자 상담소"],500000000,3000000000,3100000000,8000000000,1440,10080,["투자","인수"]]
]
function specialOffer(level,balance,catalog=routeData){
 const custom=catalog.map(r=>[r[0],r[0],[r[1]],...r.slice(2),["발견","매입"]])
 const eligible=[...custom,...routeVariants].filter(r=>BigInt(r[3])<=balance)
 if(!eligible.length)return null
 const [category,item,places,lo,hi,slo,shi,tlo,thi,types]=eligible[randomInt(0,eligible.length-1)]
 const cost=randomInt(lo,Number(balance<BigInt(hi)?balance:BigInt(hi))),sale=randomInt(slo,shi),minutes=randomInt(tlo,thi)
 const place=places[randomInt(0,places.length-1)],type=types[randomInt(0,types.length-1)]
 const count=minutes>=180&&Math.random()<0.5?randomInt(2,4):1
 return {name:item+' '+type,item,place,category,type,story:place+'에서 '+item+'의 '+type+' 기회를 발견했습니다.',cost:String(cost),sale:String(sale),profit:String(BigInt(sale)-BigInt(cost)),minutes,installments:count,unlock:1,rarity:3,kind:'special',route:true}
}
function routePayments(m){
 const count=m.installments??1,total=BigInt(m.profit),base=total/BigInt(count)
 return Array.from({length:count},(_,i)=>({at:m.start+Math.round((m.end-m.start)*(i+1)/count),amount:String(i===count-1?total-base*BigInt(count-1):base),paid:false}))
}
function ordinaryOffer(row,id,balance){
 const [name,min,unit,maxLow,maxHigh,lo,hi,canOut]=row
 const cap=unit?Number(balance/BigInt(unit)>1000n?1000n:balance/BigInt(unit)):30
 const qty=randomInt(unit?Math.ceil(min/unit):1,Math.max(unit?Math.ceil(min/unit):1,cap))
 const cost=BigInt(unit*qty),minutes=randomInt(lo,hi),events=[]
 let left=qty
 while(left){const q=randomInt(1,Math.min(left,Math.max(1,Math.ceil(qty/5))));left-=q;events.push({qty:q,offset:randomInt(1,minutes*60)*1000,amount:String(BigInt(q*randomInt(maxLow,maxHigh))),paid:false})}
 events.sort((a,b)=>a.offset-b.offset)
 const gross=events.reduce((n,p)=>n+BigInt(p.amount),0n)
 return {id,name,kind:'ordinary',qty,cost:String(cost),profit:String(gross-cost),fee:String(canOut?((gross-cost)/4n):0n),canOut:!!canOut,minutes:Math.ceil(events.at(-1).offset/60000),events,unlock:1}
}
export function mutateIncome(action,id){
 return transaction('readwrite',(store,done,guard)=>{
 const key=recordKey('play','income','state'),q=store.get(key)
 q.onsuccess=guard(()=>{
 const s=q.result?.routeResetVersion===1?q.result:{balance:'0',level:1,exp:0,routeResetVersion:1},now=Date.now()
 delete s.history
 s.level??=1;s.exp??=0;s.seq??=0
 s.missions??=[...(s.active?[{...s.active,id:++s.seq,payments:[{at:s.active.end,amount:s.active.profit,paid:false}]}]:[]),...(s.offer?[{...s.offer,id:++s.seq}]:[])]
 delete s.active;delete s.offer
 for(const m of s.missions){
 if(!m.start)continue
 for(const p of m.payments){if(!p.paid&&p.at<=now&&(m.kind!=='ordinary'||m.auto||(action==='work'&&m.id===id&&!m.payments.some(x=>x.claimedNow)))){s.balance=String(BigInt(s.balance)+BigInt(p.amount));p.paid=true;p.claimedNow=true}}
 for(const p of m.payments)delete p.claimedNow
 if(m.end<=now&&m.payments.every(p=>p.paid)){if(m.kind!=='ordinary'){s.balance=String(BigInt(s.balance)+BigInt(m.cost));s.exp+=m.minutes;while(s.exp>=s.level*100){s.exp-=s.level*100;s.level++}}m.finished=true}
 }
 s.missions=s.missions.filter(m=>!m.finished)
 const reserved=()=>s.missions.filter(m=>!m.start).reduce((n,m)=>n+BigInt(m.cost),0n)
 const available=()=>BigInt(s.balance)>reserved()?BigInt(s.balance)-reserved():0n
 if(action==='catalog'){if(!Array.isArray(id)||!id.length||id.length>1000||id.some(r=>!Array.isArray(r)||r.length!==8||r.slice(0,2).some(x=>typeof x!=='string'||!x.trim())||r.slice(2).some(x=>!Number.isSafeInteger(x)||x<0)||r[2]>r[3]||r[4]>r[5]||r[4]<r[3]||r[6]<1||r[6]>r[7]||r[7]>525600))throw Error('거래 데이터 형식 오류');s.catalog=id}
 s.catalog??=routeData
 s.nextDiscoverAt??=0
 const routeLimit=s.level+2
 if(action==='discover'&&now>=s.nextDiscoverAt&&s.missions.filter(m=>m.kind!=='ordinary').length<routeLimit){const offer=specialOffer(s.level,available(),s.catalog);if(offer){s.missions.push({...offer,id:++s.seq});s.nextDiscoverAt=now+randomInt(10,Math.max(10,Math.floor(300/Math.sqrt(s.level))))*1000}}

 for(const m of s.missions)if(m.kind==='ordinary'&&!m.auto){m.auto=true;m.fee='0'}
 s.board??=[]
 for(const m of s.board)m.expires??=now+randomInt(5,30)*60000
 s.board=s.board.filter(m=>m.expires>now).sort((a,b)=>b.expires-a.expires).slice(0,3)
 delete s.boardBand
 // Keep displayed offers stable even when available capital changes.
 const pool=ordinaryCatalog.filter(r=>BigInt(r[1])<=available()&&!s.board.some(m=>m.name===r[0]))
 while(false&&s.board.length<3&&pool.length){const funded=pool.filter(r=>r[1]>0);const chosen=funded.length&&Math.random()<0.8?funded[randomInt(0,funded.length-1)]:pool[randomInt(0,pool.length-1)];const r=pool.splice(pool.indexOf(chosen),1)[0];s.board.push({...ordinaryOffer(r,++s.seq,available()),expires:now+randomInt(5,30)*60000})}
 if(action==='ordinary'&&s.missions.filter(m=>m.kind==='ordinary').length<s.level+2){
 const m=s.board.find(m=>m.id===id&&m.expires>now),auto=true
 if(m&&available()>=BigInt(m.cost)){
 s.balance=String(BigInt(s.balance)-BigInt(m.cost));m.fee='0';m.auto=auto;m.start=now;m.payments=m.events.map(p=>({...p,at:now+p.offset}));m.end=m.payments.at(-1).at;s.missions.push(m);s.board=s.board.filter(x=>x.id!==id)
 }}
 if(action==='start'){
 const m=s.missions.find(m=>m.id===id&&!m.start)
 if(m&&BigInt(s.balance)>=BigInt(m.cost)){s.balance=String(BigInt(s.balance)-BigInt(m.cost));m.start=now;m.end=now+m.minutes*60000;m.payments=m.route?routePayments(m):paymentPlan(m,now)}
 }
 store.put(s,key);done(s)
 })
 })
}

// Read/modify/write in one IndexedDB transaction; prevents duplicate purchases
// or repeated settlements when multiple views or tabs access one game.
export function mutateRecord(scope,engine,key,mutator){
 const id=recordKey(scope,engine,key)
 return transaction('readwrite',(store,done,guard)=>{
  const q=store.get(id)
  q.onsuccess=guard(()=>{
   const result=mutator(q.result)
   if(result.changed)store.put(result.value,id)
   done(result.value)
  })
 })
}

// Remove retired gameplay records without touching personal or system data.
export function purgeRetiredContent(){
 return transaction('readwrite',store=>{
  for(const engine of ['realEstate','project']){
   const prefix='play:'+engine+':'
   store.delete(IDBKeyRange.bound(prefix,prefix.slice(0,-1)+';',false,true))
  }
 })
}
