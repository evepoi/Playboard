import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')
document.getElementById('app').addEventListener(
  'gesturestart',
  (event) => {
    if (event.cancelable) event.preventDefault()
  },
  { passive: false },
)
import './phone.css'
