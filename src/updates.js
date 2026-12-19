export function watchUpdates({onStatus,canReload,getPage,restorePage}) {
 const current=document.querySelector('meta[name="playboard-revision"]')?.content||''
 const valid=x=>/^[a-f0-9]{40}$/.test(x)
 const url=new URL(location.href), target=url.searchParams.get('pb-update')
 const key='playboard.update.resume'
 let latest='',checked='',busy=false,stopped=false
 const publish=status=>{if(!stopped)onStatus({current,latest,checked,status})}
 if(target===current){
   try{const saved=JSON.parse(sessionStorage.getItem(key)||'null');if(saved?.target===current)restorePage(saved.page);sessionStorage.removeItem(key)}catch{}
   for(const k of ['pb-update','pb-try','pb-t'])url.searchParams.delete(k)
   history.replaceState(history.state,'',url)
 }
 async function check(force=false){
   if(stopped||busy||(!force&&document.hidden))return
   if(!valid(current)){publish('개발 버전');return}
   if(!navigator.onLine){publish('오프라인');return}
   busy=true;publish('확인 중')
   const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000)
   try{
     const opts={cache:'no-store',signal:controller.signal}
     const res=await fetch(new URL('revision.txt?t='+Date.now(),document.baseURI),opts)
     if(!res.ok)throw Error()
     const value=(await res.text()).trim()
     if(!valid(value))throw Error()
     latest=value;checked=new Date().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})
     if(latest===current){publish('최신 상태');return}
     if(document.hidden||!canReload()){publish('업데이트 대기 · 작성 완료 후 적용');return}
     const next=new URL(location.href)
     const tries=target===latest&&Date.now()-Number(url.searchParams.get('pb-t'))<300000?Number(url.searchParams.get('pb-try'))||0:0
     if(tries>=3){publish('업데이트 재시도 대기');return}
     next.searchParams.set('pb-update',latest);next.searchParams.set('pb-try',String(tries+1));next.searchParams.set('pb-t',String(Date.now()))
     const html=await fetch(next,opts)
     if(!html.ok||!(await html.text()).includes('<meta name="playboard-revision" content="'+latest+'">')){publish('서버 반영 대기');return}
     if(stopped||document.hidden||!canReload()){publish('업데이트 대기');return}
     try{sessionStorage.setItem(key,JSON.stringify({target:latest,page:getPage()}))}catch{if(getPage()){publish('홈에서 업데이트 가능');return}}
     publish('업데이트 적용 중');location.replace(next.href)
   }catch{publish('확인 실패 · 자동 재시도')}
   finally{clearTimeout(timeout);busy=false}
 }
 const resume=()=>{if(!document.hidden)void check(true)}
 const timer=setInterval(()=>check(),60000)
 document.addEventListener('visibilitychange',resume)
 window.addEventListener('online',resume)
 window.addEventListener('pageshow',resume)
 void check(true)
 return {check,stop(){stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('pageshow',resume)}}
}
