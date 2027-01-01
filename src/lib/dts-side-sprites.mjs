// Interpret only numeric PNML sprite definitions; never execute source code.
const clean=s=>String(s||'').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n\r]*/g,'')
const rows=s=>[...s.matchAll(/\[([^\]]+)\]/g)].map(m=>m[1].split(',').map(x=>x.trim()))
function numeric(expression,vars={}){
 const s=String(expression).replace(/\s+/g,'')
 if(/^[+-]?\d+$/.test(s))return Number(s)
 const m=s.match(/^([a-zA-Z_]\w*)([+-]\d+)?$/)
 return m&&Number.isFinite(vars[m[1]])?vars[m[1]]+Number(m[2]||0):NaN
}
function templates(source){
 const result=new Map()
 for(const m of clean(source).matchAll(/\btemplate\s+(\w+)\s*\(([^)]*)\)\s*\{([\s\S]*?)\}/g))result.set(m[1],{params:m[2].split(',').map(s=>s.trim()),rows:rows(m[3])})
 return result
}
function frame(row,vars){
 if(!row||row.length<4)return null
 const [x,y,w,h,offsetX,offsetY]=row.map(raw=>numeric(raw,vars))
 if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<=1||h<=1)return null
 return {x,y,w,h,...(Number.isInteger(offsetX)?{offsetX}:{}),...(Number.isInteger(offsetY)?{offsetY}:{})}
}
export function parseSideSpriteSets(source,imagePath,globalTemplateSource){
 const defs=new Map([...templates(globalTemplateSource),...templates(source)]),result=[]
 for(const m of clean(source).matchAll(/\bspriteset\s*\(\s*(\w+)\s*,([\s\S]*?)\)\s*\{([\s\S]*?)\}/g)){
  const paths=[...m[2].matchAll(/"([^"]+\.png)"/gi)].map(p=>p[1].replaceAll('\\','/'))
  if(paths[0]!==imagePath)continue
  let defined=rows(m[3]),vars={}
  if(!defined.length){
   const call=m[3].match(/\b(\w+)\s*\(([^)]*)\)/),def=call&&defs.get(call[1])
   if(!def)continue
   const args=call[2].split(',').map(x=>numeric(x))
   if(args.length!==def.params.length||!args.every(Number.isFinite))continue
   vars=Object.fromEntries(def.params.map((p,i)=>[p,args[i]]));defined=def.rows
  }
  const sides={}
  for(const n of [3,7]){const f=frame(defined[n-1],vars);if(f)sides[n]=f}
  if(!sides[3]&&!sides[7]||/purchase/i.test(m[1]))continue
  result.push({id:m[1],directions:sides})
 }
 return result
}
export function relatedGraphicScripts(imagePath,scripts){
 const directory=imagePath.slice(0,imagePath.lastIndexOf('/'))
 return scripts.filter(p=>{const dir=p.slice(0,p.lastIndexOf('/'));return directory===dir||directory.startsWith(dir+'/')}).sort((a,b)=>b.split('/').length-a.split('/').length)
}
