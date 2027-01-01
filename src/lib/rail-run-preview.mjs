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
export function runTiming(speed){
 const value=validRunSpeed(speed)?speed:DEFAULT_RUN_SPEED_KMH
 const duration=Math.max(5.5,Math.min(36,1440/value))
 return {duration,entryDelay:2,passingDuration:duration*.72,passingDelay:2+duration*.14}
}
