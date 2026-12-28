import test from 'node:test';
import assert from 'node:assert/strict';
import {REGIONS,missionBatch} from './mission-catalog.mjs';
test('server missions have distinct fixed origin/destination, distance, quantity and payout',()=>{
 const batch=missionBatch();
 assert.equal(batch.length,256);
 for(const m of batch){
  assert.notEqual(m.origin,m.destination);assert.ok(REGIONS.some(r=>r[0]===m.origin)&&REGIONS.some(r=>r[0]===m.destination));
  assert.ok(m.distanceKm>0&&m.minutes>=5&&m.quantityTons>=100&&m.quantityTons<=1000&&m.total>0);
  assert.equal(m.routeType,m.distanceKm<75?'단거리':m.distanceKm<300?'중거리':'장거리');
 }
 assert.equal(missionBatch(1,()=>0)[0].origin,REGIONS[0][0]);
 assert.notEqual(missionBatch(1,()=>0)[0].origin,missionBatch(1,()=>0)[0].destination);
});
