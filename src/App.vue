<script setup>
import WorldPreview from './components/WorldPreview.vue'
// Playboard is deliberately device-only. Existing cloud records are not modified.
const deviceClock=()=>Date.now()
try{sessionStorage.removeItem('playboard.session')}catch{}
</script>
<template>
 <WorldPreview :device-clock="deviceClock"/>
</template>
