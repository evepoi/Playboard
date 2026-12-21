// Independent Lv.0 mission variable engine. Outcomes are fixed at acceptance.
export const VARIABLE_LEVEL=0
export function rollVariable(key,level=VARIABLE_LEVEL){
 const text=String(key)+':'+level
 let hash=2166136261
 for(let i=0;i<text.length;i++){hash=Math.imul(hash^text.charCodeAt(i),16777619)}
 const unit=(hash>>>0)/4294967296
 // 70% normal, 15% faster, 14% delayed, 0.9% strong, 0.1% extreme.
 if(unit<0.001)return {id:'extreme',label:'극단 변화',timeMultiplier:1.5,rewardMultiplier:0.5}
 if(unit<0.01)return {id:'strong',label:'큰 행운',timeMultiplier:0.5,rewardMultiplier:1.5}
 if(unit<0.16)return {id:'fast',label:'순조로운 진행',timeMultiplier:0.9,rewardMultiplier:1.05}
 if(unit<0.30)return {id:'delay',label:'작은 지연',timeMultiplier:1.1,rewardMultiplier:0.95}
 return {id:'normal',label:'일반 진행',timeMultiplier:1,rewardMultiplier:1}
}
export function applyMissionVariable(offer,level=VARIABLE_LEVEL){
 if(offer.kind!=='work')return {...offer,variable:null}
 const variable=rollVariable(offer.id,level)
 const duration=Math.max(1,Math.round(offer.duration*variable.timeMultiplier))
 const reward=Math.max(0,Math.round(offer.reward*variable.rewardMultiplier))
 return {...offer,baseDuration:offer.duration,baseReward:offer.reward,duration,reward,variable}
}
