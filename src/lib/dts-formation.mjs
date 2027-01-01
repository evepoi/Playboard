export function validSpriteCrop(crop,width,height){
 return !!crop&&Number.isInteger(width)&&Number.isInteger(height)&&[crop.x,crop.y,crop.w,crop.h].every(Number.isInteger)&&crop.x>=0&&crop.y>=0&&crop.w>0&&crop.h>0&&crop.x+crop.w<=width&&crop.y+crop.h<=height
}
export function cropFromPoints(a,b,width,height){
 const x=Math.max(0,Math.min(width,Math.floor(Math.min(a.x,b.x))))
 const y=Math.max(0,Math.min(height,Math.floor(Math.min(a.y,b.y))))
 const right=Math.max(x,Math.min(width,Math.ceil(Math.max(a.x,b.x))))
 const bottom=Math.max(y,Math.min(height,Math.ceil(Math.max(a.y,b.y))))
 return {x,y,w:right-x,h:bottom-y}
}
export function formationExport(name,repository,revision,vehicles){
 return {name:name.trim(),source:{repository,revision},vehicles:vehicles.map(({name,role,count,sourcePath,crop,direction,spriteSet,directions,chromaKey})=>({name,role,count,sourcePath,crop:{...crop},...(direction?{direction}:{}),...(spriteSet?{spriteSet}:{}),...(directions?{directions}:{}),...(typeof chromaKey==='boolean'?{chromaKey}:{})}))}
}
