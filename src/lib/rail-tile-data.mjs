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
 return {signature:raw.signature,...(stationOrigin?{stationOrigin}:{}),cells:[...cells.values()].sort((a,b)=>a.y-b.y||a.x-b.x),editedSides:[-1,1].filter(side=>raw.editedSides?.includes(side))}
}
