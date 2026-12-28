import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { watchUpdates } from './updates.js'
import {canApplyUpdate} from './lib/update-safety.mjs'
import { pendingWrites, purgeRetiredContent } from './data-engine.js'

purgeRetiredContent().catch(console.error)
createApp(App).mount('#app')
document.getElementById('app').addEventListener(
  'gesturestart',
  (event) => {
    if (event.cancelable) event.preventDefault()
  },
  { passive: false },
)
import './phone.css'

// Check deployed revisions and apply updates without requiring manual refresh.
watchUpdates({
  onStatus: ({status}) => {
    const notice=document.getElementById('pb-update-notice'),screen=document.getElementById('pb-update-screen');
    if(screen)screen.hidden=status!=='업데이트 적용 중';
    if(notice){notice.hidden=!status.startsWith('새 버전')&&!status.startsWith('업데이트 대기');notice.textContent=status.startsWith('업데이트 대기')?'새 버전 준비됨 · 자동 적용 대기':status;}
  },
  canReload: () => canApplyUpdate() && pendingWrites===0 && !document.querySelector('#app > .pb-loading, input:focus, textarea:focus, select:focus'),
  getPage: () => null,
  restorePage: () => {},
})
