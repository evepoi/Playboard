<script setup>
import { ref, onMounted, nextTick } from 'vue'
import WorldPreview from './components/WorldPreview.vue'
const api='https://playboard-api.evepoi.workers.dev'
const clientId='180344237319-401i6hqov75l755mlf2u99bljkr276bb.apps.googleusercontent.com'
const user=ref(null), error=ref(''), button=ref(null), busy=ref(true)
let token=sessionStorage.getItem('playboard.session') || ''
async function request(path,options={}){
 const r=await fetch(api+path,{...options,headers:{...(options.headers||{}),...(token?{Authorization:'Bearer '+token}:{})}})
 if(!r.ok) throw new Error(String(r.status))
 return r.json()
}
async function signIn(response){
 busy.value=true; error.value=''
 try{
  const data=await request('/api/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})})
  token=data.token; sessionStorage.setItem('playboard.session',token); user.value=data.user
 }catch{error.value='로그인에 실패했습니다. 다시 시도해 주세요.'}
 finally{busy.value=false}
}
async function renderButton(){
 await nextTick()
 if(button.value && window.google?.accounts?.id) window.google.accounts.id.renderButton(button.value,{theme:'outline',size:'medium',text:'signin_with'})
}
async function logout(){
 try{await request('/api/auth/logout',{method:'POST'})}catch{error.value='서버 로그아웃에 실패했습니다. 다시 시도해 주세요.';return}
 token=''; sessionStorage.removeItem('playboard.session'); user.value=null
 window.google?.accounts?.id?.disableAutoSelect()
 await renderButton()
}
onMounted(async()=>{
 if(token){try{user.value=(await request('/api/auth/me')).user}catch(e){if(e.message==='401'){token='';sessionStorage.removeItem('playboard.session')}else{error.value='서버 연결을 확인해 주세요.'}}}
 busy.value=false
 const script=document.createElement('script')
 script.src='https://accounts.google.com/gsi/client';script.async=true
 script.onload=()=>{window.google.accounts.id.initialize({client_id:clientId,callback:signIn,auto_select:false});renderButton()}
 script.onerror=()=>{error.value='Google 로그인 모듈을 불러오지 못했습니다.'}
 document.head.appendChild(script)
})
</script>
<template>
  <WorldPreview>
  <template #account>
  <section class="account-strip" aria-label="Google 계정">
    <template v-if="user"><span>{{ user.name }}</span><button type="button" @click="logout">로그아웃</button></template>
    <div v-else ref="button"></div>
    <span v-if="!user && !busy && !error">Google 계정</span>
    <span v-if="busy">인증 확인 중</span>
    <span v-if="error" role="alert">{{ error }}</span>
  </section>
  </template>
  </WorldPreview>
</template>
<style scoped>
.account-strip{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:6px 12px;font-size:12px;flex-shrink:0;background:#192332;min-height:44px}
.account-strip button{font:inherit;cursor:pointer;min-height:32px;padding:5px 10px}
</style>
