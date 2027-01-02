<script setup>
import {computed,ref,watch,onMounted,onUnmounted,nextTick} from 'vue'
import {TILE_PIECES,railStationTileFrame,createRailStationTiles,editRailStationTile,placeRailStationTile,resizeRailStationTileArea,moveRailApproachTile,moveRailTurnbackTile,moveRailStationLaneTile,railPlatformTiles,editRailPlatformTile,railTileConnections,applyRailStationTiles} from '../lib/rail-station-tiles.mjs'
const props=defineProps({modelValue:{type:Object,required:true},network:{type:Object,required:true},node:{type:Object,required:true},nodeType:{type:String,default:'station'},selectedTrack:Number,busy:Boolean,notice:String,error:String})
const emit=defineEmits(['update:modelValue','select-track','select-turnback','select-station','apply'])
const current=computed(()=>({...props.node,type:props.nodeType,stationLayout:props.modelValue}))
const resolved=computed(()=>{
 let frame=railStationTileFrame(current.value,props.network,props.modelValue),draft=props.modelValue.tileLayout?.signature===frame.signature?props.modelValue.tileLayout:createRailStationTiles(current.value,props.network,props.modelValue).draft
 if(frame.gridVersion!==2&&!draft.editedSides.length){const compact=createRailStationTiles(current.value,props.network,{...props.modelValue,tileLayout:{...draft,gridVersion:2,stationColumns:undefined}});frame=compact.frame;draft=compact.draft}
 if(frame.stationLength<7){draft=resizeRailStationTileArea(current.value,props.network,props.modelValue,draft,7);frame=railStationTileFrame(current.value,props.network,{...props.modelValue,tileLayout:draft})}
 return {frame,draft}
})
const frame=computed(()=>resolved.value.frame),draft=computed(()=>resolved.value.draft)
const platformParts=computed(()=>railPlatformTiles(frame.value,props.modelValue,draft.value))
const connected=computed(()=>railTileConnections(frame.value,draft.value))
const mode=ref('select'),movingApproach=ref(''),placementNotice=ref(''),history=ref([]),svg=ref(null),tileWorld=ref(null),viewport=ref(null),hovered=ref(null),dragging=ref(false)
let lastCell=null,pan=null,laneDrag=null,approachDrag=null,resizeObserver=null
const ports={N:[0,-.5],E:[.5,0],S:[0,.5],W:[-.5,0]}
const names={NS:'세로 직선',EW:'가로 직선',NE:'위 오른쪽 대각선',NW:'위 왼쪽 대각선',SE:'아래 오른쪽 대각선',SW:'아래 왼쪽 대각선'}
function railPath(piece){const a=ports[piece[0]],b=ports[piece[1]];return 'M '+a.join(' ')+' L '+b.join(' ')}
const box=computed(()=>({x:frame.value.minX-2.5,y:frame.value.minY-3,w:frame.value.maxX-frame.value.minX+5,h:frame.value.maxY-frame.value.minY+6}))
const pieces=computed(()=>draft.value.cells.map(c=>({...c,key:c.x+':'+c.y,path:c.pieces.map(railPath).join(' ')})))
const previewPieces=computed(()=>{if(!hovered.value||!TILE_PIECES.includes(mode.value))return [];const {x,y}=hovered.value;return [...new Set([...(draft.value.cells.find(c=>c.x===x&&c.y===y)?.pieces??[]),mode.value])]})
const neighborLabels=computed(()=>frame.value.edges.map(edge=>{const rows=frame.value.external.filter(t=>t.sectionId===edge.id);return rows.length?{id:edge.id,name:rows[0].name,x:rows.reduce((n,t)=>n+t.x,0)/rows.length,y:rows.reduce((n,t)=>n+t.y,0)/rows.length,side:rows[0].side,port:rows[0].port}:null}).filter(Boolean))
const turnbackHandleId=a=>'turnback:'+a.direction+':'+a.index
const turnbackLabels=computed(()=>frame.value.turnbacks.map(a=>({...a,id:turnbackHandleId(a),name:(a.direction==='up'?'상행':'하행')+' 회차 '+(a.index+1),turnback:true})))
const connectionLabels=computed(()=>[...neighborLabels.value,...turnbackLabels.value])
const viewportWidth=ref(0),viewportHeight=ref(0),zoom=ref(1),baseSize=ref(0)
const horizontal=computed(()=>(viewportWidth.value||720)>(viewportHeight.value||520))
const sceneBox=computed(()=>horizontal.value?{x:box.value.y,y:-box.value.x-box.value.w,w:box.value.h,h:box.value.w}:box.value)
const fitSize=computed(()=>Math.max(8,Math.min((viewportWidth.value||720)/sceneBox.value.w,(viewportHeight.value||520)/sceneBox.value.h)))
const size=computed(()=>(baseSize.value||fitSize.value)*zoom.value)
const nodeRadius=computed(()=>Math.min(.075,2/size.value)),numberHeight=computed(()=>Math.min(.38,13/size.value)),numberWidth=computed(()=>Math.min(.58,17/size.value)),labelSize=computed(()=>Math.min(.52,12/size.value)),directionLabelSize=computed(()=>Math.min(.58,13/size.value))
const canvasWidth=computed(()=>Math.max(viewportWidth.value||720,sceneBox.value.w*size.value)),canvasHeight=computed(()=>Math.max(viewportHeight.value||520,sceneBox.value.h*size.value))
const canvasBox=computed(()=>{const b=sceneBox.value,w=canvasWidth.value/size.value,h=canvasHeight.value/size.value;return {x:b.x-(w-b.w)/2,y:b.y-(h-b.h)/2,w,h}})
const viewBox=computed(()=>[canvasBox.value.x,canvasBox.value.y,canvasBox.value.w,canvasBox.value.h].join(' '))
const upright=(x=0,y=0)=>horizontal.value?'rotate(90 '+x+' '+y+')':undefined
watch([canvasBox,size],([b,factor],[old,oldFactor])=>{if(viewport.value&&old&&Math.abs(factor-oldFactor)<.01){viewport.value.scrollLeft+=(old.x-b.x)*factor;viewport.value.scrollTop+=(old.y-b.y)*factor}},{flush:'post'})
const pieceName=piece=>horizontal.value?names[{NS:'EW',EW:'NS',NE:'NW',NW:'SW',SE:'NE',SW:'SE'}[piece]]:names[piece]
const zoomLabel=computed(()=>Math.round(zoom.value*100)+'%')
function measure(){if(viewport.value){const w=Math.max(0,viewport.value.clientWidth-2),h=Math.max(0,viewport.value.clientHeight-2);if(w!==viewportWidth.value||h!==viewportHeight.value){viewportWidth.value=w;viewportHeight.value=h;baseSize.value=fitSize.value}}}
async function zoomAt(value,event){
 const v=viewport.value,el=svg.value;if(!v||!el)return
 const area=v.getBoundingClientRect(),old=el.getBoundingClientRect(),cx=event?.clientX??area.left+area.width/2,cy=event?.clientY??area.top+area.height/2
 const fx=(cx-old.left)/Math.max(1,old.width),fy=(cy-old.top)/Math.max(1,old.height)
 if(!event&&value===1)baseSize.value=fitSize.value
 zoom.value=Math.max(.20,Math.min(6,value))
 await nextTick()
 const rect=el.getBoundingClientRect();v.scrollLeft+=rect.left+fx*rect.width-cx;v.scrollTop+=rect.top+fy*rect.height-cy
}
function wheel(event){if(!event.deltaY)return;zoomAt(zoom.value*Math.exp(-event.deltaY*.0017),event)}

