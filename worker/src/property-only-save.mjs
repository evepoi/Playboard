import {normalizeSave} from './time-model.mjs';
import {normalizeGrowth} from './property-skills.mjs';
export function propertyOnlySave(save,at){
 const normalized=normalizeSave(save,at);
 if(!normalized||typeof normalized!=='object'||Array.isArray(normalized))return normalized;
 const {logistics,...propertySave}=normalized;
 if(propertySave.propertyGame&&['transactions','jobsCompleted','jobEarnings','lastJob'].some(k=>Object.hasOwn(propertySave.propertyGame,k))){propertySave.propertyGame={...propertySave.propertyGame};normalizeGrowth(propertySave.propertyGame)}
 return propertySave;
}
