// A save is compared only at login, never polled during play.
// The server revision is the compare-and-swap token, not device wall time.
export function canonicalSave(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value)
 if(Array.isArray(value))return '['+value.map(canonicalSave).join(',')+']'
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalSave(value[k])).join(',')+'}'
}
export async function saveDigest(save){
 if(!save)return null
 const bytes=new TextEncoder().encode(canonicalSave(save))
 const digest=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')
}
export function decideLoginSync({localDigest,remoteDigest,remoteRevision,base,pristine=false,foreignOwner=false}){
 if(localDigest===remoteDigest)return 'same'
 if(!localDigest)return 'pull'
 if(foreignOwner)return 'conflict'
 if(!remoteDigest)return 'push'
 if(base){
  const localChanged=localDigest!==base.digest
  const remoteChanged=remoteRevision!==base.revision||remoteDigest!==base.digest
  if(!localChanged&&remoteChanged)return 'pull'
  if(localChanged&&!remoteChanged)return 'push'
  return 'conflict'
 }
 // A clean new device is safe to initialize. Existing untracked saves must
 // not silently replace a different cloud save without an explicit choice.
 return pristine?'pull':'conflict'
}
export function validRemote(data){
 return !!data&&Number.isSafeInteger(data.revision)&&data.revision>=0&&(data.save===null||(typeof data.save==='object'&&!Array.isArray(data.save)))
}
