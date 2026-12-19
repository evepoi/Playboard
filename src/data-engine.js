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

 // Atomic game-state mutation; concurrent tabs cannot collect twice.
export function mutateIncome(action){
 return transaction('readwrite',(store,done,guard)=>{
 const key=recordKey('play','income','state'),q=store.get(key)
 q.onsuccess=guard(()=>{
 const s=q.result??{balance:'0',active:null,offer:null},now=Date.now()
 delete s.history
 s.level??=1;s.exp??=0
 if(s.active&&s.active.end<=now){s.balance=(BigInt(s.balance)+BigInt(s.active.cost)+BigInt(s.active.profit)).toString();s.exp+=s.active.minutes;while(s.exp>=s.level*100){s.exp-=s.level*100;s.level++}s.active=null}
 if(action==='discover'&&!s.active&&!s.offer){
 const names=['온라인 자료 정리','단기 업무 계약','중고 물품 거래','디지털 콘텐츠 판매','기업 프로젝트','희귀 물품 거래']
 const i=Math.floor(Math.random()*names.length), balance=BigInt(s.balance),cost=i%2?balance/10n:0n
 const profit=(BigInt(10000+Math.floor(Math.random()*490001))+cost*BigInt(10+Math.floor(Math.random()*91))/100n).toString()
 s.offer={name:names[i],cost:cost.toString(),profit,minutes:5+Math.floor(Math.random()*116)}
 }
 if(action==='start'&&s.offer&&!s.active&&BigInt(s.balance)>=BigInt(s.offer.cost)){
 s.balance=(BigInt(s.balance)-BigInt(s.offer.cost)).toString();s.active={...s.offer,start:now,end:now+s.offer.minutes*60000};s.offer=null
 }
 store.put(s,key);done(s)
 })
 })
}
