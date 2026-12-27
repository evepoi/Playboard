// Playboard uses one server-standard time axis. Old saves migrate once.
const MINUTE=60000, DAY_MINUTES=1440;
export const TIME_MODEL='server-standard-v1';
export const CUTOVER=Date.parse('2026-12-27T19:42:36Z');
const KST_OFFSET=9*60*MINUTE
function yearsAgo(t, years=10){
 const z=new Date(t+KST_OFFSET), month=z.getUTCMonth(), day=z.getUTCDate(), year=z.getUTCFullYear()-years
 z.setUTCDate(1)
 z.setUTCFullYear(year)
 const end=new Date(0)
 end.setUTCFullYear(year,month+1,0)
 z.setUTCDate(Math.min(day,end.getUTCDate()))
 return z.getTime()-KST_OFFSET
}
function firstNormalTick(real,game){
 if(game>=yearsAgo(real))return 0
 const dayMs=DAY_MINUTES*MINUTE, gap=real-game
 // Local calendar anniversaries can shift the cutoff at midnight.
 // The possible crossing is within a short window, split at those midnights.
 const first=Math.max(0,Math.ceil((gap-3654*dayMs)/47))
 const last=Math.ceil((gap-3650*dayMs)/47)
 for(let elapsed=first;elapsed<=last;){
  const t=real+elapsed
  const nextDay=(Math.floor((t+KST_OFFSET)/dayMs)+1)*dayMs-KST_OFFSET
  const next=elapsed+Math.max(0,Math.ceil((yearsAgo(t)-(game+elapsed*48))/47))
  if(next<nextDay-real)return next
  elapsed=nextDay-real
 }
 return last
}
function legacyGameTime(w,t){
 return w.startedAt===w.realStart?t:Math.min(t,w.startedAt+Math.max(0,t-w.realStart)*24)
}

function previousTime(w,t){
 const a=w.clockAnchor;
 if(a&&Number.isFinite(a.real)&&Number.isFinite(a.game)){
  const elapsed=Math.max(0,t-a.real),fast=Math.min(elapsed,firstNormalTick(a.real,a.game));
  return Math.min(t,a.game+fast*48+(elapsed-fast)*24);
 }
 if(Number.isFinite(w.startedAt)&&Number.isFinite(w.realStart))return legacyGameTime(w,t);
 return t;
}
export function normalizeSave(save,at){
 if(!save||typeof save!=='object'||Array.isArray(save))return save;
 const {startedAt,realStart,clockAnchor,...rest}=save;
 const result={...rest,timeModel:TIME_MODEL};
 if(save.timeModel===TIME_MODEL||!Number.isFinite(at))return result;
 const offset=at-previousTime(save,at);
 if(!offset||!save.logistics||typeof save.logistics!=='object')return result;
 const shift=(n)=>Number.isFinite(n)?n+offset:n;
 const mission=(m)=>{if(!m||typeof m!=='object')return m;const next={...m};for(const key of ['start','end','expires'])if(Number.isFinite(m[key]))next[key]=shift(m[key]);return next};
 const l={...save.logistics};
 for(const key of ['nextOffer','autoCursor'])if(Number.isFinite(l[key]))l[key]=shift(l[key]);
 for(const key of ['offers','active'])if(Array.isArray(l[key]))l[key]=l[key].map(mission);
 result.logistics=l;
 return result;
}
