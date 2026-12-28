import test from 'node:test';
import assert from 'node:assert/strict';
import {freshEstate,settleEstate} from './property-market.mjs';
import {learnSkill,skillPoints,personalLevel} from './property-skills.mjs';
import {starterJobs,acceptJob,jobSlots,jobQuote,JOB_MS} from './property-jobs.mjs';
const at=JOB_MS*100000;
test('start at zero, accept one job, offline settlement pays exactly once',()=>{
 const s=freshEstate(),jobs=starterJobs(at).jobs;assert.equal(s.cash,0);assert.equal(jobSlots(s),1);
 assert.ok(acceptJob(s,jobs[0].id,at));assert.equal(s.cash,0);
 assert.equal(acceptJob(s,jobs[1].id,at),false);const j=s.jobsActive[0];
 assert.equal(settleEstate(s,j.end-1),false);assert.ok(settleEstate(s,j.end));
 assert.equal(s.cash,j.pay);assert.equal(s.experience,2);assert.equal('jobsCompleted' in s,false);assert.equal('jobEarnings' in s,false);assert.equal(settleEstate(s,j.end+100),false);
});
test('five completed jobs earn a free point; pay, time, and concurrency can be upgraded independently',()=>{
 const s=freshEstate();s.experience=10;
 assert.equal(personalLevel(s),2);assert.equal(skillPoints(s),1);assert.ok(learnSkill(s,'jobPay'));assert.equal(skillPoints(s),0);
 const j=starterJobs(at).jobs[0];assert.equal(jobQuote(s,j).pay,Math.round(j.pay*1.1));
 s.experience=20;assert.ok(learnSkill(s,'jobSlots'));assert.equal(jobSlots(s),2);
 s.experience=30;assert.ok(learnSkill(s,'jobSpeed'));assert.equal(jobQuote(s,j).minutes,j.minutes*95/100);
 const board=starterJobs(at);assert.ok(acceptJob(s,board.jobs[0].id,at));assert.ok(acceptJob(s,board.jobs[1].id,at));assert.equal(acceptJob(s,board.jobs[2].id,at),false);
});
