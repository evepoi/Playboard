// First outsourcing transport sample. One offer can support multiple trips.
export const MAX_LOAD_TONS=10;
export const MAX_FORMATION_CARS=100;
export const MAX_FORMATION_TONS=30*MAX_FORMATION_CARS;
export const MIN_OFFER_TONS=100;
export const MAX_OFFER_TONS=1000;
const MINUTE=60000;
export const NPC_CUTOVER=Date.parse('2026-12-28T00:21:00Z');
export const NPC_MIN_SECONDS=30,NPC_MAX_SECONDS=90,NPC_MIN_TONS=5,NPC_MAX_TONS=20;
export function randomOfferTons(random=Math.random){
 return MIN_OFFER_TONS+Math.floor(random()*(MAX_OFFER_TONS-MIN_OFFER_TONS+1));
}
export function offerTons(offer){
 // Existing offers were one trip; preserve their original value.
 return Number.isSafeInteger(offer.quantityTons)&&offer.quantityTons>0?offer.quantityTons:MAX_LOAD_TONS;
}
export function remainingTons(offer){
 const total=offerTons(offer);
 return Number.isSafeInteger(offer.remainingTons)?Math.max(0,Math.min(total,offer.remainingTons)):total;
}
export function randomNpcSchedule(random=Math.random){
 const sample=(min,max)=>min+Math.floor(random()*(max-min+1));
 return {npcIntervalSeconds:sample(NPC_MIN_SECONDS,NPC_MAX_SECONDS),npcLoadTons:sample(NPC_MIN_TONS,NPC_MAX_TONS)};
}
export function initializeNpc(offer,now){
 if(Number.isFinite(offer.npcStartAt))return false;
 if(!Number.isInteger(offer.npcIntervalSeconds)||offer.npcIntervalSeconds<NPC_MIN_SECONDS||offer.npcIntervalSeconds>NPC_MAX_SECONDS)offer.npcIntervalSeconds=60;
 if(!Number.isInteger(offer.npcLoadTons)||offer.npcLoadTons<NPC_MIN_TONS||offer.npcLoadTons>NPC_MAX_TONS)offer.npcLoadTons=10;
 offer.npcStartAt=Math.max(NPC_CUTOVER,now);
 return true;
}
export function npcTakenTons(offer,now){
 if(!Number.isFinite(now)||!Number.isFinite(offer.npcStartAt)||!Number.isFinite(offer.npcIntervalSeconds)||offer.npcIntervalSeconds<=0||!Number.isFinite(offer.npcLoadTons)||offer.npcLoadTons<=0)return 0;
 const until=now;
 const count=Math.max(0,Math.floor((until-offer.npcStartAt)/(offer.npcIntervalSeconds*1000)));
 return Math.min(remainingTons(offer),count*offer.npcLoadTons);
}
export function availableTons(offer,now){return remainingTons(offer)-npcTakenTons(offer,now)}
function validCapacity(tons){return Number.isSafeInteger(tons)&&tons>=MAX_LOAD_TONS&&tons<=MAX_FORMATION_TONS?tons:MAX_LOAD_TONS}
export function nextLoadTons(offer,now,capacity=MAX_LOAD_TONS){return Math.min(validCapacity(capacity),availableTons(offer,now))}
export function tripGross(mission,now,capacity=MAX_LOAD_TONS){
 const load=Number.isSafeInteger(mission.loadTons)?Math.max(0,Math.min(validCapacity(mission.vehicleCapacityTons),mission.loadTons)):nextLoadTons(mission,now,capacity);
 return mission.total*load/MAX_LOAD_TONS;
}
export function claimLoad(logistics,index,start,vehicle=null){
 const offer=logistics.offers[index];
 if(!offer)return null;
 const capacity=validCapacity(vehicle?.tons),left=remainingTons(offer),load=nextLoadTons(offer,start,capacity);
 if(load<=0){logistics.offers.splice(index,1);return null}
 const {remainingTons:unused,expires,npcStartAt,npcIntervalSeconds,npcLoadTons,...trip}=offer;
 // Every dispatch has a unique ID, while the offer retains its own ID.
 const dispatched={...trip,id:++logistics.seq,offerId:offer.id,quantityTons:offerTons(offer),loadTons:load,...(vehicle?{vehicleId:vehicle.id,vehicleCapacityTons:capacity,vehicleCars:Number.isSafeInteger(vehicle.cars)?Math.max(1,Math.min(MAX_FORMATION_CARS,vehicle.cars)):1,vehicleBaseTons:Number.isSafeInteger(vehicle.baseTons)?vehicle.baseTons:capacity}:{}),start,end:start+offer.minutes*MINUTE};
 offer.quantityTons=offerTons(offer);
 offer.remainingTons=left-load;
 if(availableTons(offer,start)===0)logistics.offers.splice(index,1);
 logistics.active.push(dispatched);
 return dispatched;
}
