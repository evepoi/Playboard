import {normalizeStationLayout,railExplicitApproach} from './rail-network.mjs'
import {defaultRailApproachLinks} from './rail-preview-geometry.mjs'
import {TILE_PIECES,normalizeRailTileDraft} from './rail-tile-data.mjs'
export {TILE_PIECES}
const delta={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]},opposite={N:'S',S:'N',E:'W',W:'E'}
const cellKey=(x,y)=>x+','+y,portKey=(x,y,p)=>x+','+y+','+p
const sideOf=(node,e)=>(e.topologyFrom??e.a)===node.name?1:-1
const other=(node,e)=>e.a===node.name?e.b:e.a
const platformKind=v=>['high','low','mixed'].includes(v)
export function railStationTileFrame(node,network,layout){
 const edges=network.sections.filter(e=>e.a===node.name||e.b===node.name),rawDraft=layout.tileLayout,gridVersion=rawDraft?(rawDraft.gridVersion===2?2:1):2
 const count=layout.tracks.length,stationLength=rawDraft?.stationLength??(rawDraft?3:7),half=(stationLength-1)/2,depth=gridVersion===2&&Number.isInteger(rawDraft?.baseDepth)?rawDraft.baseDepth:Math.min(140,Math.min(110,Math.max(12,count*2+6))+half-1),raw=rawDraft?.stationOrigin
 const origin={x:Number.isInteger(raw?.x)?Math.max(-128,Math.min(128,raw.x)):0,y:Number.isInteger(raw?.y)?Math.max(-128,Math.min(128,raw.y)):0}
 let stationColumns=[]
 if(gridVersion===1)stationColumns=layout.tracks.map((t,i)=>i*2+1)
 else if(rawDraft?.stationColumns?.length===count&&new Set(rawDraft.stationColumns).size===count)stationColumns=[...rawDraft.stationColumns]
 else for(let i=0;i<count;i++){const prior=layout.tracks[i-1],current=layout.tracks[i];stationColumns.push(i===0?1:stationColumns[i-1]+1+(platformKind(prior.right)||platformKind(current.left)?1:0))}
 const station=layout.tracks.map((t,i)=>({kind:'station',id:t.id,x:origin.x+stationColumns[i],y:origin.y,track:t}))
 const external=[],turnbacks=[],stride=gridVersion===2?1:2
 for(const side of [-1,1]){
  let i=0
  for(const edge of edges.filter(e=>sideOf(node,e)===side)){
   const override=rawDraft?.approachOrigins?.find(o=>o.sectionId===edge.id),defaultPort=side===-1?'S':'N',port=gridVersion===2&&override?.port?override.port:defaultPort,x=override?.x??i*stride,y=override?.y??side*depth
   edge.tracks.forEach((t,j)=>external.push({kind:'external',side,x:x+(['N','S'].includes(port)?j*stride:0),y:y+(['E','W'].includes(port)?j*stride:0),port,sectionId:edge.id,trackId:t.id,name:other(node,edge),edge}))
   i+=edge.tracks.length+1
  }
  const direction=side===-1?'up':'down',turn=layout.turnbacks?.[direction]
  for(let n=0;n<(turn?.count??0);n++){
   const defaultX=i++*stride,override=rawDraft?.turnbackOrigins?.find(o=>o.direction===direction&&o.index===n)
   turnbacks.push({kind:'turnback',side,x:override?.x??defaultX,y:override?.y??side*depth,port:gridVersion===2&&override?.port?override.port:side===-1?'S':'N',direction,index:n})
  }
 }
 const sockets=station.flatMap(t=>[-1,1].map(side=>({...t,side,y:origin.y+side*half,port:side===-1?'N':'S'})))
 const cells=rawDraft?.cells??[],allX=[...station.map(t=>t.x),...external.map(t=>t.x),...turnbacks.map(t=>t.x),...cells.map(t=>t.x)],allY=[origin.y-half,origin.y+half,...external.map(t=>t.y),...turnbacks.map(t=>t.y),...cells.map(t=>t.y)]
 const maxX=Math.min(260,Math.max(2,...allX)+4),minX=Math.max(-260,Math.min(-4,...allX)-4),extentY=Math.min(260,Math.max(depth,...allY.map(Math.abs))+4),minY=Math.max(-260,Math.min(-depth,...allY)-4),maxY=Math.min(260,Math.max(depth,...allY)+4)
 const signature=JSON.stringify([node.name,count,depth,external.map(t=>[t.sectionId,t.trackId,t.side,t.x,...(t.y!==t.side*depth?[t.y]:[]),...(gridVersion===2?[t.port]:[])]),turnbacks.map(t=>[t.direction,t.index,t.x,...(t.y!==t.side*depth?[t.y]:[]),...(t.port!==(t.side===-1?'S':'N')?[t.port]:[])]),...(origin.x||origin.y?[[origin.x,origin.y]]:[]),...(stationLength!==3?[stationLength]:[]),...(gridVersion===2?[2,stationColumns]:[])])
 return {station,sockets,external,turnbacks,edges,depth,minX,maxX,minY,maxY,signature,origin,stationLength,half,extentY,gridVersion,stationColumns}
}
function addPiece(map,x,y,piece){
 const key=cellKey(x,y),row=map.get(key)??{x,y,pieces:[]}
 if(!row.pieces.includes(piece))row.pieces.push(piece)
 map.set(key,row)
}
function direction(a,b){if(b.x>a.x)return 'E';if(b.x<a.x)return 'W';if(b.y>a.y)return 'S';return 'N'}
function pieceFor(a,b){return TILE_PIECES.find(p=>p.includes(a)&&p.includes(b))}
function routeCells(from,to,level){
 const cells=[{x:from.x,y:from.y}],sign=from.side
 for(let y=from.y+sign;y!==level;y+=sign)cells.push({x:from.x,y})
 cells.push({x:from.x,y:level})
 for(let x=from.x;x!==to.x;){x+=Math.sign(to.x-x);cells.push({x,y:level})}
 for(let y=level+sign;y!==to.y;y+=sign)cells.push({x:to.x,y})
 cells.push({x:to.x,y:to.y})
 return cells
}
const isCoreLane=(frame,x,y)=>Math.abs(y-frame.origin.y)<=frame.half&&frame.station.some(t=>t.x===x)
function routeTilePath(frame,from,to,owner,owners){
 const occupiedAnchors=new Set([...frame.sockets,...frame.external,...frame.turnbacks].map(a=>cellKey(a.x,a.y)))
 const [sx,sy]=delta[from.port],start={x:from.x+sx,y:from.y+sy,enter:opposite[from.port]},goal=cellKey(to.x,to.y)
 const keyOf=p=>portKey(p.x,p.y,p.enter),heuristic=p=>Math.abs(p.x-to.x)+Math.abs(p.y-to.y)
 const open=[{...start,cost:0,score:heuristic(start),path:[]}],best=new Map()
 for(let guard=0;open.length&&guard<35000;guard++){
  open.sort((a,b)=>a.score-b.score||a.cost-b.cost);const cur=open.shift(),key=keyOf(cur)
  if((best.get(key)??Infinity)<=cur.cost)continue;best.set(key,cur.cost)
  if(occupiedAnchors.has(cellKey(cur.x,cur.y))||isCoreLane(frame,cur.x,cur.y))continue
  for(const exit of Object.keys(delta)){
   if(exit===cur.enter)continue
   const piece=pieceFor(cur.enter,exit);if(!piece)continue
   if([cur.enter,exit].some(port=>owners.has(portKey(cur.x,cur.y,port))&&owners.get(portKey(cur.x,cur.y,port))!==owner))continue
   const [dx,dy]=delta[exit],x=cur.x+dx,y=cur.y+dy
   const path=[...cur.path,{x:cur.x,y:cur.y,piece}]
   if(cellKey(x,y)===goal&&opposite[exit]===to.port)return path
   if(x<frame.minX||x>frame.maxX||y<frame.minY||y>frame.maxY||occupiedAnchors.has(cellKey(x,y))||isCoreLane(frame,x,y))continue
   const cost=cur.cost+1+(exit===opposite[cur.enter]?0:.18),next={x,y,enter:opposite[exit],cost,path,score:cost+heuristic({x,y})}
   if((best.get(keyOf(next))??Infinity)>cost)open.push(next)
  }
 }
 return null
}
export function createRailStationTiles(node,network,layout){
 const frame=railStationTileFrame(node,network,layout),map=new Map(),owners=new Map()
 if(frame.gridVersion===2)for(const t of frame.station)for(let y=frame.origin.y-frame.half;y<=frame.origin.y+frame.half;y++)addPiece(map,t.x,y,'NS')
 for(const side of [-1,1]){
  const paths=[],current={...node,stationLayout:layout}
  for(const edge of frame.edges.filter(e=>sideOf(node,e)===side)){
   const links=railExplicitApproach(layout,edge.id)??defaultRailApproachLinks(current,edge,network.sections)
   for(const link of links)paths.push({stationTrackId:link.stationTrackId,target:frame.external.find(t=>t.sectionId===edge.id&&t.trackId===link.trackId)})
  }
  for(const track of layout.tracks.filter(t=>t.role==='siding')){
   let candidates=frame.external.filter(t=>t.side===side)
   const explicit=track.sidingLinks?.find(l=>candidates.some(t=>t.sectionId===l.sectionId&&t.trackId===l.trackId))
   if(track.end!=='through'&&!explicit&&track.approach&&!candidates.some(t=>t.sectionId===track.approach))continue
   if(track.end!=='through'&&!explicit&&!track.approach&&side!==sideOf(node,frame.edges[0]??{a:node.name}))continue
   if(track.approach&&track.end!=='through')candidates=candidates.filter(t=>t.sectionId===track.approach)
   const target=explicit?candidates.find(t=>t.sectionId===explicit.sectionId&&t.trackId===explicit.trackId):[...candidates].sort((a,b)=>Math.abs(a.x-(frame.station.find(t=>t.id===track.id)?.x??0))-Math.abs(b.x-(frame.station.find(t=>t.id===track.id)?.x??0)))[0]
   if(target)paths.push({stationTrackId:track.id,target})
  }
  const turn=layout.turnbacks?.[side===-1?'up':'down']
  for(const target of frame.turnbacks.filter(t=>t.side===side)){const ids=turn?.trackIds?.length?turn.trackIds:layout.tracks.filter(t=>t.role!=='siding').slice(0,1).map(t=>t.id);for(const stationTrackId of ids)paths.push({stationTrackId,target})}
  const valid=paths.filter(p=>p.target),groups=new Map(),targetKey=t=>t.kind==='external'?t.sectionId+':'+t.trackId:'turn:'+t.direction+':'+t.index
  for(const link of valid){const a='s:'+link.stationTrackId,b='t:'+targetKey(link.target),group=groups.get(a)??groups.get(b)??a,old=groups.get(a)&&groups.get(b)&&groups.get(a)!==groups.get(b)?groups.get(b):null;if(old)for(const [k,v] of groups)if(v===old)groups.set(k,group);groups.set(a,group);groups.set(b,group)}
  valid.forEach((link,i)=>{
   const from=frame.sockets.find(t=>t.id===link.stationTrackId&&t.side===side);if(!from)return
   if(frame.gridVersion===2){
    const owner=side+':'+groups.get('s:'+link.stationTrackId),path=routeTilePath(frame,from,link.target,owner,owners)
    if(path)for(const tile of path){addPiece(map,tile.x,tile.y,tile.piece);for(const port of tile.piece)owners.set(portKey(tile.x,tile.y,port),owner)}
    return
   }
   const level=side*Math.min(side*link.target.y-1,side*from.y+2+i)
   const points=routeCells(from,link.target,level)
   for(let j=1;j<points.length-1;j++){const p=points[j],piece=pieceFor(direction(p,points[j-1]),direction(p,points[j+1]));if(piece)addPiece(map,p.x,p.y,piece)}
  })
 }
 return {frame,draft:normalizeRailTileDraft({...layout.tileLayout,signature:frame.signature,gridVersion:frame.gridVersion,baseDepth:frame.depth,stationColumns:frame.stationColumns,stationOrigin:frame.origin,stationLength:frame.stationLength,cells:[...map.values()],editedSides:[]})}
}
export function editRailStationTile(frame,draft,x,y,piece,join=false){
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||(frame.gridVersion!==2&&Math.abs(y-frame.origin.y)<=frame.half)||y<frame.minY||y>frame.maxY||[...frame.external,...frame.turnbacks].some(t=>t.x===x&&t.y===y)||(!TILE_PIECES.includes(piece)&&piece!=='erase'))return draft
 const map=new Map(draft.cells.map(r=>[cellKey(r.x,r.y),{...r,pieces:[...r.pieces]}]))
 if(piece==='erase')map.delete(cellKey(x,y))
 else if(join)addPiece(map,x,y,piece);else map.set(cellKey(x,y),{x,y,pieces:[piece]})
 const next=normalizeRailTileDraft({...draft,signature:frame.signature,stationOrigin:frame.origin,stationLength:frame.stationLength,cells:[...map.values()],editedSides:frame.gridVersion===2?[-1,1]:[...draft.editedSides,Math.sign(y-frame.origin.y)]})
 return JSON.stringify(next.cells)===JSON.stringify(draft.cells)?draft:next
}
export function placeRailStationTile(node,network,layout,draft,x,y){
 const frame=railStationTileFrame(node,network,layout)
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||(frame.gridVersion===2?y<frame.minY||y>frame.maxY:Math.abs(y)>Math.floor(frame.depth/3)))return draft
 const origin={x:Math.max(-128,Math.min(128,frame.gridVersion===2?x-Math.round((Math.min(...frame.stationColumns)+Math.max(...frame.stationColumns))/2):2*Math.round((x-layout.trackCount)/2))),y}
 if(origin.x===frame.origin.x&&origin.y===frame.origin.y)return draft
 const movedLayout={...layout,tileLayout:{...draft,stationOrigin:origin}},nextFrame=railStationTileFrame(node,network,movedLayout)
 // If the current map was automatic, relocate the station and import the
 // same existing physical connections. If the user already edited tiles,
 // preserve their pieces outside the new station band and validate on save.
 if(!draft.editedSides.length){
  const next=createRailStationTiles(node,network,movedLayout)
  const key=(f,d)=>JSON.stringify(railTileConnections(f,d).map(c=>[c.from.id,c.to.kind,c.to.sectionId??c.to.direction,c.to.trackId??c.to.index]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
  if(key(frame,draft)===key(next.frame,next.draft))return next.draft
 }
 return normalizeRailTileDraft({...draft,signature:nextFrame.signature,stationOrigin:origin,stationLength:nextFrame.stationLength,cells:draft.cells.filter(c=>!isCoreLane(nextFrame,c.x,c.y)),editedSides:[-1,1]})
}
function connectionSignature(frame,draft){return JSON.stringify(railTileConnections(frame,draft).map(c=>[c.from.id,c.to.kind,c.to.sectionId??c.to.direction,c.to.trackId??c.to.index]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))}
export function resizeRailStationTileArea(node,network,layout,draft,length=7){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft}),target=Math.max(frame.stationLength,Math.min(61,Math.trunc(length)|1)),amount=(target-frame.stationLength)/2
 if(!amount)return draft
 const approachOrigins=(draft.approachOrigins??[]).map(a=>({...a,y:a.y+Math.sign(a.y-frame.origin.y)*amount})),turnbackOrigins=(draft.turnbackOrigins??[]).map(a=>({...a,y:a.y+Math.sign(a.y-frame.origin.y)*amount}))
 const next={...draft,stationLength:target,...(frame.gridVersion===2?{baseDepth:frame.depth+amount}:{}),approachOrigins,turnbackOrigins,cells:draft.cells.map(c=>Math.abs(c.y-frame.origin.y)<=frame.half?c:{...c,y:c.y+Math.sign(c.y-frame.origin.y)*amount})},nextFrame=railStationTileFrame(node,network,{...layout,tileLayout:next})
 if(frame.gridVersion===2){const map=new Map(next.cells.map(c=>[cellKey(c.x,c.y),c]));for(const t of nextFrame.station)for(let y=nextFrame.origin.y-nextFrame.half;y<=nextFrame.origin.y+nextFrame.half;y++)if(Math.abs(y-frame.origin.y)>frame.half&&!map.has(cellKey(t.x,y)))addPiece(map,t.x,y,'NS');next.cells=[...map.values()]}
 return normalizeRailTileDraft({...next,signature:nextFrame.signature})
}
export function moveRailApproachTile(node,network,layout,draft,sectionId,x,y){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft}),group=frame.external.filter(t=>t.sectionId===sectionId)
 if(!group.length||!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||y<frame.minY||y>frame.maxY||(frame.gridVersion!==2&&group[0].side*(y-frame.origin.y)<=frame.half+2))return draft
 const dx=x-(frame.origin.x+Math.round((Math.min(...frame.stationColumns)+Math.max(...frame.stationColumns))/2)),dy=y-frame.origin.y,port=frame.gridVersion===2&&Math.abs(dx)>Math.abs(dy)?(dx>0?'W':'E'):(dy<0?'S':'N')
 const origin={sectionId,x:Math.max(-128,Math.min(128,frame.gridVersion===2?x-(['N','S'].includes(port)?Math.floor((group.length-1)/2):0):2*Math.round((x-group.length+1)/2))),y:frame.gridVersion===2&&['E','W'].includes(port)?y-Math.floor((group.length-1)/2):y,...(frame.gridVersion===2?{port}:{})}
 if(origin.x===group[0].x&&origin.y===group[0].y&&(!origin.port||origin.port===group[0].port))return draft
 const approachOrigins=[...(draft.approachOrigins??[]).filter(o=>o.sectionId!==sectionId),origin],next={...draft,approachOrigins},nextLayout={...layout,tileLayout:next},nextFrame=railStationTileFrame(node,network,nextLayout)
 const anchors=nextFrame.external.filter(t=>t.sectionId===sectionId)
 if(anchors.some(a=>nextFrame.station.some(t=>a.x===t.x&&Math.abs(a.y-t.y)<=nextFrame.half)||[...nextFrame.external.filter(t=>t.sectionId!==sectionId),...nextFrame.turnbacks].some(t=>t.x===a.x&&t.y===a.y)))return draft
 if(!draft.editedSides.length){const auto=createRailStationTiles(node,network,nextLayout);if(connectionSignature(frame,draft)===connectionSignature(auto.frame,auto.draft))return auto.draft}
 // Keep hand-drawn rail pieces and extend each old approach to its new position
 // when a non-conflicting route is available. Otherwise leave the new anchor
 // movable and let the editor explicitly reconnect before applying.
 if(frame.gridVersion===2&&!anchors.some(a=>draft.cells.some(c=>c.x===a.x&&c.y===a.y))){
  const map=new Map(draft.cells.map(c=>[cellKey(c.x,c.y),{...c,pieces:[...c.pieces]}])),owners=new Map()
  for(const c of draft.cells)for(const piece of c.pieces)for(const port of piece)owners.set(portKey(c.x,c.y,port),'existing')
  let possible=true
  for(const previous of group){
   const target=anchors.find(a=>a.trackId===previous.trackId)
   if(previous.x===target.x&&previous.y===target.y&&previous.port===target.port)continue
   const [dx,dy]=delta[previous.port],from={x:previous.x+dx,y:previous.y+dy,port:opposite[previous.port]},owner='moved:'+previous.trackId,path=routeTilePath(nextFrame,from,target,owner,owners)
   if(!path){possible=false;break}
   for(const tile of path){addPiece(map,tile.x,tile.y,tile.piece);for(const port of tile.piece)owners.set(portKey(tile.x,tile.y,port),owner)}
  }
  if(possible){const linked=normalizeRailTileDraft({...next,signature:nextFrame.signature,cells:[...map.values()],editedSides:[-1,1]})
   if(connectionSignature(frame,draft)===connectionSignature(nextFrame,linked))return linked}
 }
 return normalizeRailTileDraft({...next,signature:nextFrame.signature,cells:draft.cells.filter(c=>!anchors.some(a=>a.x===c.x&&a.y===c.y)),editedSides:frame.gridVersion===2?[-1,1]:[...draft.editedSides,group[0].side]})
}
export function moveRailTurnbackTile(node,network,layout,draft,direction,index,x,y){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft}),previous=frame.turnbacks.find(t=>t.direction===direction&&t.index===index)
 if(!previous||!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||y<frame.minY||y>frame.maxY||Math.abs(x)>128||Math.abs(y)>240||(frame.gridVersion!==2&&previous.side*(y-frame.origin.y)<=frame.half+2))return draft
 const center=frame.origin.x+Math.round((Math.min(...frame.stationColumns)+Math.max(...frame.stationColumns))/2),dx=x-center,dy=y-frame.origin.y
 const port=frame.gridVersion===2&&Math.abs(dx)>Math.abs(dy)?(dx>0?'W':'E'):(frame.gridVersion===2?dy<0?'S':'N':previous.port)
 if(previous.x===x&&previous.y===y&&previous.port===port)return draft
 if(frame.station.some(t=>t.x===x&&Math.abs(y-t.y)<=frame.half)||[...frame.external,...frame.turnbacks.filter(t=>t!==previous)].some(a=>a.x===x&&a.y===y))return draft
 const turnbackOrigins=[...(draft.turnbackOrigins??[]).filter(o=>o.direction!==direction||o.index!==index),{direction,index,x,y,port}],next={...draft,turnbackOrigins},nextLayout={...layout,tileLayout:next},nextFrame=railStationTileFrame(node,network,nextLayout),target=nextFrame.turnbacks.find(t=>t.direction===direction&&t.index===index)
 if(!draft.editedSides.length){const auto=createRailStationTiles(node,network,nextLayout);if(connectionSignature(frame,draft)===connectionSignature(auto.frame,auto.draft))return auto.draft}
 // Preserve existing hand-built pieces and try to extend the old buffer to
 // its new position without joining unrelated tracks.
 if(frame.gridVersion===2&&!draft.cells.some(c=>c.x===x&&c.y===y)){
  const map=new Map(draft.cells.map(c=>[cellKey(c.x,c.y),{...c,pieces:[...c.pieces]}])),owners=new Map()
  for(const c of draft.cells)for(const piece of c.pieces)for(const p of piece)owners.set(portKey(c.x,c.y,p),'existing')
  const [px,py]=delta[previous.port],from={x:previous.x+px,y:previous.y+py,port:opposite[previous.port]},path=routeTilePath(nextFrame,from,target,'turnback:'+direction+':'+index,owners)
  if(path){for(const tile of path)addPiece(map,tile.x,tile.y,tile.piece)
   const linked=normalizeRailTileDraft({...next,signature:nextFrame.signature,cells:[...map.values()],editedSides:[-1,1]})
   if(connectionSignature(frame,draft)===connectionSignature(nextFrame,linked))return linked
  }
 }
 return normalizeRailTileDraft({...next,signature:nextFrame.signature,cells:draft.cells.filter(c=>c.x!==x||c.y!==y),editedSides:frame.gridVersion===2?[-1,1]:[...draft.editedSides,previous.side]})
}
export function moveRailStationLaneTile(node,network,layout,draft,id,x){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft}),lane=frame.station.find(t=>t.id===id),index=frame.station.indexOf(lane)
 if(frame.gridVersion!==2||!lane||!Number.isInteger(x)||x===lane.x||x<frame.minX||x>frame.maxX||index>0&&x<=frame.station[index-1].x||index+1<frame.station.length&&x>=frame.station[index+1].x)return draft
 const stationColumns=frame.stationColumns.map((v,i)=>i===index?x-frame.origin.x:v),next={...draft,stationColumns},nextLayout={...layout,tileLayout:next},nextFrame=railStationTileFrame(node,network,nextLayout)
 if(!draft.editedSides.length){const auto=createRailStationTiles(node,network,nextLayout);return connectionSignature(frame,draft)===connectionSignature(auto.frame,auto.draft)?auto.draft:draft}
 const moved=draft.cells.map(c=>isCoreLane(frame,c.x,c.y)&&c.x===lane.x?{...c,x}:c)
 return normalizeRailTileDraft({...next,signature:nextFrame.signature,cells:moved,editedSides:[-1,1]})
}
export function railPlatformTiles(frame,layout,draft){
 const result=[]
 for(const lane of frame.station){const track=layout.tracks.find(t=>t.id===lane.id)??lane.track;if(track.role==='siding'||track.role==='turnback')continue
  for(const side of ['left','right']){
   const kind=track[side],prior=(draft?.platformTiles??[]).filter(t=>t.trackId===track.id&&t.side===side&&Math.abs(t.offset)<=frame.half),kinds=new Set(prior.map(t=>t.kind))
   const matches=kind==='mixed'?kinds.size===2:kind==='high'||kind==='low'?kinds.size===1&&kinds.has(kind):!prior.length
   if(matches&&Array.isArray(draft?.platformTiles)){result.push(...prior);continue}
   if(!['high','low','mixed'].includes(kind))continue
   for(let offset=-frame.half;offset<=frame.half;offset++){const value=kind==='mixed'?(offset<0?(track[side+'Order']==='low-high'?'low':'high'):(track[side+'Order']==='low-high'?'high':'low')):kind;result.push({trackId:track.id,side,offset,kind:value})}
  }
 }
 return result
}
export function editRailPlatformTile(node,network,layout,draft,x,y,kind){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft}),offset=y-frame.origin.y
 if(!Number.isInteger(x)||!Number.isInteger(y)||!['high','low','erase'].includes(kind)||Math.abs(offset)>30)return {layout,draft}
 if(Math.abs(offset)>frame.half){if(kind==='erase')return {layout,draft};const grown=resizeRailStationTileArea(node,network,layout,draft,Math.abs(offset)*2+1);return editRailPlatformTile(node,network,{...layout,tileLayout:grown},grown,x,y,kind)}
 if(frame.gridVersion===2&&frame.station.some(t=>t.x===x))return {layout,draft}
 const matches=frame.station.filter(t=>Math.abs(t.x-x)===1&&!['siding','turnback'].includes(t.track.role)).map(t=>({trackId:t.id,side:x<t.x?'left':'right'}))
 if(!matches.length)return {layout,draft}
 let platformTiles=railPlatformTiles(frame,layout,draft)
 for(const m of matches){platformTiles=platformTiles.filter(t=>!(t.trackId===m.trackId&&t.side===m.side&&t.offset===offset));if(kind!=='erase')platformTiles.push({...m,offset,kind})}
 const tracks=layout.tracks.map(track=>{const next={...track};for(const m of matches.filter(m=>m.trackId===track.id)){const rows=platformTiles.filter(t=>t.trackId===track.id&&t.side===m.side).sort((a,b)=>a.offset-b.offset),kinds=new Set(rows.map(t=>t.kind));next[m.side]=kinds.size===2?'mixed':rows[0]?.kind??'none';if(kinds.size===2)next[m.side+'Order']=rows[0].kind==='low'?'low-high':'high-low';else delete next[m.side+'Order']}return next})
 const nextDraft=normalizeRailTileDraft({...draft,platformTiles})
 return {layout:normalizeStationLayout({...layout,tracks,tileLayout:nextDraft},node.type),draft:nextDraft}
}
function tilePortGraph(cells,anchors=[]){
 const graph=new Map(),add=(a,b)=>{if(!graph.has(a))graph.set(a,new Set());if(!graph.has(b))graph.set(b,new Set());graph.get(a).add(b);graph.get(b).add(a)}
 for(const c of cells)for(const pair of c.pieces)add(portKey(c.x,c.y,pair[0]),portKey(c.x,c.y,pair[1]))
 for(const a of anchors){const port=portKey(a.x,a.y,a.port);if(!graph.has(port))graph.set(port,new Set())}
 for(const p of [...graph.keys()]){const [x,y,dir]=p.split(','),[dx,dy]=delta[dir],next=portKey(Number(x)+dx,Number(y)+dy,opposite[dir]);if(graph.has(next))add(p,next)}
 return graph
}
function searchPorts(graph,key){
 const parents=new Map([[key,null]]),queue=[key]
 for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])??[]){if(!parents.has(next)){parents.set(next,queue[i]);queue.push(next)}}
 return parents
}
function portPoint(key){const [x,y,dir]=key.split(','),[dx,dy]=delta[dir];return {x:Number(x)+dx/2,y:Number(y)+dy/2}}
function portPoints(parents,key){const points=[];for(let k=key;k!==null;k=parents.get(k))points.push(portPoint(k));return points.reverse().filter((p,i,a)=>!i||p.x!==a[i-1].x||p.y!==a[i-1].y)}
export function railTileConnections(frame,draft,includePaths=false){
 const coreGraph=includePaths&&frame.gridVersion===2?tilePortGraph(draft.cells.filter(c=>Math.abs(c.y-frame.origin.y)<=frame.half)):null,cells=draft.cells.filter(c=>frame.gridVersion!==2||!isCoreLane(frame,c.x,c.y)),anchors=[...frame.sockets,...frame.external,...frame.turnbacks],graph=tilePortGraph(cells,anchors),result=[]
 for(const from of frame.sockets){
  const key=portKey(from.x,from.y,from.port),parents=searchPorts(graph,key)
  for(const to of [...frame.external,...frame.turnbacks]){const target=portKey(to.x,to.y,to.port);if(to.side===from.side&&parents.has(target)){let core=[];if(coreGraph){const center=portKey(from.x,frame.origin.y,from.port),parentsCore=searchPorts(coreGraph,center);if(parentsCore.has(key))core=portPoints(parentsCore,key)}const points=includePaths?[{x:from.x,y:frame.origin.y},...core,...portPoints(parents,target),{x:to.x,y:to.y}].filter((p,i,a)=>!i||p.x!==a[i-1].x||p.y!==a[i-1].y):null;result.push({from,to,...(includePaths?{points}:{})})}}
 }
 return result
}
function validateStationCore(frame,draft){
 if(frame.gridVersion!==2)return
 const core=draft.cells.filter(c=>Math.abs(c.y-frame.origin.y)<=frame.half),graph=tilePortGraph(core)
 for(const t of frame.station.filter(t=>!['siding','turnback'].includes(t.track.role))){
  const from=portKey(t.x,frame.origin.y-frame.half,'N'),to=portKey(t.x,frame.origin.y+frame.half,'S')
  if(!graph.has(from)||!graph.has(to)||!searchPorts(graph,from).has(to))throw Error(t.id+'번 역내 선로가 끊겼습니다. 승강장 선로를 먼저 이어 주세요.')
 }
}
export function railStationTileGeometry(node,network){
 const layout=node.stationLayout,draft=layout?.tileLayout;if(!layout||!draft)return null
 const frame=railStationTileFrame(node,network,layout);if(frame.signature!==draft.signature)return null
 const routes=railTileConnections(frame,draft,true),railPieces=draft.cells.flatMap(c=>c.pieces.map(piece=>({id:c.x+':'+c.y+':'+piece,points:piece.split('').map(dir=>{const [dx,dy]=delta[dir];return {x:c.x+dx/2,y:c.y+dy/2}}),role:frame.station.some(t=>t.track.role==='siding'&&isCoreLane(frame,c.x,c.y)&&t.x===c.x)?'siding':'main'})))
 if(frame.gridVersion!==2)for(const t of frame.station)railPieces.push({id:'station:'+t.id,role:t.track.role==='siding'?'siding':'main',points:[{x:t.x,y:frame.origin.y-frame.half-.5},{x:t.x,y:frame.origin.y+frame.half+.5}]})
 const platforms=railPlatformTiles(frame,layout,draft).map(p=>{const lane=frame.station.find(t=>t.id===p.trackId),x=lane.x+(p.side==='left'?-.55:.55),y=frame.origin.y+p.offset;return {id:'platform:'+p.trackId+':'+p.side+':'+p.offset,kind:p.kind,points:[{x,y:y-.46},{x,y:y+.46}]}})
 return {frame,routes,railPieces,platforms}
}
export function registerNewTileLanes(node,network,layout,draft){
 const frame=railStationTileFrame(node,network,{...layout,tileLayout:draft})
 if(frame.gridVersion!==2||!draft.editedSides.length)return {layout,draft,frame}
 const core=draft.cells.filter(c=>Math.abs(c.y-frame.origin.y)<=frame.half),columns=[...new Set(core.map(c=>c.x))].filter(x=>!frame.station.some(t=>t.x===x)).filter(x=>core.some(c=>c.x===x&&c.y===frame.origin.y&&c.pieces.includes('NS'))&&[-1,1].some(side=>core.some(c=>c.x===x&&c.y===frame.origin.y+side*frame.half&&c.pieces.some(p=>p.includes(side===-1?'N':'S')))))
 if(!columns.length)return {layout,draft,frame}
 const graph=tilePortGraph(core),added=columns.filter(x=>{const middle=portKey(x,frame.origin.y,'N');return graph.has(middle)&&[-1,1].some(side=>searchPorts(graph,middle).has(portKey(x,frame.origin.y+side*frame.half,side===-1?'N':'S')))})
 if(!added.length)return {layout,draft,frame}
 const count=Math.min(64,layout.trackCount+added.length),used=added.slice(0,count-layout.trackCount),stationColumns=[...frame.stationColumns,...used.map(x=>x-frame.origin.x)],nextDraft={...draft,baseDepth:frame.depth,stationColumns}
 let nextLayout=normalizeStationLayout({...layout,trackCount:count,tracks:[...layout.tracks,...used.map((x,i)=>({id:layout.trackCount+i+1,role:'main',direction:'both',left:'none',right:'none'}))],tileLayout:nextDraft},node.type)
 let nextFrame=railStationTileFrame(node,network,nextLayout),normalized=normalizeRailTileDraft({...nextDraft,signature:nextFrame.signature}),connections=railTileConnections(nextFrame,normalized)
 const tracks=nextLayout.tracks.map(t=>{if(t.id<=layout.trackCount)return t;const rows=connections.filter(c=>c.from.id===t.id&&c.to.kind==='external'),sides=new Set(rows.map(c=>c.from.side));if(sides.size>=2)return t;return {...t,role:'siding',end:'terminal',approach:rows[0]?.to.sectionId??'',sidingLinks:rows.slice(0,1).map(c=>({sectionId:c.to.sectionId,trackId:c.to.trackId}))}})
 nextLayout=normalizeStationLayout({...nextLayout,tracks,tileLayout:normalized},node.type)
 return {layout:nextLayout,draft:normalized,frame:railStationTileFrame(node,network,nextLayout)}
}
export function applyRailStationTiles(node,network,layout,draft){
 let frame=railStationTileFrame(node,network,layout)
 if(draft?.signature!==frame.signature)throw Error('역 또는 본선 구성이 바뀌었습니다. 자동 배선을 다시 불러와 주세요.')
 const registered=registerNewTileLanes(node,network,layout,draft);layout=registered.layout;draft=registered.draft;frame=registered.frame
 validateStationCore(frame,draft)
 const connections=railTileConnections(frame,draft),sides=new Set(draft.editedSides),approachLinks=[...(layout.approachLinks??[])]
 for(const edge of frame.edges.filter(e=>sides.has(sideOf(node,e)))){
  const lanes=connections.filter(c=>c.to.kind==='external'&&c.to.sectionId===edge.id&&c.from.track.role!=='siding').map(c=>({stationTrackId:c.from.id,trackId:c.to.trackId}))
  const before=railExplicitApproach(layout,edge.id)??defaultRailApproachLinks({...node,stationLayout:layout},edge,network.sections)
  if(before.length&&!lanes.length)throw Error(other(node,edge)+' 방면의 기존 본선 연결이 끊겼습니다. 선로를 먼저 이어 주세요.')
  const index=approachLinks.findIndex(row=>row.sectionId===edge.id),row={sectionId:edge.id,lanes}
  if(index<0)approachLinks.push(row);else approachLinks[index]=row
 }
 const tracks=layout.tracks.map(t=>{
  if(t.role!=='siding')return t
  const old=t.sidingLinks??[],links=old.filter(l=>!sides.has(sideOf(node,frame.edges.find(e=>e.id===l.sectionId)??{a:node.name})))
  for(const c of connections.filter(c=>c.from.id===t.id&&c.to.kind==='external'&&sides.has(c.to.side)))if(!links.some(l=>l.sectionId===c.to.sectionId))links.push({sectionId:c.to.sectionId,trackId:c.to.trackId})
  const connectedSides=new Set(links.map(l=>sideOf(node,frame.edges.find(e=>e.id===l.sectionId)??{a:node.name})))
  if(!links.length)return t
  return {...t,end:connectedSides.size>1?'through':t.end,approach:links[0].sectionId,sidingLinks:links}
 })
 const turnbacks={...layout.turnbacks}
 for(const side of sides){const direction=side===-1?'up':'down',turn=turnbacks[direction];if(!turn?.count)continue
  const ids=[...new Set(connections.filter(c=>c.to.kind==='turnback'&&c.to.direction===direction).map(c=>c.from.id))]
  if(!ids.length)throw Error('회차선 연결이 끊겼습니다. 역내 선로를 회차선에 이어 주세요.')
  turnbacks[direction]={...turn,trackIds:ids}
 }
 return normalizeStationLayout({...layout,tracks,turnbacks,approachLinks,tileLayout:draft},node.type)
}
