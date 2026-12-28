<script setup>
import { ref, onMounted, nextTick } from 'vue'
import WorldPreview from './components/WorldPreview.vue'
import {beginProtectedRequest,setPendingSave} from './lib/update-safety.mjs'
const locationReload=()=>window.location.reload()
const api='https://playboard-api.evepoi.workers.dev'
const clientId='180344237319-401i6hqov75l755mlf2u99bljkr276bb.apps.googleusercontent.com'
const user=ref(null), error=ref(''), button=ref(null), busy=ref(true)
const ready=ref(false), initialSave=ref(null), initialProperty=ref(null), accountMode=ref(false), syncStatus=ref(''), conflict=ref(false)
const bootPhase=ref('서버 연결 준비 중')
const writable=ref(false)
const device=crypto.randomUUID()
let controlBusy=false
let revision=0, pending=null, saving=false, timer=null, anchor=null, clockTimer=null
const serverClock=()=>anchor.time+Math.max(0,performance.now()-anchor.mono)
async function syncClock(){
 const start=performance.now()
 const data=await request('/api/time')
 if(!Number.isFinite(data.serverTime))throw Error('invalid_server_time')
 anchor={time:data.serverTime+(performance.now()-start)/2,mono:performance.now()}
}
async function controlTick(takeover=false){
 if(!user.value||controlBusy||saving)return
 controlBusy=true
 try{
  const lease=await request('/api/control'+(takeover===true?'?takeover=1':''),{method:'POST'})
  if(!lease.writable||!writable.value){
   writable.value=false
   const data=await request('/api/save')
   if(data.revision!==revision||lease.writable){initialSave.value=data.save;revision=data.revision}
   if(lease.writable){pending=null;setPendingSave(false);conflict.value=false}
  }
  writable.value=lease.writable
 }catch{writable.value=false;syncStatus.value='조작권 연결 재시도 중'}finally{controlBusy=false}
}
async function loadAccount(){
 bootPhase.value='계정 데이터 불러오는 중'
 if(!anchor)await syncClock()
 const [data,property]=await Promise.all([request('/api/save'),request('/api/property/state')])
 revision=data.revision;initialSave.value=data.save;initialProperty.value=property
 accountMode.value=true;writable.value=false;await controlTick();conflict.value=false;syncStatus.value='서버 연결'
 ready.value=true
}
function queueSave(save){
 if(!accountMode.value||!writable.value||conflict.value)return
 pending=save;setPendingSave(true);syncStatus.value='저장 대기'
 if(!timer)timer=setTimeout(()=>{timer=null;flushSave()},3000)
}
async function flushSave(){
 if(saving||!pending||conflict.value||!writable.value)return
 saving=true;const snapshot=pending;pending=null
 try{
  const data=await request('/api/save',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,save:snapshot})})
  revision=data.revision;syncStatus.value='서버 저장 완료'
 }catch(e){
  pending=pending||snapshot
  if(e.message==='423'){writable.value=false;syncStatus.value='읽기 전용'}
  else if(e.message==='409'){conflict.value=true;syncStatus.value='저장 버전이 변경됨 · 다시 불러오기 필요'}
  else{syncStatus.value='저장 실패 · 재시도 필요'}
 }finally{saving=false;setPendingSave(!!pending);if(pending&&writable.value&&!conflict.value&&!timer)timer=setTimeout(()=>{timer=null;flushSave()},10000)}
}
async function reloadCloud(){
 if(saving)return
 if(!confirm('서버 저장을 다시 불러올까요? 현재 미저장 변경은 사라집니다.'))return
 clearTimeout(timer);timer=null;pending=null;setPendingSave(false)
 try{await loadAccount()}catch{error.value='서버 저장을 불러오지 못했습니다.'}
}
let token=sessionStorage.getItem('playboard.session') || ''
async function request(path,options={}){
 const method=options.method??'GET',finish=method==='GET'?()=>{}:beginProtectedRequest()
 try{const r=await fetch(api+path,{...options,headers:{...(options.headers||{}),'X-Playboard-Device':device,...(token?{Authorization:'Bearer '+token}:{})}})
 if(!r.ok) throw new Error(String(r.status))
 return await r.json()}finally{finish()}
}
async function signIn(response){
 busy.value=true; error.value=''
 try{
  const data=await request('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})})
  token=data.token; sessionStorage.setItem('playboard.session',token);sessionStorage.removeItem('playboard.property.tab'); user.value=data.user;ready.value=false;await loadAccount()
 }catch{error.value='로그인에 실패했습니다. 다시 시도해 주세요.'}
 finally{busy.value=false}
}
async function renderButton(){
 await nextTick()
 if(button.value && window.google?.accounts?.id) window.google.accounts.id.renderButton(button.value,{theme:'outline',size:'medium',text:'signin_with'})
}
async function logout(){
 if(saving||pending){await flushSave();if(saving||pending){error.value='저장이 완료된 후 로그아웃해 주세요.';return}}

 try{await request('/api/auth/logout',{method:'POST'})}catch{error.value='서버 로그아웃에 실패했습니다. 다시 시도해 주세요.';return}
 token=''; sessionStorage.removeItem('playboard.session'); user.value=null;accountMode.value=false;initialSave.value=null;initialProperty.value=null;sessionStorage.removeItem('playboard.property.tab');ready.value=true;syncStatus.value='';conflict.value=false
 window.google?.accounts?.id?.disableAutoSelect()
 await renderButton()
}
onMounted(async()=>{
 if(token){bootPhase.value='로그인 확인 중';try{user.value=(await request('/api/auth/me')).user}catch(e){if(e.message==='401'){token='';sessionStorage.removeItem('playboard.session')}else{error.value='서버 연결을 확인해 주세요.'}}}
 try{bootPhase.value='서버 표준시간 연결 중';await syncClock();if(user.value)await loadAccount();else if(!token)ready.value=true}catch{error.value='서버 표준시간 연결 실패 · 새로고침해 주세요.';ready.value=false}
 setInterval(controlTick,10000)
 clockTimer=setInterval(()=>syncClock().catch(()=>{}),60000)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncClock().catch(()=>{})})
 window.addEventListener('beforeunload',e=>{if(pending||saving){e.preventDefault();e.returnValue=''}})
 busy.value=false
 const script=document.createElement('script')
 script.src='https://accounts.google.com/gsi/client';script.async=true
 script.onload=()=>{window.google.accounts.id.initialize({client_id:clientId,callback:signIn,auto_select:false});renderButton()}
 script.onerror=()=>{error.value='Google 로그인 모듈을 불러오지 못했습니다.'}
 document.head.appendChild(script)
})
</script>
<template>
  <WorldPreview v-if="ready" :key="accountMode ? user?.id : 'local'" :read-only="accountMode&&!writable" :account-mode="accountMode" :initial-save="initialSave" :initial-property="initialProperty" :server-clock="serverClock" :property-request="request" @save="queueSave">
  <template #account>
  <section class="account-strip" aria-label="Google 계정">
    <template v-if="user"><span>{{ user.name }}</span><button type="button" @click="logout">로그아웃</button></template>
    <div v-else ref="button"></div>
    <span v-if="!user && !busy && !error">Google 계정</span>
    <button v-if="accountMode&&!writable" @click="controlTick(true)">조작권 가져오기</button><span v-if="syncStatus.startsWith('저장 실패')" role="alert">저장 오류</span><span v-else-if="syncStatus.startsWith('조작권 연결')" role="status">연결 중</span><button v-if="conflict" @click="reloadCloud">다시 불러오기</button>
    <span v-if="busy">인증 확인 중</span>
    <span v-if="error" role="alert">{{ error }}</span>
  </section>
  </template>
  </WorldPreview>
  <section v-else class="pb-loading" role="status"><div class="pb-loading-brand"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 25V7h9c6 0 9 3 9 8s-3 8-9 8h-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="15" r="2.5" fill="currentColor" stroke="none"/></svg><strong>PLAYBOARD</strong></div><div v-if="!error" class="pb-loading-line" aria-hidden="true"><i></i></div><span>{{error || bootPhase}}</span><button v-if="error" @click="locationReload">다시 시도</button></section>
</template>
<style scoped>
.account-strip{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:6px 12px;font-size:12px;flex-shrink:0;background:#192332;min-height:44px}
.account-strip button{font:inherit;cursor:pointer;min-height:32px;padding:5px 10px}
</style>
