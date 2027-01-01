// A single server sample per document; elapsed time is measured locally.
export function createStandardClock({fetchTime,wallNow=Date.now,monotonicNow=()=>performance.now()}){
 let anchor=null,mode='loading',pending=null
 const now=()=>anchor?Math.floor(anchor.server+Math.max(0,monotonicNow()-anchor.local)):wallNow()
 function sync(){
  if(pending)return pending
  pending=(async()=>{
   const started=monotonicNow()
   try{
    const data=await fetchTime(),received=monotonicNow()
    if(!Number.isFinite(data?.serverTime)||data.serverTime<=0)throw Error('invalid server time')
    anchor={server:data.serverTime+Math.max(0,received-started)/2,local:received}
    mode='server'
   }catch{mode='device'}
   return mode
  })()
  return pending
 }
 return {now,sync,get mode(){return mode}}
}
