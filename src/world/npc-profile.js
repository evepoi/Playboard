// Lightweight NPC presentation data. World state remains in playboard-world-loop-v1.
export const PROFILE_KEY='playboard-player-profile-v1'
export function normalizeProfile(input){
 const name=String(input.name||'').trim().slice(0,60)
 if(!name)throw Error('이름을 입력해 주세요.')
 const age=input.age===''||input.age==null?null:Number(input.age)
 if(age!==null&&(!Number.isInteger(age)||age<0||age>130))throw Error('나이를 확인해 주세요.')
 return {name,age,gender:String(input.gender||'').trim().slice(0,30),occupation:String(input.occupation||'').trim().slice(0,60)}
}
const surnames=['김','이','박','최','정','강','윤','한']
const given=['서윤','지우','민준','하린','도현','수빈','지훈','유진']
// Family is a baseline relationship, not a mortality or medical simulation.
export function birthMonthForAge(age,now=new Date()){
 const year=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric'}).format(now))
 const month=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',month:'numeric'}).format(now))
 return {birthYear:year-age,birthMonth:month}
}
export function ageFromBirth(birthYear,birthMonth,now=new Date()){
 const year=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',year:'numeric'}).format(now))
 const month=Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Seoul',month:'numeric'}).format(now))
 return Math.max(0,year-Number(birthYear)-(month<Number(birthMonth)?1:0))
}
export function basicFamily(id,region,age){
 const householdId='household-'+id
 const parentIds=[householdId+'-parent-1',householdId+'-parent-2']
 return {householdId,parentIds,livesWithParentIds:age<13?[...parentIds]:[],parentStatus:'alive',medicalEvents:[]}
}
export function encounterNPC(region,field,seed=0){
 const n=Math.abs(Number(seed)||0),id='encounter-'+region+'-'+field+'-'+n
 const age=8+n%55,birth=birthMonthForAge(age)
 return {id,name:surnames[n%8]+given[Math.floor(n/8)%8],age,...birth,...basicFamily(id,region,age),gender:n%2?'남성':'여성',region,field,occupation:field,skillLevel:0,affinity:0,relationshipStatus:'초면',firstMetAt:new Date().toISOString()}
}
export function enrichWorker(worker,region,field){
 if(!worker)return null
 const n=worker.id.split('-').reduce((a,s)=>a+s.length,0)
 const age=22+n%27,id=worker.id
 return {...encounterNPC(region,field,n),...worker,id,...birthMonthForAge(age),...basicFamily(id,region,age),region,field,occupation:field,age,gender:n%2?'남성':'여성'}
}
