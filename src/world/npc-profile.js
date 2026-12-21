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
export function encounterNPC(region,field,seed=0){
 const n=Math.abs(Number(seed)||0),id='encounter-'+region+'-'+field+'-'+n
 return {id,name:surnames[n%8]+given[Math.floor(n/8)%8],age:22+n%27,gender:n%2?'남성':'여성',region,field,occupation:field,skillLevel:0,affinity:0,relationshipStatus:'초면',firstMetAt:new Date().toISOString()}
}
export function enrichWorker(worker,region,field){
 if(!worker)return null
 const n=worker.id.split('-').reduce((a,s)=>a+s.length,0)
 return {...encounterNPC(region,field,n),...worker,region,field,occupation:field,age:22+n%27,gender:n%2?'남성':'여성'}
}
