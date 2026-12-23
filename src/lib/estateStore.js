import {mutateRecord} from '../data-engine.js'
import {createEstate,estateAction} from './realEstate.js'
export function loadEstate(worldId,now,action,id,terms){
 return mutateRecord('play','realEstate',String(worldId),current=>{
  const value=current??createEstate(worldId,now)
  // Never rewind or settle twice if another tab has a newer simulation time.
  const at=Math.max(now,value.lastAt??now)
  const changed=estateAction(value,at,action,id,terms)||!current
  if(changed)value.lastAt=at
  return {value,changed}
 })
}
