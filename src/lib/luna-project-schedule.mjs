export function scheduleProgress(schedule,now){
 const rows=(Array.isArray(schedule)?schedule:[]).map(task=>({...task,start:Date.parse(task.startsAt),end:Date.parse(task.endsAt)})).filter(task=>Number.isFinite(task.start)&&Number.isFinite(task.end)&&task.end>task.start).sort((a,b)=>a.start-b.start)
 if(!rows.length)return {rows:[],progress:0,status:'unscheduled',start:null,end:null}
 const start=rows[0].start,end=Math.max(...rows.map(r=>r.end))
 const total=rows.reduce((sum,r)=>sum+r.end-r.start,0)
 const elapsed=rows.reduce((sum,r)=>sum+Math.max(0,Math.min(r.end-r.start,now-r.start)),0)
 return {start,end,progress:Math.min(100,Math.max(0,100*elapsed/total)),status:now<start?'upcoming':now>=end?'ended':'active',rows:rows.map(r=>({...r,status:now<r.start?'upcoming':now>=r.end?'ended':'active'}))}
}
