import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {normalizeGrowth,skillPoints,personalLevel,xpProgress} from './property-skills.mjs';
import {settleEstate} from './property-market.mjs';
test('migration preserves combined partial growth, money, skill allocations and running jobs',()=>{
 const state={cash:3000000,owned:[{id:'asset'}],transactions:3,jobsCompleted:4,jobEarnings:123000,lastJob:{name:'old'},skills:{capacity:1},jobsActive:[{id:'running',pay:120000,end:100}],jobClaims:['running']};
 const level=personalLevel(state),points=skillPoints(state);assert.equal(normalizeGrowth(state),true);
 assert.equal(state.experience,23);assert.equal(personalLevel(state),level);assert.equal(skillPoints(state),points);assert.equal(xpProgress(state),3);
 assert.equal(state.cash,3000000);assert.equal(state.jobsActive.length,1);assert.equal(state.independent,true);
 for(const key of ['transactions','jobsCompleted','jobEarnings','lastJob'])assert.equal(key in state,false);
 assert.equal(normalizeGrowth(state),false);
 // Finish the migrated active job once; retained claims are only for the current board.
 state.owned=[];assert.ok(settleEstate(state,100));assert.equal(state.cash,3120000);assert.equal(state.experience,25);assert.equal(settleEstate(state,101),false);
});
test('D1 migration removes legacy aggregate fields from both account and legacy JSON once',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE property_accounts(user_id TEXT PRIMARY KEY,state TEXT,revision INTEGER);CREATE TABLE playboard_saves(user_id TEXT PRIMARY KEY,payload TEXT,revision INTEGER);');
 const state={cash:5,owned:[],transactions:3,jobsCompleted:4,jobEarnings:50,lastJob:{name:'a'},skills:{capacity:1}};
 db.prepare('INSERT INTO property_accounts VALUES(?,?,?)').run('a',JSON.stringify(state),5);
 db.prepare('INSERT INTO playboard_saves VALUES(?,?,?)').run('a',JSON.stringify({propertyGame:state,other:'keep'}),6);
 const sql=readFileSync(new URL('../migrations/0092_property_experience.sql',import.meta.url),'utf8');
 db.exec(sql);db.exec(sql);
 const a=db.prepare('SELECT state,revision FROM property_accounts').get(),b=db.prepare('SELECT payload,revision FROM playboard_saves').get();
 assert.equal(a.revision,6);assert.equal(b.revision,7);
 const expected={cash:5,owned:[],skills:{capacity:1},experience:23,independent:true};
 assert.deepEqual(JSON.parse(a.state),expected);assert.deepEqual(JSON.parse(b.payload),{propertyGame:expected,other:'keep'});
});
