// Keep live views tab-local. Share only a currently valid session with a new
// same-origin Playboard window, and signal changes to the common railway draft.
const CHANNEL_NAME='playboard.shared-windows.v1'
export function validWindowSession(value,now=Date.now()){
 return value&&typeof value.token==='string'&&/^[a-f0-9-]{72}$/.test(value.token)&&value.user&&typeof value.user.id==='string'&&value.user.id.length>0&&Number.isFinite(value.expiresAt)&&value.expiresAt>now
}
export function createPlayboardWindowLink({Channel=globalThis.BroadcastChannel,id=globalThis.crypto?.randomUUID?.()??Math.random().toString(36),getSession,acceptSession,acceptLogout,onRailDraft}){
 let channel,requestId=null,sequence=0
 try{if(Channel)channel=new Channel(CHANNEL_NAME)}catch{}
 function send(data){try{channel?.postMessage({...data,from:id})}catch{}}
 function requestSession(){
  if(!channel||validWindowSession(getSession()))return
  requestId=id+':'+(++sequence);send({type:'request-session',requestId})
 }
 if(channel)channel.onmessage=event=>{
  const msg=event.data
  if(!msg||typeof msg!=='object'||msg.from===id)return
  if(msg.type==='session-available'){requestSession();return}
  if(msg.type==='request-session'&&typeof msg.from==='string'&&typeof msg.requestId==='string'){
   const session=getSession()
   if(validWindowSession(session))send({type:'session-offer',to:msg.from,requestId:msg.requestId,session})
   return
  }
  if(msg.type==='session-offer'&&msg.to===id&&msg.requestId===requestId&&requestId!==null&&validWindowSession(msg.session)&&!validWindowSession(getSession())){
   requestId=null;acceptSession(msg.session);return
  }
  if(msg.type==='logout'&&typeof msg.token==='string'){acceptLogout(msg.token);return}
  if(msg.type==='rail-draft-changed')onRailDraft()
 }
 return {requestSession,announceLogin:()=>send({type:'session-available'}),announceLogout:token=>send({type:'logout',token}),announceRailDraft:()=>send({type:'rail-draft-changed'}),close:()=>{try{channel?.close()}catch{};channel=null;requestId=null}}
}
