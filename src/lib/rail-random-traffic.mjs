import {DEFAULT_RUN_SPEED_KMH,validRunSpeed} from './rail-run-preview.mjs'

import {chooseTrainLivery} from './rail-livery.mjs'
import {coupledVehicles,canCouple} from './rail-coupling.mjs'

// Local, independent traffic queues. No server clock or saved train state is
// mutated. Each direction reserves its main line until the train has cleared.
export function createRandomTraffic(fleet,{width,zoom,metersPerPixel,random=Math.random,snapshot=null}){
 const freshLanes=['left','right'].map(direction=>({direction,stop:null,pass:null,lastId:null,nextAt:0,passesLeft:0,passAt:0,dwellUntil:0}))
 const range=(min,max)=>min+(max-min)*random()
 const restored=snapshot?.schema===1&&Array.isArray(snapshot.lanes)&&snapshot.lanes.length===2
 const lanes=restored?JSON.parse(JSON.stringify(snapshot.lanes)):freshLanes
 let time=restored?snapshot.time:0,version=restored?snapshot.version:0,serial=restored?snapshot.serial:0,draining=false
 if(!restored)for(const lane of lanes)lane.nextAt=range(.6,5.2)
 const side=direction=>direction==='left'?'forward':'reverse'
 const choose=lane=>{
  const available=fleet.filter(f=>f[side(lane.direction)]?.length)
  const other=available.filter(f=>f.id!==lane.lastId&&f.id!==lane.stop?.formationId)
  const notStop=available.filter(f=>f.id!==lane.stop?.formationId)
  const pool=other.length?other:notStop.length?notStop:available
  if(!pool.length)return null
  const selected=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]
  lane.lastId=selected.id
  return selected
 }
 const startX=t=>t.direction==='left'?width:-t.width
 const endX=t=>t.direction==='left'?-t.width:width
 const centerX=t=>(width-t.width)/2
 const speed=t=>t.speedKmh/3.6/metersPerPixel
 function spawn(lane,kind){
  const formation=choose(lane)
  if(!formation){lane.nextAt=time+5;return null}
  const chosen=chooseTrainLivery(formation,side(lane.direction),random),original=chosen.vehicles,coupled=formation.couplingEnabled===true&&canCouple(original)&&random()<.45
  // Checked consists are eligible as either unit. The edit preview has only
  // its own draft in the fleet, so its partner is always itself.
  const partners=coupled?fleet.filter(f=>f.couplingEnabled===true&&canCouple(f[side(lane.direction)])):[]
  const partner=partners.length>1?partners[Math.min(partners.length-1,Math.floor(random()*partners.length))]:formation
  const other=coupled?chooseTrainLivery(partner,side(lane.direction),random):null,partnerRows=other?.vehicles??[]
  const vehicles=coupled?(lane.direction==='left'?coupledVehicles(original,partnerRows):coupledVehicles(partnerRows,original)):original
  const length=vehicles.reduce((sum,row)=>sum+row.crop.w*zoom*row.count,0)
  const limit=f=>validRunSpeed(f.speedKmh)?f.speedKmh:DEFAULT_RUN_SPEED_KMH
  const label=(unit,paint)=>unit.name+(paint?.name?' ('+paint.name+')':'')
  const firstLabel=label(formation,chosen),secondLabel=label(partner,other)
  const name=coupled?(firstLabel===secondLabel?firstLabel:firstLabel+' + '+secondLabel)+' · 중련':firstLabel
  const t={id:++serial,formationId:formation.id,partnerId:coupled?partner.id:null,name,trainType:formation.trainType??'',liveryName:chosen.name,partnerLiveryName:other?.name??'',coupled,direction:lane.direction,kind,vehicles,speedKmh:coupled?Math.min(limit(formation),limit(partner)):limit(formation),width:length,x:0,phase:kind==='stop'?'entering':'passing',elapsed:0,distance:0}
  t.x=startX(t);lane[kind]=t;version++;return t
 }
 function phase(t,next){t.phase=next;t.elapsed=0;version++}
 const clearLane=lane=>{lane.nextAt=time+range(1.8,7.5);version++}
 function step(dt,measure=()=>0){
  if(!Number.isFinite(dt)||dt<=0)return
  time+=dt
  for(const lane of lanes){
   for(const t of [lane.stop,lane.pass]){
    if(!t)continue
    const measured=measure(t.id)
    if(Number.isFinite(measured)&&measured>0)t.width=measured
   }
   const pass=lane.pass
   if(pass){
    pass.distance+=speed(pass)*dt
    pass.x=pass.direction==='left'?width-pass.distance:-pass.width+pass.distance
    if(pass.distance>=width+pass.width){
     lane.pass=null;version++
     if(lane.stop)lane.passAt=time+range(.8,2.2)
     else clearLane(lane)
    }
   }
   const stop=lane.stop
   if(stop){
    if(stop.phase==='entering'||stop.phase==='departing'){
     stop.elapsed+=dt
     // Half the scene at an average half of maximum speed: braking/acceleration.
     const travelTime=(width+stop.width)/speed(stop),p=Math.min(1,stop.elapsed/travelTime)
     const start=stop.phase==='entering'?startX(stop):centerX(stop),end=stop.phase==='entering'?centerX(stop):endX(stop)
     const ease=stop.phase==='entering'?1-(1-p)*(1-p):p*p
     stop.x=start+(end-start)*ease
     if(p>=1){
      if(stop.phase==='entering'){
       phase(stop,'dwelling');stop.x=centerX(stop)
       lane.dwellUntil=time+range(3.2,9.5)
       lane.passesLeft=Math.floor(random()*3)
       lane.passAt=lane.passesLeft?time+range(.7,2.8):time
      }else{lane.stop=null;clearLane(lane)}
     }
    }else if(stop.phase==='dwelling'){
     stop.x=centerX(stop)
     if(!lane.pass&&lane.passesLeft>0&&time>=lane.passAt){
      if(spawn(lane,'pass'))lane.passesLeft--
      else lane.passesLeft=0
     }
     if(!lane.pass&&lane.passesLeft===0&&time>=lane.dwellUntil&&time>=lane.passAt)phase(stop,'departing')
    }
   }
   if(!draining&&!lane.stop&&!lane.pass&&time>=lane.nextAt){
    // A through-only movement is just as valid as an arrival at a platform.
    spawn(lane,random()<.47?'stop':'pass')
   }
  }
 }
 return {step,setFleet(next){fleet=next},setDraining(value){draining=!!value},setGeometry(next){if(lanes.some(l=>l.stop||l.pass))return false;width=next.width;zoom=next.zoom;metersPerPixel=next.metersPerPixel;return true},snapshot(){return JSON.parse(JSON.stringify({schema:1,time,version,serial,lanes}))},get trains(){return lanes.flatMap(lane=>[lane.stop,lane.pass].filter(Boolean))},get version(){return version},get time(){return time}}
}