function localPoint(event){const el=svg.value,m=tileWorld.value?.getScreenCTM();if(!m)return null;const p=el.createSVGPoint();p.x=event.clientX;p.y=event.clientY;const q=p.matrixTransform(m.inverse());return {x:Math.round(q.x),y:Math.round(q.y)}}
function editable(p){return p&&p.x>=frame.value.minX&&p.x<=frame.value.maxX&&(frame.value.gridVersion===2||Math.abs(p.y-frame.value.origin.y)>frame.value.half)&&p.y>=frame.value.minY&&p.y<=frame.value.maxY}
function platformEditable(p){return p&&Math.abs(p.y-frame.value.origin.y)<=30&&!frame.value.station.some(t=>t.x===p.x)&&frame.value.station.some(t=>Math.abs(t.x-p.x)===1&&!['siding','turnback'].includes(t.track.role))}
function platformHit(p){return platformEditable(p)&&platformParts.value.some(part=>{const lane=frame.value.station.find(t=>t.id===part.trackId);return lane&&lane.x+(part.side==='left'?-1:1)===p.x&&frame.value.origin.y+part.offset===p.y})}
function brushEditable(p){return mode.value==='platform-high'||mode.value==='platform-low'?platformEditable(p):mode.value==='erase'?editable(p)||platformHit(p):editable(p)}
function updateDraft(next){emit('update:modelValue',{...props.modelValue,tileLayout:next})}
function remember(){history.value=[...history.value.slice(-39),{layout:props.modelValue,draft:draft.value}]}
function startApproachDrag(event,id){if(event.button!==0||props.busy)return;const group=connectionLabels.value.find(a=>a.id===id),start=localPoint(event);if(!group||!start)return;event.stopPropagation();event.preventDefault();approachDrag={id,pointerId:event.pointerId,x:event.clientX,y:event.clientY,start,center:{x:Math.round(group.x),y:Math.round(group.y)}};chooseApproach(id);svg.value?.setPointerCapture?.(event.pointerId)}
function approachDragPoint(p,drag){return p?{x:drag.center.x+p.x-drag.start.x,y:drag.center.y+p.y-drag.start.y}:null}
function badgeWidth(a){return (a.name.length+7)*directionLabelSize.value*.83+.20}
function badgeHeight(a){return a?.turnback?Math.min(.88,directionLabelSize.value*1.85):directionLabelSize.value*1.85}
function badgePosition(a){const alongScreenX=horizontal.value===['N','S'].includes(a.port),gap=1.15+(alongScreenX?badgeWidth(a):badgeHeight(a))/2;return {x:a.x-ports[a.port][0]*gap,y:a.y-ports[a.port][1]*gap}}
function badgeTransform(a){const p=badgePosition(a);return 'translate('+p.x+' '+p.y+')'}
function relocateApproach(id,p){if(!p)return false;const turn=turnbackLabels.value.find(a=>a.id===id),layout={...props.modelValue,tileLayout:draft.value},next=turn?moveRailTurnbackTile(current.value,props.network,layout,draft.value,turn.direction,turn.index,p.x,p.y):moveRailApproachTile(current.value,props.network,layout,draft.value,id,p.x,p.y);if(next===draft.value){placementNotice.value='다른 격자 위치를 선택하세요.';return false}const before=railTileConnections(frame.value,draft.value).length,nextFrame=railStationTileFrame(current.value,props.network,{...props.modelValue,tileLayout:next});const after=railTileConnections(nextFrame,next).length;remember();updateDraft(next);movingApproach.value='';mode.value='select';placementNotice.value=after<before?'연결점을 이동했습니다. 끊어진 선로를 이어 주세요.':'';return true}
function chooseApproach(id){if(props.busy)return;const turn=turnbackLabels.value.find(a=>a.id===id);if(turn)emit('select-turnback',turn.direction);movingApproach.value=id;mode.value='approach';placementNotice.value='이동 손잡이를 끌거나, 옮길 격자 칸을 클릭하세요.'}
function turnbackRail(a){const [x,y]=ports[a.port];return 'M '+x+' '+y+' L '+(-x*.68)+' '+(-y*.68)}
function turnbackBuffer(a){const [x,y]=ports[a.port],bx=-x*.68,by=-y*.68;return 'M '+(bx-y*.44)+' '+(by+x*.44)+' L '+(bx+y*.44)+' '+(by-x*.44)}
function paintCell(layout,next,p){
 if(mode.value==='platform-high'||mode.value==='platform-low'||(mode.value==='erase'&&platformHit(p)))return editRailPlatformTile(current.value,props.network,layout,next,p.x,p.y,mode.value==='erase'?'erase':mode.value.slice(9))
 return {layout,draft:editRailStationTile(frame.value,next,p.x,p.y,mode.value,true)}
}
function paint(p){
 if(props.busy||mode.value==='select'||mode.value==='station'||mode.value==='approach'||!brushEditable(p))return
 if(lastCell?.x===p.x&&lastCell?.y===p.y)return
 let next={layout:props.modelValue,draft:draft.value}
 if(lastCell){const steps=Math.max(Math.abs(p.x-lastCell.x),Math.abs(p.y-lastCell.y));for(let i=1;i<=steps;i++)next=paintCell(next.layout,next.draft,{x:Math.round(lastCell.x+(p.x-lastCell.x)*i/steps),y:Math.round(lastCell.y+(p.y-lastCell.y)*i/steps)})}
 else next=paintCell(next.layout,next.draft,p)
 lastCell=p;if(next.draft!==draft.value)emit('update:modelValue',{...next.layout,tileLayout:next.draft})
}
const nodeSelectMode=()=>mode.value==='select'
function stopNodePointer(event){if(event.button===0&&nodeSelectMode())event.stopPropagation()}
function startLaneDrag(event,t){if(event.button===0&&nodeSelectMode()){event.stopPropagation();laneDrag={id:t.id,pointerId:event.pointerId,x:event.clientX,y:event.clientY};emit('select-track',t.id);svg.value?.setPointerCapture?.(event.pointerId)}else stopNodePointer(event)}
function down(event){
 if(event.button===2&&viewport.value){event.preventDefault();pan={pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.value.scrollLeft,top:viewport.value.scrollTop};svg.value?.setPointerCapture?.(event.pointerId);return}
 if(event.button!==0||props.busy||mode.value==='select')return;const p=localPoint(event)
 if(mode.value==='station'){if(!p)return;const next=placeRailStationTile(current.value,props.network,{...props.modelValue,tileLayout:draft.value},draft.value,p.x,p.y);if(next!==draft.value){event.preventDefault();remember();updateDraft(next);placementNotice.value=''}else placementNotice.value='기존 연결을 유지할 수 있는 다른 칸을 선택하세요.';return}
 if(mode.value==='approach'){if(!p||!movingApproach.value)return;relocateApproach(movingApproach.value,p);return}
 if(!brushEditable(p))return
 event.preventDefault();remember();dragging.value=true;lastCell=null;svg.value?.setPointerCapture?.(event.pointerId);paint(p)
}
function move(event){if(pan){if(viewport.value){viewport.value.scrollLeft=pan.left+pan.x-event.clientX;viewport.value.scrollTop=pan.top+pan.y-event.clientY}return}const p=localPoint(event);if(approachDrag){hovered.value=approachDragPoint(p,approachDrag);return}const next=(mode.value==='station'?p&&p.x>=frame.value.minX&&p.x<=frame.value.maxX&&p.y>=frame.value.minY&&p.y<=frame.value.maxY:mode.value==='approach'?p:brushEditable(p))?p:null;if(hovered.value?.x!==next?.x||hovered.value?.y!==next?.y)hovered.value=next;if(dragging.value)paint(p)}
function up(event){if(approachDrag?.pointerId===event.pointerId){const drag=approachDrag;approachDrag=null;if(event.type!=='pointercancel'){const p=localPoint(event);if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>5){chooseApproach(drag.id);relocateApproach(drag.id,approachDragPoint(p,drag))}else chooseApproach(drag.id)}}if(laneDrag?.pointerId===event.pointerId){const drag=laneDrag;laneDrag=null;const p=localPoint(event);if(p&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)>5){const moved=moveRailStationLaneTile(current.value,props.network,{...props.modelValue,tileLayout:draft.value},draft.value,drag.id,p.x);if(moved!==draft.value){remember();updateDraft(moved)}}}if(pan?.pointerId===event.pointerId)pan=null;dragging.value=false;lastCell=null;if(svg.value?.hasPointerCapture?.(event.pointerId))svg.value.releasePointerCapture(event.pointerId)}
function undo(){if(props.busy||!history.value.length)return;const prior=history.value.at(-1);history.value=history.value.slice(0,-1);if(prior.draft.signature===railStationTileFrame(current.value,props.network,{...prior.layout,tileLayout:prior.draft}).signature)emit('update:modelValue',{...prior.layout,tileLayout:prior.draft})}
function reset(){if(props.busy)return;remember();updateDraft(createRailStationTiles(current.value,props.network,{...props.modelValue,tileLayout:{...draft.value,gridVersion:2,stationColumns:undefined}}).draft)}
function keydown(event){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undo()}if(event.key==='Escape'){mode.value='select';movingApproach.value='';placementNotice.value=''};if(event.key==='Delete')mode.value='erase'}
function prepareLayout(){if(!props.modelValue.tileLayout)return props.modelValue;const effective={...props.modelValue,tileLayout:draft.value};if(!draft.value.editedSides.length)return effective;return applyRailStationTiles(current.value,props.network,effective,draft.value)}
defineExpose({prepareLayout})
onMounted(async()=>{await nextTick();measure();if(typeof ResizeObserver!=='undefined'&&viewport.value){resizeObserver=new ResizeObserver(measure);resizeObserver.observe(viewport.value)}await nextTick();if(viewport.value){viewport.value.scrollTop=Math.max(0,(viewport.value.scrollHeight-viewport.value.clientHeight)/2);viewport.value.scrollLeft=Math.max(0,(viewport.value.scrollWidth-viewport.value.clientWidth)/2)}})
onUnmounted(()=>resizeObserver?.disconnect())
const platformColor=kind=>kind==='high'?'#e6b85e':kind==='low'?'#69b7e7':kind==='mixed'?'#a6c990':kind==='none'||kind==='unspecified'?null:'#8295a9'
</script>
<template>
 <section class="tile-board" aria-label="역 주변 격자 배선 편집" @keydown="keydown">
  <div class="tile-heading"><strong>배선 편집</strong><span>{{modelValue.trackCount}}선 / 역 {{frame.stationLength}}칸 / 본선 연결 {{connected.filter(c=>c.to.kind==='external').length}}개</span><div class="tile-top-actions"><button type="button" class="tile-fit" title="화면 맞춤" @click="zoomAt(1)">{{zoomLabel}} · 화면 맞춤</button><button type="button" class="tile-apply" :disabled="busy" @click="emit('apply')">{{busy?'저장 중':'확인 · 적용'}}</button></div></div>
  <div class="tile-toolbar" aria-label="선로 부품 선택">
   <button v-for="piece in TILE_PIECES" :key="piece" type="button" :aria-label="pieceName(piece)" :title="pieceName(piece)" :aria-pressed="mode===piece" :disabled="busy" @click="mode=piece"><svg viewBox="-.55 -.55 1.1 1.1" aria-hidden="true"><g :transform="horizontal?'rotate(-90)':undefined"><path :d="railPath(piece)" class="sample-outer"/><path :d="railPath(piece)" class="sample-inner"/></g></svg></button>
   <button type="button" class="station-tool" aria-label="역 부품" title="역 위치 배치" :aria-pressed="mode==='station'" :disabled="busy" @click="mode='station'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-6 9 6M5 10v9h14v-9M10 19v-6h4v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>역</button>
   <button type="button" :aria-pressed="mode==='platform-high'" :disabled="busy" @click="mode='platform-high'"><i class="platform-swatch high"/>고상홈</button><button type="button" :aria-pressed="mode==='platform-low'" :disabled="busy" @click="mode='platform-low'"><i class="platform-swatch low"/>저상홈</button>
   <button type="button" :aria-pressed="mode==='erase'" :disabled="busy" @click="mode='erase'">지우개</button><button type="button" :aria-pressed="mode==='select'" @click="mode='select'">선택</button><button type="button" :disabled="!history.length||busy" @click="undo">되돌리기</button>
   <button type="button" :disabled="busy" @click="reset">자동 배선</button>
  </div>
  <div ref="viewport" class="tile-scroll" @wheel.prevent="wheel" @contextmenu.prevent>
   <svg ref="svg" class="tile-map" :viewBox="viewBox"  :width="canvasWidth" :height="canvasHeight" :style="{width:canvasWidth+'px',height:canvasHeight+'px'}" tabindex="0" :aria-label="node.name+'의 선로 배치 격자'" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @pointerleave="hovered=null" text-rendering="geometricPrecision">
    <defs><pattern id="rail-tile-cell-grid" width="1" height="1" x="-.5" y="-.5" patternUnits="userSpaceOnUse"><path d="M 1 0 H 0 V 1" class="grid-line"/></pattern></defs>
    <rect :x="canvasBox.x" :y="canvasBox.y" :width="canvasBox.w" :height="canvasBox.h" fill="url(#rail-tile-cell-grid)"/>
    <g ref="tileWorld" :transform="horizontal?'rotate(-90)':undefined">
    <rect :x="frame.origin.x+.42" :y="frame.origin.y-frame.stationLength/2" :width="modelValue.trackCount*2-0.84" :height="frame.stationLength" rx=".16" class="station-zone"/>
    <g v-for="c in pieces" :key="c.key" :transform="'translate('+c.x+' '+c.y+')'" pointer-events="none">
     <path :d="c.path" :class="['tile-rail-outer',frame.station.some(t=>t.id===selectedTrack&&t.x===c.x&&Math.abs(c.y-frame.origin.y)<=frame.half)?'tile-active':frame.station.some(t=>t.track.role==='siding'&&t.x===c.x&&Math.abs(c.y-frame.origin.y)<=frame.half)?'tile-siding':'']"/>
     <path :d="c.path" class="tile-rail-inner"/>
    </g>
    <g v-if="hovered&&mode!=='select'" :transform="'translate('+(mode==='station'&&frame.gridVersion!==2?2*Math.round((hovered.x-modelValue.trackCount)/2)+modelValue.trackCount:hovered.x)+' '+hovered.y+')'" pointer-events="none"><rect v-if="mode==='station'" :x="-modelValue.trackCount+.42"  :y="-frame.stationLength/2" :width="modelValue.trackCount*2-.84" :height="frame.stationLength" class="tile-preview"/><rect v-else x="-.5" y="-.5" width="1" height="1" :class="mode==='erase'?'erase-preview':'tile-preview'"/><template v-if="mode!=='erase'&&mode!=='station'&&mode!=='approach'&&!mode.startsWith('platform-')"><path :d="previewPieces.map(railPath).join(' ')" class="preview-rail"/></template></g>
    <g v-for="t in frame.station" :key="t.id" :transform="'translate('+t.x+' '+t.y+')'" class="tile-station-track" :class="{selected:selectedTrack===t.id}" role="button" :aria-pressed="selectedTrack===t.id" tabindex="0" :aria-label="t.id+'번 선로 설정'" @pointerdown="startLaneDrag($event,t)" @click="nodeSelectMode()&&emit('select-track',t.id)" @keydown.enter.prevent="emit('select-track',t.id)">
     <rect x="-.47" :y="-frame.stationLength/2" width=".94" :height="frame.stationLength" class="track-zone"/>
     <template v-if="frame.gridVersion!==2"><path :d="'M 0 '+(-frame.stationLength/2)+' V '+(frame.stationLength/2)" :class="['tile-rail-outer',t.track.role==='siding'?'tile-siding':'']"/><path :d="'M 0 '+(-frame.stationLength/2)+' V '+(frame.stationLength/2)" class="tile-rail-inner"/></template>
     <rect v-for="part in platformParts.filter(p=>p.trackId===t.id)" :key="part.side+':'+part.offset" :x="part.side==='left'?-.88:.38" :y="part.offset-.47" width=".50" height=".94" :fill="platformColor(part.kind)" class="platform-part"/>
     <circle  :cy="-frame.stationLength/2+.05" :r="nodeRadius" class="tile-node"/><circle  :cy="frame.stationLength/2-.05" :r="nodeRadius" class="tile-node"/>
     <g :transform="upright()"><rect :x="-numberWidth/2" :y="-numberHeight/2" :width="numberWidth" :height="numberHeight" rx=".07" class="tile-number-bg"/><text :y="labelSize*.34" :style="{fontSize:labelSize+'px'}" text-anchor="middle" class="tile-label">{{t.id}}</text></g>
    </g>
    <g :transform="'translate('+(frame.origin.x-1)+' '+frame.origin.y+')'" class="tile-station-building" role="button" tabindex="0" aria-label="역 기본 설정" @pointerdown="stopNodePointer" @click="nodeSelectMode()&&emit('select-station')" @keydown.enter.prevent="emit('select-station')"><g :transform="upright()"><rect x="-.45" y="-.65" width=".9" height="1.3" rx=".08"/><path d="M -.34 -.12 L 0 -.43 L .34 -.12 M -.23 -.12 V .3 H .23 V -.12" fill="none"/></g></g>
    <g v-for="a in frame.external" :key="a.sectionId+':'+a.trackId" :transform="'translate('+a.x+' '+a.y+')'" class="tile-approach-anchor" :class="{selected:movingApproach===a.sectionId}" role="button" tabindex="0" :aria-label="a.name+' '+a.trackId+'번 연결점 이동'" @pointerdown="startApproachDrag($event,a.sectionId)" @keydown.enter.prevent="chooseApproach(a.sectionId)"><rect x="-.49" y="-.49" width=".98" height=".98" fill="transparent" stroke="none"/><path :d="['N','S'].includes(a.port)?railPath('NS'):railPath('EW')" class="tile-rail-outer"/><path :d="['N','S'].includes(a.port)?railPath('NS'):railPath('EW')" class="tile-rail-inner"/><circle :cx="ports[a.port][0]*.92" :cy="ports[a.port][1]*.92" :r="nodeRadius" class="tile-node"/><text :x="-ports[a.port][0]*1.66" :y="-ports[a.port][1]*1.66" :transform="upright(-ports[a.port][0]*1.66,-ports[a.port][1]*1.66)" :style="{fontSize:labelSize+'px'}" text-anchor="middle" class="tile-label">{{a.trackId}}</text></g>
    <g v-for="a in connectionLabels" :key="a.id" :transform="badgeTransform(a)" class="tile-neighbor" :class="{selected:movingApproach===a.id,'turnback-handle':a.turnback}" role="button" tabindex="0" :aria-label="a.name+(a.turnback?' 이동':' 방면 이동')" @pointerdown="startApproachDrag($event,a.id)" @keydown.enter.prevent="chooseApproach(a.id)">
     <g :transform="upright()"><rect :x="-badgeWidth(a)/2" :y="-badgeHeight(a)/2" :width="badgeWidth(a)" :height="badgeHeight(a)" :rx="badgeHeight(a)*.22" class="approach-badge"/>
     <text :y="directionLabelSize*.34" :style="{fontSize:directionLabelSize+'px'}" text-anchor="middle" class="approach-badge-text">✥ {{a.name}}{{a.turnback?'':' 방면'}}</text></g>
    </g>
    <g v-for="a in frame.turnbacks" :key="a.direction+':'+a.index" :transform="'translate('+a.x+' '+a.y+')'" class="turnback-anchor" :class="{selected:movingApproach===turnbackHandleId(a)}" role="button" tabindex="0" :aria-label="(a.direction==='up'?'상행':'하행')+' 회차 '+(a.index+1)+' 연결점 이동'" @pointerdown="startApproachDrag($event,turnbackHandleId(a))" @keydown.enter.prevent="chooseApproach(turnbackHandleId(a))">
     <rect x="-.49" y="-.49" width=".98" height=".98" class="turnback-hit"/><path :d="turnbackRail(a)" class="tile-rail-outer tile-siding"/><path :d="turnbackRail(a)" class="tile-rail-inner"/><path :d="turnbackBuffer(a)" class="stop-buffer"/>
    </g>
    </g>
   </svg>
  </div>
  <small v-if="error" class="tile-notice" role="alert">{{error}}</small><small v-else-if="notice" class="tile-success" role="status">{{notice}}</small><small v-if="placementNotice" class="tile-notice" role="status">{{placementNotice}}</small><small class="tile-guide">직선+대각선: 자동 분기 · 선택: 선로·방면·회차선 끌어서 이동 · 지우개: 칸 지우기</small>
 </section>
