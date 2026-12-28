// Prototype: start with one outsourcing vehicle, each dispatch uses one vehicle.
export const MAX_FLEET=100;
export const FIRST_LOAD_TONS=10;
export const levelThreshold=(level)=>5*(level-1)*level;
export function personalLevelFor(tons){
 const n=Number.isFinite(tons)?Math.max(0,tons):0;
 let level=1;
 while(level<MAX_FLEET&&n>=levelThreshold(level+1))level++;
 return level;
}
export function vehicleCountFor(l){
 return Number.isSafeInteger(l?.vehicleCount)?Math.max(1,Math.min(MAX_FLEET,l.vehicleCount)):1;
}
export function initializeGrowth(l){
 let changed=false;
 if(!Number.isSafeInteger(l.vehicleCount)||l.vehicleCount<1||l.vehicleCount>MAX_FLEET){l.vehicleCount=vehicleCountFor(l);changed=true}
 if(!Number.isSafeInteger(l.completedTons)||l.completedTons<0){l.completedTons=0;changed=true}
 return changed;
}
export function vehicleCostFor(l){return 10000*vehicleCountFor(l)**2}
export function canBuyVehicle(l){
 const n=vehicleCountFor(l);
 return !!l&&n<MAX_FLEET&&n<personalLevelFor(l.completedTons)&&Number.isFinite(l.balance)&&l.balance>=vehicleCostFor(l);
}
export function buyVehicle(l){
 if(!canBuyVehicle(l))return false;
 l.balance-=vehicleCostFor(l);l.vehicleCount=vehicleCountFor(l)+1;return true;
}
export function freeVehicles(l){return Math.max(0,vehicleCountFor(l)-(l?.active?.length??0))}
export function settleCompleted(l,at,reward,maximumEarned){
 const done=l.active.filter(m=>m.end<=at);
 if(!done.length)return false;
 const paid=Math.min(Math.max(0,maximumEarned-l.earned),done.reduce((sum,m)=>sum+reward(m),0));
 l.balance+=paid;l.earned+=paid;
 l.completedTons+=done.reduce((sum,m)=>sum+(Number.isSafeInteger(m.loadTons)&&m.loadTons>0?m.loadTons:FIRST_LOAD_TONS),0);
 l.transportMinutes+=done.reduce((sum,m)=>sum+m.minutes,0);
 l.active=l.active.filter(m=>m.end>at);
 return true;
}
