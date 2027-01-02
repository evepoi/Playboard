<script setup>
import {ref,onMounted,onUnmounted,nextTick,computed,watch} from 'vue'
import WorldPreview from './components/WorldPreview.vue'
import {beginProtectedRequest,setPendingSave,canApplyUpdate} from './lib/update-safety.mjs'
import {decideLoginSync,saveDigest,validRemote} from './lib/login-sync.mjs'
import {createPlayboardWindowLink} from './lib/window-session.mjs'
import {createStandardClock} from './lib/standard-clock.mjs'
const API='https://playboard-api.evepoi.workers.dev'
const clock=window.__playboardStandardClockV2??=createStandardClock({fetchTime:async()=>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000)
 try{
  const res=await fetch(API+'/api/time',{cache:'no-store',signal:controller.signal})
  if(!res.ok)throw Error('time unavailable')
  return await res.json()
 }finally{clearTimeout(timer)}
}})
const clockMode=ref(clock.mode)
const standardClock=()=>{if(clock.hasDrift())recoverClock();return clock.now()}
const GOOGLE_CLIENT='180344237319-401i6hqov75l755mlf2u99bljkr276bb.apps.googleusercontent.com'
const SESSION='playboard.sync.session.v1',OWNER='playboard.sync.owner.v1',BACKUP='playboard.sync.backup.v1'
const metaKey=id=>'playboard.sync.meta.v1:'+id
function readJson(storage,key){try{return JSON.parse(storage.getItem(key)||'null')}catch{return null}}
function writeJson(storage,key,data){storage.setItem(key,JSON.stringify(data))}
const oldSession=readJson(sessionStorage,SESSION)
let token=oldSession?.expiresAt>Date.now()?oldSession.token:''
let sessionExpiresAt=token?oldSession.expiresAt:0,windowLink=null,sharedDraftPending=false,windowTimer=null
const user=ref(token?oldSession.user:null),busy=ref(false),notice=ref(''),error=ref(''),conflict=ref(null),googleButton=ref(null),view=ref(null)
const base=ref(user.value?readJson(localStorage,metaKey(user.value.id)):null)
const readySession=computed(()=>!!user.value&&!!token)
const RAIL_CACHE='playboard.shared.rail-draft.v1'
const initialRail=readJson(sessionStorage,RAIL_CACHE)
const cachedRail=token&&initialRail?.owner===user.value?.id?initialRail:null
const railPublisher=ref(!!cachedRail),railDraft=ref(cachedRail?.network??null),railBusy=ref(false),railNotice=ref('')
let railRefresh=0
let alive=true
watch(conflict,value=>setPendingSave(!!value))
async function request(path,options={}){
 const res=await fetch(API+path,{...options,cache:'no-store',headers:{...(options.headers||{}),...(token?{Authorization:'Bearer '+token}:{})}})
 if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{status:res.status})
 return res.json()
}
function rememberRail(network){
 railDraft.value=network
 if(user.value)try{writeJson(sessionStorage,RAIL_CACHE,{owner:user.value.id,network})}catch{}
}
async function refreshRailPublisher(){
 const generation=++railRefresh
 if(!readySession.value){railPublisher.value=false;railDraft.value=null;railNotice.value='';try{sessionStorage.removeItem(RAIL_CACHE)}catch{};return}
 try{
  const data=await request('/api/rail/network')
  if(!alive||generation!==railRefresh)return
  railPublisher.value=true;rememberRail(data.network??null);railNotice.value=''
 }catch(e){
  if(!alive||generation!==railRefresh)return
  if(e.status===401||e.status===403){railPublisher.value=false;railDraft.value=null;railNotice.value='공용 철도망 편집은 소유자만 가능합니다.';try{sessionStorage.removeItem(RAIL_CACHE)}catch{}}
  else railNotice.value='공용 철도 임시저장 서버 연결 확인 중'
 }
}
watch(readySession,refreshRailPublisher)
async function stageRailNetwork(network){
 if(!railPublisher.value||!readySession.value)throw Error('공용 철도망 편집은 소유자 로그인 후 가능합니다.')
 if(railBusy.value)throw Error('이전 발행 예약이 완료된 뒤 다시 시도해 주세요.')
 railBusy.value=true;const done=beginProtectedRequest()
 try{
  const data=await request('/api/rail/network',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({network:{railRoutes:network.railRoutes??[],railSegmentSettings:network.railSegmentSettings??{},railNodeSettings:network.railNodeSettings??{},railTrains:network.railTrains??[],railTimetables:network.railTimetables??[],railPreviewSettings:network.railPreviewSettings??{enabled:true,density:'normal'}},expectedSavedAt:railDraft.value?.savedAt??0})})
  rememberRail(data.network);railNotice.value='임시저장 완료 · 한국시간 자정 발행 대기';windowLink?.announceRailDraft()
  return data.network
 }catch(e){
  if(e.status===409){sharedDraftPending=true;railNotice.value='다른 창에서 공용 철도망 수정 · 현재 편집 내용 유지 중';processSharedDraft();throw Error('다른 창에서 먼저 저장했어요. 현재 입력은 유지했어요. 편집 취소 후 최신 자료를 확인하고 다시 저장하세요.')}
  if(e.status===401||e.status===403){await refreshRailPublisher();throw Error('소유자 인증을 확인해 주세요.')}
  if(e.status===413)throw Error('공용 철도망 자료가 저장 용량 제한을 초과했어요.')
  if(e.status===400)throw Error('공용 철도망 자료 검증에 실패했어요. 입력값을 유지했으니 설정을 확인해 주세요.')
  throw Error('공용 철도망 임시저장 실패'+(e.status?' (HTTP '+e.status+')':'')+' · 다시 시도해 주세요.')
 }finally{railBusy.value=false;done()}
}
function remember(revision,digest){
 const data={revision,digest}
 writeJson(localStorage,metaKey(user.value.id),data);localStorage.setItem(OWNER,user.value.id);base.value=data
}
function setSession(data){
 token=data.token;sessionExpiresAt=data.expiresAt;user.value=data.user
 writeJson(sessionStorage,SESSION,{token,user:data.user,expiresAt:data.expiresAt})
 base.value=readJson(localStorage,metaKey(data.user.id))
}
function clearSession(){token='';sessionExpiresAt=0;user.value=null;base.value=null;sessionStorage.removeItem(SESSION);nextTick(loadGoogle)}
function fail(e){if(e.status===401){error.value='인증이 만료됐어요. 기기 저장은 유지됩니다. 다시 로그인해 주세요.';clearSession()}else error.value='서버 저장 확인 실패 · 기기 기록은 유지됩니다.'}
function localSave(){return view.value?.exportSave?.()}
async function remoteSave(){const data=await request('/api/save');if(!validRemote(data))throw Error('invalid save');return data}
async function push(save,revision){
 const data=await request('/api/save',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,save})})
 remember(data.revision,await saveDigest(save));notice.value='서버 저장 완료'
}
async function pull(remote){
 const previous=localSave()
 if(previous)writeJson(localStorage,BACKUP,{at:Date.now(),save:previous})
 view.value.importSave(remote.save)
 remember(remote.revision,await saveDigest(remote.save));notice.value='최신 세이브 불러옴'
}
async function synchronizeLogin(){
 const remote=await remoteSave(),local=localSave()
 const [localDigest,remoteDigest]=await Promise.all([saveDigest(local),saveDigest(remote.save)])
 const owner=localStorage.getItem(OWNER),foreignOwner=!!owner&&owner!==user.value.id
 const result=decideLoginSync({localDigest,remoteDigest,remoteRevision:remote.revision,base:base.value,pristine:view.value.isPristine(),foreignOwner})
 if(result==='same'){remember(remote.revision,remoteDigest);notice.value='동기화 완료'}
 else if(result==='push')await push(local,remote.revision)
 else if(result==='pull')await pull(remote)
 else{conflict.value=remote;notice.value='세이브 선택 필요'}
}
async function signIn(response){
 if(busy.value)return
 busy.value=true;error.value='';notice.value='로그인 및 세이브 비교 중';const done=beginProtectedRequest()
 try{await clock.sync();const data=await request('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})});setSession(data);await synchronizeLogin();windowLink?.announceLogin()}
 catch(e){if(e.status===409){try{conflict.value=await remoteSave();notice.value='서버 기록이 변경됨 · 선택 필요'}catch(err){fail(err)}}else fail(e)}
 finally{busy.value=false;done()}
}
function renderGoogle(){
 if(!alive||!googleButton.value||!window.google?.accounts?.id)return
 window.google.accounts.id.initialize({client_id:GOOGLE_CLIENT,callback:signIn,auto_select:false})
 googleButton.value.replaceChildren()
 window.google.accounts.id.renderButton(googleButton.value,{type:'standard',theme:'outline_dark',size:'large',text:'signin_with',shape:'pill',logo_alignment:'left',width:188,locale:'ko'})
}
function loadGoogle(){
 if(window.google?.accounts?.id){renderGoogle();return}
 let script=document.querySelector('script[data-playboard-google]')
 if(!script){script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.dataset.playboardGoogle='1';document.head.append(script)}
 script.addEventListener('load',renderGoogle,{once:true})
}
async function saveRemote({logout=false}={}){
 if(!readySession.value||busy.value||conflict.value)return
 busy.value=true;error.value='';const done=beginProtectedRequest()
 try{
  const current=localSave(),digest=await saveDigest(current)
  if(!base.value){await synchronizeLogin();if(conflict.value)return}
  else if(digest!==base.value.digest)await push(current,base.value.revision)
  else notice.value='변경된 세이브 없음'
  if(logout){await request('/api/auth/logout',{method:'POST'});windowLink?.announceLogout(token);clearSession();notice.value='저장 후 로그아웃 완료';window.google?.accounts?.id?.disableAutoSelect()}
 }catch(e){if(e.status===409){try{conflict.value=await remoteSave();notice.value='다른 기기에서 저장됨 · 선택 필요'}catch(err){fail(err)}}else fail(e)}
 finally{busy.value=false;done()}
}
async function resolveConflict(choice){
 if(!conflict.value||busy.value)return
 const remote=conflict.value,local=localSave()
 if(!confirm(choice==='cloud'?'이 기기 기록을 백업하고 서버 기록으로 바꿀까요?':'이 기기 기록으로 서버 세이브를 갱신할까요?'))return
 busy.value=true;error.value='';const done=beginProtectedRequest()
 try{
  if(choice==='cloud'){if(!remote.save)throw Error('no cloud save');await pull(remote)}
  else await push(local,remote.revision)
  conflict.value=null
 }catch(e){if(e.status===409){try{conflict.value=await remoteSave();notice.value='서버 기록이 다시 변경됨'}catch(err){fail(err)}}else fail(e)}
 finally{busy.value=false;done()}
}
async function continueLocal(){
 if(busy.value)return;busy.value=true;const done=beginProtectedRequest()
 try{if(token){await request('/api/auth/logout',{method:'POST'});windowLink?.announceLogout(token)}}catch{}
 finally{conflict.value=null;clearSession();notice.value='기기 기록 유지';busy.value=false;done()}
}
function updateClockMode(mode){if(alive)clockMode.value=mode}
function recoverClock(){if(!document.hidden&&navigator.onLine!==false)clock.resume().then(updateClockMode)}
function processSharedDraft(){
 clearTimeout(windowTimer);windowTimer=null
 if(!sharedDraftPending)return
 if(!readySession.value||!railPublisher.value){sharedDraftPending=false;return}
 if(busy.value||railBusy.value||!canApplyUpdate()){windowTimer=setTimeout(processSharedDraft,1500);return}
 sharedDraftPending=false;refreshRailPublisher()
}
onMounted(()=>{
 windowLink=createPlayboardWindowLink({
  getSession:()=>token&&user.value?{token,user:user.value,expiresAt:sessionExpiresAt}:null,
  acceptSession:async data=>{
   if(busy.value||token&&sessionExpiresAt>Date.now())return
   try{
    const res=await fetch(API+'/api/auth/me',{cache:'no-store',headers:{Authorization:'Bearer '+data.token}})
    if(!res.ok)return
    const verified=await res.json()
    if(!alive||busy.value||token&&sessionExpiresAt>Date.now()||verified.user?.id!==data.user.id)return
    setSession({...data,user:verified.user});notice.value='다른 창의 로그인 연결됨'
   }catch{}
  },
  acceptLogout:otherToken=>{if(token&&token===otherToken){clearSession();notice.value='다른 창에서 로그아웃됨'}},
  onRailDraft:()=>{if(readySession.value&&railPublisher.value){sharedDraftPending=true;if(!canApplyUpdate())railNotice.value='다른 창에서 공용 철도망 수정 · 현재 편집 완료 후 갱신';processSharedDraft()}}
 })
 if(!token)windowLink.requestSession()
 clock.sync().then(updateClockMode);if(!token)loadGoogle();else refreshRailPublisher()
 document.addEventListener('visibilitychange',recoverClock)
 window.addEventListener('pageshow',recoverClock)
 window.addEventListener('focus',recoverClock)
 window.addEventListener('online',recoverClock)
})
onUnmounted(()=>{
 windowLink?.close();windowLink=null;clearTimeout(windowTimer)
 alive=false;document.removeEventListener('visibilitychange',recoverClock)
 window.removeEventListener('pageshow',recoverClock);window.removeEventListener('focus',recoverClock);window.removeEventListener('online',recoverClock)
})
</script>
<template>
 <WorldPreview ref="view" :standard-clock="standardClock" :clock-mode="clockMode" :sync-busy="busy||!!conflict||clockMode==='loading'" :rail-publisher="railPublisher" :rail-draft="railDraft" :rail-busy="railBusy" :rail-notice="railNotice" :stage-rail-network="stageRailNetwork">
  <template #account>
   <section class="sync-strip" aria-label="세이브 동기화">
    <div v-if="readySession" class="sync-row"><span class="sync-user">{{user.name}}</span><button :disabled="busy||!!conflict" @click="saveRemote()">서버 저장</button><button :disabled="busy||!!conflict" @click="saveRemote({logout:true})">로그아웃</button></div>
    <div v-else class="sync-row sync-guest"><span class="sync-local"><i aria-hidden="true"></i>기기 저장</span><div ref="googleButton" class="google-signin" aria-label="구글 로그인"></div></div>
    <p v-if="notice||busy" role="status">{{busy?'저장 확인 중…':notice}}</p>
    <p v-if="error" class="sync-error" role="alert">{{error}}</p>
    <div v-if="conflict" class="conflict"><strong>기기와 서버 기록이 서로 달라요.</strong><small>원하는 세이브를 선택하세요. 자동으로 덮어쓰지 않습니다.</small><div><button :disabled="busy" @click="resolveConflict('local')">기기 기록 사용</button><button :disabled="busy||!conflict.save" @click="resolveConflict('cloud')">서버 기록 사용</button><button :disabled="busy" @click="continueLocal">기기에서 계속</button></div></div>
   </section>
  </template>
 </WorldPreview>
</template>
<style scoped>
.sync-strip{flex-shrink:0;padding:6px 12px;background:#192332;border-bottom:1px solid #39485c;color:#aab8ca;font:12px/1.4 system-ui;display:grid;gap:5px}.sync-row{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}.sync-row span{margin-right:auto}.sync-user{font-size:13px;font-weight:650;color:#e8edf5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.sync-strip button{font:inherit;background:#293345;border:1px solid #536177;border-radius:5px;color:#f2e3c2;padding:6px 10px;min-height:32px;cursor:pointer}.sync-strip button:disabled{opacity:.45}.sync-strip p{margin:0;text-align:right}.sync-error{color:#e8a398}.conflict{display:grid;gap:5px;border:1px solid #a88758;border-radius:6px;padding:8px;color:#f2e3c2}.conflict>div{display:flex;gap:6px}
.sync-guest{min-height:40px;gap:8px}.sync-local{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;font-weight:500}.sync-local i{width:7px;height:7px;border-radius:50%;background:#8dc7a6;box-shadow:0 0 0 3px #8dc7a617;flex:none}.google-signin{display:flex;align-items:center;justify-content:flex-end;min-height:40px;flex:none}.google-signin :deep(iframe){display:block}
</style>
