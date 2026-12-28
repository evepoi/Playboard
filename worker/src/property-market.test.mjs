import test from 'node:test';
import {learnSkill,skillPoints,personalLevel,ownedLimit,canBuyType,repairPrice} from './property-skills.mjs';
import assert from 'node:assert/strict';
import {propertyMarket,marketCycle,MARKET_MS,RENT_MS,freshEstate,buyProperty,purchaseCost,visibleListings,settleEstate,renovate,toggleRent,listProperty,cancelSale,saleNet,saleWindow,sellAmount,rentPerPeriod,gradeFor,upgradeQuote,upgradeProperty,NO_NPC_AT} from './property-market.mjs';
const t=MARKET_MS*100000;
const fundedEstate=()=>({...freshEstate(),cash:30000000});
test('market persists across supply cycles and NPC listings disappear only when purchased or aged out',()=>{
 const a=propertyMarket(t),b=propertyMarket(t+1000);
 assert.deepEqual(a.listings,b.listings);assert.ok(a.listings.length>12);
 const next=propertyMarket(t+MARKET_MS);assert.ok(next.listings.some(p=>a.listings.some(x=>x.id===p.id)));
 assert.notEqual(next.listings[0].id,a.listings[0].id);assert.equal(marketCycle(t+MARKET_MS),a.cycle+1);
 const p=a.listings[0];assert.ok(!propertyMarket(p.npcAt).listings.some(x=>x.id===p.id));
});
test('purchase is instant, listing waits and settles once, same listing cannot be bought twice',()=>{
 const s=fundedEstate(),m=propertyMarket(t),p=m.listings[0],before=s.cash;
 assert.equal(buyProperty(s,p.id,t),true);
 assert.equal(s.cash,before-purchaseCost(p));assert.equal(s.owned.length,1);
 assert.equal(listProperty(s,p.id,p.appraisal,t),true);assert.equal(s.cash,before-purchaseCost(p));
 const close=s.owned[0].sale.closeAt;assert.equal(settleEstate(s,close-1),false);assert.equal(settleEstate(s,close),true);assert.equal(s.cash,before-purchaseCost(p)+sellAmount(p));assert.equal(settleEstate(s,close),false);
 assert.equal(buyProperty(s,p.id,t),false);
 assert.ok(!visibleListings(s,m,t).some(x=>x.id===p.id));
});
test('reject expired listing and insufficient funds',()=>{
 const m=propertyMarket(t),s=fundedEstate(),p=m.listings[3];
 assert.equal(buyProperty(s,p.id,p.npcAt),false);
 s.cash=0;assert.equal(buyProperty(s,m.listings[0].id,t),false);
});
test('renovation expenses deducted once, value changes after elapsed server time',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings.find(x=>x.type==='원룸'&&x.renovationCost>0);
 s.cash=100000000;assert.ok(buyProperty(s,p.id,t));
 const before=s.cash;assert.ok(renovate(s,p.id,t));assert.equal(s.cash,before-p.renovationCost);
 assert.equal(renovate(s,p.id,t),false);assert.equal(listProperty(s,p.id,p.appraisal,t),false);assert.equal(toggleRent(s,p.id,t),false);
 const saved=JSON.parse(JSON.stringify(s));assert.equal(settleEstate(saved,t+60000),false);
 assert.ok(settleEstate(saved,t+p.renovationMinutes*60000));assert.equal(saved.owned[0].appraisal,p.improvedValue);
 assert.equal(settleEstate(saved,t+p.renovationMinutes*60000),false);
});
test('offline rent accrues each full period and never pays twice',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings[0];assert.ok(buyProperty(s,p.id,t));assert.ok(toggleRent(s,p.id,t));
 const amount=rentPerPeriod(s.owned[0]),before=s.cash,saved=JSON.parse(JSON.stringify(s));
 assert.ok(settleEstate(saved,t+RENT_MS*3+100));assert.equal(saved.cash,before+amount*3);
 assert.equal(settleEstate(saved,t+RENT_MS*3+100),false);assert.ok(toggleRent(saved,p.id,t+RENT_MS*4));
 assert.equal(saved.rentTotal,amount*4);assert.equal(settleEstate(saved,t+RENT_MS*9),false);
});

