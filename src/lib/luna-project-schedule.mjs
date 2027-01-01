export function scheduleProgress(schedule,now){
 const rows=(Array.isArray(schedule)?schedule:[]).map(task=>({...task,start:Date.parse(task.startsAt),end:Date.parse(task.endsAt)})).filter(task=>Number.isFinite(task.start)&&Number.isFinite(task.end)&&task.end>task.start).sort((a,b)=>a.start-b.start)
 if(!rows.length)return {rows:[],progress:0,status:'unscheduled',start:null,end:null}
 const start=rows[0].start,end=Math.max(...rows.map(r=>r.end))
 const total=rows.reduce((sum,r)=>sum+r.end-r.start,0)
 const elapsed=rows.reduce((sum,r)=>sum+Math.max(0,Math.min(r.end-r.start,now-r.start)),0)
 return {start,end,progress:Math.min(100,Math.max(0,100*elapsed/total)),status:now<start?'upcoming':now>=end?'ended':'active',rows:rows.map(r=>({...r,status:now<r.start?'upcoming':now>=r.end?'ended':'active'}))}
}

export function projectCountdown(state,now){
 if(!state||!Number.isFinite(now)||!['upcoming','active'].includes(state.status))return null
 const upcoming=state.status==='upcoming'
 const target=upcoming?state.start:state.end
 if(!Number.isFinite(target))return null
 const remaining=Math.max(0,target-now)
 const label=upcoming?'시작까지':'마감까지'
 if(remaining>=86400000)return {label,text:'D-'+Math.ceil(remaining/86400000)}
 const showSeconds=remaining<=7200000
 const units=Math.ceil(remaining/(showSeconds?1000:60000))
 const pad=n=>String(n).padStart(2,'0')
 const hours=Math.floor(units/(showSeconds?3600:60))
 const minutes=Math.floor(units/(showSeconds?60:1))%60
 return {label,text:pad(hours)+':'+pad(minutes)+(showSeconds?':'+pad(units%60):'')}
}

 // Only unfinished projects are numbered for display. Source history stays intact.
export function visibleProjectQueue(projects,now){
 return (Array.isArray(projects)?projects:[]).filter(project=>scheduleProgress(project.schedule,now).status!=='ended')
}
