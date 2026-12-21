<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
const clock = ref(Date.now())
let timer
onMounted(() => { timer = setInterval(() => { clock.value = Date.now() }, 1000) })
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <section class="world-preview">
    <div class="game-shell">
      <header class="game-head">
        <div class="game-brand">
          <span class="game-logo">P</span>
          <div><strong>PLAYBOARD</strong><small>PROJECT TIMELINE</small></div>
        </div>
        <div class="game-clock">
          <small>{{ new Date(clock).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).replaceAll('-', '.') }}</small>
          <strong>{{ new Date(clock).toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour12: false, hour: '2-digit', minute: '2-digit' }) }}</strong>
        </div>
      </header>
    </div>
  </section>
</template>

<style scoped>
.world-preview{position:fixed;inset:0;background:#0b111b;color:#edf2f8;overflow:hidden;font:14px system-ui}
.game-shell{max-width:600px;height:100%;margin:auto;padding:0 max(14px,env(safe-area-inset-right)) 0 max(14px,env(safe-area-inset-left));box-sizing:border-box}
.game-head{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #2a394a;margin-bottom:12px;padding:calc(12px + env(safe-area-inset-top)) 0 14px}
.game-brand{display:flex;align-items:center;gap:9px;min-width:0}
.game-logo{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:10px;background:#d8b97e;color:#18202b;font-weight:900;font-size:22px}
.game-head strong{display:block}
.game-brand strong{font-size:clamp(13px,4vw,19px);letter-spacing:.5px}
.game-head small{display:block;margin:0;color:#91a5bb;line-height:1.4}
.game-brand small{font-size:9px;letter-spacing:1px;margin-top:3px}
.game-clock{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.game-clock small{font-size:11px;letter-spacing:0}
.game-clock strong{font-size:20px;color:#e8cf9b}
</style>
