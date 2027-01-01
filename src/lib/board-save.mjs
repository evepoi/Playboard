import {TIME_MODEL} from '../../worker/src/time-model.mjs'
import {propertyOnlySave} from '../../worker/src/property-only-save.mjs'
import {freshEstate} from '../../worker/src/property-market.mjs'
export const BOARD_SAVE_KEY='playboard-world-v1'
const LEGACY_KEY='playboard-projects-v1'
const isRecord=value=>!!value&&typeof value==='object'&&!Array.isArray(value)
function read(storage,key){try{return JSON.parse(storage.getItem(key)||'null')}catch{return null}}
export function readBoardSave(storage){
 const current=read(storage,BOARD_SAVE_KEY)
 if(isRecord(current))return current
 const legacy=read(storage,LEGACY_KEY)?.world
 return isRecord(legacy)?legacy:{timeModel:TIME_MODEL}
}
// Keep the historical Worker save format; don't advance old gameplay or rewrite it on entry.
export function exportBoardSave(save,at){
 return propertyOnlySave(JSON.parse(JSON.stringify(isRecord(save)?save:{timeModel:TIME_MODEL})),at)
}
export function writeBoardSave(storage,save){storage.setItem(BOARD_SAVE_KEY,JSON.stringify(save))}
export function isPristineBoardSave(save){
 if(!isRecord(save))return true
 const {timeModel,propertyGame,...other}=save
 return !Object.keys(other).length&&(!propertyGame||JSON.stringify(propertyGame)===JSON.stringify(freshEstate()))
}
