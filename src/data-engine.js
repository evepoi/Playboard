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
  let result
  tx.oncomplete=()=>resolve(result)
  tx.onabort=()=>reject(tx.error||Error('Transaction aborted'))
  try{work(store,v=>{result=v})}catch(e){tx.abort();reject(e)}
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
function announce(ids){
 window.dispatchEvent(new CustomEvent('schedule-expired',{detail:ids}))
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
 const result=await transaction('readwrite',(store,done)=>{
  const key=recordKey('personal','schedule','rows')
  const request=store.get(key)
  request.onsuccess=()=>{
   const current=request.result??JSON.parse(localStorage.getItem(legacyKey)||'[]')
   if(!Array.isArray(current))throw Error('Invalid schedules')
   const now=Date.now()
   const rows=(next??current).filter(r=>!(endTime(r)<=now))
   const expired=new Set([...current,...(next??[])].filter(r=>endTime(r)<=now).map(r=>r.id))
   for(const row of rows)expired.delete(row.id)
   if(next||expired.size||request.result===undefined&&rows.length){
    if(rows.length)store.put(rows,key)
    else store.delete(key)
   }
   if(expired.size){
    const cursor=store.openCursor(IDBKeyRange.bound('play:project:','play:project;',false,true))
    cursor.onsuccess=()=>{
     const c=cursor.result
     if(!c)return
     const project=c.value
     if(Array.isArray(project.links)){
      const links=project.links.filter(l=>l.action!=='schedule.read'||!expired.has(l.id))
      if(links.length!==project.links.length)c.update({...project,links})
     }
     c.continue()
    }
   }
   done({rows,expired})
  }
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
  announce(result.expired)
  channel?.postMessage(result.expired)
 }
 return result.rows
}
export function checkExpiration(){
 schedules().catch(()=>{clearTimeout(expirationTimer);expirationTimer=setTimeout(checkExpiration,30000)})
}
export function loadSchedules(){return schedules()}
export function saveSchedules(rows){return schedules(rows)}
export function inspectData(){
 return transaction('readonly',(s,done)=>{const q=s.getAllKeys();q.onsuccess=()=>done(q.result)})
}

export function listRecords(scope,engine){
 const prefix=recordKey(scope,engine,'_').slice(0,-1)
 return transaction('readonly',(s,done)=>{const q=s.getAll(IDBKeyRange.bound(prefix,prefix.slice(0,-1)+';',false,true));q.onsuccess=()=>done(q.result)})
}
