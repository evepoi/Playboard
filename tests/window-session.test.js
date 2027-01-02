import test from 'node:test'
import assert from 'node:assert/strict'
import {createPlayboardWindowLink,validWindowSession} from '../src/lib/window-session.mjs'
class FakeChannel{
 static channels=new Map()
 constructor(name){this.name=name;const room=FakeChannel.channels.get(name)??new Set();room.add(this);FakeChannel.channels.set(name,room)}
 postMessage(data){for(const c of FakeChannel.channels.get(this.name)??[])if(c!==this)c.onmessage?.({data:structuredClone(data)})}
 close(){FakeChannel.channels.get(this.name)?.delete(this)}
}
const session={token:'abcd1234-1234-4123-8123-123456789abc'.repeat(2),user:{id:'owner',name:'Owner'},expiresAt:Date.now()+60000}
test('same-browser separate viewers adopt a current session without overwriting an existing session',()=>{
 let a=session,b=null,c={...session,user:{id:'other'},token:'ffff1234-1234-4123-8123-123456789abc'.repeat(2)},refreshes=0
 const link=(id,get,accept,logout,rail)=>createPlayboardWindowLink({Channel:FakeChannel,id,getSession:get,acceptSession:accept,acceptLogout:logout,onRailDraft:rail})
 const A=link('A',()=>a,v=>a=v,t=>{if(a?.token===t)a=null},()=>{})
 const B=link('B',()=>b,v=>b=v,t=>{if(b?.token===t)b=null},()=>refreshes++)
 const C=link('C',()=>c,v=>c=v,t=>{if(c?.token===t)c=null},()=>{})
 B.requestSession();C.requestSession();assert.deepEqual(b,a);assert.equal(c.user.id,'other')
 A.announceRailDraft();assert.equal(refreshes,1)
 A.announceLogout(a.token);assert.equal(b,null);assert.equal(c.user.id,'other')
 A.close();B.close();C.close()
})
test('expired session is ignored and lack of channel leaves individual windows usable',()=>{
 assert.equal(validWindowSession({...session,expiresAt:0}),false)
 const link=createPlayboardWindowLink({Channel:null,id:'none',getSession:()=>null,acceptSession:()=>{throw Error('unexpected')},acceptLogout:()=>{},onRailDraft:()=>{}})
 link.requestSession();link.announceLogin();link.announceRailDraft();link.close()
})
