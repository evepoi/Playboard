import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { watchUpdates } from './updates.js'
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
  onStatus: () => {},
  canReload: () => pendingWrites===0 && !document.querySelector('input:focus, textarea:focus, select:focus'),
  getPage: () => null,
  restorePage: () => {},
})
