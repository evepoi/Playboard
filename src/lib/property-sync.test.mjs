import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldApplyRevision} from './property-sync.mjs';
test('initial and changed revision apply; same revision cannot flicker cards',()=>{
 assert.ok(shouldApplyRevision(-1,{state:{cash:0},revision:0}));
 assert.equal(shouldApplyRevision(0,{state:{cash:0},revision:0}),false);
 assert.ok(shouldApplyRevision(0,{state:{cash:120000},revision:1}));
});
test('a late polling response cannot overwrite a newer action',()=>{
 assert.equal(shouldApplyRevision(5,{state:{cash:0},revision:4}),false);
 assert.equal(shouldApplyRevision(5,{revision:6}),false);
 assert.equal(shouldApplyRevision(5,{state:{},revision:NaN}),false);
});
