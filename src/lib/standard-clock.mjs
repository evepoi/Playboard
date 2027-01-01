// Sample the server once, then measure local elapsed time. Recheck after a
// mobile suspend or offline recovery only when the clocks diverge.
export function createStandardClock({fetchTime,wallNow=Date.now,monotonicNow=()=>performance.now()}){
 let anchor=null,mode='loading',pending=null,lastAttempt=null,lastDriftRetry=null
 const now=()=>anchor?Math.floor(anchor.server+Math.max(0,monotonicNow()-anchor.local)):wallNow()
 function sync({force=false}={}){
  if(pending)return pending
  if(!force&&mode!=='loading')return Promise.resolve(mode)
  lastAttempt=wallNow()
  pending=Promise.resolve().then(async()=>{
   const started=monotonicNow()
   try{
    const data=await fetchTime(),received=monotonicNow()
    if(!Number.isFinite(data?.serverTime)||data.serverTime<=0)throw Error('invalid server time')
    anchor={server:data.serverTime+Math.max(0,received-started)/2,local:received,wall:wallNow()}
    mode='server'
   }catch{anchor=null;mode='device'}
   return mode
  }).finally(()=>{pending=null})
  return pending
 }
 const hasDrift=()=>!!anchor&&Math.abs((wallNow()-anchor.wall)-(monotonicNow()-anchor.local))>2000
 function resume(){
  if(pending)return pending
  if(mode==='loading')return sync()
  if(anchor){
   if(hasDrift()&&(lastDriftRetry===null||Math.abs(wallNow()-lastDriftRetry)>=60000)){
    lastDriftRetry=wallNow();return sync({force:true})
   }
  }else if(lastAttempt===null||Math.abs(wallNow()-lastAttempt)>=15000){
   return sync({force:true})
  }
  return Promise.resolve(mode)
 }
 return {now,sync,resume,hasDrift,get mode(){return mode}}
}
