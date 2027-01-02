export const TILE_PIECES=['NS','EW','NE','NW','SE','SW']
const cellKey=(x,y)=>x+','+y
export function normalizeRailTileDraft(raw){
 if(!raw||typeof raw.signature!=='string'||raw.signature.length>16000||!Array.isArray(raw.cells))return null
 const cells=new Map()
 for(const row of raw.cells.slice(0,18000)){
  if(!Number.isInteger(row?.x)||!Number.isInteger(row?.y)||Math.abs(row.x)>256||Math.abs(row.y)>256)continue
  const pieces=Array.isArray(row.pieces)?TILE_PIECES.filter(p=>row.pieces.includes(p)):[]
  if(pieces.length)cells.set(cellKey(row.x,row.y),{x:row.x,y:row.y,pieces})
 }
 const origin=raw.stationOrigin,stationOrigin=Number.isInteger(origin?.x)&&Number.isInteger(origin?.y)&&Math.abs(origin.x)<=128&&Math.abs(origin.y)<=110&&(origin.x!==0||origin.y!==0)?{x:origin.x,y:origin.y}:null
 const stationLength=Number.isInteger(raw.stationLength)&&raw.stationLength>=3&&raw.stationLength<=61&&raw.stationLength%2===1?raw.stationLength:null
 const approaches=new Map()
 if(Array.isArray(raw.approachOrigins))for(const t of raw.approachOrigins.slice(0,64)){if(typeof t?.sectionId==='string'&&t.sectionId.length<=600&&Number.isInteger(t.x)&&Math.abs(t.x)<=128&&Number.isInteger(t.y)&&Math.abs(t.y)<=240)approaches.set(t.sectionId,{sectionId:t.sectionId,x:t.x,y:t.y,...(['N','E','S','W'].includes(t.port)?{port:t.port}:{})})}
 const turnbackOrigins=new Map()
 if(Array.isArray(raw.turnbackOrigins))for(const t of raw.turnbackOrigins.slice(0,128)){if(['up','down'].includes(t?.direction)&&Number.isInteger(t.index)&&t.index>=0&&t.index<64&&Number.isInteger(t.x)&&Math.abs(t.x)<=128&&Number.isInteger(t.y)&&Math.abs(t.y)<=240)turnbackOrigins.set(t.direction+':'+t.index,{direction:t.direction,index:t.index,x:t.x,y:t.y,...(['N','E','S','W'].includes(t.port)?{port:t.port}:{})})}
 const platforms=new Map()
 if(Array.isArray(raw.platformTiles))for(const t of raw.platformTiles.slice(0,10000)){if(Number.isInteger(t?.trackId)&&t.trackId>=1&&t.trackId<=64&&['left','right'].includes(t.side)&&Number.isInteger(t.offset)&&Math.abs(t.offset)<=30&&['high','low'].includes(t.kind))platforms.set(t.trackId+':'+t.side+':'+t.offset,{trackId:t.trackId,side:t.side,offset:t.offset,kind:t.kind})}
 const gridVersion=raw.gridVersion===2?2:null,stationColumns=gridVersion&&Array.isArray(raw.stationColumns)?raw.stationColumns.slice(0,64).filter(x=>Number.isInteger(x)&&Math.abs(x)<=128):null
 return {signature:raw.signature,...(gridVersion?{gridVersion,...(Number.isInteger(raw.baseDepth)&&raw.baseDepth>=12&&raw.baseDepth<=140?{baseDepth:raw.baseDepth}:{})}:{}),...(stationColumns?.length?{stationColumns}:{}),...(stationOrigin?{stationOrigin}:{}),...(stationLength?{stationLength}:{}),...(approaches.size?{approachOrigins:[...approaches.values()].sort((a,b)=>a.sectionId.localeCompare(b.sectionId))}:{}),...(turnbackOrigins.size?{turnbackOrigins:[...turnbackOrigins.values()].sort((a,b)=>a.direction.localeCompare(b.direction)||a.index-b.index)}:{}),...(Array.isArray(raw.platformTiles)?{platformTiles:[...platforms.values()].sort((a,b)=>a.trackId-b.trackId||a.side.localeCompare(b.side)||a.offset-b.offset)}:{}),cells:[...cells.values()].sort((a,b)=>a.y-b.y||a.x-b.x),editedSides:[-1,1].filter(side=>raw.editedSides?.includes(side))}
}
