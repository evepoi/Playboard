import {assign,statusAt} from './missionBoard.js'
import {projectCatalog} from './projectCatalog.js'
const HOUR=3600000, DAY=24*HOUR, OFFSET=9*HOUR
const byId=new Map(projectCatalog.map(p=>[p.id,p]))
export const projectFor=id=>byId.get(id)
export const blankProjects=()=>({active:[],recent:[],xp:{},accepted:{}})
export function projectOffers(time){
 const local=time+OFFSET, day=Math.floor(local/DAY), hour=(local-day*DAY)/HOUR
 return projectCatalog.filter(p=>!p.visible||hour>=p.visible[0]&&hour<p.visible[1]).map(p=>({template:p,id:day+':'+p.id,day}))
}
export const canAccept=(book,o)=>book.accepted[o.template.id]!==o.day&&!book.active.some(p=>p.templateId===o.template.id)
export function acceptProject(book,offer,time,rng=Math.random){
 if(!canAccept(book,offer))return book
 let cursor=time
 const stages=offer.template.stages.map((stage,i)=>{
  const run=assign({id:offer.id+':'+i,template:{...stage,id:offer.template.id,interval:1}},cursor,rng)
  const snapshot={...run,field:stage.field,title:stage.title}
  cursor=run.endsAt
  return snapshot
 })
 if(!stages.length)return book
 const run={id:offer.id,templateId:offer.template.id,stages,earned:0,title:offer.template.title,place:offer.template.place}
 return {...book,active:[...book.active,run],accepted:{...book.accepted,[offer.template.id]:offer.day}}
}
export function projectStatus(run,time){
 const index=run.stages.findIndex(s=>time<s.endsAt)
 if(index<0)return {index:run.stages.length,label:'완료'}
 const stage=run.stages[index]
 return {index,stage,...statusAt(stage,time)}
}
export function advanceProjects(book,time){
 let changed=false
 const xp={...book.xp},active=[],done=[]
 for(const run of book.active){
  const complete=run.stages.filter(s=>s.endsAt<=time).length
  const settled=Math.max(run.earned,complete)
  if(settled!==run.earned){
   changed=true
   for(const stage of run.stages.slice(run.earned,settled))xp[stage.field]=(xp[stage.field]||0)+stage.xp
  }
  if(settled===run.stages.length){changed=true;done.push({...run,earned:settled,endsAt:run.stages.at(-1).endsAt})}
  else active.push(settled===run.earned?run:{...run,earned:settled})
 }
 return changed?{...book,active,xp,recent:[...book.recent,...done].sort((a,b)=>b.endsAt-a.endsAt).slice(0,6)}:book
}
