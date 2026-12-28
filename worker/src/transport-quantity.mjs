// First outsourcing transport sample. One offer can support multiple trips.
export const MAX_LOAD_TONS=10;
export const MIN_OFFER_TONS=100;
export const MAX_OFFER_TONS=1000;
const MINUTE=60000;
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
export function nextLoadTons(offer){return Math.min(MAX_LOAD_TONS,remainingTons(offer))}
export function tripGross(mission){
 const load=Number.isSafeInteger(mission.loadTons)?Math.max(0,Math.min(MAX_LOAD_TONS,mission.loadTons)):nextLoadTons(mission);
 return mission.total*load/MAX_LOAD_TONS;
}
export function claimLoad(logistics,index,start){
 const offer=logistics.offers[index];
 if(!offer)return null;
 const left=remainingTons(offer),load=nextLoadTons(offer);
 if(load<=0){logistics.offers.splice(index,1);return null}
 const {remainingTons:unused, ...trip}=offer;
 // Every dispatch has a unique ID, while the offer retains its own ID.
 const dispatched={...trip,id:++logistics.seq,offerId:offer.id,quantityTons:offerTons(offer),loadTons:load,start,end:start+offer.minutes*MINUTE};
 offer.quantityTons=offerTons(offer);
 offer.remainingTons=left-load;
 if(offer.remainingTons===0)logistics.offers.splice(index,1);
 logistics.active.push(dispatched);
 return dispatched;
}
