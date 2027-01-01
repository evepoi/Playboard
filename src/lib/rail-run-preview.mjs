// The original direction-seven sprite order is retained for both journeys.
export function nextRunDirection(current,forwardCount,reverseCount){
 const forward=forwardCount>0,reverse=reverseCount>0
 if(current==='left'&&reverse)return 'right'
 if(current==='right'&&forward)return 'left'
 if(forward)return 'left'
 if(reverse)return 'right'
 return null
}

export const DEFAULT_RUN_SPEED_KMH=120
export function validRunSpeed(speed){return Number.isSafeInteger(speed)&&speed>=10&&speed<=600}
// Preview distance scale: one rendered pixel represents 0.4 m.
// A through train travels the full viewport plus its own rendered length.
export const PREVIEW_METERS_PER_PIXEL=0.4
// Representative open-line span for visual simulation, not a site-specific design.
export const CATENARY_SPAN_METERS=60
export const CATENARY_SPAN_PIXELS=CATENARY_SPAN_METERS/PREVIEW_METERS_PER_PIXEL
export function passTravelSeconds(speed,stageWidth,trainWidth,metersPerPixel=PREVIEW_METERS_PER_PIXEL){
 const value=validRunSpeed(speed)?speed:DEFAULT_RUN_SPEED_KMH
 const distance=(Math.max(1,stageWidth)+Math.max(0,trainWidth))*metersPerPixel
 return distance/(value/3.6)
}
export function runTiming(speed,stageWidth=700,mainWidth=384,passingWidth=384){
 const passingDuration=passTravelSeconds(speed,stageWidth,passingWidth)
 const mainTravel=passTravelSeconds(speed,stageWidth,mainWidth)
 const duration=Math.max(mainTravel*2.5+3,passingDuration+2)
 const entryDelay=2
 return {duration,entryDelay,passingDuration,passingDelay:entryDelay+(duration-passingDuration)/2}
}

// The siding train stays centered from 30% to 70% of its cycle.
// Both through trains clear their own main lines before the siding departure.
export function sidingRunTiming(speed,stageWidth,mainWidth,forwardWidth,reverseWidth,metersPerPixel=PREVIEW_METERS_PER_PIXEL,forwardSpeed=speed,reverseSpeed=speed){
 const mainTravel=passTravelSeconds(speed,stageWidth,mainWidth,metersPerPixel)
 const forwardDuration=forwardWidth>0?passTravelSeconds(forwardSpeed,stageWidth,forwardWidth,metersPerPixel):0
 const reverseDuration=reverseWidth>0?passTravelSeconds(reverseSpeed,stageWidth,reverseWidth,metersPerPixel):0
 const longest=Math.max(forwardDuration,reverseDuration),entryDelay=2
 const duration=Math.max(mainTravel*3+3,(longest+1)/.4)
 const dwellStart=entryDelay+duration*.30,dwellEnd=entryDelay+duration*.70
 // Stagger the two passes slightly, without extending beyond the siding dwell.
 const stagger=Math.min(.5,Math.max(0,(dwellEnd-dwellStart-longest)/4))
 return {duration,entryDelay,dwellStart,dwellEnd,forwardDuration,reverseDuration,
  forwardDelay:entryDelay+duration*.5-forwardDuration/2-stagger,
  reverseDelay:entryDelay+duration*.5-reverseDuration/2+stagger}
}

// A center siding connected to both main tracks at each end.
// Car centers enter and leave along the same cubic curves as the rail drawing.
export const SIDING_START=.08,SIDING_JOIN=.14
export function sidingBlend(x,width){
 if(!Number.isFinite(x)||!(width>0))return 0
 const ratio=x/width,edge=Math.min(ratio,1-ratio)
 const t=Math.max(0,Math.min(1,(edge-SIDING_START)/(SIDING_JOIN-SIDING_START)))
 return t*t*(3-2*t)
}
export function sidingPaths(width,backY,centerY,frontY){
 const a=width*SIDING_START,b=width*SIDING_JOIN,c=width-b,d=width-a,delta=(b-a)/3
 const left=y=>`M ${a} ${y} C ${a+delta} ${y} ${b-delta} ${centerY} ${b} ${centerY}`
 const right=y=>`M ${c} ${centerY} C ${c+delta} ${centerY} ${d-delta} ${y} ${d} ${y}`
 return [left(backY),left(frontY),`M ${b} ${centerY} H ${c}`,right(backY),right(frontY)]
}
export function fittedPreviewZoom(stageWidth,longestRawWidth){
 if(!(longestRawWidth>0))return 2
 return Math.min(2,Math.max(.05,stageWidth*(1-2*SIDING_JOIN-.02)/longestRawWidth))
}

// Choose independent saved fixed formations for each role, avoiding duplicate
// consists when the fleet has enough eligible trains.
export function chooseFleetTrip(fleet,direction,random=Math.random){
 const choose=(side,excluded)=>{
  const eligible=fleet.filter(f=>Array.isArray(f[side])&&f[side].length)
  const distinct=eligible.filter(f=>!excluded.includes(f.id)),options=distinct.length?distinct:eligible
  return options.length?options[Math.min(options.length-1,Math.floor(random()*options.length))]:null
 }
 const main=choose(direction==='right'?'reverse':'forward',[])
 const forward=choose('forward',main?[main.id]:[])
 const reverse=choose('reverse',[main?.id,forward?.id].filter(Boolean))
 return {main,forward,reverse}
}
export function mergeFleetRecords(published,staged){
 const records=new Map()
 const add=(id,formation,savedAt)=>{
  if(!id||!formation?.source||!formation?.formations)return
  const time=Number(savedAt)||0
  if(!records.has(id)||records.get(id).savedAt<=time)records.set(id,{id,formation,savedAt:time})
 }
 for(const row of published)add(row.id,row,row.savedAt)
 for(const row of staged)add(row.formationId,row.formation,row.savedAt)
 return [...records.values()]
}

// Double main lines with an outer platform siding for each direction.
// The sidings are independent and never cross the opposing main line.
export function stationSidingPaths(width,backMain,frontMain,backStop,frontStop){
 const a=width*SIDING_START,b=width*SIDING_JOIN,c=width-b,d=width-a,delta=(b-a)/3
 const path=(main,stop)=>`M ${a} ${main} C ${a+delta} ${main} ${b-delta} ${stop} ${b} ${stop} H ${c} C ${c+delta} ${stop} ${d-delta} ${main} ${d} ${main}`
 return [path(backMain,backStop),path(frontMain,frontStop)]
}
