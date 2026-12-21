import {evaluateCondition} from '../core/rule-engine.js'
export const fields=[{id:'logistics',name:'물류',levels:[
{cost:0,title:'소형 물품 배송',reward:1000,duration:20},
{cost:20000,title:'지역 배송 계약',reward:3000,duration:40},
{cost:50000,title:'기업 정기 운송',reward:10000,duration:60},
{cost:150000,title:'대형 화물 운송',reward:30000,duration:120}
]}]
export const initial=(now=Date.now())=>({version:1,epoch:now,tick:0,cash:10000,levels:{logistics:0},offers:[],active:null,next:0,completed:0})
export function advance(s,now=Date.now()){
 const tick=Math.max(s.tick,Math.floor((now-s.epoch)/1000))
 let n={...s,tick,offers:s.offers.filter(o=>o.expires>tick)}
 if(n.active&&n.active.end<=tick){
 const a=n.active
 n={...n,active:null,cash:n.cash+a.reward,completed:n.completed+1}
 if(a.kind==='upgrade')n.levels={...n.levels,[a.field]:a.level}
 }
 if(tick>=n.next){
 const offers=[]
 for(const f of fields){
 const lv=n.levels[f.id]??0, row=f.levels[lv], next=f.levels[lv+1]
 if(!row)continue
 if(evaluateCondition({path:'cash',op:'gte',value:0},n))offers.push({id:f.id+':work:'+tick,field:f.id,kind:'work',title:row.title,reward:row.reward,cost:0,duration:row.duration,expires:tick+30})
 if(next&&n.cash>=next.cost)offers.push({id:f.id+':upgrade:'+tick,field:f.id,kind:'upgrade',level:lv+1,title:lv===0?f.name+'회사 설립':f.name+' Lv.'+(lv+1)+' 업그레이드',reward:0,cost:next.cost,duration:30,expires:tick+30})
 }
 n={...n,offers,next:tick+30}
 }
 return n
}
export function accept(s,id,now=Date.now()){
 const n=advance(s,now),o=n.offers.find(x=>x.id===id)
 if(!o||n.active||n.cash<o.cost)return n
 if(o.kind==='upgrade'&&o.level!==(n.levels[o.field]??0)+1)return n
 return {...n,cash:n.cash-o.cost,offers:[],active:{...o,end:n.tick+o.duration},next:n.tick+o.duration}
}
