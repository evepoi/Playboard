import {versionAssets,versionEntry} from './lib/version-assets.mjs'
export function watchUpdates({current,onStatus,canReload,applyVersion}) {
 const valid=x=>/^[a-f0-9]{40}$/.test(x)
 const url=new URL(location.href),target=url.searchParams.get('pb-update')
 let latest='',checked='',busy=false,stopped=false
 const publish=status=>{if(!stopped)onStatus({current,latest,checked,status})}
 // Remove the previous loader's one-time migration marker.
 if(target===current){for(const k of ['pb-update','pb-try','pb-t'])url.searchParams.delete(k);history.replaceState(history.state,'',url);try{sessionStorage.removeItem('playboard.update.resume')}catch{}}
 async function check(force=false){
  if(stopped||busy||(!force&&document.hidden))return
  if(!valid(current)){publish('개발 버전');return}
  if(!navigator.onLine){publish('오프라인');return}
  busy=true
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000)
  try{
   const opts={cache:'no-store',signal:controller.signal}
   const res=await fetch(new URL('revision.txt?t='+Date.now(),document.baseURI),opts)
   if(!res.ok)throw Error('revision')
   latest=(await res.text()).trim();if(!valid(latest))throw Error('invalid revision')
   checked=new Date().toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul'})
   if(latest===current){publish('최신 상태');return}
   if(document.hidden||!canReload()){publish('업데이트 대기');return}
   const next=new URL(location.href);next.searchParams.set('pb-t',String(Date.now()))
   publish('새 버전 준비 중')
   const html=await fetch(next,opts),buildHtml=await html.text()
   if(!html.ok||!buildHtml.includes('<meta name="playboard-revision" content="'+latest+'">')){publish('서버 반영 대기');return}
   const entry=versionEntry(buildHtml,next.href),assets=versionAssets(buildHtml,next.href)
   if(!entry||!assets.length){publish('서버 반영 대기');return}
   publish('새 버전 내려받는 중')
   await Promise.all(assets.map(async asset=>{const response=await fetch(asset,{cache:'force-cache',signal:controller.signal});if(!response.ok)throw Error('asset');await response.arrayBuffer()}))
   if(stopped||document.hidden||!canReload()){publish('업데이트 대기');return}
   publish('업데이트 적용 중')
   const applied=await applyVersion({revision:latest,...entry})
   if(!applied)publish('업데이트 대기')
  }catch{publish('확인 실패 · 자동 재시도')}
  finally{clearTimeout(timeout);busy=false}
 }
 const resume=()=>{if(!document.hidden)void check(true)}
 const timer=setInterval(()=>check(),60000)
 document.addEventListener('visibilitychange',resume);window.addEventListener('online',resume);window.addEventListener('pageshow',resume)
 void check(true)
 return {check,stop(){stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);window.removeEventListener('pageshow',resume)}}
}
