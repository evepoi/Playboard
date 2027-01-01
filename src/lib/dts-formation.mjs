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

export function spriteRole(id){
 const s=String(id||'')
 if(/engineH|head|front/i.test(s))return 'lead'
 if(/engineT|tail|back/i.test(s))return 'tail'
 if(/wagon|panto|middle/i.test(s))return 'middle'
 if(/engine|locomotive/i.test(s))return 'engine'
 return 'middle'
}
export function reorderFormation(rows,from,insertBefore){
 if(!Number.isInteger(from)||!Number.isInteger(insertBefore)||from<0||from>=rows.length||insertBefore<0||insertBefore>rows.length)return rows
 const next=rows.slice(),[row]=next.splice(from,1)
 next.splice(insertBefore>from?insertBefore-1:insertBefore,0,row)
 return next
}

export function bidirectionalFormationExport(name,repository,revision,formations,speedKmh,couplingEnabled=false,options={}){
 return {name:name.trim(),source:{repository,revision},order:'left-to-right',...(Number.isSafeInteger(speedKmh)&&speedKmh>=10&&speedKmh<=600?{speedKmh}:{}),...(couplingEnabled===true?{couplingEnabled:true}:{}),...(options.formationMode==='free'?{formationMode:'free'}:{}),...(options.trainType?{trainType:options.trainType}:{}),...(options.baseLiveryName?.trim()?{baseLiveryName:options.baseLiveryName.trim()}:{}),...(options.liveries?.length?{liveries:options.liveries}:{}),formations:{
  forward:{direction:7,travel:'left',vehicles:formationExport(name,repository,revision,formations[7]||[]).vehicles},
  reverse:{direction:7,travel:'right',vehicles:formationExport(name,repository,revision,formations[3]||[]).vehicles}
 }}
}
