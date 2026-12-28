import {normalizeSave} from './time-model.mjs';
export function propertyOnlySave(save,at){
 const normalized=normalizeSave(save,at);
 if(!normalized||typeof normalized!=='object'||Array.isArray(normalized))return normalized;
 const {logistics,...propertySave}=normalized;
 return propertySave;
}
