<script setup>
import {computed,ref,onMounted,onUnmounted,nextTick} from 'vue'
import {TILE_PIECES,railStationTileFrame,createRailStationTiles,editRailStationTile,placeRailStationTile,railTileConnections,applyRailStationTiles} from '../lib/rail-station-tiles.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},node:{type:Object,required:true},nodeType:{type:String,default:'station'},selectedTrack:Number,busy:Boolean})
const emit=defineEmits(['update:modelValue','select-track','select-turnback','select-station'])
const current=computed(()=>({...props.node,type:props.nodeType,stationLayout:props.modelValue}))
const frame=computed(()=>railStationTileFrame(current.value,props.network,props.modelValue))
const draft=computed(()=>props.modelValue.tileLayout?.signature===frame.value.signature?props.modelValue.tileLayout:createRailStationTiles(current.value,props.network,props.modelValue).draft)
const connected=computed(()=>railTileConnections(frame.value,draft.value))
const mode=ref('NS'),placementNotice=ref(''),history=ref([]),svg=ref(null),tileWorld=ref(null),viewport=ref(null),hovered=ref(null),dragging=ref(false)
let lastCell=null,pan=null,resizeObserver=null
const ports={N:[0,-.5],E:[.5,0],S:[0,.5],W:[-.5,0]}
const names={NS:'세로 직선',EW:'가로 직선',NE:'위 오른쪽 대각선',NW:'위 왼쪽 대각선',SE:'아래 오른쪽 대각선',SW:'아래 왼쪽 대각선'}
function railPath(piece){const a=ports[piece[0]],b=ports[piece[1]];return 'M '+a.join(' ')+' L '+b.join(' ')}
const box=computed(()=>({x:frame.value.minX-.5,y:-frame.value.depth-2.6,w:frame.value.maxX-frame.value.minX+1,h:frame.value.depth*2+5.2}))
const pieces=computed(()=>draft.value.cells.flatMap(c=>c.pieces.map(piece=>({key:c.x+':'+c.y+':'+piece,x:c.x,y:c.y,piece}))))
const neighborLabels=computed(()=>frame.value.edges.map(edge=>{const rows=frame.value.external.filter(t=>t.sectionId===edge.id);return rows.length?{id:edge.id,name:rows[0].name,x:rows.reduce((n,t)=>n+t.x,0)/rows.length,y:rows[0].y,side:rows[0].side}:null}).filter(Boolean))
const viewportWidth=ref(0),viewportHeight=ref(0),zoom=ref(1)
const horizontal=computed(()=>(viewportWidth.value||720)>(viewportHeight.value||520)&&box.value.h>box.value.w)
const sceneBox=computed(()=>horizontal.value?{x:box.value.y,y:-box.value.x-box.value.w,w:box.value.h,h:box.value.w}:box.value)
const baseSize=computed(()=>Math.max(8,Math.min((viewportWidth.value||720)/sceneBox.value.w,(viewportHeight.value||520)/sceneBox.value.h)))
const size=computed(()=>baseSize.value*zoom.value)
const nodeRadius=computed(()=>Math.min(.075,2/size.value)),numberHeight=computed(()=>Math.min(.38,13/size.value)),numberWidth=computed(()=>Math.min(.58,17/size.value)),labelSize=computed(()=>Math.min(.52,12/size.value)),directionLabelSize=computed(()=>Math.min(.58,13/size.value))
const canvasWidth=computed(()=>Math.max(viewportWidth.value||720,sceneBox.value.w*size.value)),canvasHeight=computed(()=>Math.max(viewportHeight.value||520,sceneBox.value.h*size.value))
const canvasBox=computed(()=>{const b=sceneBox.value,w=canvasWidth.value/size.value,h=canvasHeight.value/size.value;return {x:b.x-(w-b.w)/2,y:b.y-(h-b.h)/2,w,h}})
const viewBox=computed(()=>[canvasBox.value.x,canvasBox.value.y,canvasBox.value.w,canvasBox.value.h].join(' '))
const upright=(x=0,y=0)=>horizontal.value?'rotate(90 '+x+' '+y+')':undefined
const pieceName=piece=>horizontal.value?names[{NS:'EW',EW:'NS',NE:'NW',NW:'SW',SE:'NE',SW:'SE'}[piece]]:names[piece]
const zoomLabel=computed(()=>Math.round(zoom.value*100)+'%')
function measure(){if(viewport.value){viewportWidth.value=Math.max(0,viewport.value.clientWidth-2);viewportHeight.value=Math.max(0,viewport.value.clientHeight-2)}}
async function zoomAt(value,event){
 const v=viewport.value,el=svg.value;if(!v||!el)return
 const area=v.getBoundingClientRect(),old=el.getBoundingClientRect(),cx=event?.clientX??area.left+area.width/2,cy=event?.clientY??area.top+area.height/2
 const fx=(cx-old.left)/Math.max(1,old.width),fy=(cy-old.top)/Math.max(1,old.height)
 zoom.value=Math.max(.25,Math.min(2.5,value))
 await nextTick()
 const rect=el.getBoundingClientRect();v.scrollLeft+=rect.left+fx*rect.width-cx;v.scrollTop+=rect.top+fy*rect.height-cy
}
function wheel(event){if(!event.deltaY)return;zoomAt(zoom.value*Math.exp(-event.deltaY*.0017),event)}

