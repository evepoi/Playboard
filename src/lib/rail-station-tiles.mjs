import {normalizeStationLayout,railExplicitApproach} from './rail-network.mjs'
import {defaultRailApproachLinks} from './rail-preview-geometry.mjs'
import {TILE_PIECES,normalizeRailTileDraft} from './rail-tile-data.mjs'
export {TILE_PIECES}
const delta={N:[0,-1],E:[1,0],S:[0,1],W:[-1,0]},opposite={N:'S',S:'N',E:'W',W:'E'}
const cellKey=(x,y)=>x+','+y,portKey=(x,y,p)=>x+','+y+','+p
const sideOf=(node,e)=>(e.topologyFrom??e.a)===node.name?1:-1
const other=(node,e)=>e.a===node.name?e.b:e.a
export function railStationTileFrame(node,network,layout){
 const edges=network.sections.filter(e=>e.a===node.name||e.b===node.name)
 const count=layout.tracks.length,depth=Math.min(110,Math.max(12,count*2+6)),raw=layout.tileLayout?.stationOrigin
 const origin={x:Number.isInteger(raw?.x)?Math.max(-128,Math.min(128,raw.x)):0,y:Number.isInteger(raw?.y)?Math.max(-Math.floor(depth/3),Math.min(Math.floor(depth/3),raw.y)):0}
 const station=layout.tracks.map((t,i)=>({kind:'station',id:t.id,x:origin.x+i*2+1,y:origin.y,track:t}))
 const external=[],turnbacks=[]
 for(const side of [-1,1]){
  let i=0
  for(const edge of edges.filter(e=>sideOf(node,e)===side)){
   for(const t of edge.tracks)external.push({kind:'external',side,x:i++*2,y:side*depth,port:side===-1?'S':'N',sectionId:edge.id,trackId:t.id,name:other(node,edge),edge})
   i++
  }
  const direction=side===-1?'up':'down',turn=layout.turnbacks?.[direction]
  for(let n=0;n<(turn?.count??0);n++)turnbacks.push({kind:'turnback',side,x:i++*2,y:side*depth,port:side===-1?'S':'N',direction,index:n})
 }
 const sockets=station.flatMap(t=>[-1,1].map(side=>({...t,side,y:origin.y+side,port:side===-1?'N':'S'})))
 const maxX=Math.max(2,...station.map(t=>t.x),...external.map(t=>t.x),...turnbacks.map(t=>t.x))+1,minX=Math.min(-2,origin.x-2)
 const signature=JSON.stringify([node.name,count,depth,external.map(t=>[t.sectionId,t.trackId,t.side,t.x]),turnbacks.map(t=>[t.direction,t.index,t.x]),...(origin.x||origin.y?[[origin.x,origin.y]]:[])])
 return {station,sockets,external,turnbacks,edges,depth,minX,maxX,signature,origin}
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
export function createRailStationTiles(node,network,layout){
 const frame=railStationTileFrame(node,network,layout),map=new Map()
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
   const target=explicit?candidates.find(t=>t.sectionId===explicit.sectionId&&t.trackId===explicit.trackId):[...candidates].sort((a,b)=>Math.abs(a.x-(2*track.id-1))-Math.abs(b.x-(2*track.id-1)))[0]
   if(target)paths.push({stationTrackId:track.id,target})
  }
  const turn=layout.turnbacks?.[side===-1?'up':'down']
  for(const target of frame.turnbacks.filter(t=>t.side===side)){const ids=turn?.trackIds?.length?turn.trackIds:layout.tracks.filter(t=>t.role!=='siding').slice(0,1).map(t=>t.id);for(const stationTrackId of ids)paths.push({stationTrackId,target})}
  paths.filter(p=>p.target).forEach((link,i)=>{
   const from=frame.sockets.find(t=>t.id===link.stationTrackId&&t.side===side);if(!from)return
   const level=side*Math.min(frame.depth-2,side*from.y+2+i)
   const points=routeCells(from,link.target,level)
   for(let j=1;j<points.length-1;j++){const p=points[j],piece=pieceFor(direction(p,points[j-1]),direction(p,points[j+1]));if(piece)addPiece(map,p.x,p.y,piece)}
  })
 }
 return {frame,draft:normalizeRailTileDraft({signature:frame.signature,stationOrigin:frame.origin,cells:[...map.values()],editedSides:[]})}
}
export function editRailStationTile(frame,draft,x,y,piece){
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||Math.abs(y-frame.origin.y)<2||Math.abs(y)>=frame.depth||(!TILE_PIECES.includes(piece)&&piece!=='erase'))return draft
 const map=new Map(draft.cells.map(r=>[cellKey(r.x,r.y),{...r,pieces:[...r.pieces]}]))
 if(piece==='erase')map.delete(cellKey(x,y))
 else addPiece(map,x,y,piece)
 const next=normalizeRailTileDraft({signature:frame.signature,stationOrigin:frame.origin,cells:[...map.values()],editedSides:[...draft.editedSides,Math.sign(y-frame.origin.y)]})
 return JSON.stringify(next.cells)===JSON.stringify(draft.cells)?draft:next
}
export function placeRailStationTile(node,network,layout,draft,x,y){
 const frame=railStationTileFrame(node,network,layout)
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<frame.minX||x>frame.maxX||Math.abs(y)>Math.floor(frame.depth/3))return draft
 const origin={x:Math.max(-128,Math.min(128,2*Math.round((x-layout.trackCount)/2))),y}
 if(origin.x===frame.origin.x&&origin.y===frame.origin.y)return draft
 const movedLayout={...layout,tileLayout:{...draft,stationOrigin:origin}},nextFrame=railStationTileFrame(node,network,movedLayout)
 // If the current map was automatic, relocate the station and import the
 // same existing physical connections. If the user already edited tiles,
 // preserve their pieces outside the new station band and validate on save.
 if(!draft.editedSides.length){
  const next=createRailStationTiles(node,network,movedLayout)
  const key=(f,d)=>JSON.stringify(railTileConnections(f,d).map(c=>[c.from.id,c.to.kind,c.to.sectionId??c.to.direction,c.to.trackId??c.to.index]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))
  return key(frame,draft)===key(next.frame,next.draft)?next.draft:draft
 }
 return normalizeRailTileDraft({signature:nextFrame.signature,stationOrigin:origin,cells:draft.cells.filter(c=>Math.abs(c.y-origin.y)>=2),editedSides:[-1,1]})
}
export function railTileConnections(frame,draft){
 const graph=new Map(),add=(a,b)=>{if(!graph.has(a))graph.set(a,new Set());if(!graph.has(b))graph.set(b,new Set());graph.get(a).add(b);graph.get(b).add(a)}
 for(const c of draft.cells)for(const pair of c.pieces)add(portKey(c.x,c.y,pair[0]),portKey(c.x,c.y,pair[1]))
 const anchors=[...frame.sockets,...frame.external,...frame.turnbacks]
 for(const a of anchors){const port=portKey(a.x,a.y,a.port);if(!graph.has(port))graph.set(port,new Set())}
 for(const p of [...graph.keys()]){const [x,y,dir]=p.split(','),[dx,dy]=delta[dir],next=portKey(Number(x)+dx,Number(y)+dy,opposite[dir]);if(graph.has(next))add(p,next)}
 const result=[]
 for(const from of frame.sockets){
  const key=portKey(from.x,from.y,from.port),seen=new Set([key]),queue=[key]
  for(let i=0;i<queue.length;i++)for(const next of graph.get(queue[i])??[]){if(!seen.has(next)){seen.add(next);queue.push(next)}}
  for(const to of [...frame.external,...frame.turnbacks])if(to.side===from.side&&seen.has(portKey(to.x,to.y,to.port)))result.push({from,to})
 }
 return result
}
export function applyRailStationTiles(node,network,layout,draft){
 const frame=railStationTileFrame(node,network,layout)
 if(draft?.signature!==frame.signature)throw Error('역 또는 본선 구성이 바뀌었습니다. 자동 배선을 다시 불러와 주세요.')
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
