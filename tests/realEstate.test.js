import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createEstate,market,estateAction,settleEstate,repairQuote,rentQuote,depositQuote,depositHeld,MARKET_INTERVAL,RENT_PERIOD,nextEstateEvent,upgradeQuote} from '../src/lib/realEstate.js'
import {createFunds,debit,credit} from '../src/lib/funds.js'
const t=Date.parse('2026-12-24T08:00:00+09:00'),DAY=86400000
const rich=()=>createEstate('test-world',t,'100000000000')
const buy=s=>{const m=market(s,t)[0];estateAction(s,t,'buy',m.id);return s.owned[0]}
test('market stable within time window, expires and renews without stored catalog',()=>{
 const s=rich(),m=market(s,t)
 assert.equal(m.length,6);assert.deepEqual(m,market(s,t+1000))
 assert.equal(market(s,t+MARKET_INTERVAL).length,6)
 assert.ok(!market(s,t+MARKET_INTERVAL).some(x=>x.id===m.at(-1).id))
 assert.ok(m.every(x=>x.units>=1&&x.price>0&&x.interior>=25))
})
test('purchase deducts cash once and asset remains after market expires',()=>{
 const s=rich(),before=BigInt(s.funds.balance),m=market(s,t)[0]
 const p=buy(s);assert.equal(BigInt(s.funds.balance),before-BigInt(m.price))
 assert.throws(()=>estateAction(s,t,'buy',m.id))
 settleEstate(s,t+DAY)
 assert.equal(p.id,s.owned[0].id);assert.ok(!s.purchased.length)
 assert.equal(BigInt(s.funds.balance),before-BigInt(m.price))
})
test('insufficient funds prevent purchase without negative balance',()=>{
 const s=createEstate('test-world',t,'0')
 assert.throws(()=>estateAction(s,t,'buy',market(s,t)[0].id))
 assert.equal(s.funds.balance,'0');assert.equal(s.owned.length,0)
})
test('maintenance and interior separately improve value and settle once',()=>{
 const s=rich(),p=buy(s),d=p.durability,i=p.interior,v=p.value
 const q=repairQuote(p,s.contractor)
 estateAction(s,t,'repair',p.id);assert.equal(p.status,'repair')
 assert.equal(nextEstateEvent(s,t)<=p.endsAt,true)
 settleEstate(s,p.endsAt);assert.equal(p.durability,d+q.points);assert.equal(p.interior,i);assert.ok(p.value>v)
 const at=t+DAY
 estateAction(s,at,'interior',p.id)
 settleEstate(s,p.endsAt);assert.ok(p.interior>i);assert.equal(s.contractor.completed,2)
 settleEstate(s,at+DAY);assert.equal(s.contractor.completed,2)
 const cost=upgradeQuote(s.contractor).cost,b=BigInt(s.funds.balance)
 estateAction(s,at+DAY,'upgrade')
 assert.equal(s.contractor.level,2);assert.equal(BigInt(s.funds.balance),b-BigInt(cost))
})
test('rent terms affect new leases, deposit not income, offline rent settles once',()=>{
 const s=rich(),p=buy(s),start=BigInt(s.funds.balance)
 estateAction(s,t,'rent',p.id,{deposit:1000000,monthly:1000})
 settleEstate(s,t+40*DAY)
 assert.ok(p.leases.length>0&&p.leases.length<=p.units)
 assert.ok(BigInt(s.funds.balance)>start);assert.ok(depositHeld(p)>0n)
 assert.ok(p.leases.every(l=>l.monthly===1000))
 const cash=s.funds.balance;settleEstate(s,t+40*DAY);assert.equal(s.funds.balance,cash)
 estateAction(s,t+40*DAY,'adjustRent',p.id,{deposit:2000000,monthly:2000})
 assert.ok(p.leases.every(l=>l.monthly===1000));assert.equal(p.terms.monthly,2000)
 estateAction(s,t+40*DAY,'stopRent',p.id)
 settleEstate(s,t+500*DAY);assert.equal(p.status,'held');assert.equal(depositHeld(p),0n)
})
test('sale completes once and removes the sold asset',()=>{
 const s=rich(),p=buy(s),b=BigInt(s.funds.balance)
 estateAction(s,t,'sell',p.id,{price:Math.round(p.value*.5)})
 const amount=BigInt(p.ask),end=t+100*DAY
 settleEstate(s,end);assert.equal(BigInt(s.funds.balance),b+amount)
 assert.equal(s.owned.length,0);assert.equal(s.soldCount,1)
 settleEstate(s,end+DAY);assert.equal(BigInt(s.funds.balance),b+amount)
})
test('funds retain exact won for large amounts',()=>{
 const f=createFunds('1000000000000000000000000')
 debit(f,1);credit(f,2);assert.equal(f.balance,'1000000000000000000000001')
})
test('purchase negotiation produces a stable counter offer and settles only once',()=>{
 const s=rich(),m=market(s,t)[0]
 const offer=Math.floor(m.price*.65),before=BigInt(s.funds.balance)
 estateAction(s,t,'offer',m.id,{price:offer})
 assert.ok(s.negotiations[m.id]);const counter=s.negotiations[m.id].price
 assert.equal(s.funds.balance,String(before))
 estateAction(s,t,'acceptCounter',m.id)
 assert.equal(BigInt(s.funds.balance),before-BigInt(counter));assert.equal(s.owned[0].price,counter)
 assert.throws(()=>estateAction(s,t,'acceptCounter',m.id))
})
test('low purchase offer may be rejected without spending money',()=>{
 const s=rich(),m=market(s,t)[0],cash=s.funds.balance
 estateAction(s,t,'offer',m.id,{price:10000})
 assert.equal(s.funds.balance,cash);assert.equal(s.owned.length,0)
 assert.ok(!market(s,t).find(x=>x.id===m.id))
})
test('expensive sale has lower demand but can sell over time; buyer offer expires',()=>{
 const expensive=rich(),p=buy(expensive)
 estateAction(expensive,t,'sell',p.id,{price:p.value*2})
 const cheap=rich(),q=buy(cheap)
 estateAction(cheap,t,'sell',q.id,{price:Math.floor(q.value*.7)})
 settleEstate(cheap,t+30*DAY)
 assert.equal(cheap.soldCount,1)
 settleEstate(expensive,t+3650*DAY)
 assert.equal(expensive.soldCount,1)
})
