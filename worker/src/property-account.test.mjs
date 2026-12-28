import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker from './index.js';
import {readFileSync} from 'node:fs';
import {accountState,propertyAction,sharedMarket} from './property-account.mjs';
import {starterJobs} from './property-jobs.mjs';
import {MARKET_MS,RENT_MS,propertyMarket,freshEstate,purchaseCost,saleNet,upgradeQuote,gradeFor} from './property-market.mjs';
const TEST_CASH=30000000;
function database(funded=true){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE playboard_saves(user_id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE playboard_control(user_id TEXT PRIMARY KEY,holder TEXT,expires_at INTEGER);');
 sql.exec(readFileSync(new URL('../migrations/0090_property_market.sql',import.meta.url),'utf8'));
 const db={prepare(query){let args=[];return {bind(...values){args=values;return this},first(){return sql.prepare(query).get(...args)},all(){return {results:sql.prepare(query).all(...args)}},run(){return sql.prepare(query).run(...args)}}},async batch(stmts){sql.exec('BEGIN');try{for(const s of stmts)s.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 for(const id of ['seller','buyer','other']){sql.prepare('INSERT INTO playboard_control VALUES(?,?,?)').run(id,id+'-holder',Number.MAX_SAFE_INTEGER);if(funded)sql.prepare('INSERT INTO property_accounts VALUES(?,?,0)').run(id,JSON.stringify({...freshEstate(),cash:TEST_CASH}));}
 return {db,sql};
}
const at=MARKET_MS*100000;
async function listing(db){
 const p=propertyMarket(at).listings[0];
 assert.ok((await propertyAction(db,'seller','seller-holder','buy',p.id,null,at)).ok);
 const result=await propertyAction(db,'seller','seller-holder','list',p.id,p.appraisal,at);
 assert.ok(result.ok);
 return {p,sale:result.state.owned[0].sale};
}
test('legacy property game migrates exactly once, never resets transport save',async()=>{
 const {db,sql}=database(false),legacy=freshEstate();legacy.cash=12345678;
 sql.prepare('INSERT INTO playboard_saves VALUES(?,?)').run('seller',JSON.stringify({logistics:{balance:765},propertyGame:legacy}));
 assert.equal((await accountState(db,'seller',at)).state.cash,12345678);
 sql.prepare('UPDATE playboard_saves SET payload=? WHERE user_id=?').run(JSON.stringify({logistics:{balance:100},propertyGame:freshEstate()}),'seller');
 assert.equal((await accountState(db,'seller',at)).state.cash,12345678);
 assert.equal(JSON.parse(sql.prepare('SELECT payload FROM playboard_saves WHERE user_id=?').get('seller').payload).logistics.balance,100);
});
test('listed building visible anonymously, one buyer only and seller paid once on return',async()=>{
 const {db}=database(),{p,sale}=await listing(db);
 const market=await sharedMarket(db,at+1),entry=market.listings.find(x=>x.id===sale.id);
 assert.equal(entry.source,'player');assert.equal(entry.seller,undefined);assert.equal(entry.asking,p.appraisal);
 const before=(await accountState(db,'seller',at+1)).state.cash;
 assert.equal((await propertyAction(db,'seller','seller-holder','buy',sale.id,null,at+2)).ok,false);
 const outcomes=await Promise.all([propertyAction(db,'buyer','buyer-holder','buy',sale.id,null,at+3),propertyAction(db,'other','other-holder','buy',sale.id,null,at+3)]);
 assert.equal(outcomes.filter(x=>x.ok).length,1);
 assert.equal(outcomes.find(x=>x.ok).state.cash,TEST_CASH-purchaseCost(entry));
 assert.equal((await sharedMarket(db,at+4)).listings.some(x=>x.id===sale.id),false);
 const settled=await accountState(db,'seller',at+4);assert.equal(settled.state.owned.length,0);assert.equal(settled.state.cash,before+saleNet(p.appraisal));
 assert.equal((await accountState(db,'seller',at+5)).state.cash,settled.state.cash);
});
test('NPC closes expired sale and rent stops at exact close; cancel prevents sale',async()=>{
 const {db}=database(),p=propertyMarket(at).listings[0];
 await propertyAction(db,'seller','seller-holder','buy',p.id,null,at);
 await propertyAction(db,'seller','seller-holder','rentStart',p.id,null,at);
 let res=await propertyAction(db,'seller','seller-holder','list',p.id,p.appraisal,at);
 let sale=res.state.owned[0].sale;assert.ok((await propertyAction(db,'seller','seller-holder','cancel',p.id,null,at+1)).ok);
 assert.equal((await sharedMarket(db,at+2)).listings.some(x=>x.id===sale.id),false);
 res=await propertyAction(db,'seller','seller-holder','list',p.id,p.appraisal,at+2);sale=res.state.owned[0].sale;
 assert.equal((await sharedMarket(db,sale.closeAt)).listings.some(x=>x.id===sale.id),false);
 const done=await accountState(db,'seller',sale.closeAt+RENT_MS*10);
 assert.equal(done.state.owned.length,0);assert.equal(done.state.saleTotal,saleNet(p.appraisal));
 assert.equal((await accountState(db,'seller',sale.closeAt+RENT_MS*12)).state.cash,done.state.cash);
});
test('two authorized sessions of the same account can simultaneously act; unauthenticated access denied',async()=>{
 const {db,sql}=database();
 sql.exec('CREATE TABLE playboard_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at INTEGER);');
 const firstToken=crypto.randomUUID()+crypto.randomUUID(),secondToken=crypto.randomUUID()+crypto.randomUUID(),now=Date.now();
 for(const token of [firstToken,secondToken])sql.prepare('INSERT INTO playboard_sessions VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),'seller',now+600000);
 const request=(path,token,body)=>worker.fetch(new Request('https://playboard.test'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB:db});
 const m=propertyMarket(now),ids=m.listings.filter(p=>p.type==='원룸'||p.type==='소규모 토지').slice(0,2);
 assert.equal((await request('/api/property/action',null,{action:'buy',id:ids[0].id})).status,401);
 const outcomes=await Promise.all([request('/api/property/action',firstToken,{action:'buy',id:ids[0].id}),request('/api/property/action',secondToken,{action:'buy',id:ids[1].id})]);
 assert.equal(outcomes[0].status,200);assert.equal(outcomes[1].status,200);
 const data=await Promise.all(outcomes.map(r=>r.json()));assert.ok(data.every(x=>x.ok));
 const state=(await (await request('/api/property/state',firstToken)).json()).state;
 assert.equal(state.owned.length,2);assert.equal(state.cash,TEST_CASH-ids.reduce((n,p)=>n+purchaseCost(p),0));assert.equal(state.experience,10);
 const loaded=await (await request('/api/property/state',secondToken)).json();assert.deepEqual(loaded.state,state);
 const duplicate=await (await request('/api/property/action',secondToken,{action:'buy',id:ids[0].id})).json();assert.equal(duplicate.ok,false);
 const control=await Promise.all([request('/api/control',firstToken,{}),request('/api/control',secondToken,{})]);assert.ok((await Promise.all(control.map(r=>r.json()))).every(x=>x.writable));
});
test('same account cannot spend same skill rank twice across devices, but independent actions can succeed',async()=>{
 const {db,sql}=database();const state={...freshEstate(),cash:TEST_CASH,experience:20};
 sql.prepare('UPDATE property_accounts SET state=? WHERE user_id=?').run(JSON.stringify(state),'seller');
 const attempts=await Promise.all([propertyAction(db,'seller','device-a','learn','capacity',null,at,{expectedRank:0}),propertyAction(db,'seller','device-b','learn','capacity',null,at,{expectedRank:0})]);
 assert.equal(attempts.filter(x=>x.ok).length,1);
 const after=await accountState(db,'seller',at);assert.equal(after.state.skills.capacity,1);
});
test('server upgrade charges once then preserves grade when another user buys',async()=>{
 const {db}=database(),p=propertyMarket(at).listings[0];
 await propertyAction(db,'seller','seller-holder','buy',p.id,null,at);
 const before=await accountState(db,'seller',at),q=upgradeQuote(before.state.owned[0]);
 // Ensure cash for an affordable low-end property.
 const started=await propertyAction(db,'seller','seller-holder','upgrade',p.id,null,at);
 assert.ok(started.ok);assert.equal(started.state.cash,before.state.cash-q.cost);
 const finish=at+q.minutes*60000,done=await accountState(db,'seller',finish);
 assert.equal(gradeFor(done.state.owned[0]),1);assert.equal(done.state.owned[0].appraisal,q.value);
 const listed=await propertyAction(db,'seller','seller-holder','list',p.id,q.value,finish);
 assert.ok(listed.ok);
 const sale=listed.state.owned[0].sale,entry=(await sharedMarket(db,finish)).listings.find(x=>x.id===sale.id);
 assert.equal(entry.grade,1);
 const bought=await propertyAction(db,'buyer','buyer-holder','buy',sale.id,null,finish+1);
 assert.ok(bought.ok);assert.equal(gradeFor(bought.state.owned[0]),1);
});

test('server initial market is shared, one NPC property cannot be bought by two users',async()=>{
 const {db}=database(),p=propertyMarket(at).listings[0];
 const results=await Promise.all([propertyAction(db,'seller','seller-holder','buy',p.id,null,at),propertyAction(db,'buyer','buyer-holder','buy',p.id,null,at)]);
 assert.equal(results.filter(x=>x.ok).length,1);
 assert.equal((await sharedMarket(db,at+1)).listings.some(x=>x.id===p.id),false);
 assert.equal((await sharedMarket(db,at+MARKET_MS)).listings.some(x=>x.id===p.id),false);
});
test('server enforces property type skill before purchase and spends earned points once',async()=>{
 const {db}=database(),m=propertyMarket(at),advanced=m.listings.find(p=>p.type==='빌라'||p.type==='아파트');
 assert.ok(advanced);assert.equal((await propertyAction(db,'seller','seller-holder','buy',advanced.id,null,at)).ok,false);
 assert.equal((await propertyAction(db,'seller','seller-holder','learn','residential',null,at)).ok,false);
 assert.ok((await propertyAction(db,'seller','seller-holder','buy',m.listings[0].id,null,at)).ok);
 assert.ok((await propertyAction(db,'seller','seller-holder','buy',m.listings[1].id,null,at)).ok);
 const learned=await propertyAction(db,'seller','seller-holder','learn','residential',null,at);assert.ok(learned.ok);
 assert.equal(learned.state.skills.residential,1);
 assert.equal((await propertyAction(db,'seller','seller-holder','learn','capacity',null,at)).ok,false);
});

test('new account begins with zero, server work completion pays once offline and cannot exceed slots',async()=>{
 const {db}=database(false),initial=await accountState(db,'seller',at);assert.equal(initial.state.cash,0);
 const jobs=starterJobs(at).jobs;
 const accepted=await propertyAction(db,'seller','seller-holder','job',jobs[0].id,null,at);assert.ok(accepted.ok);assert.equal(accepted.state.cash,0);
 assert.equal((await propertyAction(db,'seller','seller-holder','job',jobs[1].id,null,at)).ok,false);
 const j=accepted.state.jobsActive[0],done=await accountState(db,'seller',j.end);
 assert.equal(done.state.cash,j.pay);assert.equal(done.state.experience,2);assert.equal('jobsCompleted' in done.state,false);
 assert.equal((await accountState(db,'seller',j.end+1)).state.cash,j.pay);
 assert.equal((await propertyAction(db,'seller','seller-holder','job',jobs[0].id,null,j.end)).ok,false);
 assert.equal((await accountState(db,'buyer',at)).state.cash,0);
});