function localPoint(event){const el=svg.value,m=tileWorld.value?.getScreenCTM();if(!m)return null;const p=el.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const q=p.matrixTransform(m.inverse());return {x:Math.round(q.x),y:Math.round(q.y)}}
function editable(p){return p&&p.x>=frame.value.minX&&p.x<=frame.value.maxX&&Math.abs(p.y-frame.value.origin.y)>=2&&Math.abs(p.y)<frame.value.depth}
function updateDraft(next){emit('update:modelValue',{...props.modelValue,tileLayout:next})}
function paint(p){
 if(props.busy||mode.value==='select'||mode.value==='station'||!editable(p))return
 if(lastCell?.x===p.x&&lastCell?.y===p.y)return
 let next=draft.value
 if(lastCell){const steps=Math.max(Math.abs(p.x-lastCell.x),Math.abs(p.y-lastCell.y));for(let i=1;i<=steps;i++)next=editRailStationTile(frame.value,next,Math.round(lastCell.x+(p.x-lastCell.x)*i/steps),Math.round(lastCell.y+(p.y-lastCell.y)*i/steps),mode.value)}
 else next=editRailStationTile(frame.value,next,p.x,p.y,mode.value)
 lastCell=p;if(next!==draft.value)updateDraft(next)
}
function stopNodePointer(event){if(event.button===0&&mode.value!=='station')event.stopPropagation()}
function down(event){
 if(event.button===2&&viewport.value){event.preventDefault();pan={pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.value.scrollLeft,top:viewport.value.scrollTop};svg.value?.setPointerCapture?.(event.pointerId);return}
 if(event.button!==0||props.busy||mode.value==='select')return;const p=localPoint(event)
 if(mode.value==='station'){if(!p)return;const next=placeRailStationTile(current.value,props.network,props.modelValue,draft.value,p.x,p.y);if(next!==draft.value){event.preventDefault();history.value=[...history.value.slice(-39),draft.value];updateDraft(next);placementNotice.value=''}else placementNotice.value='기존 연결을 유지할 수 있는 다른 칸을 선택하세요.';return}
 if(!editable(p))return
 event.preventDefault();history.value=[...history.value.slice(-39),draft.value];dragging.value=true;lastCell=null;svg.value?.setPointerCapture?.(event.pointerId);paint(p)
}
function move(event){if(pan){if(viewport.value){viewport.value.scrollLeft=pan.left+pan.x-event.clientX;viewport.value.scrollTop=pan.top+pan.y-event.clientY}return}const p=localPoint(event),next=(mode.value==='station'?p&&p.x>=frame.value.minX&&p.x<=frame.value.maxX&&Math.abs(p.y)<=Math.floor(frame.value.depth/3):editable(p))?p:null;if(hovered.value?.x!==next?.x||hovered.value?.y!==next?.y)hovered.value=next;if(dragging.value)paint(p)}
function up(event){if(pan?.pointerId===event.pointerId)pan=null;dragging.value=false;lastCell=null;if(svg.value?.hasPointerCapture?.(event.pointerId))svg.value.releasePointerCapture(event.pointerId)}
function undo(){if(props.busy||!history.value.length)return;const prior=history.value.at(-1);history.value=history.value.slice(0,-1);if(prior.signature===railStationTileFrame(current.value,props.network,{...props.modelValue,tileLayout:prior}).signature)updateDraft(prior)}
function reset(){if(props.busy)return;history.value=[...history.value.slice(-39),draft.value];updateDraft(createRailStationTiles(current.value,props.network,props.modelValue).draft)}
function keydown(event){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undo()}if(event.key==='Escape')mode.value='select';if(event.key==='Delete')mode.value='erase'}
function prepareLayout(){if(!props.modelValue.tileLayout||props.modelValue.tileLayout.signature!==frame.value.signature||!draft.value.editedSides.length)return props.modelValue;return applyRailStationTiles(current.value,props.network,props.modelValue,draft.value)}
defineExpose({prepareLayout})
onMounted(async()=>{await nextTick();measure();if(typeof ResizeObserver!=='undefined'&&viewport.value){resizeObserver=new ResizeObserver(measure);resizeObserver.observe(viewport.value)}await nextTick();if(viewport.value){viewport.value.scrollTop=Math.max(0,(viewport.value.scrollHeight-viewport.value.clientHeight)/2);viewport.value.scrollLeft=Math.max(0,(viewport.value.scrollWidth-viewport.value.clientWidth)/2)}})
onUnmounted(()=>resizeObserver?.disconnect())
const platformColor=kind=>kind==='high'?'#e6b85e':kind==='low'?'#69b7e7':kind==='mixed'?'#a6c990':kind==='none'||kind==='unspecified'?null:'#8295a9'
</script>
<template>
 <section class="tile-board" aria-label="역 주변 격자 배선 편집" @keydown="keydown">
  <div class="tile-heading"><strong>배선 편집</strong><span>{{modelValue.trackCount}}선 / 본선 연결 {{connected.filter(c=>c.to.kind==='external').length}}개</span><button type="button" class="tile-fit" title="화면 너비에 맞춤" @click="zoomAt(1)">{{zoomLabel}} · 화면 맞춤</button></div>
  <div class="tile-toolbar" aria-label="선로 부품 선택">
   <button v-for="piece in TILE_PIECES" :key="piece" type="button" :aria-label="pieceName(piece)" :title="pieceName(piece)" :aria-pressed="mode===piece" :disabled="busy" @click="mode=piece"><svg viewBox="-.55 -.55 1.1 1.1" aria-hidden="true"><g :transform="horizontal?'rotate(-90)':undefined"><path :d="railPath(piece)" class="sample-outer"/><path :d="railPath(piece)" class="sample-inner"/></g></svg></button>
   <button type="button" class="station-tool" aria-label="역 부품" title="역 위치 배치" :aria-pressed="mode==='station'" :disabled="busy" @click="mode='station'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v9h14v-9M10 19v-6h4v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>역</button>
   <button type="button" :aria-pressed="mode==='erase'" :disabled="busy" @click="mode='erase'">지우개</button><button type="button" :aria-pressed="mode==='select'" @click="mode='select'">선택</button><button type="button" :disabled="!history.length||busy" @click="undo">되돌리기</button>
   <button type="button" :disabled="busy" @click="reset">자동 배선</button>
  </div>
  <div ref="viewport" class="tile-scroll" @wheel.prevent="wheel" @contextmenu.prevent>
   <svg ref="svg" class="tile-map" :viewBox="viewBox"  :width="canvasWidth" :height="canvasHeight" :style="{width:canvasWidth+'px',height:canvasHeight+'px'}" tabindex="0" :aria-label="node.name+'의 선로 배치 격자'" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="hovered=null" text-rendering="geometricPrecision">
    <defs><pattern id="rail-tile-cell-grid" width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse"><path d="M 1 0 H 0 V 1" class="grid-line"/></pattern></defs>
    <rect :x="canvasBox.x" :y="canvasBox.y" :width="canvasBox.w" :height="canvasBox.h" fill="url(#rail-tile-cell-grid)"/>
    <g ref="tileWorld" :transform="horizontal?'rotate(-90)':undefined">
    <rect :x="frame.origin.x+.42" :y="frame.origin.y-1.5" :width="modelValue.trackCount*2-0.84" height="3" rx=".16" class="station-zone"/>
    <g v-for="c in pieces" :key="c.key" :transform="'translate('+c.x+' '+c.y+')'" pointer-events="none">
     <path :d="railPath(c.piece)" class="tile-rail-outer"/>
     <path :d="railPath(c.piece)" class="tile-rail-inner"/>
    </g>
    <g v-if="hovered&&mode!=='select'" :transform="'translate('+(mode==='station'?2*Math.round((hovered.x-modelValue.trackCount)/2)+modelValue.trackCount:hovered.x)+' '+hovered.y+')'" pointer-events="none"><rect v-if="mode==='station'" :x="-modelValue.trackCount+.42" y="-1.5" :width="modelValue.trackCount*2-.84" height="3" class="tile-preview"/><rect v-else x="-.5" y="-.5" width="1" height="1" :class="mode==='erase'?'erase-preview':'tile-preview'"/><template v-if="mode!=='erase'&&mode!=='station'"><path :d="railPath(mode)" class="preview-rail"/></template></g>
    <g v-for="t in frame.station" :key="t.id" :transform="'translate('+t.x+' '+t.y+')'" class="tile-station-track" :class="{selected:selectedTrack===t.id}" role="button" :aria-pressed="selectedTrack===t.id" tabindex="0" :aria-label="t.id+'번 선로 설정'" @pointerdown="stopNodePointer" @click="mode!=='station'&&emit('select-track',t.id)" @keydown.enter.prevent="emit('select-track',t.id)">
     <rect x="-.47" y="-1.49" width=".94" height="2.98" class="track-zone"/>
     <path d="M 0 -1.5 V 1.5" :class="['tile-rail-outer',t.track.role==='siding'?'tile-siding':'']"/><path d="M 0 -1.5 V 1.5" class="tile-rail-inner"/>
     <rect v-if="platformColor(t.track.left)" x="-.47" y="-1" width=".18" height="2" :fill="platformColor(t.track.left)"/>
     <rect v-if="platformColor(t.track.right)" x=".29" y="-1" width=".18" height="2" :fill="platformColor(t.track.right)"/>
     <circle cy="-1.45" :r="nodeRadius" class="tile-node"/><circle cy="1.45" :r="nodeRadius" class="tile-node"/>
     <g :transform="upright()"><rect :x="-numberWidth/2" :y="-numberHeight/2" :width="numberWidth" :height="numberHeight" rx=".07" class="tile-number-bg"/><text :y="labelSize*.34" :style="{fontSize:labelSize+'px'}" text-anchor="middle" class="tile-label">{{t.id}}</text></g>
    </g>
    <g :transform="'translate('+(frame.origin.x-1)+' '+frame.origin.y+')'" class="tile-station-building" role="button" tabindex="0" aria-label="역 기본 설정" @pointerdown="stopNodePointer" @click="mode!=='station'&&emit('select-station')" @keydown.enter.prevent="emit('select-station')"><g :transform="upright()"><rect x="-.45" y="-.65" width=".9" height="1.3" rx=".08"/><path d="M -.34 -.12 L 0 -.43 L .34 -.12 M -.23 -.12 V .3 H .23 V -.12" fill="none"/></g></g>
    <g v-for="a in frame.external" :key="a.sectionId+':'+a.trackId" :transform="'translate('+a.x+' '+a.y+')'" aria-hidden="true"><path :d="'M 0 '+(-a.side*.5)+' V '+(a.side*.5)" class="tile-rail-outer"/><path :d="'M 0 '+(-a.side*.5)+' V '+(a.side*.5)" class="tile-rail-inner"/><circle :cy="-a.side*.46" :r="nodeRadius" class="tile-node"/><text :y="a.side*.83" :transform="upright(0,a.side*.83)" :style="{fontSize:labelSize+'px'}" text-anchor="middle" class="tile-label">{{a.trackId}}</text></g>
    <text v-for="a in neighborLabels" :key="a.id" :x="a.x" :y="a.y+a.side*1.35" :transform="upright(a.x,a.y+a.side*1.35)" :text-anchor="horizontal?(a.side===-1?'start':'end'):'middle'" :style="{fontSize:directionLabelSize+'px'}" class="tile-neighbor">{{a.name}} 방면</text>
    <g v-for="a in frame.turnbacks" :key="a.direction+':'+a.index" :transform="'translate('+a.x+' '+a.y+')'" class="turnback-anchor" role="button" tabindex="0" :aria-label="a.direction+' 회차선 설정'" @pointerdown="stopNodePointer" @click="emit('select-turnback',a.direction)" @keydown.enter.prevent="emit('select-turnback',a.direction)"><path :d="'M 0 '+(-a.side*.5)+' V '+(a.side*.34)" class="tile-rail-outer tile-siding"/><path :d="'M 0 '+(-a.side*.5)+' V '+(a.side*.34)" class="tile-rail-inner"/><path :d="'M -.22 '+(a.side*.34)+' H .22'" class="stop-buffer"/><text :y="a.side*.9" :transform="upright(0,a.side*.9)" text-anchor="middle" class="tile-label">회{{a.index+1}}</text></g>
    </g>
   </svg>
  </div>
  <small v-if="placementNotice" class="tile-notice" role="status">{{placementNotice}}</small><small class="tile-guide">선로 또는 역 부품 선택 · 배치 / 지우기 · 휠 확대 / 우클릭 이동</small>
 </section>
