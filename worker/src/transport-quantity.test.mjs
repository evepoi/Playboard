import test from 'node:test';
import assert from 'node:assert/strict';
import {randomOfferTons,offerTons,remainingTons,nextLoadTons,tripGross,claimLoad} from './transport-quantity.mjs';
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