</template>
<style scoped>
.tile-board{display:grid;gap:8px;min-width:0}.tile-heading{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px}.tile-heading span,.tile-guide{font:12px/1.5 system-ui;color:#aab8ca}.tile-notice{color:#efca91;font:12px system-ui}.tile-toolbar{display:flex;flex-wrap:wrap;gap:5px}.tile-toolbar button{appearance:none;min-width:0;width:auto;min-height:35px;padding:5px 8px;border:1px solid #45546a;background:#202d3d;color:#e8edf5;border-radius:5px;font:600 12px system-ui;cursor:pointer}.tile-toolbar button[aria-pressed=true]{border-color:#e4c480;background:#5d4a31;color:#fff2d1}.tile-toolbar button:disabled{opacity:.5}.tile-toolbar svg{width:23px;height:23px;display:block}.platform-swatch{display:inline-block;width:10px;height:10px;margin-right:4px;border-radius:2px}.platform-swatch.high{background:#e6b85e}.platform-swatch.low{background:#69b7e7}.tile-neighbor,.tile-approach-anchor{cursor:grab;outline:none}.tile-approach-anchor:focus-visible .tile-rail-outer{stroke:#e2c27b}.tile-neighbor .approach-badge{fill:#213c48;stroke:#65bcc9;stroke-width:.035;cursor:grab}.tile-neighbor .approach-badge-text{fill:#dcf7fa;stroke:none;pointer-events:none;font-weight:650}.tile-neighbor:hover .approach-badge,.tile-neighbor.selected .approach-badge,.tile-neighbor:focus-visible .approach-badge{fill:#4b4532;stroke:#f1ce79;stroke-width:.055}.tile-approach-anchor.selected .tile-rail-outer,.turnback-anchor.selected .tile-rail-outer{stroke:#e2c27b}.turnback-anchor .turnback-hit{fill:#947cc4;fill-opacity:.12;stroke:#947cc4;stroke-width:.025;cursor:grab}.turnback-anchor:hover .turnback-hit,.turnback-anchor.selected .turnback-hit{fill-opacity:.3;stroke:#e4be74}.tile-neighbor.turnback-handle .approach-badge{fill:#392d4c;stroke:#bca5e5}.tile-neighbor.turnback-handle.selected .approach-badge,.tile-neighbor.turnback-handle:hover .approach-badge{stroke:#f1ce79;fill:#4b4532}.platform-part{pointer-events:none}.tile-toolbar .station-tool{display:flex;align-items:center;gap:3px}.tile-toolbar .station-tool svg{width:17px;height:17px}.sample-outer{fill:none;stroke:#d2dce6;stroke-width:.15}.sample-inner{fill:none;stroke:#202d3d;stroke-width:.065}.tile-top-actions{display:flex;align-items:center;gap:6px}.tile-apply{appearance:none;width:auto;min-height:30px;padding:5px 9px;background:#d8b97e;color:#172131;border:1px solid #d8b97e;border-radius:5px;font:650 12px system-ui}.tile-success{color:#8fe1c8;font:12px system-ui}.tile-fit{appearance:none;width:auto;min-width:0;min-height:30px;padding:4px 8px;border:1px solid #45546a;background:#202d3d;color:#e8edf5;border-radius:5px;font:600 12px system-ui}.tile-scroll{height:70dvh;width:100%;box-sizing:border-box;overflow:auto;border:1px solid #45546a;background-color:#101722;background-image:linear-gradient(90deg,#28374755 1px,transparent 1px),linear-gradient(#28374755 1px,transparent 1px);background-size:34px 34px;scrollbar-width:none;border-radius:7px}.tile-scroll::-webkit-scrollbar{display:none}.tile-map,.tile-toolbar svg{fill:none;stroke:none;stroke-width:0;stroke-linejoin:miter;stroke-linecap:butt}.tile-map{display:block;margin:auto;max-width:none;touch-action:none;user-select:none;outline:none;background:#101722}.grid-line{fill:none;stroke:#334353;stroke-width:.035}.tile-rail-outer,.tile-rail-inner,.preview-rail,.stop-buffer{fill:none;stroke-linejoin:round;stroke-linecap:butt}.tile-rail-outer{stroke:#bdcbd6;stroke-width:.16}.tile-rail-inner{stroke:#101722;stroke-width:.07}.tile-siding{stroke:#c4aae8}.tile-active{stroke:#e2c27b}.stop-buffer{stroke:#e6b6ba;stroke-width:.10}.station-zone{fill:#263743;fill-opacity:.26;stroke:#41586b;stroke-width:.025;stroke-dasharray:.12 .10}.tile-map .track-zone{fill:transparent;stroke:none}.tile-station-track{outline:none}.tile-station-track.selected .tile-rail-outer,.tile-station-track:focus-visible .tile-rail-outer{stroke:#e2c27b}.tile-station-track.selected .tile-number-bg,.tile-station-track:focus-visible .tile-number-bg{stroke:#e2c27b;stroke-width:.035}.tile-number-bg{fill:#101722;stroke:#556674;stroke-width:.018;pointer-events:none}.tile-label{font:700 .39px system-ui,sans-serif;fill:#f4e6ca;stroke:none;pointer-events:none}.tile-neighbor{font:700 .48px system-ui,sans-serif;fill:#ecf0f5;stroke:none}.tile-node{fill:#8eafc0;stroke:#101722;stroke-width:.022}.tile-preview{fill:#e1bf73;fill-opacity:.18;stroke:#e1bf73;stroke-width:.04}.erase-preview{fill:#e58d86;fill-opacity:.2;stroke:#e58d86;stroke-width:.05}.preview-rail{stroke:#ffe4a5;stroke-width:.10;stroke-dasharray:.14 .08}.tile-station-track,.tile-station-building,.turnback-anchor{cursor:pointer}.tile-map [role=button]{outline:none}.tile-station-building rect{fill:#26384b;stroke:#deb976;stroke-width:.045}.tile-station-building:focus-visible rect{stroke:#ffe09f;stroke-width:.075}.turnback-anchor:focus-visible .tile-rail-outer{stroke:#ffe09f}.tile-station-building path{stroke:#eac98c;stroke-width:.07}
</style>
