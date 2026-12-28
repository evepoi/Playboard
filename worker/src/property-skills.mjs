// Free-choice personal progression. Each completed purchase or sale earns one transaction.
export const SKILLS=[
 {id:'jobPay',name:'외주 전문성',description:'랭크마다 외주 보수 +10%',max:10},
 {id:'jobSpeed',name:'업무 효율',description:'랭크마다 외주 소요시간 5% 단축',max:5},
 {id:'jobSlots',name:'외주 관리',description:'랭크마다 동시 업무 +1건',max:2},
 {id:'capacity',name:'보유 한도',description:'보유 가능 매물 +2건',max:24},
 {id:'residential',name:'주거용 거래',description:'빌라·아파트 거래 자격',max:1,types:['빌라','아파트']},
 {id:'commercial',name:'상업용 거래',description:'상가·상가 건물 거래 자격',max:1,types:['상가','상가 건물']},
 {id:'industrial',name:'산업용 거래',description:'창고·공장 거래 자격',max:1,types:['소형 창고','공장']},
 {id:'office',name:'업무용 거래',description:'업무시설·빌딩 거래 자격',max:1,types:['업무시설','빌딩']},
 {id:'land',name:'개발 토지 거래',description:'개발용지 거래 자격',max:1,types:['개발용지']},
 {id:'appraisal',name:'감정 능력',description:'매물의 감정가와 예상 차익 열람',max:1},
 {id:'repair',name:'수리 계약',description:'랭크마다 수리비 5% 절감',max:5},
 {id:'remodel',name:'리모델링 계약',description:'랭크마다 리모델링비 5% 절감',max:5},
 {id:'negotiation',name:'거래 협상',description:'NPC·유저 가격 협상',max:0},
 {id:'rights',name:'권리 분석',description:'근저당·권리관계 확인',max:0},
 {id:'auction',name:'경·공매',description:'경매 및 공매 거래',max:0},
 {id:'bank',name:'금융',description:'은행 대출 및 부채 분석',max:0}
];
export const skillRank=(s,id)=>Math.max(0,Math.min(SKILLS.find(x=>x.id===id)?.max??0,Number.isSafeInteger(s?.skills?.[id])?s.skills[id]:0));
export const personalLevel=s=>1+Math.floor(Math.max(0,Number.isFinite(s?.transactions)?s.transactions:0)/2+Math.max(0,Number.isFinite(s?.jobsCompleted)?s.jobsCompleted:0)/5);
export const skillPoints=s=>Math.max(0,personalLevel(s)-1-SKILLS.reduce((n,k)=>n+skillRank(s,k.id),0));
export const ownedLimit=s=>Math.min(50,3+2*skillRank(s,'capacity'));
export function canBuyType(s,type){return ['원룸','소규모 토지'].includes(type)||SKILLS.some(k=>k.types?.includes(type)&&skillRank(s,k.id)>0)}
export function learnSkill(s,id){
 const skill=SKILLS.find(k=>k.id===id),rank=skillRank(s,id);
 if(!skill||rank>=skill.max||skillPoints(s)<1)return false;
 s.skills={...s.skills,[id]:rank+1};return true;
}
export const repairPrice=(p,s)=>Math.ceil((p.renovationCost||0)*(1-skillRank(s,'repair')*.05));
