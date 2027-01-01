<script>
// Reuse the fetched source sheet for every visible sprite.
const sheets=new Map()
function loadSheet(url){
 if(!sheets.has(url)){
  const image=new Image();image.crossOrigin='anonymous'
  const promise=new Promise((resolve,reject)=>{image.onload=()=>resolve(image);image.onerror=()=>reject(Error('source image unavailable'));image.src=url}).catch(error=>{sheets.delete(url);throw error})
  sheets.set(url,promise)
  if(sheets.size>16)sheets.delete(sheets.keys().next().value)
 }
 return sheets.get(url)
}
</script>
<script setup>
import {computed,ref,watch,nextTick,onBeforeUnmount} from 'vue'
import {recolorPixels} from '../lib/dts-color-palette.mjs'
import {extinguishCabLights} from '../lib/rail-coupling.mjs'
import {removeBlueBackground,opaqueHorizontalBounds} from '../lib/dts-chroma-key.mjs'
const props=defineProps({sourceUrl:{type:String,required:true},crop:{type:Object,required:true},sourceWidth:{type:Number,required:true},sourceHeight:{type:Number,required:true},zoom:{type:Number,default:1},chromaKey:{type:Boolean,default:true},trimHorizontal:{type:Boolean,default:false},lampOffEnd:String,lampReferenceCrop:Object,liveryColors:Array})
const canvas=ref(null),fallback=ref(false),keyed=ref(0),darkened=ref(0),recolored=ref(0),renderWidth=ref(0)
let renderId=0
const size=computed(()=>({width:(renderWidth.value||props.crop.w)*props.zoom+'px',height:props.crop.h*props.zoom+'px'}))
const rawStyle=computed(()=>({...size.value,backgroundImage:'url("'+props.sourceUrl+'")',backgroundSize:props.sourceWidth*props.zoom+'px '+props.sourceHeight*props.zoom+'px',backgroundPosition:-props.crop.x*props.zoom+'px '+(-props.crop.y*props.zoom)+'px'}))
async function render(){
 const id=++renderId;fallback.value=false;keyed.value=0;darkened.value=0;recolored.value=0;renderWidth.value=props.crop.w
 if(!props.sourceUrl||!props.crop.w||!props.crop.h)return
 try{
  const image=await loadSheet(props.sourceUrl)
  await nextTick()
  if(id!==renderId||!canvas.value)return
  const c=props.crop,el=canvas.value;el.width=c.w;el.height=c.h
  const context=el.getContext('2d',{willReadFrequently:true})
  context.imageSmoothingEnabled=false
  context.clearRect(0,0,c.w,c.h)
  context.drawImage(image,c.x,c.y,c.w,c.h,0,0,c.w,c.h)
  if(props.chromaKey||props.trimHorizontal||props.lampOffEnd||props.liveryColors?.length){
   const data=context.getImageData(0,0,c.w,c.h)
   const alt=props.lampReferenceCrop,originalBeforeDarkening=props.liveryColors?.length?data.data.slice():null
   let protectedLamps=null
   if((props.lampOffEnd||props.liveryColors?.length)&&alt&&alt.w===c.w&&alt.h===c.h&&alt.x>=0&&alt.y>=0&&alt.x+alt.w<=image.naturalWidth&&alt.y+alt.h<=image.naturalHeight){
    context.clearRect(0,0,c.w,c.h);context.drawImage(image,alt.x,alt.y,alt.w,alt.h,0,0,c.w,c.h)
    const reference=context.getImageData(0,0,c.w,c.h)
    if(props.liveryColors?.length){protectedLamps=data.data.slice();extinguishCabLights(protectedLamps,c.w,c.h,'left',reference.data);extinguishCabLights(protectedLamps,c.w,c.h,'right',reference.data)}
    if(props.lampOffEnd)darkened.value=extinguishCabLights(data.data,c.w,c.h,props.lampOffEnd,reference.data)
   }
   if(props.chromaKey)keyed.value=removeBlueBackground(data.data,c.w,c.h)
   if(props.liveryColors?.length)recolored.value=recolorPixels(data.data,props.liveryColors,originalBeforeDarkening,protectedLamps)
   const bounds=props.trimHorizontal?opaqueHorizontalBounds(data.data,c.w,c.h):{left:0,width:c.w}
   if(bounds.width!==c.w){el.width=bounds.width;context.putImageData(data,-bounds.left,0)}
   else context.putImageData(data,0,0)
   renderWidth.value=bounds.width
  }
 }catch{if(id===renderId){renderWidth.value=props.crop.w;fallback.value=true}}
}
watch(()=>[props.sourceUrl,props.crop.x,props.crop.y,props.crop.w,props.crop.h,props.chromaKey,props.trimHorizontal,props.lampOffEnd,props.lampReferenceCrop,props.liveryColors],render,{immediate:true,flush:'post'})
onBeforeUnmount(()=>{renderId++})
</script>
<template>
 <canvas v-if="!fallback" ref="canvas" class="dts-rendered-sprite" :style="size" :data-keyed-pixels="keyed" :data-darkened-lamps="darkened" :data-recolored-pixels="recolored" aria-hidden="true"></canvas>
 <i v-else class="dts-rendered-sprite raw-sprite" :style="rawStyle" :title="chromaKey?'크로마키 적용 불가 · 원본 표시':'원본 표시'" aria-hidden="true"></i>
</template>
<style scoped>
.dts-rendered-sprite{display:block;flex:none;max-width:none;image-rendering:pixelated;image-rendering:crisp-edges}
.raw-sprite{background-repeat:no-repeat}
</style>
