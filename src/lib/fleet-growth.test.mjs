import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeGrowth,vehicleCountFor,personalLevelFor,vehicleCostFor,buyVehicle,freeVehicles,settleCompleted} from './fleet-growth.mjs';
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
