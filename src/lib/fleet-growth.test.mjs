import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeGrowth,vehicleCountFor,personalLevelFor,vehicleCostFor,buyVehicle,freeVehicles,settleCompleted,availableVehicles,dispatchVehicle,vehiclesFor,couplingCost,couplingLevel,canCouple,addCar,instantGross,completeInstant,refillInstantOffers} from './fleet-growth.mjs';
test('new and legacy games initialize to one vehicle, retaining old money and dispatched missions',()=>{
 const legacy={balance:35000,level:15,active:[{id:1},{id:2}],rewardRate:40};
 assert.ok(initializeGrowth(legacy));assert.equal(legacy.vehicleCount,1);assert.equal(legacy.completedTons,0);
 assert.equal(legacy.balance,35000);assert.equal(legacy.active.length,2);assert.equal(freeVehicles(legacy),0);
 assert.equal(legacy.rewardRate,40);
});
test('level is earned by actual delivered tons, not cash or assigned quantity',()=>{
 assert.equal(personalLevelFor(0),1);assert.equal(personalLevelFor(9),1);assert.equal(personalLevelFor(10),2);
 assert.equal(personalLevelFor(29),2);assert.equal(personalLevelFor(30),3);
});
test('vehicle purchase uses funds, unlock level, one extra dispatch slot',()=>{
 const l={balance:100000,vehicleCount:1,completedTons:0,active:[]};
 assert.equal(buyVehicle(l),false);l.completedTons=10;
 assert.equal(vehicleCostFor(l),10000);assert.equal(buyVehicle(l),true);
 assert.equal(l.balance,90000);assert.equal(vehicleCountFor(l),2);assert.equal(freeVehicles(l),2);
 assert.equal(buyVehicle(l),false);l.completedTons=30;
 assert.equal(vehicleCostFor(l),40000);assert.equal(buyVehicle(l),true);assert.equal(l.balance,50000);assert.equal(freeVehicles(l),3);
});
test('settle completed trip once with actual load; no credit for in-progress or NPC',()=>{
 const l={balance:0,earned:0,transportMinutes:0,completedTons:0,vehicleCount:1,active:[{id:1,loadTons:5,minutes:10,end:10},{id:2,loadTons:10,minutes:10,end:20}]};
 assert.equal(settleCompleted(l,10,()=>1000,100000),true);
 assert.equal(l.completedTons,5);assert.equal(l.balance,1000);
 assert.equal(settleCompleted(l,10,()=>1000,100000),false);
 assert.equal(l.completedTons,5);assert.equal(l.balance,1000);
 assert.equal(settleCompleted(l,20,()=>1000,100000),true);assert.equal(l.completedTons,15);
 assert.equal(personalLevelFor(l.completedTons),2);
});

test('tier purchase unlocks larger platform; no purchase for insufficient level',()=>{
 const l={balance:1000000,vehicleCount:1,completedTons:10,active:[]};initializeGrowth(l);
 assert.equal(buyVehicle(l,'platform20'),false);
 l.completedTons=30;
 assert.equal(buyVehicle(l,'platform20'),true);
 assert.equal(l.balance,970000);assert.equal(vehiclesFor(l)[1].tons,20);
 assert.equal(buyVehicle(l,'platform30'),false);
});
test('legacy fleet migrates all bought vehicles and preserves active reservations',()=>{
 const l={balance:10,vehicleCount:3,active:[{id:1},{id:2}],completedTons:100};initializeGrowth(l);
 assert.equal(vehiclesFor(l).length,3);assert.equal(freeVehicles(l),1);
 assert.equal(l.balance,10);assert.equal(l.active.length,2);
});
test('dispatch assigns distinct available vehicles and reserves capacity',()=>{
 const l={balance:1000000,completedTons:100,vehicleCount:1,active:[],seq:1,offers:[{id:1,quantityTons:105,remainingTons:105,minutes:30,total:10000}]};initializeGrowth(l);buyVehicle(l,'platform20');
 const larger=availableVehicles(l)[0];assert.equal(larger.tons,20);
 const a=dispatchVehicle(l,0,100,larger.id);assert.equal(a.loadTons,20);
 assert.equal(dispatchVehicle(l,0,100,larger.id),null);
 const b=dispatchVehicle(l,0,100,availableVehicles(l)[0].id);assert.equal(b.loadTons,10);
 assert.equal(freeVehicles(l),0);assert.equal(l.offers[0].remainingTons,75);
});

