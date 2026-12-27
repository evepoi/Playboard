import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSave,TIME_MODEL,CUTOVER} from './time-model.mjs';
const minute=60000;
test('old clock and active mission become standard time, preserving progress and money',()=>{
 const oldGame=CUTOVER-30*365*24*60*minute;
 const old={startedAt:oldGame,realStart:CUTOVER,clockAnchor:{real:CUTOVER,game:oldGame},logistics:{balance:450,transportMinutes:100,level:2,nextOffer:oldGame+5*minute,autoCursor:oldGame,offers:[{id:1,expires:oldGame+10*minute}],active:[{id:2,minutes:60,start:oldGame-15*minute,end:oldGame+45*minute}]}};
 const save=normalizeSave(old,CUTOVER);
 assert.equal(save.timeModel,TIME_MODEL);
 for(const k of ['startedAt','realStart','clockAnchor'])assert.ok(!(k in save));
 assert.equal(save.logistics.balance,450);
 assert.equal(save.logistics.transportMinutes,100);
 assert.equal(save.logistics.active[0].start,CUTOVER-15*minute);
 assert.equal(save.logistics.active[0].end,CUTOVER+45*minute);
 assert.equal(save.logistics.offers[0].expires,CUTOVER+10*minute);
 assert.equal(save.logistics.nextOffer,CUTOVER+5*minute);
 assert.equal(save.logistics.autoCursor,CUTOVER);
 assert.deepEqual(normalizeSave(save,CUTOVER+10*minute),save);
 assert.ok(old.clockAnchor);
});
test('standard-time save stays fixed and removes rogue world clock fields',()=>{
 const save={timeModel:TIME_MODEL,clockAnchor:{real:1,game:2},realStart:0,startedAt:0,logistics:{active:[{start:1,end:2}]}};
 assert.deepEqual(normalizeSave(save,CUTOVER),{timeModel:TIME_MODEL,logistics:save.logistics});
});
test('old real-time saves retain timestamps, fresh saves contain no world time',()=>{
 const logistics={active:[{start:CUTOVER,end:CUTOVER+minute}]};
 assert.deepEqual(normalizeSave({startedAt:CUTOVER,realStart:CUTOVER,logistics},CUTOVER),{timeModel:TIME_MODEL,logistics});
 assert.deepEqual(normalizeSave({},CUTOVER),{timeModel:TIME_MODEL});
});
