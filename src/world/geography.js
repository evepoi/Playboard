// Deterministic lightweight world opportunities. Definitions are not player saves.
export const places=[
{id:'seoul',name:'서울',neighbors:['suwon','gimpo','incheon','namyangju'],fields:['technology','retail','food','services']},
{id:'suwon',name:'수원',neighbors:['seoul','incheon'],fields:['manufacturing','technology','food']},
{id:'gimpo',name:'김포',neighbors:['seoul','incheon'],fields:['logistics','retail']},
{id:'incheon',name:'인천',neighbors:['seoul','suwon','gimpo'],fields:['logistics','hospitality','retail']},
{id:'namyangju',name:'남양주',neighbors:['seoul'],fields:['agriculture','logistics','services']}
]
export const hubs=[
{id:'gimpo-airport',name:'김포공항',region:'gimpo',fields:['logistics','hospitality','food','retail']},
{id:'incheon-airport',name:'인천공항',region:'incheon',fields:['logistics','hospitality','food','retail']}
]
const surnames=['김','이','박','최','정','강','윤','한'],given=['서윤','지우','민준','하린','도현','수빈','지훈','유진']
export function extraFor(field,seed){const n=Math.abs(seed|0);return {id:'extra-'+field+'-'+n,name:surnames[n%8]+given[Math.floor(n/8)%8],field,experience:0}}
export function optionsFor(region){return places.find(p=>p.id===region)?.neighbors||[]}
export function moveTo(state,destination,now=Date.now()){
 if(state.active||!optionsFor(state.region||'seoul').includes(destination))return state
 const minutes=destination==='incheon'?75:destination==='suwon'?65:destination==='namyangju'?55:45
 return {...state,travel:{destination,endAt:now+minutes*60000}}
}