test('connection unlocks at Lv2, increases one formation capacity, not fleet count',()=>{
 const l={balance:100000,completedTons:0,vehicleCount:1,active:[]};
 initializeGrowth(l);assert.equal(vehiclesFor(l)[0].tons,10);assert.equal(addCar(l,1),false);
 l.completedTons=10;assert.equal(couplingLevel(l,1),2);assert.equal(couplingCost(l,1),5000);
 assert.equal(addCar(l,1),true);assert.equal(l.balance,95000);
 assert.equal(vehicleCountFor(l),1);assert.equal(vehiclesFor(l)[0].cars,2);assert.equal(vehiclesFor(l)[0].tons,20);
 assert.equal(addCar(l,1),false);l.completedTons=30;assert.equal(addCar(l,1),true);
 assert.equal(vehiclesFor(l)[0].tons,30);assert.equal(freeVehicles(l),1);
});
test('larger model couples like a train, cannot extend an active formation',()=>{
 const l={balance:1000000,completedTons:100,vehicleCount:1,active:[],seq:1,offers:[{id:1,quantityTons:120,remainingTons:120,minutes:30,total:10000}]};
 initializeGrowth(l);buyVehicle(l,'platform20');assert.equal(couplingCost(l,2),15000);
 assert.equal(addCar(l,2),true);assert.equal(vehiclesFor(l)[1].tons,40);
 const trip=dispatchVehicle(l,0,1,2);assert.equal(trip.loadTons,40);assert.equal(trip.vehicleCars,2);assert.equal(trip.vehicleBaseTons,20);
 assert.equal(canCouple(l,2),false);assert.equal(addCar(l,2),false);
 assert.equal(freeVehicles(l),1);assert.equal(l.offers[0].remainingTons,80);
 const restored=JSON.parse(JSON.stringify(l));initializeGrowth(restored);assert.equal(vehiclesFor(restored)[1].cars,2);assert.equal(restored.active[0].vehicleCapacityTons,40);
});

test('manual dispatch immediately settles and frees formation, preserving remaining offer and actual load',()=>{
 const l={balance:0,earned:0,transportMinutes:0,completedTons:0,vehicleCount:1,active:[],seq:1,offers:[{id:1,name:'화물',quantityTons:25,remainingTons:25,minutes:30,total:10000}]};
 initializeGrowth(l);
 const reward=m=>m.total*m.loadTons/10;
 const a=completeInstant(l,0,100,1,reward,m=>instantGross(m,100),100000);
 assert.equal(a.trip.loadTons,10);assert.equal(a.paid,10000);assert.equal(l.active.length,0);assert.equal(freeVehicles(l),1);assert.equal(l.completedTons,10);
 completeInstant(l,0,100,1,reward,m=>instantGross(m,100),100000);
 const last=completeInstant(l,0,100,1,reward,m=>instantGross(m,100),100000);
 assert.equal(last.trip.loadTons,5);assert.equal(last.paid,5000);assert.equal(l.balance,25000);assert.equal(l.completedTons,25);
 assert.equal(l.offers.length,0);assert.equal(settleCompleted(l,100,reward,100000),false);
});
test('manual long special jobs remove waiting premium, legacy dispatched trip remains unchanged',()=>{
 const l={balance:0,earned:0,transportMinutes:0,completedTons:0,vehicleCount:2,fleet:[{id:1,modelId:'platform10',cars:1},{id:2,modelId:'platform10',cars:1}],active:[{id:1,vehicleId:2,loadTons:10,minutes:30,end:200,total:10000}],seq:2,offers:[{id:2,quantityTons:100,remainingTons:100,minutes:4350,total:435000}]};
 const a=completeInstant(l,0,100,1,m=>m.total,m=>instantGross(m,100),100000);
 assert.equal(a.paid,3000);assert.equal(l.active.length,1);assert.equal(l.active[0].end,200);assert.equal(l.active[0].total,10000);
 assert.equal(settleCompleted(l,200,m=>m.total,100000),true);assert.equal(l.balance,13000);
});
test('instant mission list replenishes only from available server offers',()=>{
 const l={offers:[{id:1}]};let supply=2;
 assert.equal(refillInstantOffers(l,()=>({id:--supply+2}),()=>supply>0),true);
 assert.equal(l.offers.length,3);
 assert.equal(refillInstantOffers(l,()=>{throw Error('no supply')},()=>false),false);
});
