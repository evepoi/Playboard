import {skillRank,addExperience,JOB_XP} from './property-skills.mjs';
export const JOB_MS=15*60*1000;
const MINUTE=60000;
const types=[
 ['매물 서류 정리','매물의 기초 자료를 정리해 중개 사무소에 전달합니다.',5,60000],
 ['현장 매물 조사','위치와 시설 현황을 확인하고 조사 보고서를 제출합니다.',10,120000],
 ['임대 문의 응대','입주 희망자의 문의를 모아 임대 담당자에게 전달합니다.',15,190000],
 ['중개 업무 보조','매매 계약에 필요한 기본 자료와 방문 일정을 정리합니다.',20,260000],
 ['건물 관리 점검','건물 관리 기록과 필요한 수리 항목을 확인합니다.',12,150000],
 ['매물 광고 작성','건물 정보와 사진을 정리해 매물 광고를 준비합니다.',8,100000]
];
export const jobCycle=at=>Math.floor(at/JOB_MS);
export function starterJobs(at){
 const cycle=jobCycle(at),nextAt=(cycle+1)*JOB_MS;
 const jobs=Array.from({length:4},(_,i)=>{
  const [name,description,minutes,pay]=types[(cycle+i)%types.length];
  return {id:'work-'+cycle+'-'+i,name,description,minutes,pay};
 });
 return {cycle,nextAt,serverTime:at,jobs};
}
export const jobSlots=s=>1+skillRank(s,'jobSlots');
export const activeJobs=s=>Array.isArray(s?.jobsActive)?s.jobsActive:[];
export const jobQuote=(s,j)=>({pay:Math.round(j.pay*(1+skillRank(s,'jobPay')*.1)),minutes:Math.max(1,j.minutes*(100-5*skillRank(s,'jobSpeed'))/100)});
export function visibleJobs(s,board,at){
 if(!board||board.cycle!==jobCycle(at))return [];
 const claimed=s.jobCycle===board.cycle?(s.jobClaims??[]):[];
 return board.jobs.filter(j=>!claimed.includes(j.id));
}
export function settleJobs(s,at){
 const active=activeJobs(s),done=active.filter(j=>j.end<=at);
 let changed=false;
 if(s.jobCycle!==jobCycle(at)&&Array.isArray(s.jobClaims)&&s.jobClaims.length){s.jobCycle=null;s.jobClaims=[];changed=true}
 if(!done.length)return changed;
 s.cash+=done.reduce((sum,j)=>sum+j.pay,0);addExperience(s,done.length*JOB_XP);
 s.jobsActive=active.filter(j=>j.end>at);return true;
}
export function acceptJob(s,id,at){
 settleJobs(s,at);const board=starterJobs(at),j=visibleJobs(s,board,at).find(x=>x.id===id);
 if(!j||activeJobs(s).length>=jobSlots(s))return false;
 if(s.jobCycle!==board.cycle){s.jobCycle=board.cycle;s.jobClaims=[]}
 s.jobClaims.push(j.id);const q=jobQuote(s,j);
 s.jobsActive=[...activeJobs(s),{id:j.id,name:j.name,pay:q.pay,minutes:q.minutes,start:at,end:at+q.minutes*MINUTE}];return true;
}
