import test from 'node:test';
import assert from 'node:assert/strict';
import {randomOfferTons,offerTons,remainingTons,nextLoadTons,tripGross,claimLoad,initializeNpc,npcTakenTons,availableTons,randomNpcSchedule,NPC_CUTOVER} from './transport-quantity.mjs';
const create=(n)=>({seq:1,offers:[{id:1,name:'test',minutes:120,total:100000,quantityTons:n,remainingTons:n}],active:[]});
test('server generation ranges from 100 to 1000 integer tons',()=>{
 assert.equal(randomOfferTons(()=>0),100);
 assert.equal(randomOfferTons(()=>0.999999),1000);
 for(let i=0;i<1000;i++){const n=randomOfferTons();assert.ok(Number.isInteger(n)&&n>=100&&n<=1000)}
});
test('350 ton offer survives a 10 ton dispatch with unique IDs',()=>{
 const l=create(350),first=claimLoad(l,0,100),second=claimLoad(l,0,200);
 assert.equal(first.loadTons,10);assert.equal(first.offerId,1);
 assert.equal(first.end,100+120*60000);assert.notEqual(first.id,second.id);
 assert.equal(l.offers[0].remainingTons,330);assert.equal(l.offers[0].id,1);
 assert.equal(tripGross(first),100000);
});
test('partial final load prorates gross and removes exhausted offer',()=>{
 const l=create(105);
 for(let i=0;i<10;i++)claimLoad(l,0,0);
 assert.equal(remainingTons(l.offers[0]),5);
 assert.equal(nextLoadTons(l.offers[0]),5);
 assert.equal(tripGross(l.offers[0]),50000);
 const last=claimLoad(l,0,0);
 assert.equal(last.loadTons,5);assert.equal(tripGross(last),50000);
 assert.equal(l.offers.length,0);assert.equal(claimLoad(l,0,0),null);
 assert.equal(l.active.reduce((sum,m)=>sum+m.loadTons,0),105);
});
test('legacy offered and active trips keep original gross and save format',()=>{
 const old={id:1,minutes:10,total:5000};
 assert.equal(offerTons(old),10);assert.equal(tripGross(old),5000);
 const l={seq:1,offers:[old],active:[]};const trip=claimLoad(l,0,10);
 assert.equal(tripGross(trip),5000);assert.equal(l.offers.length,0);
});
test('reloaded data retains remaining quantity and unique dispatch IDs',()=>{
 let l=create(350);claimLoad(l,0,1);l=JSON.parse(JSON.stringify(l));
 const second=claimLoad(l,0,2);assert.equal(l.offers[0].remainingTons,330);
 assert.equal(new Set(l.active.map(m=>m.id)).size,2);assert.equal(second.loadTons,10);
});

test('server supplies bounded NPC pickup schedule',()=>{
 assert.deepEqual(randomNpcSchedule(()=>0),{npcIntervalSeconds:30,npcLoadTons:5});
 assert.deepEqual(randomNpcSchedule(()=>0.999999),{npcIntervalSeconds:90,npcLoadTons:20});
});
test('NPC and player dispatch conserve total without continuous writes',()=>{
 const l=create(350),start=NPC_CUTOVER,m=l.offers[0];
 m.npcIntervalSeconds=60;m.npcLoadTons=15;
 assert.equal(initializeNpc(m,start),true);assert.equal(initializeNpc(m,start+60000),false);
 assert.equal(availableTons(m,start),350);assert.equal(npcTakenTons(m,start+60000),15);
 const trip=claimLoad(l,0,start+60000);
 assert.equal(trip.loadTons,10);assert.equal(availableTons(m,start+60000),325);
 assert.equal(npcTakenTons(m,start+60000),15);assert.equal(tripGross(trip),100000);
 const restored=JSON.parse(JSON.stringify(l));const offer=restored.offers[0];
 assert.equal(availableTons(offer,start+10*60000),190);
 assert.equal(npcTakenTons(offer,start+10*60000),150);
 assert.equal(remainingTons(offer),340);
 assert.equal(availableTons(offer,start+24*60000),0);
 assert.equal(claimLoad(restored,0,start+24*60000),null);
});
test('NPC cannot consume more than remaining nor retroactively take legacy offers',()=>{
 const l=create(105),start=NPC_CUTOVER,m=l.offers[0];
 m.npcIntervalSeconds=30;m.npcLoadTons=20;
 initializeNpc(m,start-1000000);assert.equal(m.npcStartAt,start);
 assert.equal(npcTakenTons(m,start-1000),0);
 const trip=claimLoad(l,0,start+5*30000);
 assert.equal(trip.loadTons,5);assert.equal(tripGross(trip),50000);
 assert.equal(l.offers.length,0);assert.equal(l.active.length,1);
});
test('old deadline is ignored; only zero remaining ends an offer',()=>{
 const l=create(250),m=l.offers[0];l.balance=1234;
 m.npcIntervalSeconds=30;m.npcLoadTons=20;m.expires=NPC_CUTOVER+60000;
 initializeNpc(m,NPC_CUTOVER);
 assert.equal(npcTakenTons(m,NPC_CUTOVER+600000),250);
 assert.equal(availableTons(m,NPC_CUTOVER+120000),170);assert.equal(availableTons(m,NPC_CUTOVER+600000),0);assert.equal(l.balance,1234);assert.equal(l.active.length,0);
});

test('larger platform dispatch uses capacity, actual remaining amount and proportional reward',()=>{
 const l=create(25),a=claimLoad(l,0,0,{id:2,tons:20});
 assert.equal(a.loadTons,20);assert.equal(a.vehicleId,2);assert.equal(tripGross(a),200000);
 const b=claimLoad(l,0,0,{id:3,tons:30});assert.equal(b.loadTons,5);assert.equal(tripGross(b),50000);
 assert.equal(l.offers.length,0);
});

test('linked formation loads over 30 tons with immutable capacity and prorated final reward',()=>{
 const l=create(46),first=claimLoad(l,0,0,{id:5,tons:40,cars:4,baseTons:10});
 assert.equal(first.loadTons,40);assert.equal(first.vehicleCars,4);assert.equal(first.vehicleCapacityTons,40);
 assert.equal(tripGross(first),400000);
 const last=claimLoad(l,0,5,{id:5,tons:40,cars:4,baseTons:10});
 assert.equal(last.loadTons,6);assert.equal(tripGross(last),60000);assert.equal(l.offers.length,0);
});
