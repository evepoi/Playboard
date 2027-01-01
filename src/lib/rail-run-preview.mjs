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
export function passTravelSeconds(speed,stageWidth,trainWidth){
 const value=validRunSpeed(speed)?speed:DEFAULT_RUN_SPEED_KMH
 const distance=(Math.max(1,stageWidth)+Math.max(0,trainWidth))*PREVIEW_METERS_PER_PIXEL
 return distance/(value/3.6)
}
export function runTiming(speed,stageWidth=700,mainWidth=384,passingWidth=384){
 const passingDuration=passTravelSeconds(speed,stageWidth,passingWidth)
 const mainTravel=passTravelSeconds(speed,stageWidth,mainWidth)
 const duration=Math.max(mainTravel*2.5+3,passingDuration+2)
 const entryDelay=2
 return {duration,entryDelay,passingDuration,passingDelay:entryDelay+(duration-passingDuration)/2}
}
