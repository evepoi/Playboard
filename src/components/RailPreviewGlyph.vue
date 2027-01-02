<script setup>
import {computed} from 'vue'
import {previewTrainKind} from '../lib/rail-preview.mjs'
const props=defineProps({kind:String,waiting:Boolean})
const design=computed(()=>previewTrainKind(props.kind))
</script>
<template>
 <g :style="{fill:design.color,stroke:waiting?'#ffd086':'#172131',strokeWidth:waiting?'1.1':'0.7'}" stroke-linejoin="round">
  <template v-if="kind==='metro-local'">
   <rect x="-12" y="-3.5" width="6.5" height="7" rx="1.2"/><rect x="-4.6" y="-3.5" width="6.5" height="7" rx="1.2"/><path d="M 3,-3.5 H 10 L 12,0 L 10,3.5 H 3 Z"/>
  </template>
  <template v-else-if="kind==='metro-express'">
   <rect x="-13" y="-3" width="12" height="6" rx="2"/><path d="M 0,-3 H 8 Q 13,-3 14,0 Q 13,3 8,3 H 0 Z"/><path d="M -10,0 H 8" fill="none" stroke="#172131" stroke-width=".8"/>
  </template>
  <template v-else-if="kind==='local'">
   <rect x="-13" y="-4" width="8" height="8" rx=".8"/><rect x="-4" y="-4" width="7" height="8" rx=".8"/><path d="M 4,-4 H 11 L 13,0 L 11,4 H 4 Z"/><path d="M -10,-1.6 H -8 M -1,-1.6 H 1" fill="none" stroke="#172131" stroke-width="1"/>
  </template>
  <template v-else-if="kind==='express'">
   <rect x="-14" y="-3.8" width="10" height="7.6" rx="1"/><path d="M -3,-3.8 H 7 L 14,0 L 7,3.8 H -3 Z"/><path d="M -11,0 H 7" fill="none" stroke="#172131" stroke-width=".9"/>
  </template>
  <template v-else-if="kind==='high-speed'">
   <path d="M -14,0 L -9,-3.6 H 7 Q 12,-3.6 15,0 Q 12,3.6 7,3.6 H -9 Z"/><path d="M -7,0 H 9" fill="none" stroke="#172131" stroke-width="1.2"/>
  </template>
  <template v-else-if="kind==='super-high-speed'">
   <path d="M -16,0 L -10,-3 H 4 Q 11,-3 16,0 Q 11,3 4,3 H -10 Z"/><path d="M -8,-1 H 6 M -8,1 H 6" fill="none" stroke="#172131" stroke-width=".65"/>
  </template>
  <template v-else>
   <rect x="-15" y="-3.7" width="7" height="7.4" rx=".4"/><rect x="-7" y="-3.7" width="7" height="7.4" rx=".4"/><path d="M 1,-4 H 11 L 15,0 L 11,4 H 1 Z"/><rect x="5" y="-2" width="4" height="4" rx=".5" fill="#172131" stroke="none"/>
  </template>
  <path d="M 8,-1.4 L 11,0 L 8,1.4" fill="none" stroke="#f5f8ff" stroke-width="1.1" stroke-linecap="round" />
 </g>
</template>
