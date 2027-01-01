// The original direction-seven sprite order is retained for both journeys.
export function nextRunDirection(current,forwardCount,reverseCount){
 const forward=forwardCount>0,reverse=reverseCount>0
 if(current==='left'&&reverse)return 'right'
 if(current==='right'&&forward)return 'left'
 if(forward)return 'left'
 if(reverse)return 'right'
 return null
}
