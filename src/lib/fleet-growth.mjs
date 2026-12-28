import {claimLoad,MAX_FORMATION_CARS,tripGross} from '../../worker/src/transport-quantity.mjs';
// Prototype: start with one outsourcing vehicle, each dispatch uses one vehicle.
export const MAX_FLEET=100;
export const FIRST_LOAD_TONS=10;
export {MAX_FORMATION_CARS};
export const carsFor=(vehicle)=>Number.isSafeInteger(vehicle?.cars)?Math.max(1,Math.min(MAX_FORMATION_CARS,vehicle.cars)):1;
export const VEHICLE_MODELS=Object.freeze([
 {id:'platform10',name:'기본 플랫폼',tons:10,level:2,multiplier:1},
 {id:'platform20',name:'확장 플랫폼',tons:20,level:3,multiplier:3},
 {id:'platform30',name:'대형 플랫폼',tons:30,level:5,multiplier:6}
]);
export const vehicleModel=(id)=>VEHICLE_MODELS.find(m=>m.id===id);
export const levelThreshold=(level)=>5*(level-1)*level;
export function personalLevelFor(tons){
 const n=Number.isFinite(tons)?Math.max(0,tons):0;
 let level=1;
 while(level<MAX_FLEET&&n>=levelThreshold(level+1))level++;
 return level;
}
export function vehicleCountFor(l){
 if(Array.isArray(l?.fleet)&&l.fleet.length)return Math.min(MAX_FLEET,l.fleet.length);
 return Number.isSafeInteger(l?.vehicleCount)?Math.max(1,Math.min(MAX_FLEET,l.vehicleCount)):1;
}
export function initializeGrowth(l){
 let changed=false;
 if(!Array.isArray(l.fleet)||!l.fleet.length){l.fleet=Array.from({length:vehicleCountFor(l)},(_,i)=>({id:i+1,modelId:'platform10'}));changed=true}
 for(const vehicle of l.fleet){const cars=carsFor(vehicle);if(vehicle.cars!==cars){vehicle.cars=cars;changed=true}}
 if(l.vehicleCount!==l.fleet.length){l.vehicleCount=l.fleet.length;changed=true}
 if(!Number.isSafeInteger(l.completedTons)||l.completedTons<0){l.completedTons=0;changed=true}
 return changed;
}
export function vehicleCostFor(l,modelId='platform10'){
 return 10000*vehicleCountFor(l)**2*(vehicleModel(modelId)?.multiplier??1);
}
export function requiredVehicleLevel(l,modelId='platform10'){return Math.max(vehicleCountFor(l)+1,vehicleModel(modelId)?.level??MAX_FLEET+1)}
export function canBuyVehicle(l,modelId='platform10'){
 const n=vehicleCountFor(l);
 return !!l&&!!vehicleModel(modelId)&&n<MAX_FLEET&&personalLevelFor(l.completedTons)>=requiredVehicleLevel(l,modelId)&&Number.isFinite(l.balance)&&l.balance>=vehicleCostFor(l,modelId);
}
export function buyVehicle(l,modelId='platform10'){
 if(!canBuyVehicle(l,modelId))return false;
 initializeGrowth(l);
 l.balance-=vehicleCostFor(l,modelId);
 const id=Math.max(0,...l.fleet.map(v=>v.id))+1;
 l.fleet.push({id,modelId,cars:1});l.vehicleCount=l.fleet.length;return true;
}
export function vehiclesFor(l){
 const fleet=Array.isArray(l?.fleet)&&l.fleet.length?l.fleet:Array.from({length:vehicleCountFor(l)},(_,i)=>({id:i+1,modelId:'platform10'}));
 return fleet.map(v=>{const baseTons=vehicleModel(v.modelId)?.tons??FIRST_LOAD_TONS,cars=carsFor(v);return {...v,cars,baseTons,tons:baseTons*cars,name:vehicleModel(v.modelId)?.name??'기본 플랫폼'}});
}
export function availableVehicles(l){
 const fleet=vehiclesFor(l),active=l?.active??[],ids=new Set(fleet.map(v=>v.id));
 const busy=new Set(active.filter(m=>ids.has(m.vehicleId)).map(m=>m.vehicleId));
 const legacy=active.length-busy.size;
 return fleet.filter(v=>!busy.has(v.id)).sort((a,b)=>b.tons-a.tons||a.id-b.id).slice(Math.max(0,legacy));
}
export function freeVehicles(l){return availableVehicles(l).length}
export function couplingCost(l,id){
 const vehicle=vehiclesFor(l).find(v=>v.id===id);
 if(!vehicle)return Infinity;
 return 5000*(vehicleModel(vehicle.modelId)?.multiplier??1)*vehicle.cars**2;
}
export function couplingLevel(l,id){
 const vehicle=vehiclesFor(l).find(v=>v.id===id);
 return vehicle?Math.max(2,vehicle.cars+1):Infinity;
}
export function canCouple(l,id){
 const vehicle=availableVehicles(l).find(v=>v.id===id);
 return !!l&&!!vehicle&&vehicle.cars<MAX_FORMATION_CARS&&personalLevelFor(l.completedTons)>=couplingLevel(l,id)&&Number.isFinite(l.balance)&&l.balance>=couplingCost(l,id);
}
export function addCar(l,id){
 if(!canCouple(l,id))return false;
 initializeGrowth(l);
 const vehicle=l.fleet.find(v=>v.id===id);
 if(!vehicle)return false;
 l.balance-=couplingCost(l,id);
 vehicle.cars=carsFor(vehicle)+1;
 return true;
}
export function dispatchVehicle(l,index,at,id){
 if(!l)return null;
 const vehicle=availableVehicles(l).find(v=>v.id===id);
 return vehicle?claimLoad(l,index,at,vehicle):null;
}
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

// Manual play is instantaneous; the paid auto-transport still runs on real time.
// Remove the long waiting-time premium only for instant trips, not existing trips.
export function instantGross(m,at,capacity){
 const gross=tripGross(m,at,capacity);
 if(!Number.isFinite(m.minutes)||m.minutes<1440)return gross;
 const ordinaryMinutes=m.minutes%1440||60;
 return gross*ordinaryMinutes/m.minutes;
}
export function completeInstant(l,index,at,id,reward,instantReward,maximumEarned){
 const trip=dispatchVehicle(l,index,at,id);
 if(!trip)return null;
 trip.end=at;
 const before=l.balance;
 settleCompleted(l,at,m=>m===trip?instantReward(m):reward(m),maximumEarned);
 return {trip,paid:l.balance-before};
}
export function refillInstantOffers(l,makeOffer,hasSupply,minimum=10){
 let changed=false;
 while(l.offers.length<minimum&&hasSupply()){
  l.offers.push(makeOffer());
  changed=true;
 }
 return changed;
}
