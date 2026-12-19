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
export function mutateIncome(action,id){
 return transaction('readwrite',(store,done,guard)=>{
 const key=recordKey('play','income','state'),q=store.get(key)
 q.onsuccess=guard(()=>{
 const s=q.result??{balance:'0',level:1,exp:0},now=Date.now()
 delete s.history
 s.level??=1;s.exp??=0;s.seq??=0
 s.missions??=[...(s.active?[{...s.active,id:++s.seq,payments:[{at:s.active.end,amount:s.active.profit,paid:false}]}]:[]),...(s.offer?[{...s.offer,id:++s.seq}]:[])]
 delete s.active;delete s.offer
 for(const m of s.missions){
 if(!m.start)continue
 for(const p of m.payments){if(!p.paid&&p.at<=now){s.balance=(BigInt(s.balance)+BigInt(p.amount)).toString();p.paid=true}}
 if(m.end<=now){s.balance=(BigInt(s.balance)+BigInt(m.cost)).toString();s.exp+=m.minutes;while(s.exp>=s.level*100){s.exp-=s.level*100;s.level++}m.finished=true}
 }
 s.missions=s.missions.filter(m=>!m.finished)
 if(action==='discover'&&s.missions.length<s.level){
 const reserved=s.missions.filter(m=>!m.start).reduce((n,m)=>n+BigInt(m.cost),0n)
 s.missions.push({...discoverIncome(s.level,BigInt(s.balance)-reserved),id:++s.seq})
 }
 if(action==='start'){
 const m=s.missions.find(m=>m.id===id&&!m.start)
 if(m&&BigInt(s.balance)>=BigInt(m.cost)){s.balance=(BigInt(s.balance)-BigInt(m.cost)).toString();m.start=now;m.end=now+m.minutes*60000;m.payments=paymentPlan(m,now)}
 }
 store.put(s,key);done(s)
 })
 })
}