</template>
<style scoped>
.tile-board{display:grid;gap:8px;min-width:0}.tile-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px}.tile-heading span,.tile-guide{font:12px/1.5 system-ui;color:#aab8ca}.tile-notice{color:#efca91;font:12px system-ui}.tile-toolbar{display:flex;flex-wrap:wrap;gap:5px}.tile-toolbar button{appearance:none;min-width:0;width:auto;min-height:35px;padding:5px 8px;border:1px solid #45546a;background:#202d3d;color:#e8edf5;border-radius:5px;font:600 12px system-ui;cursor:pointer}.tile-toolbar button[aria-pressed=true]{border-color:#e4c480;background:#5d4a31;color:#fff2d1}.tile-toolbar button:disabled{opacity:.5}.tile-toolbar svg{width:23px;height:23px;display:block}.tile-toolbar .station-tool{display:flex;align-items:center;gap:3px}.tile-toolbar .station-tool svg{width:17px;height:17px}.sample-outer{fill:none;stroke:#d2dce6;stroke-width:.15}.sample-inner{fill:none;stroke:#202d3d;stroke-width:.065}.tile-fit{appearance:none;width:auto;min-width:0;min-height:30px;padding:4px 8px;border:1px solid #45546a;background:#202d3d;color:#e8edf5;border-radius:5px;font:600 12px system-ui}.tile-scroll{height:70dvh;width:100%;box-sizing:border-box;overflow:auto;border:1px solid #45546a;background-color:#101722;background-image:linear-gradient(90deg,#28374755 1px,transparent 1px),linear-gradient(#28374755 1px,transparent 1px);background-size:34px 34px;scrollbar-width:thin;border-radius:7px}.tile-map,.tile-toolbar svg{fill:none;stroke:none;stroke-width:0;stroke-linejoin:miter;stroke-linecap:butt}.tile-map{display:block;margin:auto;max-width:none;touch-action:none;user-select:none;outline:none;background:#101722}.grid-line{fill:none;stroke:#334353;stroke-width:.035}.tile-rail-outer,.tile-rail-inner,.preview-rail,.stop-buffer{fill:none;stroke-linejoin:round;stroke-linecap:butt}.tile-rail-outer{stroke:#bdcbd6;stroke-width:.16}.tile-rail-inner{stroke:#101722;stroke-width:.07}.tile-siding{stroke:#c4aae8}.stop-buffer{stroke:#e6b6ba;stroke-width:.10}.station-zone{fill:#263743;fill-opacity:.26;stroke:#41586b;stroke-width:.025;stroke-dasharray:.12 .10}.tile-map .track-zone{fill:transparent;stroke:none}.tile-station-track{outline:none}.tile-station-track.selected .tile-rail-outer,.tile-station-track:focus-visible .tile-rail-outer{stroke:#e2c27b}.tile-station-track.selected .tile-number-bg,.tile-station-track:focus-visible .tile-number-bg{stroke:#e2c27b;stroke-width:.035}.tile-number-bg{fill:#101722;stroke:#556674;stroke-width:.018}.tile-label{font:700 .39px system-ui,sans-serif;fill:#f4e6ca;stroke:none}.tile-neighbor{font:700 .48px system-ui,sans-serif;fill:#ecf0f5;stroke:none}.tile-node{fill:#8eafc0;stroke:#101722;stroke-width:.022}.tile-preview{fill:#e1bf73;fill-opacity:.18;stroke:#e1bf73;stroke-width:.04}.erase-preview{fill:#e58d86;fill-opacity:.2;stroke:#e58d86;stroke-width:.05}.preview-rail{stroke:#ffe4a5;stroke-width:.10;stroke-dasharray:.14 .08}.tile-station-track,.tile-station-building,.turnback-anchor{cursor:pointer}.tile-station-building rect{fill:#26384b;stroke:#deb976;stroke-width:.045}.tile-station-building path{stroke:#eac98c;stroke-width:.07}
</style>
