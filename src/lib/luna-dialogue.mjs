// Pick the first dialogue that is applicable to the current scene.
export function resolveLunaDialogue(dialogues,npcs,projects,now){
 const count=Array.isArray(projects)?projects.length:0
 for(const item of dialogues){
  if(item.when==='no-projects'&&count!==0)continue
  if(item.when==='has-projects'&&count===0)continue
  if(!['no-projects','has-projects','any'].includes(item.when))continue
  if(item.startsAt&&(!Number.isFinite(Date.parse(item.startsAt))||now<Date.parse(item.startsAt)))continue
  if(item.endsAt&&(!Number.isFinite(Date.parse(item.endsAt))||now>=Date.parse(item.endsAt)))continue
  const npc=npcs.find(p=>p.id===item.npcId)
  if(npc&&typeof item.text==='string'&&item.text.trim())return {npc,text:item.text,id:item.id}
 }
 return null
}