test('price controls wait; cancellation preserves property and cash',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings[0];assert.ok(buyProperty(s,p.id,t));
 const before=s.cash;assert.ok(listProperty(s,p.id,Math.round(p.appraisal*.85),t));const fast=s.owned[0].sale.closeAt-t;
 assert.ok(cancelSale(s,p.id,t+1));assert.equal(s.cash,before);
 assert.ok(listProperty(s,p.id,Math.round(p.appraisal*1.25),t+1));assert.ok(s.owned[0].sale.closeAt-t>fast);
});
test('offline sale stops rent at actual settlement time',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings[0];assert.ok(buyProperty(s,p.id,t));assert.ok(toggleRent(s,p.id,t));
 assert.ok(listProperty(s,p.id,p.appraisal,t));const close=s.owned[0].sale.closeAt,amount=rentPerPeriod(s.owned[0]),before=s.cash;
 assert.ok(settleEstate(s,close+9*RENT_MS));assert.equal(s.cash,before+saleNet(p.appraisal)+Math.floor((close-t)/RENT_MS)*amount);assert.equal(s.owned.length,0);
});

test('repair restores condition without grade increase; upgrade raises grade and value once while offline',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings.find(p=>p.type==='원룸'&&p.renovationCost>0);s.cash=100000000;
 assert.ok(buyProperty(s,p.id,t));assert.ok(renovate(s,p.id,t));
 const asset=s.owned[0],done=asset.renovationEnd;assert.equal(upgradeProperty(s,p.id,t),false);
 assert.ok(settleEstate(s,done));assert.equal(gradeFor(asset),0);assert.equal(asset.condition,2);
 const q=upgradeQuote(asset),before=s.cash;
 assert.ok(upgradeProperty(s,p.id,done));assert.equal(s.cash,before-q.cost);assert.equal(gradeFor(asset),0);
 assert.equal(listProperty(s,p.id,asset.appraisal,done),false);
 const saved=JSON.parse(JSON.stringify(s));assert.ok(settleEstate(saved,done+q.minutes*60000));
 assert.equal(gradeFor(saved.owned[0]),1);assert.equal(saved.owned[0].appraisal,q.value);
 assert.equal(settleEstate(saved,done+q.minutes*60000),false);
 saved.owned[0].grade=3;assert.equal(upgradeQuote(saved.owned[0]),null);assert.equal(upgradeProperty(saved,p.id,done+q.minutes*60000),false);
});

test('new character trades only starter types, earns free-choice skills and expands holding capacity',()=>{
 const s=fundedEstate();s.cash=1000000000;
 const market=propertyMarket(t),advanced=market.listings.find(p=>p.type==='아파트'||p.type==='빌라');
 assert.ok(advanced);assert.equal(canBuyType(s,advanced.type),false);assert.equal(buyProperty(s,advanced.id,t),false);
 assert.equal(learnSkill(s,'residential'),false);assert.equal(ownedLimit(s),3);
 const starters=market.listings.filter(p=>canBuyType(s,p.type));
 assert.ok(buyProperty(s,starters[0].id,t));assert.ok(buyProperty(s,starters[1].id,t));
 assert.equal(personalLevel(s),2);assert.equal(skillPoints(s),1);assert.ok(learnSkill(s,'residential'));
 assert.ok(buyProperty(s,advanced.id,t));assert.equal(skillPoints(s),0);
 s.transactions=4;assert.ok(learnSkill(s,'capacity'));assert.equal(ownedLimit(s),5);
 assert.equal(learnSkill(s,'auction'),false);
});
test('repair discounts reduce cash cost but not building value improvement',()=>{
 const s=fundedEstate();s.cash=100000000;s.transactions=2;
 assert.ok(learnSkill(s,'repair'));
 const p=propertyMarket(t).listings.find(p=>p.type==='원룸'&&p.renovationCost>0);
 assert.ok(buyProperty(s,p.id,t));const before=s.cash;assert.ok(renovate(s,p.id,t));
 assert.equal(s.cash,before-repairPrice(p,s));assert.ok(settleEstate(s,s.owned[0].renovationEnd));assert.equal(s.owned[0].appraisal,p.improvedValue);
});
test('excessively expensive listing waits indefinitely for real player, not guaranteed NPC',()=>{
 const s=fundedEstate(),p=propertyMarket(t).listings[0];
 assert.ok(buyProperty(s,p.id,t));assert.ok(listProperty(s,p.id,Math.floor(p.appraisal*1.9),t));
 assert.equal(s.owned[0].sale.closeAt,NO_NPC_AT);assert.equal(settleEstate(s,t+10*MARKET_MS),false);
});
