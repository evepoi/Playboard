import {places,provinces,industryLevelsFor,facilitiesFor,extraFor,optionsFor,moveTo} from './geography.js'
import {evaluateCondition} from '../core/rule-engine.js'
import {applyMissionVariable} from './variable-engine.js'
export const fields=[
 ['logistics','물류',['소형 물품 배송','지역 배송 계약','기업 정기 운송','대형 화물 운송']],
 ['retail','유통',['상품 포장','지역 상품 납품','도매 공급 계약','전국 유통 계약']],
 ['food','식품',['식재료 손질','도시락 납품','식품 생산 계약','대형 급식 공급']],
 ['manufacturing','제조',['부품 조립','소량 부품 생산','기업 부품 공급','생산라인 운영']],
 ['construction','건설',['현장 정리','소규모 보수','상가 리모델링','건축 공사']],
 ['technology','IT',['자료 입력','웹사이트 관리','기업 시스템 구축','플랫폼 개발']],
 ['agriculture','농업',['농산물 선별','농산물 출하','농장 공급 계약','대규모 재배']],
 ['hospitality','숙박·관광',['객실 정리','숙소 운영','단체 숙박 계약','리조트 운영']],
 ['art','문화·예술',['작품 포장','전시 운영','기업 전시 기획','대형 전시 계약']],
 ['services','생활서비스',['청소 보조','정기 관리 계약','기업 시설 관리','종합 관리 계약']]
].map(([id,name,titles])=>({id,name,levels:titles.map((title,i)=>({title,cost:[0,20000,50000,150000][i],reward:[1000,3000,10000,30000][i],duration:[60,300,900,3600][i]}))}))
export const initial=(now=Date.now())=>({version:1,epoch:now,tick:0,cash:10000,levels:Object.fromEntries(fields.map(f=>[f.id,0])),offers:[],active:null,next:0,completed:0,cityIndustries:{},region:'seoul',playerLevel:1,travel:null,pinned:[]})
export function advance(s,now=Date.now()){
 const tick=Math.max(s.tick,Math.floor((now-s.epoch)/1000))
 let n={...s,region:s.region||'seoul',playerLevel:s.playerLevel||1,pinned:s.pinned||[],tick,offers:s.offers.filter(o=>o.expires>tick)}
 if(n.travel&&now>=n.travel.endAt)n={...n,region:n.travel.destination,travel:null,offers:[],next:tick}
 if(n.active&&n.active.end<=tick){
 const a=n.active
 n={...n,active:null,cash:n.cash+a.reward,completed:n.completed+1,playerLevel:1+Math.floor((n.completed+1)/5)}
 if(a.kind==='upgrade'){
 n.levels={...n.levels,[a.field]:a.level}
 n.cityIndustries={...(n.cityIndustries||{}),[a.region||n.region]:{...(n.cityIndustries?.[a.region||n.region]||{}),[a.field]:Math.max(1,n.cityIndustries?.[a.region||n.region]?.[a.field]||0)}}
 }
 }
 if(tick>=n.next){
 const offers=[]
 for(const f of fields){
 const regionalLevel=industryLevelsFor(n.region,n.cityIndustries||{})[f.id]
 
 const lv=n.levels[f.id]??0, row=f.levels[lv], next=f.levels[lv+1]
 if(!row)continue
 if((regionalLevel>0||lv>0)&&evaluateCondition({path:'cash',op:'gte',value:0},n))offers.push({id:f.id+':work:'+tick,field:f.id,kind:'work',title:row.title,reward:row.reward,cost:0,duration:row.duration,expires:tick+3600})
 if(next&&n.cash>=next.cost)offers.push({id:f.id+':upgrade:'+tick,field:f.id,kind:'upgrade',level:lv+1,title:lv===0?f.name+'회사 설립':f.name+' Lv.'+(lv+1)+' 업그레이드',reward:0,cost:next.cost,duration:regionalLevel===0?1800:600,expires:tick+3600,region:n.region})
 }
 n={...n,offers,next:tick+300}
 }
 return n
}
export function accept(s,id,now=Date.now()){
 const n=advance(s,now),o=n.offers.find(x=>x.id===id)
 if(!o||n.active||n.travel||n.cash<o.cost)return n
 if(o.kind==='upgrade'&&o.level!==(n.levels[o.field]??0)+1)return n
 const mission=applyMissionVariable(o)
 return {...n,cash:n.cash-o.cost,offers:[],active:{...mission,worker:extraFor(o.field,n.tick+n.completed+fields.findIndex(f=>f.id===o.field)),end:n.tick+mission.duration},next:n.tick+mission.duration}
}

export {places,provinces,industryLevelsFor,facilitiesFor,optionsFor,moveTo}
