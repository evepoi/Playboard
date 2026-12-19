import {read,write,remove,listRecords} from './data-engine.js'
export const NPC_VERSION=1
export function normalizeNPC(input){
 const name=String(input.name??'').trim(),age=Number(input.age),gender=String(input.gender??'').trim()
 if(!name||name.length>100||input.age===''||input.age==null||!Number.isSafeInteger(age)||age<0||!gender||gender.length>40)throw Error('이름, 나이, 성별을 확인하세요.')
 return {name,age,gender}
}
export const listNPCs=()=>listRecords('play','npc')
export const getNPC=id=>read('play','npc',id)
export async function createNPC(input){
 const npc={id:crypto.randomUUID(),...normalizeNPC(input)}
 await write('play','npc',npc.id,npc)
 return npc
}
export async function updateNPC(id,input){
 if(!await getNPC(id))throw Error('등록되지 않은 NPC입니다.')
 const npc={id,...normalizeNPC(input)}
 await write('play','npc',id,npc)
 return npc
}
export const deleteNPC=id=>remove('play','npc',id)
